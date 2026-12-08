"""
Financial Health & Bankruptcy Risk Prediction - ML Training & Evaluation Pipeline
Models:
  A. XGBoost Classifier -> Financial Distress Probability & Risk Tier (Low/Medium/High)
  B. Random Forest Classifier -> Financial Health Classification (Healthy/Stable/Vulnerable/Critical)
  E. Isolation Forest -> Financial Anomaly Detection

Note: Because no external proprietary startup bankruptcy dataset is bundled, this script
generates a clearly labelled synthetic demonstration dataset with realistic missingness,
outliers, and class imbalance, and evaluates all models using strict Train/Val/Test splits
with zero data leakage.
"""

import os
import json
import joblib
import numpy as np
import pandas as pd
from datetime import datetime, timezone

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import RobustScaler
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    roc_auc_score, confusion_matrix
)
from xgboost import XGBClassifier

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.join(CURRENT_DIR, "financial_health_dataset.csv")
MODEL_PATH = os.path.join(CURRENT_DIR, "financial_health_models.joblib")
METRICS_PATH = os.path.join(CURRENT_DIR, "financial_health_metrics.json")

MODEL_VERSION = "fh-v1.0.0"

RAW_FEATURES = [
    "monthly_revenue",
    "annual_revenue",
    "monthly_operating_expenses",
    "cogs",
    "other_operating_expenses",
    "current_cash_balance",
    "monthly_cash_burn_rate",
    "monthly_cash_inflow",
    "monthly_cash_outflow",
    "total_outstanding_debt",
    "short_term_liabilities",
    "long_term_liabilities",
    "accounts_payable",
    "accounts_receivable",
    "current_assets",
    "total_assets",
    "gross_profit_margin",
    "net_profit_margin",
    "ebitda",
]

ENGINEERED_FEATURES = [
    "current_ratio",
    "debt_to_asset_ratio",
    "burn_to_cash_ratio",
    "expense_to_revenue_ratio",
    "ar_to_revenue_ratio",
]

ALL_FEATURES = RAW_FEATURES + ENGINEERED_FEATURES
HEALTH_CLASSES = ["Critical", "Financially Vulnerable", "Stable", "Healthy"]


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    st_liab = out["short_term_liabilities"].fillna(0.0).clip(lower=1.0)
    tot_assets = out["total_assets"].fillna(0.0).clip(lower=1.0)
    cash = out["current_cash_balance"].fillna(0.0).clip(lower=1.0)
    rev = out["monthly_revenue"].fillna(0.0).clip(lower=1.0)

    out["current_ratio"] = out["current_assets"].fillna(0.0) / st_liab
    out["debt_to_asset_ratio"] = out["total_outstanding_debt"].fillna(0.0) / tot_assets
    out["burn_to_cash_ratio"] = out["monthly_cash_burn_rate"].fillna(0.0) / cash
    out["expense_to_revenue_ratio"] = out["monthly_operating_expenses"].fillna(0.0) / rev
    out["ar_to_revenue_ratio"] = out["accounts_receivable"].fillna(0.0) / rev
    return out


def generate_synthetic_dataset(n_samples: int = 1800, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []

    for i in range(n_samples):
        # Latent financial archetype: 0=Critical, 1=Vulnerable, 2=Stable, 3=Healthy
        archetype = rng.choice([0, 1, 2, 3], p=[0.18, 0.24, 0.33, 0.25])

        if archetype == 3:  # Healthy
            m_rev = rng.uniform(400_000, 3_500_000)
            opex_ratio = rng.uniform(0.45, 0.78)
            cash_months = rng.uniform(12, 36)
            debt_ratio = rng.uniform(0.02, 0.30)
            gm = rng.uniform(55, 85)
        elif archetype == 2:  # Stable
            m_rev = rng.uniform(180_000, 1_500_000)
            opex_ratio = rng.uniform(0.75, 1.05)
            cash_months = rng.uniform(8, 18)
            debt_ratio = rng.uniform(0.15, 0.50)
            gm = rng.uniform(40, 70)
        elif archetype == 1:  # Financially Vulnerable
            m_rev = rng.uniform(50_000, 650_000)
            opex_ratio = rng.uniform(1.05, 1.55)
            cash_months = rng.uniform(3, 8)
            debt_ratio = rng.uniform(0.45, 0.85)
            gm = rng.uniform(22, 50)
        else:  # Critical
            m_rev = rng.uniform(10_000, 300_000)
            opex_ratio = rng.uniform(1.50, 2.80)
            cash_months = rng.uniform(0.5, 3.5)
            debt_ratio = rng.uniform(0.75, 1.60)
            gm = rng.uniform(-10, 35)

        m_opex = m_rev * opex_ratio + rng.normal(0, m_rev * 0.05)
        m_opex = max(15_000.0, m_opex)
        cogs = m_rev * max(0.05, (100.0 - gm) / 100.0)
        other_opex = max(5_000.0, m_opex - cogs)

        m_inflow = m_rev * rng.uniform(0.85, 1.15)
        m_outflow = m_opex * rng.uniform(0.92, 1.12)
        m_burn = max(0.0, m_outflow - m_inflow)

        cash = max(10_000.0, (m_burn if m_burn > 0 else m_opex * 0.3) * cash_months)
        tot_assets = cash + m_rev * rng.uniform(1.5, 4.5)
        curr_assets = cash + m_rev * rng.uniform(0.5, 1.8)
        tot_debt = tot_assets * debt_ratio
        st_liab = tot_debt * rng.uniform(0.35, 0.70)
        lt_liab = max(0.0, tot_debt - st_liab)
        ap = m_opex * rng.uniform(0.2, 0.9)
        ar = m_rev * rng.uniform(0.2, 1.6)

        net_margin = ((m_rev - m_opex) / max(1.0, m_rev)) * 100.0
        ebitda = (m_rev - m_opex) * 1.08

        # Distress label (binary: 1 if Critical or high-risk Vulnerable)
        distress = 1 if (archetype == 0 or (archetype == 1 and rng.random() < 0.45)) else 0

        row = {
            "monthly_revenue": round(m_rev, 2),
            "annual_revenue": round(m_rev * 12.0 * rng.uniform(0.85, 1.10), 2),
            "monthly_operating_expenses": round(m_opex, 2),
            "cogs": round(cogs, 2),
            "other_operating_expenses": round(other_opex, 2),
            "current_cash_balance": round(cash, 2),
            "monthly_cash_burn_rate": round(m_burn, 2),
            "monthly_cash_inflow": round(m_inflow, 2),
            "monthly_cash_outflow": round(m_outflow, 2),
            "total_outstanding_debt": round(tot_debt, 2),
            "short_term_liabilities": round(st_liab, 2),
            "long_term_liabilities": round(lt_liab, 2),
            "accounts_payable": round(ap, 2),
            "accounts_receivable": round(ar, 2),
            "current_assets": round(curr_assets, 2),
            "total_assets": round(tot_assets, 2),
            "gross_profit_margin": round(gm, 2),
            "net_profit_margin": round(net_margin, 2),
            "ebitda": round(ebitda, 2),
            "health_class": archetype,
            "distress_label": distress,
        }
        rows.append(row)

    df = pd.DataFrame(rows)

    # Inject ~4% realistic missingness on optional fields (e.g., ebitda, long_term_liabilities)
    for col in ["ebitda", "long_term_liabilities", "accounts_receivable", "accounts_payable"]:
        mask = rng.random(len(df)) < 0.05
        df.loc[mask, col] = np.nan

    return df


def train_and_evaluate():
    print("Generating synthetic startup financial health demonstration dataset...")
    df_raw = generate_synthetic_dataset(n_samples=1800, seed=42)
    df_raw.to_csv(DATASET_PATH, index=False)

    df = engineer_features(df_raw)
    X = df[ALL_FEATURES]
    y_distress = df["distress_label"].values
    y_health = df["health_class"].values

    # Strict 70 / 15 / 15 stratified split (no data leakage)
    X_train, X_temp, yd_train, yd_temp, yh_train, yh_temp = train_test_split(
        X, y_distress, y_health, test_size=0.30, stratify=y_health, random_state=42
    )
    X_val, X_test, yd_val, yd_test, yh_val, yh_test = train_test_split(
        X_temp, yd_temp, yh_temp, test_size=0.50, stratify=yh_temp, random_state=42
    )

    preprocessor = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", RobustScaler()),
    ])

    X_train_proc = preprocessor.fit_transform(X_train)
    X_val_proc = preprocessor.transform(X_val)
    X_test_proc = preprocessor.transform(X_test)

    # 1. XGBoost - Financial Distress Prediction
    pos_count = max(1, int(np.sum(yd_train == 1)))
    neg_count = max(1, int(np.sum(yd_train == 0)))
    scale_pos = neg_count / pos_count

    xgb_model = XGBClassifier(
        n_estimators=160,
        max_depth=4,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        scale_pos_weight=scale_pos,
        eval_metric="logloss",
        random_state=42,
    )
    xgb_model.fit(
        X_train_proc, yd_train,
        eval_set=[(X_val_proc, yd_val)],
        verbose=False,
    )

    yd_pred = xgb_model.predict(X_test_proc)
    yd_prob = xgb_model.predict_proba(X_test_proc)[:, 1]
    xgb_metrics = {
        "accuracy": round(float(accuracy_score(yd_test, yd_pred)), 4),
        "precision": round(float(precision_score(yd_test, yd_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(yd_test, yd_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(yd_test, yd_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(yd_test, yd_prob)), 4),
        "confusion_matrix": confusion_matrix(yd_test, yd_pred).tolist(),
    }

    # 2. Random Forest - Financial Health Classification (4 classes)
    rf_model = RandomForestClassifier(
        n_estimators=180,
        max_depth=10,
        min_samples_split=4,
        class_weight="balanced",
        random_state=42,
    )
    rf_model.fit(X_train_proc, yh_train)

    yh_pred = rf_model.predict(X_test_proc)
    yh_prob = rf_model.predict_proba(X_test_proc)
    rf_metrics = {
        "accuracy": round(float(accuracy_score(yh_test, yh_pred)), 4),
        "precision_macro": round(float(precision_score(yh_test, yh_pred, average="macro", zero_division=0)), 4),
        "recall_macro": round(float(recall_score(yh_test, yh_pred, average="macro", zero_division=0)), 4),
        "f1_macro": round(float(f1_score(yh_test, yh_pred, average="macro", zero_division=0)), 4),
        "roc_auc_ovr": round(float(roc_auc_score(yh_test, yh_prob, multi_class="ovr")), 4),
        "confusion_matrix": confusion_matrix(yh_test, yh_pred).tolist(),
    }

    # 3. Isolation Forest - Financial Anomaly Detection (fitted on Stable + Healthy train samples)
    normal_mask = yh_train >= 2
    iso_forest = IsolationForest(
        n_estimators=150,
        contamination=0.08,
        random_state=42,
    )
    iso_forest.fit(X_train_proc[normal_mask])

    evaluation_summary = {
        "model_version": MODEL_VERSION,
        "dataset_source": "synthetic_demonstration_v1",
        "disclaimer": "Trained on synthetic demonstration data. Evaluation metrics reflect synthetic holdout performance and do not represent real-world audited bankruptcy accuracy.",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "splits": {"train": len(X_train), "validation": len(X_val), "test": len(X_test)},
        "xgboost_distress": xgb_metrics,
        "random_forest_health": rf_metrics,
    }

    artifact = {
        "model_version": MODEL_VERSION,
        "dataset_source": "synthetic_demonstration_v1",
        "xgb_model": xgb_model,
        "rf_model": rf_model,
        "iso_forest": iso_forest,
        "preprocessor": preprocessor,
        "raw_features": RAW_FEATURES,
        "feature_names": ALL_FEATURES,
        "health_classes": HEALTH_CLASSES,
        "evaluation": evaluation_summary,
    }
    joblib.dump(artifact, MODEL_PATH)

    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(evaluation_summary, f, indent=2)

    print("Training complete!")
    print("XGBoost Distress Test Metrics:", json.dumps(xgb_metrics, indent=2))
    print("Random Forest Health Test Metrics:", json.dumps(rf_metrics, indent=2))
    print(f"Saved model bundle to {MODEL_PATH}")


if __name__ == "__main__":
    train_and_evaluate()
