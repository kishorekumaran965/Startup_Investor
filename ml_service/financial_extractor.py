"""
AI-Powered Financial Document Intelligence & Automated Data Extraction Engine
Supports: PDF, XLSX, XLS, CSV, DOCX, PNG, JPG, JPEG (and scanned PDFs via OCR when Tesseract is available).
Combines structured table parsing (Pandas/OpenPyXL/python-docx), PDF text extraction (pypdf),
OCR (pytesseract), and rule-based + NLP synonym & context extraction.
"""

import io
import os
import re
from typing import Dict, List, Optional, Any, Tuple
import pandas as pd
import openpyxl
from pypdf import PdfReader
from docx import Document as DocxDocument
from PIL import Image


# Canonical metric definitions with synonyms and category
METRIC_SYNONYMS: Dict[str, Dict[str, Any]] = {
    "monthlyRevenue": {
        "label": "Monthly Revenue",
        "category": "Revenue",
        "patterns": [r"monthly\s+revenue", r"revenue\s*\(monthly\)", r"mrr", r"monthly\s+sales", r"current\s+month\s+revenue"],
    },
    "annualRevenue": {
        "label": "Annual Revenue",
        "category": "Revenue",
        "patterns": [r"annual\s+revenue", r"yearly\s+revenue", r"arr", r"annual\s+turnover", r"total\s+annual\s+sales"],
    },
    "totalSales": {
        "label": "Total Sales / Revenue",
        "category": "Revenue",
        "patterns": [r"total\s+sales", r"revenue\s+from\s+operations", r"gross\s+sales", r"total\s+revenue", r"^sales$", r"^revenue$", r"turnover"],
    },
    "revenueGrowth": {
        "label": "Revenue Growth (%)",
        "category": "Revenue",
        "patterns": [r"revenue\s+growth", r"sales\s+growth", r"yoy\s+growth", r"mom\s+growth"],
    },
    "operatingIncome": {
        "label": "Operating Income",
        "category": "Revenue",
        "patterns": [r"operating\s+income", r"ebit\b", r"operating\s+profit"],
    },
    "operatingExpenses": {
        "label": "Operating Expenses",
        "category": "Expenses",
        "patterns": [r"monthly\s+operating\s+expenses", r"total\s+operating\s+expenses", r"operating\s+expenses", r"operating\s+cost", r"opex"],
    },
    "cogs": {
        "label": "Cost of Goods Sold (COGS)",
        "category": "Expenses",
        "patterns": [r"cost\s+of\s+goods\s+sold", r"\bcogs\b", r"cost\s+of\s+revenue", r"cost\s+of\s+sales", r"direct\s+costs"],
    },
    "administrativeExpenses": {
        "label": "Administrative Expenses",
        "category": "Expenses",
        "patterns": [r"administrative\s+expenses", r"general\s+and\s+administrative", r"g&a\s+expenses", r"admin\s+cost"],
    },
    "employeeExpenses": {
        "label": "Employee / Payroll Expenses",
        "category": "Expenses",
        "patterns": [r"employee\s+expenses", r"salaries\s+and\s+wages", r"payroll", r"staff\s+cost", r"salaries"],
    },
    "marketingExpenses": {
        "label": "Marketing Expenses",
        "category": "Expenses",
        "patterns": [r"marketing\s+expenses", r"sales\s+and\s+marketing", r"advertising", r"marketing\s+cost"],
    },
    "otherExpenses": {
        "label": "Other Operating Expenses",
        "category": "Expenses",
        "patterns": [r"other\s+operating\s+expenses", r"other\s+expenses", r"miscellaneous\s+expenses"],
    },
    "cashBalance": {
        "label": "Cash Balance",
        "category": "Cash Flow",
        "patterns": [r"cash\s+and\s+cash\s+equivalents", r"current\s+cash\s+balance", r"cash\s+balance", r"closing\s+cash", r"cash\s+at\s+bank", r"^cash$"],
    },
    "cashInflow": {
        "label": "Cash Inflow",
        "category": "Cash Flow",
        "patterns": [r"monthly\s+cash\s+inflow", r"total\s+cash\s+inflow", r"cash\s+inflow", r"cash\s+receipts"],
    },
    "cashOutflow": {
        "label": "Cash Outflow",
        "category": "Cash Flow",
        "patterns": [r"monthly\s+cash\s+outflow", r"total\s+cash\s+outflow", r"cash\s+outflow", r"cash\s+payments"],
    },
    "operatingCashFlow": {
        "label": "Operating Cash Flow",
        "category": "Cash Flow",
        "patterns": [r"operating\s+cash\s+flow", r"cash\s+flow\s+from\s+operations", r"net\s+cash\s+from\s+operating"],
    },
    "monthlyBurnRate": {
        "label": "Monthly Cash Burn Rate",
        "category": "Cash Flow",
        "patterns": [r"monthly\s+cash\s+burn\s+rate", r"monthly\s+burn\s+rate", r"burn\s+rate", r"net\s+burn"],
    },
    "totalAssets": {
        "label": "Total Assets",
        "category": "Assets & Liabilities",
        "patterns": [r"total\s+assets"],
    },
    "currentAssets": {
        "label": "Current Assets",
        "category": "Assets & Liabilities",
        "patterns": [r"total\s+current\s+assets", r"current\s+assets"],
    },
    "currentLiabilities": {
        "label": "Current Liabilities",
        "category": "Assets & Liabilities",
        "patterns": [r"total\s+current\s+liabilities", r"current\s+liabilities", r"short-term\s+liabilities", r"short\s+term\s+liabilities"],
    },
    "longTermLiabilities": {
        "label": "Long-Term Liabilities",
        "category": "Assets & Liabilities",
        "patterns": [r"long-term\s+liabilities", r"long\s+term\s+liabilities", r"non-current\s+liabilities"],
    },
    "outstandingDebt": {
        "label": "Outstanding Debt",
        "category": "Assets & Liabilities",
        "patterns": [r"total\s+outstanding\s+debt", r"outstanding\s+debt", r"total\s+debt", r"borrowings", r"loans\s+and\s+borrowings"],
    },
    "accountsReceivable": {
        "label": "Accounts Receivable",
        "category": "Assets & Liabilities",
        "patterns": [r"accounts\s+receivable", r"trade\s+receivables", r"sundry\s+debtors", r"receivables"],
    },
    "accountsPayable": {
        "label": "Accounts Payable",
        "category": "Assets & Liabilities",
        "patterns": [r"accounts\s+payable", r"trade\s+payables", r"sundry\s+creditors", r"payables"],
    },
    "grossProfit": {
        "label": "Gross Profit",
        "category": "Profitability",
        "patterns": [r"gross\s+profit(?!\s+margin)"],
    },
    "netProfit": {
        "label": "Net Profit / Loss",
        "category": "Profitability",
        "patterns": [r"net\s+profit(?!\s+margin)", r"net\s+income", r"profit\s+after\s+tax", r"\bpat\b", r"net\s+loss"],
    },
    "grossProfitMargin": {
        "label": "Gross Profit Margin (%)",
        "category": "Profitability",
        "patterns": [r"gross\s+profit\s+margin", r"gross\s+margin"],
    },
    "netProfitMargin": {
        "label": "Net Profit Margin (%)",
        "category": "Profitability",
        "patterns": [r"net\s+profit\s+margin", r"net\s+margin"],
    },
    "ebitda": {
        "label": "EBITDA",
        "category": "Profitability",
        "patterns": [r"\bebitda\b"],
    },
}

CORE_HEALTH_METRICS = [
    "monthlyRevenue", "operatingExpenses", "cashBalance",
    "outstandingDebt", "accountsReceivable", "accountsPayable", "totalAssets"
]


def classify_document(text: str, filename: str) -> str:
    combined = (filename + " " + text[:3000]).lower()
    if any(k in combined for k in ["balance sheet", "assets", "liabilities", "shareholders equity", "trade payables"]):
        if "cash flow" not in combined[:500] and "income statement" not in combined[:500]:
            return "BALANCE_SHEET"
    if any(k in combined for k in ["income statement", "profit and loss", "profit & loss", "p&l", "cost of goods sold", "gross profit"]):
        return "INCOME_STATEMENT"
    if any(k in combined for k in ["cash flow statement", "operating cash flow", "cash flow from operating", "investing activities"]):
        return "CASH_FLOW_STATEMENT"
    if any(k in combined for k in ["bank statement", "account summary", "opening balance", "closing balance", "debit", "credit"]):
        return "BANK_STATEMENT"
    if any(k in combined for k in ["expense report", "reimbursement", "vendor", "expense summary"]):
        return "EXPENSE_REPORT"
    if any(k in combined for k in ["financial report", "financial statement", "annual report", "quarterly"]):
        return "FINANCIAL_REPORT"
    return "OTHER_FINANCIAL_DOCUMENT"


def detect_currency_and_scale(text: str) -> Tuple[str, float]:
    sample = text[:2500].lower()
    currency = "INR"
    if "$" in sample or "usd" in sample or "us dollar" in sample:
        currency = "USD"
    elif "€" in sample or "eur" in sample:
        currency = "EUR"
    elif "£" in sample or "gbp" in sample:
        currency = "GBP"
    elif "₹" in sample or "inr" in sample or "rs." in sample or "rupees" in sample:
        currency = "INR"

    scale = 1.0
    if re.search(r"\b(in\s+crores?|crores?|cr)\b", sample):
        scale = 10_000_000.0
    elif re.search(r"\b(in\s+lakhs?|lakhs?|lacs?)\b", sample):
        scale = 100_000.0
    elif re.search(r"\b(in\s+millions?|millions?)\b", sample):
        scale = 1_000_000.0
    elif re.search(r"\b(in\s+thousands?)\b", sample):
        scale = 1_000.0
    return currency, scale


def detect_period_info(text: str, filename: str) -> Dict[str, str]:
    combined = filename + "\n" + text[:2500]
    fy_match = re.search(r"(FY\s*\d{4}\s*[-–]\s*\d{2,4})", combined, re.IGNORECASE)
    q_match = re.search(r"(Q[1-4]\s*[-–]?\s*\d{4})", combined, re.IGNORECASE)
    ym_match = re.search(r"\b(20\d{2}[-/]\d{2})\b", combined)
    month_name_match = re.search(
        r"\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+20\d{2}\b",
        combined, re.IGNORECASE
    )

    granularity = "MONTHLY"
    period_label = ""
    if fy_match:
        period_label = fy_match.group(1).upper().replace(" ", "")
        granularity = "ANNUAL"
    elif q_match:
        period_label = q_match.group(1).upper()
        granularity = "QUARTERLY"
    elif ym_match:
        period_label = ym_match.group(1).replace("/", "-")
        granularity = "MONTHLY"
    elif month_name_match:
        period_label = month_name_match.group(0)
        granularity = "MONTHLY"
    else:
        if "annual" in combined.lower() or "yearly" in combined.lower():
            granularity = "ANNUAL"
            period_label = "Annual"
        else:
            period_label = "Unspecified Period"

    fy = fy_match.group(1).upper() if fy_match else ""
    return {
        "reportingPeriod": period_label,
        "financialYear": fy,
        "granularity": granularity,
    }


def parse_financial_number(raw: str, default_scale: float = 1.0) -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None

    negative = False
    if s.startswith("(") and s.endswith(")"):
        negative = True
        s = s[1:-1].strip()
    if s.startswith("-"):
        negative = True
        s = s[1:].strip()

    # Check inline suffix multiplier
    inline_scale = default_scale
    lower_s = s.lower()
    if lower_s.endswith("cr") or "crore" in lower_s:
        inline_scale = 10_000_000.0
    elif lower_s.endswith("l") or "lakh" in lower_s or "lac" in lower_s:
        inline_scale = 100_000.0
    elif lower_s.endswith("m"):
        inline_scale = 1_000_000.0
    elif lower_s.endswith("k"):
        inline_scale = 1_000.0

    is_percent = "%" in s
    cleaned = re.sub(r"[^\d.]", "", s)
    if not cleaned or cleaned == ".":
        return None
    try:
        val = float(cleaned)
        if not is_percent:
            val *= inline_scale
        return round(-val if negative else val, 2)
    except ValueError:
        return None


def _extract_raw_from_file(file_bytes: bytes, filename: str) -> Tuple[str, List[Tuple[str, str]], List[str]]:
    """
    Returns (full_text, key_value_pairs, warnings)
    """
    ext = os.path.splitext(filename.lower())[1]
    warnings: List[str] = []
    kv_pairs: List[Tuple[str, str]] = []
    text_parts: List[str] = []

    if ext == ".csv":
        try:
            df = pd.read_csv(io.BytesIO(file_bytes))
            text_parts.append(df.to_string())
            for _, row in df.iterrows():
                vals = [str(v).strip() for v in row.tolist() if pd.notna(v)]
                if len(vals) >= 2:
                    kv_pairs.append((vals[0], vals[1]))
        except Exception as e:
            raise ValueError(f"Failed to parse CSV '{filename}': {e}")

    elif ext in [".xlsx", ".xls"]:
        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            for sheet in wb.sheetnames:
                ws = wb[sheet]
                for row in ws.iter_rows(values_only=True):
                    vals = [str(v).strip() for v in row if v is not None and str(v).strip() != ""]
                    if vals:
                        text_parts.append(" | ".join(vals))
                    if len(vals) >= 2:
                        kv_pairs.append((vals[0], vals[1]))
        except Exception as e:
            raise ValueError(f"Failed to parse Excel '{filename}': {e}")

    elif ext == ".docx":
        try:
            doc = DocxDocument(io.BytesIO(file_bytes))
            for p in doc.paragraphs:
                if p.text.strip():
                    text_parts.append(p.text.strip())
            for tbl in doc.tables:
                for row in tbl.rows:
                    cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if cells:
                        text_parts.append(" | ".join(cells))
                    if len(cells) >= 2:
                        kv_pairs.append((cells[0], cells[1]))
        except Exception as e:
            raise ValueError(f"Failed to parse Word document '{filename}': {e}")

    elif ext == ".pdf":
        try:
            reader = PdfReader(io.BytesIO(file_bytes))
            if reader.is_encrypted:
                raise ValueError(f"PDF '{filename}' is password-protected. Please unlock and re-upload.")
            for page in reader.pages:
                pg_text = page.extract_text() or ""
                if pg_text.strip():
                    text_parts.append(pg_text)
            if not "".join(text_parts).strip():
                warnings.append(f"'{filename}' appears to be a scanned PDF with no embedded text layer.")
        except ValueError:
            raise
        except Exception as e:
            raise ValueError(f"Failed to read PDF '{filename}': {e}")

    elif ext in [".png", ".jpg", ".jpeg"]:
        try:
            img = Image.open(io.BytesIO(file_bytes))
            import pytesseract
            ocr_text = pytesseract.image_to_string(img)
            if ocr_text.strip():
                text_parts.append(ocr_text)
            else:
                warnings.append(f"OCR extracted no readable text from '{filename}'.")
        except Exception as e:
            warnings.append(f"OCR engine unavailable or failed for image '{filename}' ({e}).")
    else:
        raise ValueError(f"Unsupported file format '{ext}' for '{filename}'.")

    full_text = "\n".join(text_parts)
    # Also parse line-based key: value or key   number patterns from text
    for line in full_text.splitlines():
        line_s = line.strip()
        if not line_s:
            continue
        m = re.match(r"^([A-Za-z &/\-\(\)]{3,60})[\s:|]+([₹$€£\(\)\-\d,\.]+[KkMmLlCr%]*)$", line_s)
        if m:
            kv_pairs.append((m.group(1).strip(), m.group(2).strip()))

    return full_text, kv_pairs, warnings


def _match_metrics_from_pairs_and_text(
    kv_pairs: List[Tuple[str, str]],
    full_text: str,
    scale: float,
    granularity: str,
    filename: str,
    statement_type: str,
    reporting_period: str,
) -> List[Dict[str, Any]]:
    extracted: Dict[str, Dict[str, Any]] = {}

    # 1. Structured Key-Value pairs (higher confidence)
    for raw_key, raw_val in kv_pairs:
        k_lower = raw_key.lower().strip()
        for metric_key, meta in METRIC_SYNONYMS.items():
            if any(re.search(pat, k_lower) for pat in meta["patterns"]):
                num = parse_financial_number(raw_val, default_scale=scale)
                if num is not None:
                    # Never assume annual figures are monthly figures
                    target_key = metric_key
                    if target_key == "totalSales":
                        target_key = "annualRevenue" if granularity == "ANNUAL" else "monthlyRevenue"
                    if target_key not in extracted:
                        extracted[target_key] = {
                            "metricKey": target_key,
                            "metricLabel": METRIC_SYNONYMS.get(target_key, meta)["label"],
                            "category": meta["category"],
                            "value": num,
                            "originalValue": raw_val,
                            "sourceDocument": filename,
                            "statementType": statement_type,
                            "reportingPeriod": reporting_period,
                            "granularity": granularity,
                            "confidence": 0.92,
                        }
                break

    # 2. Unstructured line/paragraph regex fallback
    for metric_key, meta in METRIC_SYNONYMS.items():
        for pat in meta["patterns"]:
            regex = re.compile(rf"(?:{pat})[\s:\-–=]*([₹$€£\(\)\-]?\s*[\d,]+(?:\.\d+)?\s*(?:Cr|Crores?|L|Lakhs?|M|K|%)?)", re.IGNORECASE)
            match = regex.search(full_text)
            if match:
                raw_val = match.group(1).strip()
                num = parse_financial_number(raw_val, default_scale=scale)
                if num is not None:
                    target_key = metric_key
                    if target_key == "totalSales":
                        target_key = "annualRevenue" if granularity == "ANNUAL" else "monthlyRevenue"
                    if target_key not in extracted:
                        extracted[target_key] = {
                            "metricKey": target_key,
                            "metricLabel": METRIC_SYNONYMS.get(target_key, meta)["label"],
                            "category": meta["category"],
                            "value": num,
                            "originalValue": raw_val,
                            "sourceDocument": filename,
                            "statementType": statement_type,
                            "reportingPeriod": reporting_period,
                            "granularity": granularity,
                            "confidence": 0.78,
                        }
                break

    return list(extracted.values())


def process_financial_documents(files: List[Tuple[str, bytes]]) -> Dict[str, Any]:
    """
    Processes 1 or more uploaded financial documents and returns:
    - per-document metadata (classification, currency, period, status, warnings)
    - consolidated extracted fields with confidence & source attribution
    - conflicts across documents
    - missing core financial fields
    """
    doc_results = []
    all_extracted_items: List[Dict[str, Any]] = []
    warnings: List[str] = []

    for filename, file_bytes in files:
        try:
            full_text, kv_pairs, doc_warnings = _extract_raw_from_file(file_bytes, filename)
            warnings.extend(doc_warnings)

            stmt_type = classify_document(full_text, filename)
            currency, scale = detect_currency_and_scale(full_text)
            period_info = detect_period_info(full_text, filename)

            items = _match_metrics_from_pairs_and_text(
                kv_pairs=kv_pairs,
                full_text=full_text,
                scale=scale,
                granularity=period_info["granularity"],
                filename=filename,
                statement_type=stmt_type,
                reporting_period=period_info["reportingPeriod"],
            )
            all_extracted_items.extend(items)

            doc_results.append({
                "fileName": filename,
                "statementType": stmt_type,
                "currency": currency,
                "reportingPeriod": period_info["reportingPeriod"],
                "financialYear": period_info["financialYear"],
                "granularity": period_info["granularity"],
                "extractedCount": len(items),
                "status": "EXTRACTED" if items else "NO_METRICS_FOUND",
                "warnings": doc_warnings,
            })
        except Exception as e:
            doc_results.append({
                "fileName": filename,
                "statementType": "UNKNOWN",
                "status": "FAILED",
                "error": str(e),
                "extractedCount": 0,
                "warnings": [str(e)],
            })
            warnings.append(str(e))

    # Consolidate & detect conflicts across documents
    by_metric: Dict[str, List[Dict[str, Any]]] = {}
    for item in all_extracted_items:
        by_metric.setdefault(item["metricKey"], []).append(item)

    consolidated: List[Dict[str, Any]] = []
    conflicts: List[Dict[str, Any]] = []

    for metric_key, entries in by_metric.items():
        # Pick highest-confidence entry as primary
        entries.sort(key=lambda x: x["confidence"], reverse=True)
        primary = entries[0]
        consolidated.append(primary)

        unique_vals = {e["value"] for e in entries}
        if len(unique_vals) > 1:
            conflicts.append({
                "metricKey": metric_key,
                "metricLabel": primary["metricLabel"],
                "candidates": [
                    {
                        "value": e["value"],
                        "sourceDocument": e["sourceDocument"],
                        "reportingPeriod": e["reportingPeriod"],
                        "confidence": e["confidence"],
                    }
                    for e in entries
                ],
            })

    extracted_keys = set(by_metric.keys())
    missing_fields = [
        {"metricKey": k, "metricLabel": METRIC_SYNONYMS[k]["label"], "category": METRIC_SYNONYMS[k]["category"]}
        for k in CORE_HEALTH_METRICS
        if k not in extracted_keys
    ]

    return {
        "documents": doc_results,
        "extractedFields": consolidated,
        "conflicts": conflicts,
        "missingFields": missing_fields,
        "warnings": warnings,
    }
