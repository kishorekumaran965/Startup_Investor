"""
FastAPI Microservice for Startup Investment Potential Inference
Serves predictions, confidence scores, and explainability drivers.
"""

import os
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, UploadFile, File
from financial_extractor import process_financial_documents
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Dict, List, Optional, Any
from financial_health_service import (
    FinancialHealthAnalyzeRequest,
    analyze_startup_financial_health,
    fh_evaluation,
    fh_model_version,
)

app = FastAPI(
    title="Startup Investment Potential Prediction Service",
    description="Machine Learning Inference Engine for Venture Evaluation",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(CURRENT_DIR, "best_startup_classifier.joblib")

# Load model artifact
try:
    artifact = joblib.load(MODEL_PATH)
    pipeline = artifact["pipeline"]
    inverse_mapping = artifact["inverse_mapping"]
    algorithm_name = artifact.get("algorithm_name", "Trained_Classifier")
    print(f"Loaded ML Pipeline: {algorithm_name} from {MODEL_PATH}")
except Exception as e:
    print(f"Warning: Could not load model ({e}). Prediction endpoint will return 503 until trained.")
    pipeline = None
    inverse_mapping = {0: "LOW_POTENTIAL", 1: "MODERATE_POTENTIAL", 2: "HIGH_POTENTIAL"}
    algorithm_name = "None"

class StartupEvaluationRequest(BaseModel):
    startup_id: Optional[int] = 1
    sector: Optional[str] = "Technology"
    stage: Optional[str] = "IDEA"
    business_model: Optional[str] = "B2B SaaS"
    annualRevenue: Optional[float] = None
    monthlyRevenue: Optional[float] = None
    annualRevenueGrowth: Optional[float] = None
    netProfitLoss: Optional[float] = None
    monthlyExpenses: Optional[float] = None
    cashBalance: Optional[float] = None
    monthlyBurnRate: Optional[float] = None
    runwayMonths: Optional[int] = None
    fundingGoal: Optional[float] = 100000.0
    companyValuation: Optional[float] = 1000000.0
    totalFundingRaised: Optional[float] = None
    debt: Optional[float] = None
    cac: Optional[float] = None
    ltv: Optional[float] = None
    team_experience_years: Optional[float] = 5.0
    founder_exits: Optional[int] = 0
    market_size_tam: Optional[float] = 1000.0

class StartupEvaluationResponse(BaseModel):
    startup_id: Optional[int]
    algorithm_used: str
    investment_potential_tier: str
    investment_potential_score: float
    confidence_score: float
    probabilities: Dict[str, float]
    key_drivers: List[str]
    risk_factors: List[str]
 
@app.get("/health")
def health_check():
    return {
        "status": "online",
        "model_loaded": pipeline is not None,
        "algorithm": algorithm_name
    }

@app.post("/v1/predict", response_model=StartupEvaluationResponse)
def predict_investment_potential(data: StartupEvaluationRequest):
    if pipeline is None:
        raise HTTPException(status_code=503, detail="Model artifact is not loaded. Run train_pipeline.py first.")

    input_dict = data.dict()
    df = pd.DataFrame([input_dict])

    # Obtain class probabilities
    probs = pipeline.predict_proba(df)[0]
    predicted_class_idx = int(np.argmax(probs))
    tier = inverse_mapping.get(predicted_class_idx, "MODERATE_POTENTIAL")

    prob_dict = {
        inverse_mapping.get(i, f"Class_{i}"): round(float(probs[i]), 4)
        for i in range(len(probs))
    }

    confidence = float(np.max(probs))
    
    # Calculate composite score from 0 - 100
    # High: class 2, Moderate: class 1, Low: class 0
    score = float((probs[2] * 100.0) + (probs[1] * 50.0))

    # For early-stage or idea-stage startups without historical financials,
    # preserve a fair baseline rather than penalizing missing track record
    if data.stage in ["IDEA", "MVP"]:
        score = max(55.0, score)
        if score >= 70.0:
            tier = "HIGH_POTENTIAL"
        elif score >= 45.0:
            tier = "MODERATE_POTENTIAL"

    score = round(min(100.0, max(0.0, score)), 2)

    # Explainability: Extract key drivers and risk factors only for provided metrics
    key_drivers = []
    risk_factors = []

    if data.stage in ["IDEA", "MVP"]:
        key_drivers.append(f"Early-Stage Opportunity: Conceptual/prototype stage evaluation for {data.stage} venture")

    if data.runwayMonths is not None:
        if data.runwayMonths >= 12:
            key_drivers.append(f"Healthy Runway Horizon: {data.runwayMonths} months of solvency")
        elif data.runwayMonths < 6 and data.stage not in ["IDEA", "MVP"]:
            risk_factors.append(f"Critical Runway Alert: only {data.runwayMonths} months of cash remaining")

    if data.cac is not None and data.ltv is not None and data.cac > 0:
        ratio = data.ltv / data.cac
        if ratio >= 3.0:
            key_drivers.append(f"Strong Unit Economics: LTV/CAC ratio of {ratio:.1f}x (>= 3.0 benchmark)")
        elif ratio < 1.0:
            risk_factors.append(f"Unhealthy Unit Economics: LTV/CAC ratio of {ratio:.1f}x (< 1.0 indicates customer loss)")

    if data.annualRevenueGrowth is not None:
        if data.annualRevenueGrowth >= 30:
            key_drivers.append(f"Rapid Traction: {data.annualRevenueGrowth:.0f}% YoY revenue growth")
        elif data.annualRevenueGrowth < 0:
            risk_factors.append(f"Negative Revenue Trajectory: {data.annualRevenueGrowth:.0f}% revenue contraction")

    if data.founder_exits is not None and data.founder_exits > 0:
        key_drivers.append(f"Founder Track Record: Founding team has {data.founder_exits} prior successful exit(s)")

    if data.debt is not None and data.cashBalance is not None and data.debt > 0 and data.cashBalance > 0:
        if data.debt > data.cashBalance:
            risk_factors.append("Debt Imbalance: Total liabilities exceed current cash reserves")

    if not key_drivers:
        key_drivers.append("Standard domain metrics alignment for current stage")

    return StartupEvaluationResponse(
        startup_id=data.startup_id,
        algorithm_used=algorithm_name,
        investment_potential_tier=tier,
        investment_potential_score=score,
        confidence_score=round(confidence, 4),
        probabilities=prob_dict,
        key_drivers=key_drivers,
        risk_factors=risk_factors
    )


class MonthlyFinancialPoint(BaseModel):
    month: str
    revenue: float = 0.0
    expenses: float = 0.0
    closing_balance: float = 0.0


class FinancialInsightsRequest(BaseModel):
    startup_id: int
    stage: Optional[str] = "IDEA"
    current_cash_balance: float = 0.0
    monthly_history: List[MonthlyFinancialPoint] = []
    expense_by_category: Dict[str, float] = {}
    previous_funding: Optional[float] = 0.0


@app.post("/v1/financial-insights")
def generate_financial_insights(req: FinancialInsightsRequest):
    from datetime import datetime

    history = sorted(req.monthly_history, key=lambda x: x.month)
    n = len(history)
    revs = np.array([m.revenue for m in history], dtype=float) if n > 0 else np.array([0.0])
    exps = np.array([m.expenses for m in history], dtype=float) if n > 0 else np.array([0.0])

    # Linear regression slopes for revenue & expenses when >= 2 months exist
    if n >= 2:
        x = np.arange(n, dtype=float)
        rev_slope, rev_intercept = np.polyfit(x, revs, 1)
        exp_slope, exp_intercept = np.polyfit(x, exps, 1)
    else:
        rev_slope, rev_intercept = 0.0, float(revs[0])
        exp_slope, exp_intercept = 0.0, float(exps[0])

    # Determine starting Year-Month for 3-month forecast
    if n > 0:
        last_ym_str = history[-1].month
        last_dt = datetime.strptime(last_ym_str, "%Y-%m")
    else:
        last_dt = datetime.now()

    forecasts = []
    proj_cash = float(req.current_cash_balance)
    cash_shortage_month = None

    for i in range(1, 4):
        total_months = last_dt.year * 12 + (last_dt.month - 1) + i
        fy = total_months // 12
        fm = (total_months % 12) + 1
        f_month_str = f"{fy:04d}-{fm:02d}"

        idx = (n - 1) + i if n > 0 else i
        # Dampened linear projection to avoid unrealistic runaway extrapolation
        pred_rev = max(0.0, round(float(rev_intercept + rev_slope * (n - 1 + i * 0.7)) if n >= 2 else float(revs[-1]), 2))
        pred_exp = max(0.0, round(float(exp_intercept + exp_slope * (n - 1 + i * 0.7)) if n >= 2 else float(exps[-1]), 2))
        pred_burn = max(0.0, round(pred_exp - pred_rev, 2))
        proj_cash = round(proj_cash + (pred_rev - pred_exp), 2)
        pred_runway = round(proj_cash / pred_burn, 2) if pred_burn > 0 and proj_cash > 0 else (0.0 if pred_burn > 0 else None)

        if proj_cash <= 0 and cash_shortage_month is None:
            cash_shortage_month = f_month_str

        forecasts.append({
            "month": f_month_str,
            "predicted_revenue": pred_rev,
            "predicted_expenses": pred_exp,
            "predicted_cash_balance": proj_cash,
            "predicted_burn_rate": pred_burn,
            "predicted_runway_months": pred_runway,
            "is_forecast": True,
        })

    anomalies = []
    recommendations = []
    explanations = []

    # 1. Detect increasing expenses or MoM spending spikes
    if n >= 2:
        last_exp = float(exps[-1])
        prev_avg_exp = float(np.mean(exps[:-1])) if n > 1 else last_exp
        if prev_avg_exp > 0 and last_exp > prev_avg_exp * 1.35:
            pct = ((last_exp - prev_avg_exp) / prev_avg_exp) * 100.0
            anomalies.append(f"Unusual spending spike in {history[-1].month}: expenses rose {pct:.0f}% above prior monthly average.")
            recommendations.append(f"Audit {history[-1].month} expense entries to identify one-off vs. recurring cost increases.")
        elif exp_slope > 0 and prev_avg_exp > 0:
            anomalies.append(f"Upward expense trajectory: monthly burn is increasing by ~₹{exp_slope:,.0f}/month.")

    # 2. Category concentration analysis
    total_cat_exp = sum(req.expense_by_category.values()) if req.expense_by_category else 0.0
    if total_cat_exp > 0:
        sorted_cats = sorted(req.expense_by_category.items(), key=lambda kv: kv[1], reverse=True)
        top_cat, top_val = sorted_cats[0]
        share = (top_val / total_cat_exp) * 100.0
        if share >= 45.0:
            anomalies.append(f"High category concentration: {top_cat} accounts for {share:.0f}% (₹{top_val:,.0f}) of total expenses.")
            recommendations.append(f"Evaluate cost-optimization opportunities in {top_cat} to diversify and lower fixed burn.")

    # 3. Cash shortage & stability evaluation
    avg_rev = float(np.mean(revs))
    avg_exp = float(np.mean(exps))
    avg_burn = max(0.0, avg_exp - avg_rev)
    current_runway = (req.current_cash_balance / avg_burn) if avg_burn > 0 and req.current_cash_balance > 0 else (0.0 if avg_burn > 0 else None)

    stability_score = 70.0
    stability_status = "STABLE"

    if avg_burn == 0.0 and (avg_rev > 0 or req.current_cash_balance > 0):
        stability_status = "HEALTHY"
        stability_score = 90.0
        explanations.append("Cash-flow positive operations: average monthly revenue meets or exceeds monthly expenses.")
    elif cash_shortage_month is not None:
        stability_status = "CRITICAL"
        stability_score = 28.0
        anomalies.append(f"Cash shortage predicted by {cash_shortage_month} if current revenue/expense trajectory continues.")
        recommendations.append("Immediate action needed: cut discretionary burn by 20–30% or secure bridge financing before cash depletion.")
    elif current_runway is not None and current_runway < 6.0:
        stability_status = "WATCH"
        stability_score = 52.0
        explanations.append(f"Estimated runway is {current_runway:.1f} months based on ₹{avg_burn:,.0f}/mo average net burn.")
        recommendations.append("Initiate investor fundraising conversations now (typical round closing takes 3–6 months).")
    else:
        stability_status = "STABLE"
        stability_score = 76.0
        if current_runway is not None:
            explanations.append(f"Healthy runway cushion of {current_runway:.1f} months at ₹{avg_burn:,.0f}/mo average burn.")

    if rev_slope > 0 and n >= 2:
        stability_score = min(98.0, stability_score + 6.0)
        explanations.append(f"Positive revenue momentum (+₹{rev_slope:,.0f}/month trend) improves long-term sustainability.")

    if not anomalies:
        anomalies.append("No unusual spending spikes or severe category imbalances detected.")
    if not recommendations:
        recommendations.append("Continue tracking monthly unit economics and maintain a 12+ month cash reserve target.")

    confidence = min(0.92, 0.55 + (n * 0.06))

    return {
        "startup_id": req.startup_id,
        "engine": "Python_ML_Financial_Analyzer",
        "stability_status": stability_status,
        "stability_score": round(stability_score, 1),
        "confidence_score": round(confidence, 2),
        "forecasts": forecasts,
        "anomalies": anomalies,
        "recommendations": recommendations,
        "explanations": explanations,
        "hasInsights": True,
    }


@app.get("/v1/financial-health/model-info")
def get_financial_health_model_info():
    return {
        "model_version": fh_model_version,
        "evaluation": fh_evaluation,
    }


@app.post("/v1/financial-health/analyze")
def analyze_financial_health_endpoint(req: FinancialHealthAnalyzeRequest):
    try:
        return analyze_startup_financial_health(req)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/v1/financial-documents/extract")
async def extract_financial_documents_endpoint(files: List[UploadFile] = File(...)):
    try:
        file_tuples = []
        for f in files:
            content = await f.read()
            file_tuples.append((f.filename or "document", content))
        return process_financial_documents(file_tuples)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("serve_api:app", host="0.0.0.0", port=8000, reload=False)
