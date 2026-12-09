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

const mapRiskLabel = (lvl) => {
    if (!lvl) return 'Not Evaluated';
    if (lvl === 'Medium') return 'Moderate Risk';
    if (lvl === 'Low') return 'Low Risk';
    if (lvl === 'High') return 'High Risk';
    return lvl;
};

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

    // Progressive disclosure states
    const [showUploadPanel, setShowUploadPanel] = useState(false);
    const [showAllRecs, setShowAllRecs] = useState(false);
    const [openSections, setOpenSections] = useState({
        revenue: false,
        expenses: false,
        cashflow: false,
        runway: false,
        risk: false,
        history: false,
    });
    const [recordModal, setRecordModal] = useState({ open: false, item: null });

    const toggleSection = (key) => {
        setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
    };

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
            showToast('Financial Health analysis updated.');
        } catch (e) {
            setError(e.message || 'Analysis failed.');
        } finally {
            setAnalyzing(false);
        }
    };

    const latestRecord = history.length > 0 ? history[history.length - 1] : null;

    // Revenue Growth % from latest 2 historical months
    const revenueGrowthPct = useMemo(() => {
        if (history.length < 2) return null;
        const prev = history[history.length - 2]?.monthlyRevenue || 0;
        const curr = history[history.length - 1]?.monthlyRevenue || 0;
        if (prev <= 0) return null;
        return Number((((curr - prev) / prev) * 100).toFixed(1));
    }, [history]);

    // Historical + Forecast Revenue for Recharts (Section A)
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

    // Cash Flow series (Section C)
    const cashFlowSeries = useMemo(() => {
        return history.map((h) => ({
            month: h.recordMonth,
            inflow: h.monthlyCashInflow || h.monthlyRevenue || 0,
            outflow: h.monthlyCashOutflow || h.monthlyOperatingExpenses || 0,
            netFlow: (h.monthlyCashInflow || h.monthlyRevenue || 0) - (h.monthlyCashOutflow || h.monthlyOperatingExpenses || 0),
        }));
    }, [history]);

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

    const top3RiskFactors = useMemo(() => {
        if (!analysis?.shapFactors) return [];
        const riskOnes = analysis.shapFactors.filter((f) => f.impact === 'INCREASES_RISK');
        const list = riskOnes.length > 0 ? riskOnes : analysis.shapFactors;
        return list.slice(0, 3);
    }, [analysis]);

    const visibleRecommendations = useMemo(() => {
        const all = analysis?.recommendations || [];
        return showAllRecs ? all : all.slice(0, 3);
    }, [analysis, showAllRecs]);

    if (!loading && startups.length === 0) {
        return (
            <div className="page-container">
                <div className="empty-state">
                    <div className="empty-state-icon">🧠</div>
                    <h3>No Startups Registered</h3>
                    <p>Register a startup first to view Financial Health and Risk AI insights.</p>
                </div>
            </div>
        );
    }

    const availableCash = analysis?.currentCashBalance ?? latestRecord?.currentCashBalance ?? 0;
    const burnRate = analysis?.monthlyNetBurnRate ?? latestRecord?.monthlyCashBurnRate ?? 0;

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

            {/* Clean SaaS Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                flexWrap: 'wrap', gap: 16, marginBottom: 24,
                padding: '22px 26px', borderRadius: 'var(--r-lg)',
                background: 'var(--navy-2)', border: '1px solid var(--border)'
            }}>
                <div>
                    <h1 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px' }}>
                        🧠 Financial Health & Risk AI
                    </h1>
                    <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>
                        Clear answers on financial health, key risks, and next best actions.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {startups.length > 0 && (
                        <select
                            className="form-select"
                            style={{ minWidth: 185 }}
                            value={selectedStartupId}
                            onChange={(e) => setSelectedStartupId(e.target.value)}
                        >
                            {startups.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                        </select>
                    )}

                    <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ border: '1px solid var(--border)' }}
                        onClick={() => setShowUploadPanel(!showUploadPanel)}
                    >
                        {showUploadPanel ? '▲ Hide Document Upload' : '📄 Upload Financial Docs'}
                    </button>

                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setRecordModal({ open: true, item: null })}
                    >
                        + Add Monthly Data
                    </button>

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleAnalyze}
                        disabled={analyzing || history.length === 0}
                    >
                        {analyzing ? '⏳ Analyzing…' : '⚡ Analyze Financial Health'}
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: 20 }}>⚠ {error}</div>}

            {/* Progressive Disclosure: Document Upload Panel (collapsed by default) */}
            {showUploadPanel && (
                <FinancialDocumentExtractorPanel
                    startupId={selectedStartupId}
                    onApproved={() => {
                        showToast('Financial data saved! Click Analyze Financial Health to update predictions.');
                        setShowUploadPanel(false);
                        loadData();
                    }}
                />
            )}

            {loading ? (
                <div className="loading-screen"><div className="spinner" /><p>Loading financial health overview...</p></div>
            ) : (
                <>
                    {/* 1. Main Financial Overview (6 Simple KPI Cards with Tooltips) */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                        gap: 14,
                        marginBottom: 24
                    }}>
                        <OverviewCard
                            label="Financial Health"
                            value={analysis ? `${analysis.healthScore}/100` : '—'}
                            accent={analysis ? healthColor(analysis.healthClassification) : 'var(--teal)'}
                            explanation={analysis ? analysis.healthClassification : 'Click Analyze to score'}
                            tooltip="Composite 0–100 score from Random Forest based on cash reserves, revenue, expenses, and debt."
                        />
                        <OverviewCard
                            label="Financial Risk"
                            value={analysis ? mapRiskLabel(analysis.distressRiskLevel) : '—'}
                            accent={analysis ? riskColor(analysis.distressRiskLevel) : 'var(--violet)'}
                            explanation={analysis ? 'Overall distress risk level' : 'Not yet evaluated'}
                            tooltip="Risk classification from XGBoost evaluating liquidity pressure, burn rate, and debt load."
                        />
                        <OverviewCard
                            label="Available Cash"
                            value={formatINR(availableCash)}
                            accent="var(--teal)"
                            explanation="Liquid cash on hand"
                            tooltip="Current cash and bank balance available to fund operations."
                        />
                        <OverviewCard
                            label="Monthly Burn Rate"
                            value={burnRate > 0 ? formatINR(burnRate) : '₹0 (Positive)'}
                            accent={burnRate > 0 ? 'var(--amber)' : '#00f5d4'}
                            explanation={burnRate > 0 ? 'Net cash spent per month' : 'Revenue covers expenses'}
                            tooltip="Monthly Cash Burn = Monthly Outflow − Monthly Inflow (when outflow exceeds inflow)."
                        />
                        <OverviewCard
                            label="Cash Runway"
                            value={analysis ? (analysis.cashRunwayMonths != null ? `${analysis.cashRunwayMonths} Months` : 'Sustainable') : '—'}
                            accent="var(--teal)"
                            explanation={analysis?.estimatedDepletionDate ? `Until ${analysis.estimatedDepletionDate}` : 'Operating horizon'}
                            tooltip="Cash Runway = Available Cash ÷ Monthly Net Burn Rate."
                        />
                        <OverviewCard
                            label="Revenue Growth"
                            value={revenueGrowthPct != null ? `${revenueGrowthPct >= 0 ? '+' : ''}${revenueGrowthPct}%` : '—'}
                            accent={revenueGrowthPct != null && revenueGrowthPct >= 0 ? '#00f5d4' : '#fca311'}
                            explanation="Month-over-month change"
                            tooltip="Percentage change in monthly revenue compared to the previous recorded month."
                        />
                    </div>

                    {!analysis ? (
                        <div className="card" style={{ textAlign: 'center', padding: 48, marginBottom: 24 }}>
                            <div style={{ fontSize: 38, marginBottom: 12 }}>📊</div>
                            <h3 style={{ margin: '0 0 8px' }}>
                                {history.length === 0 ? 'Add Financial Data to Begin' : 'Ready to Analyze Financial Health'}
                            </h3>
                            <p style={{ color: 'var(--text-3)', maxWidth: 480, margin: '0 auto 20px', fontSize: 13 }}>
                                {history.length === 0
                                    ? 'Upload a financial statement or enter your monthly numbers to see your health score, risk level, and recommendations.'
                                    : 'Click Analyze Financial Health to generate your health score, risk assessment, and priority recommendations.'}
                            </p>
                            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                                {history.length === 0 ? (
                                    <>
                                        <button className="btn btn-secondary" onClick={() => setShowUploadPanel(true)}>📄 Upload Financial Docs</button>
                                        <button className="btn btn-primary" onClick={() => setRecordModal({ open: true, item: null })}>+ Add Monthly Data</button>
                                    </>
                                ) : (
                                    <button className="btn btn-primary" onClick={handleAnalyze} disabled={analyzing}>
                                        {analyzing ? '⏳ Analyzing…' : '⚡ Analyze Financial Health'}
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* 2 & 3. Overall Financial Health + Financial Risk Assessment */}
                            <div className="grid-2" style={{ gap: 20, marginBottom: 24 }}>
                                {/* 2. Overall Financial Health */}
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                                            Overall Financial Health
                                        </span>
                                        <span className="badge badge-cyan" style={{ color: healthColor(analysis.healthClassification) }}>
                                            {analysis.healthClassification}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 40, fontWeight: 900, color: healthColor(analysis.healthClassification), marginBottom: 10 }}>
                                        {analysis.healthScore}<span style={{ fontSize: 18, color: 'var(--text-3)', fontWeight: 500 }}>/100</span>
                                    </div>
                                    <div style={{ width: '100%', height: 10, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: 14 }}>
                                        <div style={{
                                            width: `${Math.min(100, Math.max(0, analysis.healthScore))}%`,
                                            height: '100%',
                                            background: healthColor(analysis.healthClassification),
                                            transition: 'width 0.4s ease'
                                        }} />
                                    </div>
                                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
                                        {analysis.healthClassification === 'Healthy'
                                            ? 'The startup maintains a strong cash cushion and healthy operating efficiency.'
                                            : analysis.healthClassification === 'Stable'
                                                ? 'The startup has a stable financial position but should continue monitoring operating expenses.'
                                                : 'The startup faces tight liquidity or elevated burn and should prioritize cost discipline.'}
                                    </p>
                                </div>

                                {/* 3. Financial Risk Assessment */}
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                                            Financial Risk Assessment
                                        </span>
                                        <span className="badge" style={{
                                            background: 'rgba(255,255,255,0.06)',
                                            color: riskColor(analysis.distressRiskLevel),
                                            border: `1px solid ${riskColor(analysis.distressRiskLevel)}`
                                        }}>
                                            {mapRiskLabel(analysis.distressRiskLevel)}
                                        </span>
                                    </div>
                                    <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
                                        {analysis.shapSummaryText}
                                    </p>
                                    {top3RiskFactors.length > 0 && (
                                        <div>
                                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', marginBottom: 8 }}>
                                                TOP 3 CONTRIBUTING FACTORS
                                            </div>
                                            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-1)', lineHeight: 1.7 }}>
                                                {top3RiskFactors.map((f, i) => (
                                                    <li key={i}>
                                                        {f.label}{' '}
                                                        <span style={{ fontSize: 11, color: f.impact === 'INCREASES_RISK' ? 'var(--violet)' : 'var(--green)' }}>
                                                            ({f.impact === 'INCREASES_RISK' ? 'raises risk' : 'supports stability'})
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 5. AI Recommendations (Max 3 Initially) */}
                            <div className="card" style={{ marginBottom: 24 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
                                    <div>
                                        <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 2px' }}>✅ Priority Next Steps</h2>
                                        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
                                            Focused recommendations grounded in your actual financial metrics.
                                        </p>
                                    </div>
                                    {(analysis.recommendations?.length || 0) > 3 && (
                                        <button
                                            type="button"
                                            className="btn btn-ghost"
                                            style={{ fontSize: 12 }}
                                            onClick={() => setShowAllRecs(!showAllRecs)}
                                        >
                                            {showAllRecs ? 'Show Top 3' : `View All (${analysis.recommendations.length})`}
                                        </button>
                                    )}
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                                    {visibleRecommendations.map((r, idx) => (
                                        <div key={idx} style={{
                                            padding: 16, borderRadius: 10,
                                            background: 'rgba(255,255,255,0.02)',
                                            border: '1px solid var(--border)'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                                <strong style={{ fontSize: 14, color: 'var(--text-1)' }}>{r.title}</strong>
                                                <span className={`badge ${r.priority === 'HIGH' ? 'badge-danger' : r.priority === 'MEDIUM' ? 'badge-amber' : 'badge-green'}`} style={{ fontSize: 10 }}>
                                                    {r.priority}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                                <div><strong style={{ color: 'var(--violet)' }}>Problem:</strong> {r.problem || r.description}</div>
                                                {r.whyItMatters && <div><strong style={{ color: 'var(--amber)' }}>Why it matters:</strong> {r.whyItMatters}</div>}
                                                {r.suggestedAction && <div><strong style={{ color: 'var(--teal)' }}>Suggested action:</strong> {r.suggestedAction}</div>}
                                                {r.expectedBenefit && <div><strong style={{ color: 'var(--green)' }}>Expected benefit:</strong> {r.expectedBenefit}</div>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* 4. Detailed Financial Analysis (Expandable Progressive Disclosure Sections) */}
                            <div style={{ marginBottom: 12 }}>
                                <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px', color: 'var(--text-2)' }}>
                                    📂 Detailed Financial Analysis (Expand to View Charts)
                                </h2>

                                {/* A. Revenue Analysis */}
                                <ExpandableSection
                                    title="A. Revenue Analysis"
                                    subtitle="Historical revenue trends, growth, and 3 / 6 / 12-month projections"
                                    isOpen={openSections.revenue}
                                    onToggle={() => toggleSection('revenue')}
                                >
                                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                                        <MetricPill label="Latest Monthly Revenue" value={formatINR(latestRecord?.monthlyRevenue)} />
                                        <MetricPill label="3-Month Forecast" value={formatINR(analysis.forecast3Month)} accent="var(--teal)" />
                                        <MetricPill label="6-Month Forecast" value={formatINR(analysis.forecast6Month)} accent="var(--teal)" />
                                        <MetricPill label="12-Month Forecast" value={formatINR(analysis.forecast12Month)} accent="var(--teal)" />
                                    </div>
                                    <div style={{ width: '100%', height: 260 }}>
                                        <ResponsiveContainer>
                                            <AreaChart data={forecastChartData}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                                <XAxis dataKey="month" stroke="#8c94a8" fontSize={11} />
                                                <YAxis stroke="#8c94a8" fontSize={11} tickFormatter={(v) => formatINR(v)} />
                                                <Tooltip contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }} formatter={(v) => formatINR(v)} />
                                                <Legend />
                                                <Area type="monotone" dataKey="actualRevenue" name="Actual Revenue" stroke="#00f5d4" fill="rgba(0,245,212,0.18)" connectNulls />
                                                <Area type="monotone" dataKey="predictedRevenue" name="Projected Revenue*" stroke="#4cc9f0" strokeDasharray="6 4" fill="rgba(76,201,240,0.12)" connectNulls />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                </ExpandableSection>

                                {/* B. Expense Analysis */}
                                <ExpandableSection
                                    title="B. Expense Analysis"
                                    subtitle="Operating expenses, COGS breakdown, and monthly spending trends"
                                    isOpen={openSections.expenses}
                                    onToggle={() => toggleSection('expenses')}
                                >
                                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                                        <MetricPill label="Latest Operating Expenses" value={formatINR(latestRecord?.monthlyOperatingExpenses)} accent="var(--violet)" />
                                        <MetricPill label="Cost of Goods Sold (COGS)" value={formatINR(latestRecord?.cogs)} />
                                        <MetricPill label="Other Operating Expenses" value={formatINR(latestRecord?.otherOperatingExpenses)} />
                                    </div>
                                    <div style={{ width: '100%', height: 250 }}>
                                        <ResponsiveContainer>
                                            <BarChart data={history}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                                <XAxis dataKey="recordMonth" stroke="#8c94a8" fontSize={11} />
                                                <YAxis stroke="#8c94a8" fontSize={11} tickFormatter={(v) => formatINR(v)} />
                                                <Tooltip contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }} formatter={(v) => formatINR(v)} />
                                                <Legend />
                                                <Bar dataKey="cogs" name="COGS" stackId="exp" fill="#4cc9f0" />
                                                <Bar dataKey="otherOperatingExpenses" name="Other OpEx" stackId="exp" fill="#f72585" />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </ExpandableSection>

                                {/* C. Cash Flow Analysis */}
                                <ExpandableSection
                                    title="C. Cash Flow Analysis"
                                    subtitle="Monthly cash inflow, cash outflow, and net cash flow"
                                    isOpen={openSections.cashflow}
                                    onToggle={() => toggleSection('cashflow')}
                                >
                                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                                        <MetricPill label="Latest Cash Inflow" value={formatINR(latestRecord?.monthlyCashInflow)} accent="var(--green)" />
                                        <MetricPill label="Latest Cash Outflow" value={formatINR(latestRecord?.monthlyCashOutflow)} accent="var(--violet)" />
                                        <MetricPill label="Net Cash Flow" value={formatINR((latestRecord?.monthlyCashInflow || 0) - (latestRecord?.monthlyCashOutflow || 0))} accent="var(--teal)" />
                                    </div>
                                    <div style={{ width: '100%', height: 250 }}>
                                        <ResponsiveContainer>
                                            <LineChart data={cashFlowSeries}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                                <XAxis dataKey="month" stroke="#8c94a8" fontSize={11} />
                                                <YAxis stroke="#8c94a8" fontSize={11} tickFormatter={(v) => formatINR(v)} />
                                                <Tooltip contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }} formatter={(v) => formatINR(v)} />
                                                <Legend />
                                                <Line type="monotone" dataKey="inflow" name="Cash Inflow" stroke="#00f5d4" strokeWidth={2} />
                                                <Line type="monotone" dataKey="outflow" name="Cash Outflow" stroke="#f72585" strokeWidth={2} />
                                                <Line type="monotone" dataKey="netFlow" name="Net Cash Flow" stroke="#4cc9f0" strokeWidth={2} />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                </ExpandableSection>

                                {/* D. Runway Analysis */}
                                <ExpandableSection
                                    title="D. Runway Analysis"
                                    subtitle="Available cash, monthly net burn, depletion date, and sustainability"
                                    isOpen={openSections.runway}
                                    onToggle={() => toggleSection('runway')}
                                >
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                                        <MetricPill label="Available Cash" value={formatINR(availableCash)} accent="var(--teal)" />
                                        <MetricPill label="Monthly Net Burn" value={formatINR(burnRate)} accent="var(--amber)" />
                                        <MetricPill label="Estimated Runway" value={analysis.cashRunwayMonths != null ? `${analysis.cashRunwayMonths} Months` : 'Sustainable (0 Burn)'} accent="var(--green)" />
                                        <MetricPill label="Est. Depletion Date" value={analysis.estimatedDepletionDate} />
                                    </div>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 12, marginBottom: 0 }}>
                                        Cash runway is calculated deterministically as <strong>Available Cash ÷ Monthly Net Burn Rate</strong>.
                                    </p>
                                </ExpandableSection>

                                {/* E. Risk & Anomaly Analysis */}
                                <ExpandableSection
                                    title="E. Risk & Anomaly Analysis (SHAP + Isolation Forest)"
                                    subtitle="Detailed feature impacts, detected anomalies, and model transparency"
                                    isOpen={openSections.risk}
                                    onToggle={() => toggleSection('risk')}
                                >
                                    <div className="grid-2" style={{ gap: 20 }}>
                                        <div>
                                            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>SHAP Feature Contributions</h4>
                                            {analysis.shapFactors?.length > 0 ? (
                                                <div style={{ width: '100%', height: 240 }}>
                                                    <ResponsiveContainer>
                                                        <BarChart data={analysis.shapFactors} layout="vertical" margin={{ left: 10, right: 16 }}>
                                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                                                            <XAxis type="number" stroke="#8c94a8" fontSize={11} />
                                                            <YAxis type="category" dataKey="label" stroke="#cbd5e1" fontSize={10} width={140} />
                                                            <Tooltip contentStyle={{ background: '#12121c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }} />
                                                            <ReferenceLine x={0} stroke="rgba(255,255,255,0.3)" />
                                                            <Bar dataKey="shap_value" name="SHAP Impact" radius={[4, 4, 4, 4]}>
                                                                {analysis.shapFactors.map((entry, idx) => (
                                                                    <Cell key={idx} fill={entry.shap_value > 0 ? '#f72585' : '#00f5d4'} />
                                                                ))}
                                                            </Bar>
                                                        </BarChart>
                                                    </ResponsiveContainer>
                                                </div>
                                            ) : <p style={{ fontSize: 12, color: 'var(--text-3)' }}>SHAP factors available when Python ML service is active.</p>}
                                        </div>

                                        <div>
                                            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Warning Indicators & Anomalies</h4>
                                            {!analysis.anomalies || analysis.anomalies.length === 0 ? (
                                                <div style={{ padding: 14, borderRadius: 8, background: 'rgba(0,245,212,0.06)', color: 'var(--green)', fontSize: 12 }}>
                                                    ✓ No abnormal financial spikes or structural anomalies detected.
                                                </div>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                    {analysis.anomalies.map((a, idx) => (
                                                        <div key={idx} style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.025)', borderLeft: `3px solid ${a.severity === 'HIGH' ? '#f72585' : '#fca311'}` }}>
                                                            <div style={{ fontWeight: 700, fontSize: 12 }}>{a.metricName} ({a.severity})</div>
                                                            <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>{a.explanation}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    {analysis.decisionSupportDisclaimer && (
                                        <div style={{ marginTop: 14, fontSize: 11, color: 'var(--text-3)' }}>
                                            ℹ️ {analysis.decisionSupportDisclaimer} (Model: {analysis.modelVersion})
                                        </div>
                                    )}
                                </ExpandableSection>

                                {/* F. Historical Monthly Records */}
                                {history.length > 0 && (
                                    <ExpandableSection
                                        title={`F. Historical Monthly Records (${history.length} months)`}
                                        subtitle="Compare monthly figures or edit past entries"
                                        isOpen={openSections.history}
                                        onToggle={() => toggleSection('history')}
                                    >
                                        <div style={{ overflowX: 'auto' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                                        <th style={{ padding: '8px 12px' }}>Month</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Revenue</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>OpEx</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Cash</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Burn Rate</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Debt</th>
                                                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {history.map((r) => (
                                                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                            <td style={{ padding: '8px 12px', fontWeight: 700 }}>{r.recordMonth}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--green)' }}>{formatINR(r.monthlyRevenue)}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--violet)' }}>{formatINR(r.monthlyOperatingExpenses)}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--teal)' }}>{formatINR(r.currentCashBalance)}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: 'var(--amber)' }}>{formatINR(r.monthlyCashBurnRate)}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>{formatINR(r.totalOutstandingDebt)}</td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                                                                <button className="btn btn-ghost" style={{ padding: '3px 10px', fontSize: 11 }} onClick={() => setRecordModal({ open: true, item: r })}>
                                                                    Edit
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </ExpandableSection>
                                )}
                            </div>
                        </>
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

/* ── Clean UI Helper Components ───────────────────────────────────── */

function OverviewCard({ label, value, accent, explanation, tooltip }) {
    return (
        <div className="card" style={{ padding: '16px 18px', borderLeft: `3px solid ${accent}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 600 }}>
                    {label}
                </span>
                {tooltip && (
                    <span title={tooltip} style={{ fontSize: 12, color: 'var(--text-3)', cursor: 'help' }}>ⓘ</span>
                )}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: accent, marginBottom: 4 }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{explanation}</div>
        </div>
    );
}

function ExpandableSection({ title, subtitle, isOpen, onToggle, children }) {
    return (
        <div className="card" style={{ padding: 0, marginBottom: 12, overflow: 'hidden' }}>
            <button
                type="button"
                onClick={onToggle}
                style={{
                    width: '100%', padding: '16px 20px', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center',
                    background: isOpen ? 'rgba(255,255,255,0.03)' : 'transparent',
                    border: 'none', cursor: 'pointer', textAlign: 'left'
                }}
            >
                <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-1)' }}>{title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{subtitle}</div>
                </div>
                <span style={{ fontSize: 12, color: 'var(--teal)', fontWeight: 600 }}>
                    {isOpen ? '▲ Collapse' : '▼ Expand'}
                </span>
            </button>
            {isOpen && (
                <div style={{ padding: '18px 20px', borderTop: '1px solid var(--border)' }}>
                    {children}
                </div>
            )}
        </div>
    );
}

function MetricPill({ label, value, accent }) {
    return (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border)', minWidth: 150 }}>
            <div style={{ fontSize: 10, color: 'var(--text-3)', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: accent || 'var(--text-1)', marginTop: 2 }}>{value}</div>
        </div>
    );
}

function FinancialRecordModal({ startupId, item, onClose, onSaved }) {
    const [form, setForm] = useState(() => (item ? { ...emptyRecord(startupId), ...item } : emptyRecord(startupId)));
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
            <div className="modal-box" style={{ maxWidth: 740, maxHeight: '90vh', overflowY: 'auto' }}>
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
