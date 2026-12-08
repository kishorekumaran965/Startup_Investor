import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usersApi, startupsApi, financialApi } from '../api';
import { exportReportToPDF, exportReportToExcel } from '../utils/financialExport';
import {
    Chart as ChartJS,
    ArcElement, Tooltip, Legend,
    CategoryScale, LinearScale,
    BarElement, PointElement, LineElement, Filler,
} from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';

ChartJS.register(
    ArcElement, Tooltip, Legend,
    CategoryScale, LinearScale,
    BarElement, PointElement, LineElement, Filler
);

const INCOME_CATEGORIES = ['Recurring Revenue', 'One-Time Sales', 'Services & Consulting', 'Grants & Subsidies', 'Interest & Other'];
const EXPENSE_CATEGORIES = ['Salaries', 'Marketing', 'Infrastructure', 'Development', 'Operations', 'Rent', 'Legal & Admin', 'Other'];
const PAYMENT_METHODS = ['Bank Transfer', 'Corporate Card', 'UPI', 'Auto-Debit', 'Cash', 'Other'];
const REPORT_TYPES = [
    { value: 'PROFIT_LOSS', label: 'Profit & Loss Statement' },
    { value: 'INCOME_STATEMENT', label: 'Income Statement' },
    { value: 'EXPENSE_REPORT', label: 'Expense Report' },
    { value: 'CASH_FLOW_STATEMENT', label: 'Cash Flow Statement' },
    { value: 'MONTHLY_SUMMARY', label: 'Monthly Financial Summary' },
];

const formatINR = (val) => {
    if (val == null || isNaN(val)) return '₹0';
    const num = Number(val);
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)} L`;
    return `${sign}₹${abs.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const todayISO = () => new Date().toISOString().split('T')[0];

const CHART_PALETTE = ['#f72585', '#4cc9f0', '#00f5d4', '#fca311', '#7209b7', '#4361ee', '#f15bb5', '#00bbf9'];

export default function FinancialManagementPage() {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const [startups, setStartups] = useState([]);
    const [selectedStartupId, setSelectedStartupId] = useState('');
    const [activeTab, setActiveTab] = useState('overview');
    const [period, setPeriod] = useState('ALL');

    const [overview, setOverview] = useState(null);
    const [incomes, setIncomes] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [reports, setReports] = useState([]);
    const [aiInsights, setAiInsights] = useState(null);
    const [sharing, setSharing] = useState({
        shareRevenueSummary: false,
        shareExpenseBreakdown: false,
        shareCashFlowAndRunway: false,
        shareProfitLoss: false,
        shareAiHealthInsights: false,
        allowReportDownload: false,
    });

    const [loading, setLoading] = useState(true);
    const [aiLoading, setAiLoading] = useState(false);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');

    // Opening balance modal/inline edit
    const [editingBalance, setEditingBalance] = useState(false);
    const [balanceInput, setBalanceInput] = useState('');

    // Search & filter states
    const [incomeSearch, setIncomeSearch] = useState('');
    const [incomeCatFilter, setIncomeCatFilter] = useState('');
    const [expenseSearch, setExpenseSearch] = useState('');
    const [expenseCatFilter, setExpenseCatFilter] = useState('');

    // Modals for Income & Expense
    const [incomeModal, setIncomeModal] = useState({ open: false, item: null });
    const [expenseModal, setExpenseModal] = useState({ open: false, item: null });

    // Report generation form
    const [reportForm, setReportForm] = useState({
        reportType: 'PROFIT_LOSS',
        startDate: new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0],
        endDate: todayISO(),
    });
    const [generatingReport, setGeneratingReport] = useState(false);

    // Runway simulator inputs
    const [simCash, setSimCash] = useState('');
    const [simMonthlyRev, setSimMonthlyRev] = useState('');
    const [simMonthlyExp, setSimMonthlyExp] = useState('');

    const showToast = (msg) => {
        setToast(msg);
        setTimeout(() => setToast(''), 3500);
    };

    // Load founder's startups
    useEffect(() => {
        if (!user) return;
        const loadStartups = async () => {
            try {
                const list = user.role === 'ADMIN'
                    ? await startupsApi.getAll().catch(() => [])
                    : await usersApi.getStartups(user.id).catch(() => []);
                const arr = Array.isArray(list) ? list : [];
                setStartups(arr);
                if (arr.length > 0) {
                    const paramId = searchParams.get('startupId');
                    const matched = paramId && arr.some((s) => String(s.id) === paramId);
                    setSelectedStartupId(matched ? paramId : String(arr[0].id));
                } else {
                    setLoading(false);
                }
            } catch (e) {
                setError(e.message);
                setLoading(false);
            }
        };
        loadStartups();
    }, [user]);

    // Load all financial data when startup or period changes
    const loadFinancialData = async (sId = selectedStartupId, p = period) => {
        if (!sId) return;
        setLoading(true);
        setError('');
        try {
            const [ov, inc, exp, rep, ai, perm] = await Promise.all([
                financialApi.getOverview(sId, p),
                financialApi.getIncomes(sId),
                financialApi.getExpenses(sId),
                financialApi.getReports(sId),
                financialApi.getSavedAiInsights(sId).catch(() => ({ hasInsights: false })),
                financialApi.getSharingPermissions(sId).catch(() => null),
            ]);
            setOverview(ov);
            setIncomes(inc);
            setExpenses(exp);
            setReports(rep);
            if (ai && ai.hasInsights) setAiInsights(ai);
            else setAiInsights(null);
            if (perm) setSharing(perm);

            // Sync simulator defaults to current real values
            setSimCash(String(ov.currentCashBalance ?? 0));
            setSimMonthlyRev(String(ov.latestMonthRevenue ?? 0));
            setSimMonthlyExp(String(ov.latestMonthExpenses ?? 0));
        } catch (err) {
            setError(err.message || 'Failed to load financial data.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (selectedStartupId) {
            loadFinancialData(selectedStartupId, period);
        }
    }, [selectedStartupId, period]);

    // Save opening cash balance
    const handleSaveOpeningBalance = async (e) => {
        e.preventDefault();
        try {
            await financialApi.updateOpeningBalance(selectedStartupId, Number(balanceInput || 0));
            setEditingBalance(false);
            showToast('Opening cash balance updated.');
            loadFinancialData();
        } catch (err) {
            setError(err.message);
        }
    };

    // Delete income
    const handleDeleteIncome = async (id) => {
        if (!window.confirm('Are you sure you want to delete this income transaction?')) return;
        try {
            await financialApi.deleteIncome(id);
            showToast('Income transaction deleted.');
            loadFinancialData();
        } catch (err) {
            setError(err.message);
        }
    };

    // Delete expense
    const handleDeleteExpense = async (id) => {
        if (!window.confirm('Are you sure you want to delete this expense record?')) return;
        try {
            await financialApi.deleteExpense(id);
            showToast('Expense record deleted.');
            loadFinancialData();
        } catch (err) {
            setError(err.message);
        }
    };

    // Receipt download
    const handleDownloadReceipt = async (expense) => {
        try {
            const blob = await financialApi.downloadReceipt(expense.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = expense.receiptFileName || `receipt_${expense.id}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setError('Failed to download receipt: ' + err.message);
        }
    };

    // Generate report
    const handleGenerateReport = async (e) => {
        e.preventDefault();
        setGeneratingReport(true);
        try {
            await financialApi.generateReport(
                selectedStartupId,
                reportForm.reportType,
                reportForm.startDate,
                reportForm.endDate
            );
            showToast('Financial report generated and saved.');
            loadFinancialData();
        } catch (err) {
            setError(err.message);
        } finally {
            setGeneratingReport(false);
        }
    };

    // Run AI Insights
    const handleRunAiAnalysis = async () => {
        setAiLoading(true);
        setError('');
        try {
            const res = await financialApi.generateAiInsights(selectedStartupId);
            setAiInsights(res);
            showToast('AI financial analysis completed.');
        } catch (err) {
            setError('AI analysis failed: ' + err.message);
        } finally {
            setAiLoading(false);
        }
    };

    // Save Investor Sharing Permissions
    const handleSaveSharing = async () => {
        try {
            const updated = await financialApi.updateSharingPermissions(selectedStartupId, sharing);
            setSharing(updated);
            showToast('Investor financial sharing permissions updated.');
        } catch (err) {
            setError(err.message);
        }
    };

    // Filtered transactions
    const filteredIncomes = useMemo(() => {
        const q = incomeSearch.toLowerCase();
        return incomes.filter((i) => {
            const matchesSearch = !q || i.source?.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q);
            const matchesCat = !incomeCatFilter || i.category === incomeCatFilter;
            return matchesSearch && matchesCat;
        });
    }, [incomes, incomeSearch, incomeCatFilter]);

    const filteredExpenses = useMemo(() => {
        const q = expenseSearch.toLowerCase();
        return expenses.filter((e) => {
            const matchesSearch = !q || e.category?.toLowerCase().includes(q) || e.description?.toLowerCase().includes(q) || e.paymentMethod?.toLowerCase().includes(q);
            const matchesCat = !expenseCatFilter || e.category === expenseCatFilter;
            return matchesSearch && matchesCat;
        });
    }, [expenses, expenseSearch, expenseCatFilter]);

    // Simulator calculation
    const simBurn = Math.max(0, Number(simMonthlyExp || 0) - Number(simMonthlyRev || 0));
    const simRunway = simBurn > 0 ? (Number(simCash || 0) > 0 ? (Number(simCash || 0) / simBurn).toFixed(1) : '0.0') : '∞ (Cash Flow Positive)';

    // Chart configurations
    const trends = overview?.monthlyTrends || [];
    const monthLabels = trends.map((m) => m.month);

    const revVsExpChart = {
        labels: monthLabels,
        datasets: [
            {
                label: 'Revenue (₹)',
                data: trends.map((m) => m.revenue),
                backgroundColor: 'rgba(0, 245, 212, 0.7)',
                borderColor: '#00f5d4',
                borderWidth: 1,
                borderRadius: 6,
            },
            {
                label: 'Expenses (₹)',
                data: trends.map((m) => m.expenses),
                backgroundColor: 'rgba(247, 37, 133, 0.7)',
                borderColor: '#f72585',
                borderWidth: 1,
                borderRadius: 6,
            },
        ],
    };

    const cashFlowChart = {
        labels: monthLabels,
        datasets: [
            {
                label: 'Closing Cash Balance (₹)',
                data: trends.map((m) => m.closingBalance),
                borderColor: '#4cc9f0',
                backgroundColor: 'rgba(76, 201, 240, 0.14)',
                fill: true,
                tension: 0.35,
                pointRadius: 4,
            },
        ],
    };

    const profitLossChart = {
        labels: monthLabels,
        datasets: [
            {
                label: 'Net Profit / Loss (₹)',
                data: trends.map((m) => m.netProfitLoss),
                backgroundColor: trends.map((m) => (m.netProfitLoss >= 0 ? 'rgba(0, 245, 212, 0.7)' : 'rgba(252, 163, 17, 0.7)')),
                borderRadius: 6,
            },
        ],
    };

    const expCatEntries = Object.entries(overview?.expenseByCategory || {});
    const expenseDistChart = {
        labels: expCatEntries.map(([k]) => k),
        datasets: [
            {
                data: expCatEntries.map(([, v]) => v),
                backgroundColor: CHART_PALETTE,
                borderColor: 'rgba(15, 15, 22, 0.9)',
                borderWidth: 2,
            },
        ],
    };

    // Actual vs Forecast Chart for AI Insights tab
    const forecastChartData = useMemo(() => {
        if (!aiInsights || !Array.isArray(aiInsights.forecasts)) return null;
        const fList = aiInsights.forecasts;
        const labels = [...monthLabels, ...fList.map((f) => `${f.month} (Forecast)`)];
        const actualRev = [...trends.map((m) => m.revenue), ...fList.map(() => null)];
        const actualExp = [...trends.map((m) => m.expenses), ...fList.map(() => null)];

        // Connect last actual point to forecast line seamlessly
        const padCount = Math.max(0, trends.length - 1);
        const lastRev = trends.length > 0 ? trends[trends.length - 1].revenue : null;
        const lastExp = trends.length > 0 ? trends[trends.length - 1].expenses : null;

        const predRev = [
            ...Array(padCount).fill(null),
            ...(trends.length > 0 ? [lastRev] : []),
            ...fList.map((f) => f.predicted_revenue),
        ];
        const predExp = [
            ...Array(padCount).fill(null),
            ...(trends.length > 0 ? [lastExp] : []),
            ...fList.map((f) => f.predicted_expenses),
        ];

        return {
            labels,
            datasets: [
                {
                    label: 'Actual Revenue',
                    data: actualRev,
                    borderColor: '#00f5d4',
                    backgroundColor: '#00f5d4',
                    tension: 0.3,
                },
                {
                    label: 'Forecast Revenue (AI)',
                    data: predRev,
                    borderColor: '#00f5d4',
                    borderDash: [6, 6],
                    tension: 0.3,
                },
                {
                    label: 'Actual Expenses',
                    data: actualExp,
                    borderColor: '#f72585',
                    backgroundColor: '#f72585',
                    tension: 0.3,
                },
                {
                    label: 'Forecast Expenses (AI)',
                    data: predExp,
                    borderColor: '#f72585',
                    borderDash: [6, 6],
                    tension: 0.3,
                },
            ],
        };
    }, [aiInsights, trends, monthLabels]);

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { labels: { color: '#a0a8b8', font: { size: 11 } } },
        },
        scales: {
            x: { ticks: { color: '#8c94a8' }, grid: { color: 'rgba(255,255,255,0.04)' } },
            y: { ticks: { color: '#8c94a8' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        },
    };

    if (!loading && startups.length === 0) {
        return (
            <div className="page-container">
                <div className="empty-state">
                    <div className="empty-state-icon">💼</div>
                    <h3>No Startups Registered Yet</h3>
                    <p>Register your startup first to manage income, expenses, cash flow, runway, and AI financial insights.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container">
            {/* Toast */}
            {toast && (
                <div style={{
                    position: 'fixed', bottom: 24, right: 24, zIndex: 1200,
                    background: 'rgba(0, 245, 212, 0.15)', border: '1px solid var(--green)',
                    color: '#fff', padding: '12px 20px', borderRadius: 10, fontWeight: 600,
                    backdropFilter: 'blur(10px)', boxShadow: '0 8px 30px rgba(0,0,0,0.4)'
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
                        💹 Financial Management & Intelligence
                    </h1>
                    <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>
                        Track revenue, expenses, cash flow, burn rate, runway, reports & investor sharing.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                    {startups.length > 0 && (
                        <select
                            className="form-select"
                            style={{ minWidth: 200 }}
                            value={selectedStartupId}
                            onChange={(e) => setSelectedStartupId(e.target.value)}
                        >
                            {startups.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                        </select>
                    )}

                    <select
                        className="form-select"
                        style={{ minWidth: 140 }}
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                    >
                        <option value="ALL">All Time</option>
                        <option value="MONTHLY">This Month</option>
                        <option value="QUARTERLY">Last Quarter</option>
                        <option value="YEARLY">This Year</option>
                    </select>
                </div>
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: 20 }}>⚠ {error}</div>}

            {/* Tabs */}
            <div style={{
                display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 24,
                paddingBottom: 6, borderBottom: '1px solid var(--border)'
            }}>
                {[
                    { id: 'overview', label: '📊 Overview' },
                    { id: 'income', label: '💰 Income' },
                    { id: 'expenses', label: '🧾 Expenses' },
                    { id: 'cashflow', label: '🌊 Cash Flow & Runway' },
                    { id: 'reports', label: '📑 Reports & Export' },
                    { id: 'ai', label: '🤖 AI Financial Insights' },
                    { id: 'sharing', label: '🔐 Investor Sharing' },
                ].map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`btn ${activeTab === t.id ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ whiteSpace: 'nowrap', padding: '9px 16px', fontSize: 13 }}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="loading-screen"><div className="spinner" /><p>Loading financial metrics...</p></div>
            ) : (
                <>
                    {/* ═══════════════════════════════ TAB 1: OVERVIEW ═══════════════════════════════ */}
                    {activeTab === 'overview' && overview && (
                        <div>
                            {/* KPI Cards */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                                gap: 16,
                                marginBottom: 24
                            }}>
                                <KpiCard label="Total Revenue" value={formatINR(overview.totalRevenue)} accent="var(--green)" sub={`Latest mo: ${formatINR(overview.latestMonthRevenue)}`} />
                                <KpiCard label="Total Expenses" value={formatINR(overview.totalExpenses)} accent="var(--violet)" sub={`Latest mo: ${formatINR(overview.latestMonthExpenses)}`} />
                                <KpiCard label="Current Cash Balance" value={formatINR(overview.currentCashBalance)} accent="var(--teal)" sub={`Opening: ${formatINR(overview.initialCashBalance)}`} />
                                <KpiCard
                                    label="Monthly Burn Rate"
                                    value={overview.cashFlowPositive ? '₹0 (Positive)' : formatINR(overview.averageMonthlyBurnRate)}
                                    accent={overview.cashFlowPositive ? 'var(--green)' : 'var(--amber)'}
                                    sub={overview.cashFlowPositive ? 'Revenue covers expenses' : '3-mo avg net burn'}
                                />
                                <KpiCard
                                    label="Estimated Runway"
                                    value={overview.estimatedRunwayMonths != null ? `${overview.estimatedRunwayMonths} Months` : '∞ Sustainable'}
                                    accent={overview.estimatedRunwayMonths != null && overview.estimatedRunwayMonths < 6 ? 'var(--violet)' : 'var(--teal)'}
                                    sub={overview.estimatedRunwayMonths != null ? 'At current avg burn' : 'Cash flow positive'}
                                />
                                <KpiCard
                                    label="Net Profit / Loss"
                                    value={formatINR(overview.netProfitLoss)}
                                    accent={overview.netProfitLoss >= 0 ? 'var(--green)' : 'var(--amber)'}
                                    sub={overview.netProfitLoss >= 0 ? 'Net profitable' : 'Net operating deficit'}
                                />
                            </div>

                            {/* Charts Grid */}
                            <div className="grid-2" style={{ gap: 20, marginBottom: 20 }}>
                                <div className="card">
                                    <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Revenue vs Expenses (Monthly)</h3>
                                    <div style={{ height: 260 }}>
                                        {monthLabels.length > 0 ? <Bar data={revVsExpChart} options={chartOptions} /> : <EmptyChart />}
                                    </div>
                                </div>
                                <div className="card">
                                    <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Cash Flow Trends (Closing Balance)</h3>
                                    <div style={{ height: 260 }}>
                                        {monthLabels.length > 0 ? <Line data={cashFlowChart} options={chartOptions} /> : <EmptyChart />}
                                    </div>
                                </div>
                            </div>

                            <div className="grid-2" style={{ gap: 20 }}>
                                <div className="card">
                                    <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Expense Distribution</h3>
                                    <div style={{ height: 260, display: 'flex', justifyContent: 'center' }}>
                                        {expCatEntries.length > 0 ? (
                                            <Doughnut data={expenseDistChart} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#a0a8b8', font: { size: 11 } } } } }} />
                                        ) : <EmptyChart text="No expense transactions recorded for this period." />}
                                    </div>
                                </div>
                                <div className="card">
                                    <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Monthly Profit / Loss Trends</h3>
                                    <div style={{ height: 260 }}>
                                        {monthLabels.length > 0 ? <Bar data={profitLossChart} options={chartOptions} /> : <EmptyChart />}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 2: INCOME ═══════════════════════════════ */}
                    {activeTab === 'income' && (
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                                <div style={{ display: 'flex', gap: 10, flex: 1, flexWrap: 'wrap' }}>
                                    <input
                                        className="form-input"
                                        style={{ maxWidth: 280 }}
                                        placeholder="Search source or description..."
                                        value={incomeSearch}
                                        onChange={(e) => setIncomeSearch(e.target.value)}
                                    />
                                    <select
                                        className="form-select"
                                        style={{ maxWidth: 200 }}
                                        value={incomeCatFilter}
                                        onChange={(e) => setIncomeCatFilter(e.target.value)}
                                    >
                                        <option value="">All Categories</option>
                                        {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <button
                                    className="btn btn-primary"
                                    onClick={() => setIncomeModal({ open: true, item: null })}
                                >
                                    + Add Income
                                </button>
                            </div>

                            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                                {filteredIncomes.length === 0 ? (
                                    <div className="empty-state" style={{ padding: 48 }}>
                                        <div className="empty-state-icon">💰</div>
                                        <h3>No Income Records</h3>
                                        <p>Record revenue sources such as subscriptions, sales, or grants.</p>
                                    </div>
                                ) : (
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                                <th style={{ padding: '14px 18px' }}>Date</th>
                                                <th style={{ padding: '14px 18px' }}>Revenue Source</th>
                                                <th style={{ padding: '14px 18px' }}>Category</th>
                                                <th style={{ padding: '14px 18px' }}>Description</th>
                                                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Amount</th>
                                                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredIncomes.map((inc) => (
                                                <tr key={inc.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                    <td style={{ padding: '12px 18px', whiteSpace: 'nowrap' }}>{inc.transactionDate}</td>
                                                    <td style={{ padding: '12px 18px', fontWeight: 600 }}>{inc.source}</td>
                                                    <td style={{ padding: '12px 18px' }}>
                                                        <span className="badge badge-cyan">{inc.category}</span>
                                                    </td>
                                                    <td style={{ padding: '12px 18px', color: 'var(--text-3)', maxWidth: 260 }}>{inc.description || '—'}</td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: 'var(--green)' }}>
                                                        +₹{Number(inc.amount).toLocaleString('en-IN')}
                                                    </td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setIncomeModal({ open: true, item: inc })}>Edit</button>
                                                        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12, color: '#ff4d4d' }} onClick={() => handleDeleteIncome(inc.id)}>Delete</button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 3: EXPENSES ═══════════════════════════════ */}
                    {activeTab === 'expenses' && (
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                                <div style={{ display: 'flex', gap: 10, flex: 1, flexWrap: 'wrap' }}>
                                    <input
                                        className="form-input"
                                        style={{ maxWidth: 280 }}
                                        placeholder="Search category, description, payment..."
                                        value={expenseSearch}
                                        onChange={(e) => setExpenseSearch(e.target.value)}
                                    />
                                    <select
                                        className="form-select"
                                        style={{ maxWidth: 200 }}
                                        value={expenseCatFilter}
                                        onChange={(e) => setExpenseCatFilter(e.target.value)}
                                    >
                                        <option value="">All Categories</option>
                                        {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <button
                                    className="btn btn-primary"
                                    onClick={() => setExpenseModal({ open: true, item: null })}
                                >
                                    + Record Expense
                                </button>
                            </div>

                            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                                {filteredExpenses.length === 0 ? (
                                    <div className="empty-state" style={{ padding: 48 }}>
                                        <div className="empty-state-icon">🧾</div>
                                        <h3>No Expense Records</h3>
                                        <p>Track salaries, cloud infrastructure, marketing, rent, and attach receipts.</p>
                                    </div>
                                ) : (
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                                <th style={{ padding: '14px 18px' }}>Date</th>
                                                <th style={{ padding: '14px 18px' }}>Category</th>
                                                <th style={{ padding: '14px 18px' }}>Payment Method</th>
                                                <th style={{ padding: '14px 18px' }}>Description</th>
                                                <th style={{ padding: '14px 18px' }}>Receipt</th>
                                                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Amount</th>
                                                <th style={{ padding: '14px 18px', textAlign: 'right' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredExpenses.map((exp) => (
                                                <tr key={exp.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                    <td style={{ padding: '12px 18px', whiteSpace: 'nowrap' }}>{exp.transactionDate}</td>
                                                    <td style={{ padding: '12px 18px' }}>
                                                        <span className="badge badge-violet">{exp.category}</span>
                                                    </td>
                                                    <td style={{ padding: '12px 18px', color: 'var(--text-2)' }}>{exp.paymentMethod || 'Bank Transfer'}</td>
                                                    <td style={{ padding: '12px 18px', color: 'var(--text-3)', maxWidth: 220 }}>{exp.description || '—'}</td>
                                                    <td style={{ padding: '12px 18px' }}>
                                                        {exp.hasReceipt ? (
                                                            <button
                                                                className="btn btn-ghost"
                                                                style={{ padding: '3px 8px', fontSize: 11, color: 'var(--teal)' }}
                                                                onClick={() => handleDownloadReceipt(exp)}
                                                            >
                                                                📎 {exp.receiptFileName || 'Download'}
                                                            </button>
                                                        ) : (
                                                            <span style={{ fontSize: 11, color: 'var(--text-3)' }}>None</span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: 'var(--violet)' }}>
                                                        -₹{Number(exp.amount).toLocaleString('en-IN')}
                                                    </td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setExpenseModal({ open: true, item: exp })}>Edit</button>
                                                        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12, color: '#ff4d4d' }} onClick={() => handleDeleteExpense(exp.id)}>Delete</button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 4: CASH FLOW & RUNWAY ═══════════════════════════════ */}
                    {activeTab === 'cashflow' && overview && (
                        <div>
                            {/* Opening Balance + Burn Rate Summary */}
                            <div className="grid-2" style={{ gap: 20, marginBottom: 24 }}>
                                <div className="card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>💼 Cash Ledger Summary</h3>
                                        {!editingBalance && (
                                            <button
                                                className="btn btn-ghost"
                                                style={{ fontSize: 12, padding: '4px 10px' }}
                                                onClick={() => { setBalanceInput(String(overview.initialCashBalance ?? 0)); setEditingBalance(true); }}
                                            >
                                                ✏️ Set Opening Cash
                                            </button>
                                        )}
                                    </div>

                                    {editingBalance ? (
                                        <form onSubmit={handleSaveOpeningBalance} style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                                            <input
                                                type="number"
                                                className="form-input"
                                                value={balanceInput}
                                                onChange={(e) => setBalanceInput(e.target.value)}
                                                placeholder="Opening Cash (₹)"
                                                min="0"
                                                required
                                            />
                                            <button type="submit" className="btn btn-primary">Save</button>
                                            <button type="button" className="btn btn-secondary" onClick={() => setEditingBalance(false)}>Cancel</button>
                                        </form>
                                    ) : null}

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                        <MiniStat label="Opening Cash Balance" val={formatINR(overview.initialCashBalance)} />
                                        <MiniStat label="Total Incoming Funds" val={formatINR(overview.totalRevenue)} color="var(--green)" />
                                        <MiniStat label="Total Outgoing Funds" val={formatINR(overview.totalExpenses)} color="var(--violet)" />
                                        <MiniStat label="Closing Cash Balance" val={formatINR(overview.currentCashBalance)} color="var(--teal)" />
                                    </div>
                                </div>

                                {/* Burn Rate & Runway Calculator */}
                                <div className="card">
                                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px' }}>🔥 Burn Rate & Runway Simulator</h3>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 14 }}>
                                        Formula: Burn = Monthly Expenses − Monthly Revenue | Runway = Cash Balance ÷ Avg Monthly Net Burn
                                    </p>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
                                        <div>
                                            <label className="form-label" style={{ fontSize: 11 }}>Cash Balance (₹)</label>
                                            <input type="number" className="form-input" value={simCash} onChange={(e) => setSimCash(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="form-label" style={{ fontSize: 11 }}>Monthly Rev (₹)</label>
                                            <input type="number" className="form-input" value={simMonthlyRev} onChange={(e) => setSimMonthlyRev(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="form-label" style={{ fontSize: 11 }}>Monthly Exp (₹)</label>
                                            <input type="number" className="form-input" value={simMonthlyExp} onChange={(e) => setSimMonthlyExp(e.target.value)} />
                                        </div>
                                    </div>
                                    <div style={{
                                        display: 'flex', justifyContent: 'space-between', padding: '12px 16px',
                                        borderRadius: 10, background: 'rgba(76, 201, 240, 0.08)', border: '1px solid rgba(76, 201, 240, 0.25)'
                                    }}>
                                        <div>
                                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Simulated Monthly Burn</div>
                                            <div style={{ fontSize: 18, fontWeight: 800, color: simBurn > 0 ? 'var(--amber)' : 'var(--green)' }}>
                                                {simBurn > 0 ? formatINR(simBurn) : '₹0 (Cash Positive)'}
                                            </div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Simulated Runway</div>
                                            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--teal)' }}>
                                                {simBurn > 0 ? `${simRunway} Months` : simRunway}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Cash Flow Chart */}
                            <div className="card" style={{ marginBottom: 24 }}>
                                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Monthly Cash Flow Trajectory</h3>
                                <div style={{ height: 260 }}>
                                    {monthLabels.length > 0 ? <Line data={cashFlowChart} options={chartOptions} /> : <EmptyChart />}
                                </div>
                            </div>

                            {/* Monthly Cash Flow Statement Table */}
                            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
                                    Monthly Cash Flow Statements
                                </div>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                            <th style={{ padding: '12px 18px' }}>Month</th>
                                            <th style={{ padding: '12px 18px', textAlign: 'right' }}>Opening Balance</th>
                                            <th style={{ padding: '12px 18px', textAlign: 'right' }}>Total Inflow</th>
                                            <th style={{ padding: '12px 18px', textAlign: 'right' }}>Total Outflow</th>
                                            <th style={{ padding: '12px 18px', textAlign: 'right' }}>Net Cash Flow</th>
                                            <th style={{ padding: '12px 18px', textAlign: 'right' }}>Closing Balance</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {trends.map((m) => (
                                            <tr key={m.month} style={{ borderBottom: '1px solid var(--border)' }}>
                                                <td style={{ padding: '12px 18px', fontWeight: 600 }}>{m.month}</td>
                                                <td style={{ padding: '12px 18px', textAlign: 'right' }}>₹{Number(m.openingBalance).toLocaleString('en-IN')}</td>
                                                <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--green)' }}>+₹{Number(m.revenue).toLocaleString('en-IN')}</td>
                                                <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--violet)' }}>-₹{Number(m.expenses).toLocaleString('en-IN')}</td>
                                                <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 600, color: m.netCashFlow >= 0 ? 'var(--green)' : 'var(--amber)' }}>
                                                    {m.netCashFlow >= 0 ? '+' : ''}₹{Number(m.netCashFlow).toLocaleString('en-IN')}
                                                </td>
                                                <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: 'var(--teal)' }}>
                                                    ₹{Number(m.closingBalance).toLocaleString('en-IN')}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 5: REPORTS & EXPORT ═══════════════════════════════ */}
                    {activeTab === 'reports' && (
                        <div>
                            <div className="card" style={{ marginBottom: 24 }}>
                                <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 14px' }}>📑 Generate Financial Report</h3>
                                <form onSubmit={handleGenerateReport} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}>
                                    <div>
                                        <label className="form-label">Report Type</label>
                                        <select
                                            className="form-select"
                                            value={reportForm.reportType}
                                            onChange={(e) => setReportForm({ ...reportForm, reportType: e.target.value })}
                                        >
                                            {REPORT_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="form-label">Start Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={reportForm.startDate}
                                            onChange={(e) => setReportForm({ ...reportForm, startDate: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="form-label">End Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={reportForm.endDate}
                                            onChange={(e) => setReportForm({ ...reportForm, endDate: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <button type="submit" className="btn btn-primary" disabled={generatingReport}>
                                        {generatingReport ? 'Generating...' : '⚡ Generate Report'}
                                    </button>
                                </form>
                            </div>

                            <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
                                    Generated Financial Reports History
                                </div>
                                {reports.length === 0 ? (
                                    <div className="empty-state" style={{ padding: 48 }}>
                                        <div className="empty-state-icon">📑</div>
                                        <h3>No Reports Generated Yet</h3>
                                        <p>Select a report type and date range above to generate and export PDF or Excel reports.</p>
                                    </div>
                                ) : (
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                                <th style={{ padding: '12px 18px' }}>Report Type</th>
                                                <th style={{ padding: '12px 18px' }}>Period</th>
                                                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Revenue</th>
                                                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Expenses</th>
                                                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Net P&L</th>
                                                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Export</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {reports.map((r) => (
                                                <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                                    <td style={{ padding: '12px 18px', fontWeight: 600 }}>{r.reportType.replace(/_/g, ' ')}</td>
                                                    <td style={{ padding: '12px 18px', color: 'var(--text-3)' }}>{r.periodLabel}</td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--green)' }}>{formatINR(r.totalRevenue)}</td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--violet)' }}>{formatINR(r.totalExpenses)}</td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: r.netProfitLoss >= 0 ? 'var(--green)' : 'var(--amber)' }}>
                                                        {formatINR(r.netProfitLoss)}
                                                    </td>
                                                    <td style={{ padding: '12px 18px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <button className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12, marginRight: 6 }} onClick={() => exportReportToPDF(r)}>
                                                            📄 PDF
                                                        </button>
                                                        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 12, border: '1px solid var(--border)' }} onClick={() => exportReportToExcel(r)}>
                                                            📊 Excel
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 6: AI FINANCIAL INSIGHTS ═══════════════════════════════ */}
                    {activeTab === 'ai' && (
                        <div>
                            <div className="card" style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                flexWrap: 'wrap', gap: 16, marginBottom: 24
                            }}>
                                <div>
                                    <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 4px' }}>🤖 AI-Powered Financial Health & Forecasting</h3>
                                    <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>
                                        Analyzes your actual transaction history to detect spending anomalies, cash shortages, and 3-month projections.
                                    </p>
                                </div>
                                <button className="btn btn-primary" onClick={handleRunAiAnalysis} disabled={aiLoading}>
                                    {aiLoading ? '⏳ Analyzing…' : '⚡ Run AI Financial Analysis'}
                                </button>
                            </div>

                            {!aiInsights ? (
                                <div className="empty-state">
                                    <div className="empty-state-icon">🤖</div>
                                    <h3>No AI Financial Insights Generated Yet</h3>
                                    <p>Click "Run AI Financial Analysis" to forecast revenue & expenses and evaluate stability.</p>
                                </div>
                            ) : (
                                <>
                                    {/* Stability Header */}
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 24 }}>
                                        <KpiCard
                                            label="Financial Stability"
                                            value={aiInsights.stability_status}
                                            accent={aiInsights.stability_status === 'HEALTHY' ? 'var(--green)' : aiInsights.stability_status === 'CRITICAL' ? 'var(--violet)' : 'var(--teal)'}
                                            sub={`Stability Score: ${aiInsights.stability_score}/100`}
                                        />
                                        <KpiCard
                                            label="Model Confidence"
                                            value={`${Math.round((aiInsights.confidence_score || 0.7) * 100)}%`}
                                            accent="var(--teal)"
                                            sub={`Engine: ${aiInsights.engine || 'ML Analyzer'}`}
                                        />
                                    </div>

                                    {/* Actual vs Forecast Chart */}
                                    {forecastChartData && (
                                        <div className="card" style={{ marginBottom: 24 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                                                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Actuals vs. AI 3-Month Forecast</h3>
                                                <span style={{ fontSize: 11, color: 'var(--teal)', background: 'rgba(76,201,240,0.1)', padding: '3px 10px', borderRadius: 6 }}>
                                                    Solid = Actual Data · Dashed = AI Forecast
                                                </span>
                                            </div>
                                            <div style={{ height: 280 }}>
                                                <Line data={forecastChartData} options={chartOptions} />
                                            </div>
                                        </div>
                                    )}

                                    {/* Forecast Table */}
                                    {Array.isArray(aiInsights.forecasts) && aiInsights.forecasts.length > 0 && (
                                        <div className="card" style={{ padding: 0, overflowX: 'auto', marginBottom: 24 }}>
                                            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>
                                                🔮 3-Month AI Financial Forecast (Projected)
                                            </div>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                                        <th style={{ padding: '12px 18px' }}>Forecast Month</th>
                                                        <th style={{ padding: '12px 18px', textAlign: 'right' }}>Predicted Revenue</th>
                                                        <th style={{ padding: '12px 18px', textAlign: 'right' }}>Predicted Expenses</th>
                                                        <th style={{ padding: '12px 18px', textAlign: 'right' }}>Predicted Burn</th>
                                                        <th style={{ padding: '12px 18px', textAlign: 'right' }}>Projected Cash</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {aiInsights.forecasts.map((f) => (
                                                        <tr key={f.month} style={{ borderBottom: '1px solid var(--border)' }}>
                                                            <td style={{ padding: '12px 18px', fontWeight: 600 }}>
                                                                {f.month} <span className="badge badge-cyan" style={{ fontSize: 10, marginLeft: 6 }}>FORECAST</span>
                                                            </td>
                                                            <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--green)' }}>{formatINR(f.predicted_revenue)}</td>
                                                            <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--violet)' }}>{formatINR(f.predicted_expenses)}</td>
                                                            <td style={{ padding: '12px 18px', textAlign: 'right', color: 'var(--amber)' }}>{formatINR(f.predicted_burn_rate)}</td>
                                                            <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: f.predicted_cash_balance <= 0 ? '#ff4d4d' : 'var(--teal)' }}>
                                                                {formatINR(f.predicted_cash_balance)}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* Explanations, Anomalies, Recommendations */}
                                    <div className="grid-2" style={{ gap: 20 }}>
                                        <div className="card">
                                            <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--amber)' }}>⚠️ Anomalies & Risk Signals</h4>
                                            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 13, lineHeight: 1.7 }}>
                                                {(aiInsights.anomalies || []).map((a, idx) => <li key={idx}>{a}</li>)}
                                            </ul>
                                            {(aiInsights.explanations || []).length > 0 && (
                                                <>
                                                    <h4 style={{ fontSize: 14, fontWeight: 700, margin: '18px 0 8px', color: 'var(--teal)' }}>💡 Why This Rating?</h4>
                                                    <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 13, lineHeight: 1.7 }}>
                                                        {aiInsights.explanations.map((e, idx) => <li key={idx}>{e}</li>)}
                                                    </ul>
                                                </>
                                            )}
                                        </div>
                                        <div className="card">
                                            <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--green)' }}>✅ Optimization Recommendations</h4>
                                            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 13, lineHeight: 1.7 }}>
                                                {(aiInsights.recommendations || []).map((r, idx) => <li key={idx}>{r}</li>)}
                                            </ul>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* ═══════════════════════════════ TAB 7: INVESTOR SHARING PERMISSIONS ═══════════════════════════════ */}
                    {activeTab === 'sharing' && (
                        <div className="card" style={{ maxWidth: 740 }}>
                            <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 6px' }}>🔐 Investor Financial Data-Sharing Controls</h3>
                            <p style={{ fontSize: 13, color: 'var(--text-3)', marginBottom: 20 }}>
                                Choose which high-level financial metrics investors can view on your startup profile.
                                <strong style={{ color: 'var(--teal)' }}> Private individual transactions and uploaded receipts are never shared with investors.</strong>
                            </p>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24 }}>
                                {[
                                    { key: 'shareRevenueSummary', title: 'Revenue Summary', desc: 'Allow investors to see total revenue, latest monthly revenue, and revenue categories.' },
                                    { key: 'shareExpenseBreakdown', title: 'Expense Category Breakdown', desc: 'Share aggregated category totals (e.g., Salaries, Infrastructure) without individual bills.' },
                                    { key: 'shareCashFlowAndRunway', title: 'Cash Balance, Burn Rate & Runway', desc: 'Display current cash position, monthly burn rate, and estimated runway months.' },
                                    { key: 'shareProfitLoss', title: 'Net Profit / Loss', desc: 'Share net operating profit or loss summary.' },
                                    { key: 'shareAiHealthInsights', title: 'AI Financial Stability Score', desc: 'Allow investors to view your AI financial stability rating and score.' },
                                ].map((item) => (
                                    <label
                                        key={item.key}
                                        style={{
                                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                            padding: '14px 16px', borderRadius: 10, cursor: 'pointer',
                                            background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)'
                                        }}
                                    >
                                        <div style={{ paddingRight: 16 }}>
                                            <div style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</div>
                                            <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{item.desc}</div>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(sharing[item.key])}
                                            onChange={(e) => setSharing({ ...sharing, [item.key]: e.target.checked })}
                                            style={{ width: 18, height: 18, accentColor: 'var(--violet)', cursor: 'pointer' }}
                                        />
                                    </label>
                                ))}
                            </div>

                            <button className="btn btn-primary" onClick={handleSaveSharing}>
                                💾 Save Sharing Permissions
                            </button>
                        </div>
                    )}
                </>
            )}

            {/* Income Modal */}
            {incomeModal.open && (
                <IncomeModal
                    startupId={selectedStartupId}
                    item={incomeModal.item}
                    onClose={() => setIncomeModal({ open: false, item: null })}
                    onSaved={() => {
                        setIncomeModal({ open: false, item: null });
                        showToast(incomeModal.item ? 'Income updated.' : 'Income added.');
                        loadFinancialData();
                    }}
                />
            )}

            {/* Expense Modal */}
            {expenseModal.open && (
                <ExpenseModal
                    startupId={selectedStartupId}
                    item={expenseModal.item}
                    onClose={() => setExpenseModal({ open: false, item: null })}
                    onSaved={() => {
                        setExpenseModal({ open: false, item: null });
                        showToast(expenseModal.item ? 'Expense updated.' : 'Expense recorded.');
                        loadFinancialData();
                    }}
                />
            )}
        </div>
    );
}

/* ── Helper Components ────────────────────────────────────────────── */

function KpiCard({ label, value, accent, sub }) {
    return (
        <div className="card" style={{ padding: '18px 20px', borderLeft: `3px solid ${accent}` }}>
            <div style={{ fontSize: 11, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>
                {label}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: accent, marginBottom: 4 }}>
                {value}
            </div>
            {sub && <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{sub}</div>}
        </div>
    );
}

function MiniStat({ label, val, color }) {
    return (
        <div style={{ padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 4 }}>{label}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: color || 'var(--text-1)' }}>{val}</div>
        </div>
    );
}

function EmptyChart({ text = 'Add income or expense transactions to visualize trends.' }) {
    return (
        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontSize: 13 }}>
            {text}
        </div>
    );
}

function IncomeModal({ startupId, item, onClose, onSaved }) {
    const [form, setForm] = useState(item || {
        startupId: Number(startupId),
        source: '',
        category: INCOME_CATEGORIES[0],
        amount: '',
        transactionDate: todayISO(),
        description: '',
    });
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErr('');
        try {
            const payload = { ...form, startupId: Number(startupId), amount: Number(form.amount) };
            if (item?.id) await financialApi.updateIncome(item.id, payload);
            else await financialApi.addIncome(payload);
            onSaved();
        } catch (error) {
            setErr(error.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal-box" style={{ maxWidth: 520 }}>
                <div className="modal-header">
                    <h2 className="modal-title">{item?.id ? '✏️ Edit Income' : '💰 Add Income Transaction'}</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>
                {err && <div className="alert alert-error">⚠ {err}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label">Revenue Source *</label>
                        <input className="form-input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="e.g. Enterprise SaaS Plan, Client Retainer" required />
                    </div>
                    <div className="grid-2">
                        <div className="form-group">
                            <label className="form-label">Category *</label>
                            <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                                {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Amount (₹) *</label>
                            <input type="number" min="1" step="0.01" className="form-input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="50000" required />
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Transaction Date *</label>
                        <input type="date" className="form-input" value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} required />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <textarea className="form-textarea" rows={3} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional invoice or client notes..." />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Income'}</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function ExpenseModal({ startupId, item, onClose, onSaved }) {
    const [form, setForm] = useState(item || {
        startupId: Number(startupId),
        category: EXPENSE_CATEGORIES[0],
        amount: '',
        transactionDate: todayISO(),
        paymentMethod: PAYMENT_METHODS[0],
        description: '',
    });
    const [receiptFile, setReceiptFile] = useState(null);
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErr('');
        try {
            const payload = { ...form, startupId: Number(startupId), amount: Number(form.amount) };
            const saved = item?.id
                ? await financialApi.updateExpense(item.id, payload)
                : await financialApi.addExpense(payload);
            if (receiptFile && saved?.id) {
                await financialApi.uploadReceipt(saved.id, receiptFile);
            }
            onSaved();
        } catch (error) {
            setErr(error.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal-box" style={{ maxWidth: 540 }}>
                <div className="modal-header">
                    <h2 className="modal-title">{item?.id ? '✏️ Edit Expense' : '🧾 Record Business Expense'}</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>
                {err && <div className="alert alert-error">⚠ {err}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="grid-2">
                        <div className="form-group">
                            <label className="form-label">Category *</label>
                            <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Amount (₹) *</label>
                            <input type="number" min="1" step="0.01" className="form-input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="25000" required />
                        </div>
                    </div>
                    <div className="grid-2">
                        <div className="form-group">
                            <label className="form-label">Transaction Date *</label>
                            <input type="date" className="form-input" value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Payment Method</label>
                            <select className="form-select" value={form.paymentMethod || PAYMENT_METHODS[0]} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                                {PAYMENT_METHODS.map((p) => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <textarea className="form-textarea" rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Vendor, invoice #, or expense purpose..." />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Supporting Bill / Receipt (PDF, PNG, JPG)</label>
                        <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            className="form-input"
                            onChange={(e) => setReceiptFile(e.target.files[0] || null)}
                        />
                        {item?.hasReceipt && !receiptFile && (
                            <span style={{ fontSize: 11, color: 'var(--teal)' }}>Current receipt: {item.receiptFileName}</span>
                        )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Expense'}</button>
                    </div>
                </form>
            </div>
        </div>
    );
}
