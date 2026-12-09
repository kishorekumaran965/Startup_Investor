"""
Financial Health, Bankruptcy Risk, Revenue Forecasting, Anomaly Detection & SHAP XAI Service
"""

import os
import joblib
import numpy as np
import pandas as pd
import xgboost as xgb
from datetime import datetime
from typing import Dict, List, Optional, Any
from pydantic import BaseModel
from sklearn.linear_model import LinearRegression

from train_financial_health_models import engineer_features, RAW_FEATURES, ALL_FEATURES

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
FH_MODEL_PATH = os.path.join(CURRENT_DIR, "financial_health_models.joblib")

try:
    fh_artifact = joblib.load(FH_MODEL_PATH)
    xgb_distress = fh_artifact["xgb_model"]
    rf_health = fh_artifact["rf_model"]
    iso_forest = fh_artifact["iso_forest"]
    fh_preprocessor = fh_artifact["preprocessor"]
    health_classes = fh_artifact["health_classes"]
    fh_model_version = fh_artifact["model_version"]
    fh_evaluation = fh_artifact["evaluation"]
    print(f"Loaded Financial Health ML bundle: {fh_model_version}")
except Exception as e:
    print(f"Warning: Financial Health ML bundle not loaded ({e})")
    fh_artifact = None
    xgb_distress = None
    rf_health = None
    iso_forest = None
    fh_preprocessor = None
    health_classes = ["Critical", "Financially Vulnerable", "Stable", "Healthy"]
    fh_model_version = "unavailable"
    fh_evaluation = {}

FEATURE_LABELS = {
    "monthly_revenue": "Monthly Revenue",
    "annual_revenue": "Annual Revenue",
    "monthly_operating_expenses": "Monthly Operating Expenses",
    "cogs": "Cost of Goods Sold (COGS)",
    "other_operating_expenses": "Other Operating Expenses",
    "current_cash_balance": "Current Cash Balance",
    "monthly_cash_burn_rate": "Monthly Cash Burn Rate",
    "monthly_cash_inflow": "Monthly Cash Inflow",
    "monthly_cash_outflow": "Monthly Cash Outflow",
    "total_outstanding_debt": "Total Outstanding Debt",
    "short_term_liabilities": "Short-Term Liabilities",
    "long_term_liabilities": "Long-Term Liabilities",
    "accounts_payable": "Accounts Payable",
    "accounts_receivable": "Accounts Receivable",
    "current_assets": "Current Assets",
    "total_assets": "Total Assets",
    "gross_profit_margin": "Gross Profit Margin",
    "net_profit_margin": "Net Profit Margin",
    "ebitda": "EBITDA",
    "current_ratio": "Current Liquidity Ratio",
    "debt_to_asset_ratio": "Debt-to-Asset Ratio",
    "burn_to_cash_ratio": "Monthly Burn-to-Cash Ratio",
    "expense_to_revenue_ratio": "Operating Expense-to-Revenue Ratio",
    "ar_to_revenue_ratio": "Accounts Receivable-to-Revenue Ratio",
}


class FinancialRecordInput(BaseModel):
    record_month: str
    monthly_revenue: float = 0.0
    annual_revenue: float = 0.0
    monthly_operating_expenses: float = 0.0
    cogs: float = 0.0
    other_operating_expenses: float = 0.0
    current_cash_balance: float = 0.0
    monthly_cash_burn_rate: float = 0.0
    monthly_cash_inflow: float = 0.0
    monthly_cash_outflow: float = 0.0
    total_outstanding_debt: float = 0.0
    short_term_liabilities: float = 0.0
    long_term_liabilities: float = 0.0
    accounts_payable: float = 0.0
    accounts_receivable: float = 0.0
    current_assets: float = 0.0
    total_assets: float = 0.0
    gross_profit_margin: float = 0.0
    net_profit_margin: float = 0.0
    ebitda: Optional[float] = None


class FinancialHealthAnalyzeRequest(BaseModel):
    startup_id: int
    current_record: FinancialRecordInput
    history: List[FinancialRecordInput] = []


def _compute_shap_factors(X_proc: np.ndarray) -> List[Dict[str, Any]]:
    """Compute SHAP values using shap.TreeExplainer (or XGBoost exact TreeSHAP contribs fallback)."""
    try:
        import shap
        explainer = shap.TreeExplainer(xgb_distress)
        shap_vals = explainer.shap_values(X_proc)
        if isinstance(shap_vals, list):
            vals = np.array(shap_vals[-1])[0]
        else:
            vals = np.array(shap_vals)[0]
    except Exception:
        dm = xgb.DMatrix(X_proc)
        contribs = xgb_distress.get_booster().predict(dm, pred_contribs=True)[0]
        vals = contribs[:-1]

    factors = []
    for idx, feat in enumerate(ALL_FEATURES):
        sv = float(vals[idx])
        factors.append({
            "feature": feat,
            "label": FEATURE_LABELS.get(feat, feat),
            "shap_value": round(sv, 4),
            "impact": "INCREASES_RISK" if sv > 0 else "REDUCES_RISK",
            "abs_impact": round(abs(sv), 4),
        })
    factors.sort(key=lambda x: x["abs_impact"], reverse=True)
    return factors[:8]


def _forecast_revenue_linear(history: List[FinancialRecordInput], current: FinancialRecordInput) -> Dict[str, Any]:
    """C. Linear Regression - Revenue Forecasting for 3, 6, and 12 months."""
    records = sorted(history, key=lambda r: r.record_month)
    if not records or records[-1].record_month != current.record_month:
        records.append(current)

    y = np.array([r.monthly_revenue for r in records], dtype=float)
    n = len(y)

    if n >= 2:
        X_idx = np.arange(n).reshape(-1, 1)
        lr = LinearRegression()
        lr.fit(X_idx, y)
        slope = float(lr.coef_[0])
        intercept = float(lr.intercept_)
    else:
        slope = 0.0
        intercept = float(y[0]) if n == 1 else 0.0

    last_dt = datetime.strptime(records[-1].record_month, "%Y-%m")
    base_rev = float(y[-1]) if n > 0 else 0.0

    monthly_forecasts = []
    for h in range(1, 13):
        total_m = last_dt.year * 12 + (last_dt.month - 1) + h
        fy = total_m // 12
        fm = (total_m % 12) + 1
        f_month = f"{fy:04d}-{fm:02d}"

        pred = max(0.0, round(float(intercept + slope * (n - 1 + h)), 2))
        growth_pct = round(((pred - base_rev) / base_rev) * 100.0, 2) if base_rev > 0 else 0.0
        monthly_forecasts.append({
            "horizon_months": h,
            "forecast_month": f_month,
            "predicted_revenue": pred,
            "growth_rate_pct": growth_pct,
            "model_used": "Linear_Regression",
        })

    return {
        "slope_per_month": round(slope, 2),
        "trend_direction": "GROWING" if slope > 500 else ("DECLINING" if slope < -500 else "FLAT"),
        "forecast_3m": monthly_forecasts[2]["predicted_revenue"],
        "forecast_6m": monthly_forecasts[5]["predicted_revenue"],
        "forecast_12m": monthly_forecasts[11]["predicted_revenue"],
        "monthly_forecasts": monthly_forecasts,
    }


def _detect_anomalies(history: List[FinancialRecordInput], current: FinancialRecordInput, X_proc: np.ndarray) -> List[Dict[str, Any]]:
    """E. Isolation Forest + multi-metric statistical anomaly checks."""
    anomalies = []
    iso_pred = int(iso_forest.predict(X_proc)[0])  # -1 = anomaly, 1 = normal
    iso_score = round(float(-iso_forest.decision_function(X_proc)[0]), 4)

    records = sorted(history, key=lambda r: r.record_month)
    prev = records[-1] if records and records[-1].record_month != current.record_month else (records[-2] if len(records) >= 2 else None)

    checks = [
        ("Monthly Revenue", "monthly_revenue", current.monthly_revenue, prev.monthly_revenue if prev else None),
        ("Operating Expenses", "monthly_operating_expenses", current.monthly_operating_expenses, prev.monthly_operating_expenses if prev else None),
        ("Cash Flow (Burn)", "monthly_cash_burn_rate", current.monthly_cash_burn_rate, prev.monthly_cash_burn_rate if prev else None),
        ("Outstanding Debt", "total_outstanding_debt", current.total_outstanding_debt, prev.total_outstanding_debt if prev else None),
        ("Accounts Receivable", "accounts_receivable", current.accounts_receivable, prev.accounts_receivable if prev else None),
        ("Accounts Payable", "accounts_payable", current.accounts_payable, prev.accounts_payable if prev else None),
    ]

    for label, key, cur_val, prev_val in checks:
        if prev_val is not None and prev_val > 0:
            pct_change = ((cur_val - prev_val) / prev_val) * 100.0
            if key == "monthly_revenue" and pct_change <= -25.0:
                anomalies.append({
                    "record_month": current.record_month,
                    "metric_name": label,
                    "severity": "HIGH" if pct_change <= -40 else "MEDIUM",
                    "anomaly_score": iso_score,
                    "explanation": f"{label} dropped by {abs(pct_change):.1f}% compared to prior month (from ₹{prev_val:,.0f} to ₹{cur_val:,.0f}).",
                })
            elif key != "monthly_revenue" and pct_change >= 30.0:
                anomalies.append({
                    "record_month": current.record_month,
                    "metric_name": label,
                    "severity": "HIGH" if pct_change >= 55 else "MEDIUM",
                    "anomaly_score": iso_score,
                    "explanation": f"{label} spiked by +{pct_change:.1f}% vs. prior month (from ₹{prev_val:,.0f} to ₹{cur_val:,.0f}).",
                })

    if iso_pred == -1 and not anomalies:
        anomalies.append({
            "record_month": current.record_month,
            "metric_name": "Multivariate Financial Profile",
            "severity": "MEDIUM",
            "anomaly_score": iso_score,
            "explanation": "Isolation Forest flagged an unusual combination of cash burn, leverage, or liquidity ratios relative to healthy startup benchmarks.",
        })

    return anomalies


def _build_recommendations(cur: FinancialRecordInput, runway_months: Optional[float], anomalies: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    recs = []
    if cur.monthly_revenue > 0 and cur.monthly_operating_expenses > cur.monthly_revenue * 1.15:
        recs.append({
            "category": "Cost Optimization",
            "priority": "HIGH",
            "title": "Reduce Operating Expense Ratio",
            "problem": f"Operating expenses (₹{cur.monthly_operating_expenses:,.0f}/mo) exceed monthly revenue (₹{cur.monthly_revenue:,.0f}/mo).",
            "why_it_matters": "Persistent deficit spending accelerates cash burn and increases fundraising urgency.",
            "suggested_action": "Audit non-essential SaaS, marketing, and overhead spend to cut operating costs by 15–20%.",
            "expected_benefit": "Extends cash runway and moves the business closer to operational breakeven.",
            "description": f"Operating expenses (₹{cur.monthly_operating_expenses:,.0f}) exceed monthly revenue (₹{cur.monthly_revenue:,.0f}). Target a 15–20% reduction in discretionary overhead.",
            "target_metric": "monthly_operating_expenses",
        })
    if cur.monthly_revenue > 0 and cur.accounts_receivable > cur.monthly_revenue * 1.2:
        recs.append({
            "category": "Working Capital",
            "priority": "MEDIUM",
            "title": "Accelerate Accounts Receivable Collection",
            "problem": f"Uncollected customer invoices (₹{cur.accounts_receivable:,.0f}) exceed 1.2x monthly revenue.",
            "why_it_matters": "Cash tied up in unpaid invoices reduces available liquidity for daily operations.",
            "suggested_action": "Enforce Net-15/Net-30 payment terms and automate overdue invoice reminders.",
            "expected_benefit": "Unlocks trapped working capital without needing external debt or dilution.",
            "description": f"Accounts receivable (₹{cur.accounts_receivable:,.0f}) exceeds 1.2x monthly revenue. Tighten invoice payment terms (Net-15/Net-30) to unlock trapped cash.",
            "target_metric": "accounts_receivable",
        })
    if cur.total_assets > 0 and (cur.total_outstanding_debt / cur.total_assets) > 0.55:
        recs.append({
            "category": "Debt Management",
            "priority": "HIGH",
            "title": "Monitor & Restructure Debt Obligations",
            "problem": f"Debt-to-asset ratio is {(cur.total_outstanding_debt / cur.total_assets) * 100:.0f}% with ₹{cur.short_term_liabilities:,.0f} due short-term.",
            "why_it_matters": "High leverage raises fixed repayment pressure and elevates financial distress risk.",
            "suggested_action": "Prioritize paying down high-interest short-term debt or refinance into longer maturities.",
            "expected_benefit": "Lowers monthly debt service burden and improves balance sheet stability.",
            "description": f"Debt-to-asset ratio is {(cur.total_outstanding_debt / cur.total_assets) * 100:.0f}%. Prioritize servicing high-interest short-term liabilities (₹{cur.short_term_liabilities:,.0f}).",
            "target_metric": "total_outstanding_debt",
        })
    if runway_months is not None and runway_months < 6.0:
        recs.append({
            "category": "Cash Runway",
            "priority": "HIGH",
            "title": "Extend Cash Runway Immediately",
            "problem": f"Estimated cash runway is only {runway_months:.1f} months at current net burn (₹{cur.monthly_cash_burn_rate:,.0f}/mo).",
            "why_it_matters": "Fundraising typically takes 3–6 months; running below 6 months creates severe liquidity risk.",
            "suggested_action": "Initiate bridge fundraising immediately while trimming discretionary burn.",
            "expected_benefit": "Prevents cash depletion and protects valuation during investor negotiations.",
            "description": f"Estimated runway is {runway_months:.1f} months. Initiate bridge fundraising or reduce net monthly burn (₹{cur.monthly_cash_burn_rate:,.0f}/mo) immediately.",
            "target_metric": "current_cash_balance",
        })
    if cur.gross_profit_margin < 45.0:
        recs.append({
            "category": "Profitability",
            "priority": "MEDIUM",
            "title": "Improve Gross Profit Margin",
            "problem": f"Gross profit margin is {cur.gross_profit_margin:.1f}%, below healthy software/growth benchmarks.",
            "why_it_matters": "Low unit margins make it harder for revenue growth to cover fixed operating costs.",
            "suggested_action": "Renegotiate COGS vendor contracts or optimize cloud/delivery costs per customer.",
            "expected_benefit": "Increases cash retained from every rupee of new revenue.",
            "description": f"Current gross margin is {cur.gross_profit_margin:.1f}%. Negotiate COGS vendor rates or optimize cloud/delivery unit costs.",
            "target_metric": "gross_profit_margin",
        })
    if not recs:
        recs.append({
            "category": "Financial Discipline",
            "priority": "LOW",
            "title": "Maintain Healthy Capital Efficiency",
            "problem": "No critical liquidity or leverage imbalances detected.",
            "why_it_matters": "Sustaining strong unit economics keeps investor confidence high and preserves optionality.",
            "suggested_action": "Continue monthly financial tracking and maintain a 12+ month cash reserve target.",
            "expected_benefit": "Supports predictable growth and stronger negotiating leverage in future rounds.",
            "description": "Key liquidity, burn, and margin ratios are within healthy thresholds. Continue monthly tracking and maintain at least 12 months of cash reserves.",
            "target_metric": "current_cash_balance",
        })
    return recs


def analyze_startup_financial_health(req: FinancialHealthAnalyzeRequest) -> Dict[str, Any]:
    if xgb_distress is None or rf_health is None or iso_forest is None:
        raise RuntimeError("Financial health ML models are not loaded. Run train_financial_health_models.py first.")

    cur = req.current_record
    raw_dict = {f: getattr(cur, f) for f in RAW_FEATURES}
    df = engineer_features(pd.DataFrame([raw_dict]))
    X_proc = fh_preprocessor.transform(df[ALL_FEATURES])

    # A. XGBoost Financial Distress Prediction
    distress_prob = float(xgb_distress.predict_proba(X_proc)[0][1])
    distress_pct = round(distress_prob * 100.0, 2)
    distress_level = "High" if distress_pct >= 66.0 else ("Medium" if distress_pct >= 33.0 else "Low")

    # B. Random Forest Financial Health Classification (0-100 score)
    rf_probs = rf_health.predict_proba(X_proc)[0]
    rf_class_idx = int(np.argmax(rf_probs))
    health_classification = health_classes[rf_class_idx]
    class_weights = np.array([15.0, 45.0, 72.0, 92.0])
    health_score = round(float(np.dot(rf_probs, class_weights)), 1)

    # C. Linear Regression Revenue Forecasting (3, 6, 12 months)
    forecast_data = _forecast_revenue_linear(req.history, cur)

    # D. Cash Runway Prediction (Deterministic rule-based calculation)
    net_burn = cur.monthly_cash_burn_rate
    if net_burn <= 0 and cur.monthly_cash_outflow > cur.monthly_cash_inflow:
        net_burn = cur.monthly_cash_outflow - cur.monthly_cash_inflow

    if net_burn > 0:
        runway_months = round(cur.current_cash_balance / net_burn, 1) if cur.current_cash_balance > 0 else 0.0
        base_dt = datetime.strptime(cur.record_month, "%Y-%m")
        add_m = int(round(runway_months))
        tot_m = base_dt.year * 12 + (base_dt.month - 1) + add_m
        depletion_date = f"{tot_m // 12:04d}-{(tot_m % 12) + 1:02d}"
    else:
        runway_months = None
        depletion_date = "Sustainable (Zero Net Burn)"

    # E. Isolation Forest Anomaly Detection
    anomalies = _detect_anomalies(req.history, cur, X_proc)

    # 5. SHAP Explainable AI
    shap_factors = _compute_shap_factors(X_proc)
    risk_drivers = [f["label"].lower() for f in shap_factors if f["impact"] == "INCREASES_RISK"][:3]
    protective_drivers = [f["label"].lower() for f in shap_factors if f["impact"] == "REDUCES_RISK"][:3]

    if distress_level in ["High", "Medium"] and risk_drivers:
        shap_summary = (
            f"Your startup has a {distress_level.lower()} financial distress risk ({distress_pct:.1f}%) "
            f"primarily driven by {', '.join(risk_drivers)}."
        )
    elif protective_drivers:
        shap_summary = (
            f"Your startup demonstrates {health_classification.lower()} financial health ({health_score}/100) "
            f"supported by strong {', '.join(protective_drivers)}."
        )
    else:
        shap_summary = f"Financial health is classified as {health_classification} ({health_score}/100) based on current ratios."

    # 6. Recommendations Engine
    recommendations = _build_recommendations(cur, runway_months, anomalies)

    return {
        "startup_id": req.startup_id,
        "model_version": fh_model_version,
        "evaluation_metrics": fh_evaluation,
        "health_score": health_score,
        "health_classification": health_classification,
        "distress_probability": distress_pct,
        "distress_risk_level": distress_level,
        "cash_runway": {
            "calculation_type": "RULE_BASED_DETERMINISTIC",
            "runway_months": runway_months,
            "current_cash_balance": cur.current_cash_balance,
            "monthly_net_burn_rate": round(net_burn, 2),
            "estimated_depletion_date": depletion_date,
        },
        "revenue_forecast": forecast_data,
        "anomalies": anomalies,
        "shap_xai": {
            "summary_explanation": shap_summary,
            "top_factors": shap_factors,
        },
        "recommendations": recommendations,
        "decision_support_disclaimer": (
            "Decision-support notice: ML predictions are trained on synthetic demonstration data and estimate "
            "statistical financial patterns; they are not guaranteed bankruptcy outcomes or audited financial advice."
        ),
    }
