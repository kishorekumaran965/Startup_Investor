import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { usersApi, startupsApi, financialHealthApi } from '../api';
import FinancialDocumentExtractorPanel from '../components/FinancialDocumentExtractorPanel';
import {
    ResponsiveContainer, AreaChart, Area, BarChart, Bar,
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Cell, ReferenceLine
} from 'recharts';

const formatINR = (val) => {
    if (val == null || isNaN(val)) return '₹0';
    const num = Number(val);
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
    return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const currentMonthISO = () => new Date().toISOString().slice(0, 7);

const emptyRecord = (startupId) => ({
    startupId: Number(startupId),
    recordMonth: currentMonthISO(),
    monthlyRevenue: '',
    annualRevenue: '',
    monthlyOperatingExpenses: '',
    cogs: '',
    otherOperatingExpenses: '',
    currentCashBalance: '',
    monthlyCashBurnRate: '',
    monthlyCashInflow: '',
    monthlyCashOutflow: '',
    totalOutstandingDebt: '',
    shortTermLiabilities: '',
    longTermLiabilities: '',
    accountsPayable: '',
    accountsReceivable: '',
    currentAssets: '',
    totalAssets: '',
    grossProfitMargin: '',
    netProfitMargin: '',
    ebitda: '',
    notes: '',
});

export default function FinancialIntelligencePage() {
    const { user } = useAuth();
    const [startups, setStartups] = useState([]);
    const [selectedStartupId, setSelectedStartupId] = useState('');
    const [history, setHistory] = useState([]);
    const [analysis, setAnalysis] = useState(null);
    const [loading, setLoading] = useState(true);
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');
    const [recordModal, setRecordModal] = useState({ open: false, item: null });

    const showToast = (msg) => {
        setToast(msg);
        setTimeout(() => setToast(''), 3500);
    };

    useEffect(() => {
        if (!user) return;
        const load = async () => {
            try {
                const list = user.role === 'ADMIN'
                    ? await startupsApi.getAll().catch(() => [])
                    : await usersApi.getStartups(user.id).catch(() => []);
                const arr = Array.isArray(list) ? list : [];
                setStartups(arr);
                if (arr.length > 0) setSelectedStartupId(String(arr[0].id));
                else setLoading(false);
            } catch (e) {
                setError(e.message);
                setLoading(false);
            }
        };
        load();
    }, [user]);

    const loadData = async (sId = selectedStartupId) => {
        if (!sId) return;
        setLoading(true);
        setError('');
        try {
            const [hist, latest] = await Promise.all([
                financialHealthApi.getHistory(sId).catch(() => []),
                financialHealthApi.getLatestAnalysis(sId).catch(() => null),
            ]);
            setHistory(Array.isArray(hist) ? hist : []);
            setAnalysis(latest || null);
        } catch (e) {
            setError(e.message || 'Failed to load financial intelligence.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (selectedStartupId) loadData(selectedStartupId);
    }, [selectedStartupId]);

    const handleAnalyze = async () => {
        setAnalyzing(true);
        setError('');
        try {
            const res = await financialHealthApi.analyze(selectedStartupId);
            setAnalysis(res);
            showToast('Financial Health & Bankruptcy Risk analysis completed.');
        } catch (e) {
            setError(e.message || 'Analysis failed.');
        } finally {
            setAnalyzing(false);
        }
    };

    // Revenue Growth % from latest 2 historical months
    const revenueGrowthPct = useMemo(() => {
        if (history.length < 2) return null;
        const prev = history[history.length - 2]?.monthlyRevenue || 0;
        const curr = history[history.length - 1]?.monthlyRevenue || 0;
        if (prev <= 0) return null;
        return (((curr - prev) / prev) * 100).toFixed(1);
    }, [history]);

    // Combine Historical + Predicted Revenue for Recharts
    const forecastChartData = useMemo(() => {
        const rows = history.map((h) => ({
            month: h.recordMonth,
            actualRevenue: h.monthlyRevenue,
            predictedRevenue: null,
        }));
        if (analysis?.revenueForecasts?.length > 0) {
            if (rows.length > 0) {
                rows[rows.length - 1].predictedRevenue = rows[rows.length - 1].actualRevenue;
            }
            analysis.revenueForecasts.forEach((f) => {
                rows.push({
                    month: `${f.forecastMonth}*`,
                    actualRevenue: null,
                    predictedRevenue: f.predictedRevenue,
                });
            });
        }
        return rows;
    }, [history, analysis]);

    const healthColor = (cls) => {
        if (cls === 'Healthy') return '#00f5d4';
        if (cls === 'Stable') return '#4cc9f0';
        if (cls === 'Financially Vulnerable') return '#fca311';
        return '#f72585';
    };

    const riskColor = (lvl) => {
        if (lvl === 'Low') return '#00f5d4';
        if (lvl === 'Medium') return '#fca311';
        return '#f72585';
    };

    if (!loading && startups.length === 0) {
        return (
            <div className="page-container">
                <div className="empty-state">
                    <div className="empty-state-icon">🧠</div>
                    <h3>No Startups Registered</h3>
                    <p>Register a startup first to run Financial Health & Bankruptcy Risk Prediction.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container">
            {toast && (
                <div style={{
                    position: 'fixed', bottom: 24, right: 24, zIndex: 1200,
                    background: 'rgba(0, 245, 212, 0.15)', border: '1px solid var(--green)',
                    color: '#fff', padding: '12px 20px', borderRadius: 10, fontWeight: 600,
                    backdropFilter: 'blur(10px)'
                }}>
                    ✓ {toast}
                </div>
            )}

            {/* Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                flexWrap: 'wrap', gap: 16, marginBottom: 24,
                padding: '24px 28px', borderRadius: 'var(--r-lg)',
                background: 'var(--navy-2)', border: '1px solid var(--border)'
            }}>
                <div>
                    <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 4px' }}>
                        🧠 Financial Intelligence & Risk Prediction
                    </h1>
                    <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>
                        XGBoost Distress Risk · Random Forest Health Score · Linear Regression Forecast · Isolation Forest Anomalies · SHAP XAI
                    </p>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {startups.length > 0 && (
                        <select
                            className="form-select"
                            style={{ minWidth: 190 }}
                            value={selectedStartupId}
                            onChange={(e) => setSelectedStartupId(e.target.value)}
                        >
                            {startups.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                        </select>
                    )}

                    <button
                        className="btn btn-secondary"
                        onClick={() => setRecordModal({ open: true, item: null })}
                    >
                        + Add Monthly Record
                    </button>

                    <button
                        className="btn btn-primary"
                        onClick={handleAnalyze}
                        disabled={analyzing || history.length === 0}
                    >
                        {analyzing ? '⏳ Analyzing…' : '⚡ Analyze Financial Health'}
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: 20 }}>⚠ {error}</div>}

            {loading ? (
                <div className="loading-screen"><div className="spinner" /><p>Loading financial intelligence...</p></div>
            ) : (
                <>
                    {/* AI Financial Document Upload & Verification */}
                    <FinancialDocumentExtractorPanel
                        startupId={selectedStartupId}
                        onApproved={() => {
                            showToast('Approved extracted financial data saved! Click Analyze Financial Health to run ML predictions.');
                            loadData();
                        }}
                    />

                    {/* 1. Top KPI Overview */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: 16,
                        marginBottom: 24
                    }}>
                        <KpiCard
                            label="Financial Health (Random Forest)"
                            value={analysis ? `${analysis.healthScore}/100` : '—'}
                            accent={analysis ? healthColor(analysis.healthClassification) : 'var(--teal)'}
                            sub={analysis ? analysis.healthClassification : 'Run analysis to score'}
                        />
                        <KpiCard
                            label="Distress Probability (XGBoost)"
                            value={analysis ? `${analysis.distressProbability}%` : '—'}
                            accent={analysis ? riskColor(analysis.distressRiskLevel) : 'var(--violet)'}
                            sub={analysis ? `${analysis.distressRiskLevel} Risk` : 'Not yet evaluated'}
                        />
                        <KpiCard
                            label="Cash Runway (Rule-Based)"
                            value={analysis ? (analysis.cashRunwayMonths != null ? `${analysis.cashRunwayMonths} Months` : '∞ Sustainable') : '—'}
                            accent="var(--teal)"
                            sub={analysis ? `Depletion: ${analysis.estimatedDepletionDate}` : 'Requires monthly record'}
                        />
                        <KpiCard
                            label="MoM Revenue Growth"
                            value={revenueGrowthPct != null ? `${Number(revenueGrowthPct) >= 0 ? '+' : ''}${revenueGrowthPct}%` : '—'}
                            accent={revenueGrowthPct != null && Number(revenueGrowthPct) >= 0 ? '#00f5d4' : '#fca311'}
                            sub={`${history.length} monthly record(s) logged`}
                        />
                    </div>

                    {!analysis ? (
                        <div className="card" style={{ textAlign: 'center', padding: 48, marginBottom: 24 }}>
                            <div style={{ fontSize: 40, marginBottom: 12 }}>📊</div>
                            <h3 style={{ margin: '0 0 8px' }}>
                                {history.length === 0 ? 'No Monthly Financial Records Yet' : 'Ready to Analyze Financial Health'}
                            </h3>
                            <p style={{ color: 'var(--text-3)', maxWidth: 520, margin: '0 auto 20px', fontSize: 13 }}>
                                {history.length === 0
                                    ? 'Add your startup’s monthly revenue, operating expenses, cash balance, debt, and assets to generate ML predictions.'
                                    : 'Click "Analyze Financial Health" to run XGBoost distress prediction, Random Forest health scoring, Linear Regression revenue forecasting, Isolation Forest anomaly detection, and SHAP explainability.'}
                            </p>
                            {history.length === 0 ? (
                                <button className="btn btn-primary" onClick={() => setRecordModal({ open: true, item: null })}>
                                    + Add First Monthly Record
                                </button>
                            ) : (
                                <button className="btn btn-primary" onClick={handleAnalyze} disabled={analyzing}>
                                    {analyzing ? '⏳ Analyzing…' : '⚡ Analyze Financial Health'}
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* Decision Support Disclaimer */}
                            {analysis.decisionSupportDisclaimer && (
                                <div style={{
                                    padding: '12px 16px', borderRadius: 10, marginBottom: 22,
                                    background: 'rgba(76, 201, 240, 0.06)', border: '1px solid rgba(76, 201, 240, 0.25)',
                                    fontSize: 12, color: 'var(--text-2)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8
                                }}>
                                    <span>ℹ️ {analysis.decisionSupportDisclaimer}</span>
                                    <span style={{ color: 'var(--teal)', fontWeight: 600 }}>Model: {analysis.modelVersion}</span>
                                </div>
                            )}

                            {/* 2 & 3 & 4: Health Score Gauge + Distress Risk + Cash Runway */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20, marginBottom: 24 }}>
                                {/* Financial Health Score */}
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>💚 Financial Health Score</h3>
                                        <span className="badge badge-cyan" style={{ color: healthColor(analysis.healthClassification) }}>
                                            {analysis.healthClassification}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 36, fontWeight: 900, color: healthColor(analysis.healthClassification), marginBottom: 10 }}>
                                        {analysis.healthScore} <span style={{ fontSize: 16, color: 'var(--text-3)', fontWeight: 500 }}>/ 100</span>
                                    </div>
                                    <div style={{ width: '100%', height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: 10 }}>
                                        <div style={{
                                            width: `${Math.min(100, Math.max(0, analysis.healthScore))}%`,
                                            height: '100%',
                                            background: healthColor(analysis.healthClassification),
                                            transition: 'width 0.4s ease'
                                        }} />
                                    </div>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
                                        Classified by trained Random Forest model across liquidity, leverage, burn, and margin ratios.
                                    </p>
                                </div>

                                {/* Bankruptcy / Distress Risk */}
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>⚠️ Financial Distress Risk</h3>
                                        <span className="badge" style={{
                                            background: 'rgba(255,255,255,0.06)',
                                            color: riskColor(analysis.distressRiskLevel),
                                            border: `1px solid ${riskColor(analysis.distressRiskLevel)}`
                                        }}>
                                            {analysis.distressRiskLevel} Risk
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 36, fontWeight: 900, color: riskColor(analysis.distressRiskLevel), marginBottom: 10 }}>
                                        {analysis.distressProbability}%
                                    </div>
                                    <p style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5, margin: 0 }}>
                                        {analysis.shapSummaryText}
                                    </p>
                                </div>

                                {/* Cash Runway */}
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>⏳ Cash Runway</h3>
                                        <span className="badge badge-purple">Rule-Based</span>
                                    </div>
                                    <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--teal)', marginBottom: 12 }}>
                                        {analysis.cashRunwayMonths != null ? `${analysis.cashRunwayMonths} Months` : '∞ Zero Net Burn'}
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                                        <div style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.02)' }}>
                                            <div style={{ color: 'var(--text-3)', fontSize: 10 }}>CASH BALANCE</div>
                                            <div style={{ fontWeight: 700 }}>{formatINR(analysis.currentCashBalance)}</div>
                                        </div>
                                        <div style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.02)' }}>
                                            <div style={{ color: 'var(--text-3)', fontSize: 10 }}>MONTHLY BURN</div>
                                            <div style={{ fontWeight: 700, color: 'var(--amber)' }}>{formatINR(analysis.monthlyNetBurnRate)}</div>
                                        </div>
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 10 }}>
                                        Est. Depletion: <strong style={{ color: 'var(--text-1)' }}>{analysis.estimatedDepletionDate}</strong>
                                    </div>
                                </div>
                            </div>

                            {/* 5. Revenue Forecasting (3, 6, 12 months + Recharts Chart) */}
                            <div className="card" style={{ marginBottom: 24 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                                    <div>
                                        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 2px' }}>📈 Revenue Forecasting (Linear Regression)</h3>
                                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Historical monthly revenue vs. 12-month projected trajectory (* = Forecast)</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                        <ForecastPill label="3-Month" value={formatINR(analysis.forecast3Month)} />
                                        <ForecastPill label="6-Month" value={formatINR(analysis.forecast6Month)} />
                                        <ForecastPill label="12-Month" value={formatINR(analysis.forecast12Month)} />
                                    </div>
                                </div>
                                <div style={{ width: '100%', height: 290 }}>
                                    <ResponsiveContainer>
                                        <AreaChart data={forecastChartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                                            <defs>
                                                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#00f5d4" stopOpacity={0.35} />
                                                    <stop offset="95%" stopColor="#00f5d4" stopOpacity={0} />
                                                </linearGradient>
                                                <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#4cc9f0" stopOpacity={0.25} />
                                                    <stop offset="95%" stopColor="#4cc9f0" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                            <XAxis dataKey="month" stroke="#8c94a8" fontSize={11} />
                                            <YAxis stroke="#8c94a8" fontSize={11} tickFormatter={(v) => formatINR(v)} />
                                            <Tooltip
                                                contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }}
                                                formatter={(val) => formatINR(val)}
                                            />
                                            <Legend />
                                            <Area type="monotone" dataKey="actualRevenue" name="Actual Revenue" stroke="#00f5d4" strokeWidth={2.5} fill="url(#revGrad)" connectNulls />
                                            <Area type="monotone" dataKey="predictedRevenue" name="Forecast Revenue*" stroke="#4cc9f0" strokeWidth={2.5} strokeDasharray="6 4" fill="url(#predGrad)" connectNulls />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            {/* 7 & 6: Explainable AI (SHAP) + Anomaly Detection */}
                            <div className="grid-2" style={{ gap: 20, marginBottom: 24 }}>
                                {/* SHAP XAI */}
                                <div className="card">
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 6px' }}>🔍 Explainable AI (SHAP Feature Impact)</h3>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 14 }}>
                                        Positive values (pink) push toward higher distress risk; negative values (teal) reduce risk.
                                    </p>
                                    {analysis.shapFactors && analysis.shapFactors.length > 0 ? (
                                        <div style={{ width: '100%', height: 270 }}>
                                            <ResponsiveContainer>
                                                <BarChart data={analysis.shapFactors} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                                                    <XAxis type="number" stroke="#8c94a8" fontSize={11} />
                                                    <YAxis type="category" dataKey="label" stroke="#cbd5e1" fontSize={11} width={150} />
                                                    <Tooltip
                                                        contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }}
                                                    />
                                                    <ReferenceLine x={0} stroke="rgba(255,255,255,0.3)" />
                                                    <Bar dataKey="shap_value" name="SHAP Impact" radius={[4, 4, 4, 4]}>
                                                        {analysis.shapFactors.map((entry, idx) => (
                                                            <Cell key={idx} fill={entry.shap_value > 0 ? '#f72585' : '#00f5d4'} />
                                                        ))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    ) : (
                                        <p style={{ color: 'var(--text-3)', fontSize: 13 }}>SHAP factors available when Python ML service is active.</p>
                                    )}
                                </div>

                                {/* Anomaly Detection (Isolation Forest) */}
                                <div className="card">
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 6px' }}>🛡️ Financial Anomaly Detection (Isolation Forest)</h3>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 14 }}>
                                        Monitors unusual shifts in revenue, operating expenses, cash burn, debt, AR, and AP.
                                    </p>
                                    {!analysis.anomalies || analysis.anomalies.length === 0 ? (
                                        <div style={{
                                            padding: 24, borderRadius: 10, background: 'rgba(0, 245, 212, 0.06)',
                                            border: '1px solid rgba(0, 245, 212, 0.2)', color: 'var(--green)', fontSize: 13
                                        }}>
                                            ✓ No abnormal financial spikes or structural anomalies detected in the latest record.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                            {analysis.anomalies.map((a, idx) => (
                                                <div key={idx} style={{
                                                    padding: 12, borderRadius: 10,
                                                    background: 'rgba(255,255,255,0.025)',
                                                    borderLeft: `3px solid ${a.severity === 'HIGH' ? '#f72585' : '#fca311'}`
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                                        <strong style={{ fontSize: 13 }}>{a.metricName}</strong>
                                                        <span className={`badge ${a.severity === 'HIGH' ? 'badge-danger' : 'badge-amber'}`} style={{ fontSize: 10 }}>
                                                            {a.severity}
                                                        </span>
                                                    </div>
                                                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-2)' }}>{a.explanation}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 8. Financial Recommendations Engine */}
                            <div className="card" style={{ marginBottom: 24 }}>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px' }}>✅ Actionable Financial Recommendations</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                                    {(analysis.recommendations || []).map((r, idx) => (
                                        <div key={idx} style={{
                                            padding: 16, borderRadius: 10,
                                            background: 'rgba(255,255,255,0.02)',
                                            border: '1px solid var(--border)'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                                <span style={{ fontSize: 11, color: 'var(--teal)', fontWeight: 700 }}>{r.category}</span>
                                                <span className={`badge ${r.priority === 'HIGH' ? 'badge-danger' : r.priority === 'MEDIUM' ? 'badge-amber' : 'badge-green'}`} style={{ fontSize: 10 }}>
                                                    {r.priority}
                                                </span>
                                            </div>
                                            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{r.title}</div>
                                            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5 }}>{r.description}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Model Evaluation Metrics (Research Transparency) */}
                            {analysis.modelEvaluation && (
                                <div className="card" style={{ marginBottom: 24 }}>
                                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>🧪 Model Evaluation & Versioning ({analysis.modelVersion})</h3>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 12 }}>
                                        Dataset: <strong>{analysis.modelEvaluation.dataset_source}</strong> — Synthetic holdout evaluation metrics (not audited real-world accuracy).
                                    </p>
                                    <div className="grid-2" style={{ gap: 14, fontSize: 12 }}>
                                        {analysis.modelEvaluation.xgboost_distress && (
                                            <div style={{ padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)' }}>
                                                <div style={{ fontWeight: 700, color: 'var(--violet)', marginBottom: 6 }}>XGBoost Distress Classifier (Test Set)</div>
                                                <div>Accuracy: {analysis.modelEvaluation.xgboost_distress.accuracy} · Precision: {analysis.modelEvaluation.xgboost_distress.precision} · Recall: {analysis.modelEvaluation.xgboost_distress.recall} · F1: {analysis.modelEvaluation.xgboost_distress.f1_score} · ROC-AUC: {analysis.modelEvaluation.xgboost_distress.roc_auc}</div>
                                            </div>
                                        )}
                                        {analysis.modelEvaluation.random_forest_health && (
                                            <div style={{ padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)' }}>
                                                <div style={{ fontWeight: 700, color: 'var(--teal)', marginBottom: 6 }}>Random Forest Health Classifier (Test Set)</div>
                                                <div>Accuracy: {analysis.modelEvaluation.random_forest_health.accuracy} · Macro F1: {analysis.modelEvaluation.random_forest_health.f1_macro} · ROC-AUC (OVR): {analysis.modelEvaluation.random_forest_health.roc_auc_ovr}</div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {/* 9. Historical Financial Performance */}
                    {history.length > 0 && (
                        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                            <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>🗓️ Historical Monthly Financial Performance</h3>
                                <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{history.length} months</span>
                            </div>
                            <div style={{ padding: '18px 22px', height: 240 }}>
                                <ResponsiveContainer>
                                    <LineChart data={history}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                        <XAxis dataKey="recordMonth" stroke="#8c94a8" fontSize={11} />
                                        <YAxis stroke="#8c94a8" fontSize={11} tickFormatter={(v) => formatINR(v)} />
                                        <Tooltip contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }} formatter={(v) => formatINR(v)} />
                                        <Legend />
                                        <Line type="monotone" dataKey="monthlyRevenue" name="Monthly Revenue" stroke="#00f5d4" strokeWidth={2} />
                                        <Line type="monotone" dataKey="monthlyOperatingExpenses" name="Operating Expenses" stroke="#f72585" strokeWidth={2} />
                                        <Line type="monotone" dataKey="currentCashBalance" name="Cash Balance" stroke="#4cc9f0" strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                    <thead>
                                        <tr style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                            <th style={{ padding: '10px 16px' }}>Month</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Revenue</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>OpEx</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Cash Balance</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Burn Rate</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Debt</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Gross Margin</th>
                                            <th style={{ padding: '10px 16px', textAlign: 'right' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {history.map((r) => (
                                            <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                <td style={{ padding: '10px 16px', fontWeight: 700 }}>{r.recordMonth}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--green)' }}>{formatINR(r.monthlyRevenue)}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--violet)' }}>{formatINR(r.monthlyOperatingExpenses)}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--teal)' }}>{formatINR(r.currentCashBalance)}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--amber)' }}>{formatINR(r.monthlyCashBurnRate)}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right' }}>{formatINR(r.totalOutstandingDebt)}</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.grossProfitMargin}%</td>
                                                <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                                                    <button className="btn btn-ghost" style={{ padding: '3px 10px', fontSize: 11 }} onClick={() => setRecordModal({ open: true, item: r })}>
                                                        Edit
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Monthly Financial Record Modal */}
            {recordModal.open && (
                <FinancialRecordModal
                    startupId={selectedStartupId}
                    item={recordModal.item}
                    onClose={() => setRecordModal({ open: false, item: null })}
                    onSaved={() => {
                        setRecordModal({ open: false, item: null });
                        showToast('Monthly financial record saved.');
                        loadData();
                    }}
                />
            )}
        </div>
    );
}

function KpiCard({ label, value, accent, sub }) {
    return (
        <div className="card" style={{ padding: '18px 20px', borderLeft: `3px solid ${accent}` }}>
            <div style={{ fontSize: 11, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 6 }}>{label}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: accent, marginBottom: 4 }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{sub}</div>
        </div>
    );
}

function ForecastPill({ label, value }) {
    return (
        <div style={{ padding: '6px 12px', borderRadius: 8, background: 'rgba(76, 201, 240, 0.08)', border: '1px solid rgba(76, 201, 240, 0.25)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-3)' }}>{label}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--teal)' }}>{value}</div>
        </div>
    );
}

function FinancialRecordModal({ startupId, item, onClose, onSaved }) {
    const [form, setForm] = useState(() => item ? { ...emptyRecord(startupId), ...item } : emptyRecord(startupId));
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');

    const ch = (e) => setForm({ ...form, [e.target.name]: e.target.value });

    const numOrZero = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErr('');
        try {
            const payload = {
                ...form,
                startupId: Number(startupId),
                monthlyRevenue: numOrZero(form.monthlyRevenue),
                annualRevenue: numOrZero(form.annualRevenue),
                monthlyOperatingExpenses: numOrZero(form.monthlyOperatingExpenses),
                cogs: numOrZero(form.cogs),
                otherOperatingExpenses: numOrZero(form.otherOperatingExpenses),
                currentCashBalance: numOrZero(form.currentCashBalance),
                monthlyCashBurnRate: numOrZero(form.monthlyCashBurnRate),
                monthlyCashInflow: numOrZero(form.monthlyCashInflow),
                monthlyCashOutflow: numOrZero(form.monthlyCashOutflow),
                totalOutstandingDebt: numOrZero(form.totalOutstandingDebt),
                shortTermLiabilities: numOrZero(form.shortTermLiabilities),
                longTermLiabilities: numOrZero(form.longTermLiabilities),
                accountsPayable: numOrZero(form.accountsPayable),
                accountsReceivable: numOrZero(form.accountsReceivable),
                currentAssets: numOrZero(form.currentAssets),
                totalAssets: numOrZero(form.totalAssets),
                grossProfitMargin: numOrZero(form.grossProfitMargin),
                netProfitMargin: numOrZero(form.netProfitMargin),
                ebitda: form.ebitda === '' || form.ebitda === null ? null : Number(form.ebitda),
            };
            if (item?.id) await financialHealthApi.updateRecord(item.id, payload);
            else await financialHealthApi.addRecord(payload);
            onSaved();
        } catch (error) {
            setErr(error.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal-box" style={{ maxWidth: 760, maxHeight: '90vh', overflowY: 'auto' }}>
                <div className="modal-header">
                    <h2 className="modal-title">{item?.id ? `✏️ Edit Record (${item.recordMonth})` : '📝 Add Monthly Financial Record'}</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>
                {err && <div className="alert alert-error">⚠ {err}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="form-group" style={{ maxWidth: 220 }}>
                        <label className="form-label">Record Month (YYYY-MM) *</label>
                        <input name="recordMonth" type="month" className="form-input" value={form.recordMonth} onChange={ch} required />
                    </div>

                    <GroupHeading title="1. Revenue & Expenses (₹ INR)" />
                    <div className="grid-2">
                        <Field label="Monthly Revenue (₹)" hint="Total gross revenue earned this month" name="monthlyRevenue" value={form.monthlyRevenue} onChange={ch} required />
                        <Field label="Annual Revenue (₹)" hint="Trailing 12-month or annualized revenue" name="annualRevenue" value={form.annualRevenue} onChange={ch} />
                        <Field label="Monthly Operating Expenses (₹)" hint="Total monthly operating costs" name="monthlyOperatingExpenses" value={form.monthlyOperatingExpenses} onChange={ch} required />
                        <Field label="Cost of Goods Sold - COGS (₹)" hint="Direct costs to deliver product/service" name="cogs" value={form.cogs} onChange={ch} />
                        <Field label="Other Operating Expenses (₹)" hint="SG&A, R&D, marketing, admin" name="otherOperatingExpenses" value={form.otherOperatingExpenses} onChange={ch} />
                    </div>

                    <GroupHeading title="2. Cash Flow (₹ INR)" />
                    <div className="grid-2">
                        <Field label="Current Cash Balance (₹)" hint="Liquid cash & bank equivalents" name="currentCashBalance" value={form.currentCashBalance} onChange={ch} required />
                        <Field label="Monthly Cash Burn Rate (₹)" hint="Net cash spent per month (0 if cash positive)" name="monthlyCashBurnRate" value={form.monthlyCashBurnRate} onChange={ch} />
                        <Field label="Monthly Cash Inflow (₹)" hint="Total cash received this month" name="monthlyCashInflow" value={form.monthlyCashInflow} onChange={ch} />
                        <Field label="Monthly Cash Outflow (₹)" hint="Total cash paid out this month" name="monthlyCashOutflow" value={form.monthlyCashOutflow} onChange={ch} />
                    </div>

                    <GroupHeading title="3. Debt & Liabilities (₹ INR)" />
                    <div className="grid-2">
                        <Field label="Total Outstanding Debt (₹)" hint="Loans, credit lines & convertible debt" name="totalOutstandingDebt" value={form.totalOutstandingDebt} onChange={ch} />
                        <Field label="Short-Term Liabilities (₹)" hint="Obligations due within 12 months" name="shortTermLiabilities" value={form.shortTermLiabilities} onChange={ch} />
                        <Field label="Long-Term Liabilities (₹)" hint="Obligations due after 12 months" name="longTermLiabilities" value={form.longTermLiabilities} onChange={ch} />
                        <Field label="Accounts Payable (₹)" hint="Unpaid vendor bills" name="accountsPayable" value={form.accountsPayable} onChange={ch} />
                    </div>

                    <GroupHeading title="4. Assets & Receivables (₹ INR)" />
                    <div className="grid-2">
                        <Field label="Accounts Receivable (₹)" hint="Uncollected customer invoices" name="accountsReceivable" value={form.accountsReceivable} onChange={ch} />
                        <Field label="Current Assets (₹)" hint="Cash + AR + inventory" name="currentAssets" value={form.currentAssets} onChange={ch} />
                        <Field label="Total Assets (₹)" hint="Current + fixed/intangible assets" name="totalAssets" value={form.totalAssets} onChange={ch} />
                    </div>

                    <GroupHeading title="5. Profitability (% & EBITDA)" />
                    <div className="grid-2">
                        <Field label="Gross Profit Margin (%)" hint="(Revenue - COGS) / Revenue × 100" name="grossProfitMargin" value={form.grossProfitMargin} onChange={ch} />
                        <Field label="Net Profit Margin (%)" hint="Net Income / Revenue × 100" name="netProfitMargin" value={form.netProfitMargin} onChange={ch} />
                        <Field label="EBITDA (₹, optional)" hint="Earnings before interest, taxes, depreciation & amortization" name="ebitda" value={form.ebitda} onChange={ch} />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Monthly Record'}</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function GroupHeading({ title }) {
    return (
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--teal)', margin: '18px 0 10px', borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            {title}
        </div>
    );
}

function Field({ label, hint, name, value, onChange, required }) {
    return (
        <div className="form-group">
            <label className="form-label">{label}{required ? ' *' : ''}</label>
            <input name={name} type="number" step="0.01" className="form-input" value={value ?? ''} onChange={onChange} required={required} />
            {hint && <div style={{ fontSize: 10, color: 'var(--text-3)', marginTop: 3 }}>{hint}</div>}
        </div>
    );
}
