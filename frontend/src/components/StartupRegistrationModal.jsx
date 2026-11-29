import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { startupsApi } from '../api';

const SECTORS = [
    'Technology', 'Healthcare', 'Finance', 'Education', 'E-commerce',
    'Sustainability', 'AI/ML', 'Fintech & Payments', 'CleanTech',
    'EdTech & Learning', 'Agritech & Food', 'Logistics & Supply Chain',
    'Cybersecurity', 'BioTech & Life Sciences', 'Consumer Internet',
    'DeepTech & Hardware', 'Other'
];

const STAGES = [
    { value: 'IDEA', label: 'Idea Stage' },
    { value: 'MVP', label: 'MVP / Prototype' },
    { value: 'GROWTH', label: 'Growth Stage' },
    { value: 'SCALING', label: 'Scaling / Established' },
];

const COMPANY_TYPES = [
    'Private Limited (Pvt Ltd)',
    'Limited Liability Partnership (LLP)',
    'Partnership Firm',
    'Sole Proprietorship',
    'One Person Company (OPC)',
    'Other'
];

const BUSINESS_MODELS = [
    'B2B (Business-to-Business)',
    'B2C (Business-to-Consumer)',
    'B2B2C',
    'SaaS (Software-as-a-Service)',
    'Marketplace / Platform',
    'D2C (Direct-to-Consumer)',
    'Subscription',
    'Other'
];

const CITIES = [
    'Bangalore', 'Mumbai', 'Delhi NCR', 'Hyderabad', 'Chennai',
    'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi',
    'Chandigarh', 'Indore', 'Lucknow', 'Coimbatore', 'Other'
];

const parseNumberOrNull = (val) => {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return isNaN(num) ? null : num;
};

const emptyForm = {
    name: '', brandName: '', legalCompanyName: '', websiteUrl: '',
    industry: 'Technology', stage: 'IDEA', cityOfOperation: '', companyType: '',
    businessModel: '', description: '',
    // Essential Financials
    fundingGoal: '', preMoneyValuation: '', monthlyRevenue: '',
    monthlyExpenses: '', previousFundingReceived: '', employeeCount: '',
    // Advanced Financials (Optional)
    annualRevenue: '', annualRevenueGrowth: '', netProfitLoss: '',
    cashBalance: '', monthlyBurnRate: '', runwayMonths: '',
    debt: '', breakEvenStatus: 'Pre-Breakeven', cac: '', ltv: '',
    // Attachments
    pitchDeckFileName: '', pitchDeckFileUrl: '',
};

export default function StartupRegistrationModal({ startup, onClose, onSave }) {
    const { user } = useAuth();
    const fileInputRef = useRef(null);

    const [form, setForm] = useState(() => {
        if (startup) {
            return {
                ...emptyForm,
                ...startup,
                // Harmonize previous funding from either field if existing
                previousFundingReceived: startup.previousFundingReceived ?? startup.totalFundingRaised ?? '',
                // Harmonize pre-money valuation from either field if existing
                preMoneyValuation: startup.preMoneyValuation ?? startup.companyValuation ?? '',
            };
        }
        return { ...emptyForm, userId: user?.id };
    });

    const [step, setStep] = useState(1);

    // Advanced section is collapsible; default open only if existing startup already has advanced fields
    const hasExistingAdvancedData = Boolean(
        startup?.annualRevenue || startup?.annualRevenueGrowth || startup?.netProfitLoss ||
        startup?.cashBalance || startup?.monthlyBurnRate || startup?.runwayMonths ||
        startup?.debt || startup?.cac || startup?.ltv
    );
    const [showAdvanced, setShowAdvanced] = useState(hasExistingAdvancedData);

    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [, setPitchFile] = useState(null);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
    };

    const handleFileSelect = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const allowed = [
            'application/pdf',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        ];
        if (!allowed.includes(file.type)) {
            setError('Only PDF, PPT, and PPTX files are allowed.');
            return;
        }
        if (file.size > 50 * 1024 * 1024) {
            setError('File size must be under 50 MB.');
            return;
        }

        setUploading(true);
        setError('');
        try {
            const result = await startupsApi.uploadPitchDeck(file);
            setPitchFile(file);
            setForm(prev => ({
                ...prev,
                pitchDeckFileName: result.fileName || file.name,
                pitchDeckFileUrl: result.fileUrl || result.fileName || file.name,
            }));
        } catch (err) {
            setError('Upload failed: ' + err.message);
        } finally {
            setUploading(false);
        }
    };

    const removePitchDeck = () => {
        setPitchFile(null);
        setForm(prev => ({ ...prev, pitchDeckFileName: '', pitchDeckFileUrl: '' }));
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const validateStep1 = () => {
        if (!form.name?.trim()) return 'Startup name is required.';
        if (!form.industry) return 'Please select an industry.';
        if (!form.stage) return 'Please select a stage.';
        return null;
    };

    const validateStep2 = () => {
        if (!form.description?.trim()) return 'Description is required.';
        if (form.description.length > 500) return 'Description must be 500 characters or fewer.';
        return null;
    };

    const goToStep2 = () => {
        const err = validateStep1();
        if (err) { setError(err); return; }
        setError('');
        setStep(2);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const err = validateStep2();
        if (err) { setError(err); return; }

        setLoading(true);
        setError('');
        try {
            // Build payload: harmonize single merged fields, do not force missing optional values to zero
            const fundingReq = parseNumberOrNull(form.fundingGoal);
            const preVal = parseNumberOrNull(form.preMoneyValuation);
            const prevFunding = parseNumberOrNull(form.previousFundingReceived);

            const payload = {
                ...form,
                userId: user?.id,
                // Essential
                fundingGoal: fundingReq,
                preMoneyValuation: preVal,
                companyValuation: preVal, // Keep unified
                monthlyRevenue: parseNumberOrNull(form.monthlyRevenue),
                monthlyExpenses: parseNumberOrNull(form.monthlyExpenses),
                previousFundingReceived: prevFunding,
                totalFundingRaised: prevFunding, // Merged single field
                employeeCount: parseNumberOrNull(form.employeeCount),
                // Advanced (optional - null if not provided)
                annualRevenue: parseNumberOrNull(form.annualRevenue),
                annualRevenueGrowth: parseNumberOrNull(form.annualRevenueGrowth),
                netProfitLoss: parseNumberOrNull(form.netProfitLoss),
                cashBalance: parseNumberOrNull(form.cashBalance),
                monthlyBurnRate: parseNumberOrNull(form.monthlyBurnRate),
                runwayMonths: parseNumberOrNull(form.runwayMonths),
                debt: parseNumberOrNull(form.debt),
                breakEvenStatus: form.breakEvenStatus || 'Pre-Breakeven',
                cac: parseNumberOrNull(form.cac),
                ltv: parseNumberOrNull(form.ltv),
            };

            await onSave(payload);
            onClose();
        } catch (err) {
            setError(err.message || 'Something went wrong.');
        } finally {
            setLoading(false);
        }
    };

    const descLen = (form.description || '').length;

    return (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="modal-box" style={{ maxWidth: 740, maxHeight: '92vh', overflowY: 'auto', padding: 0 }}>

                {/* Header */}
                <div className="modal-header" style={{ padding: '24px 28px 16px', borderBottom: '1px solid var(--border)' }}>
                    <div>
                        <h2 className="modal-title" style={{ marginBottom: 4 }}>
                            {startup?.id ? '✏️ Edit Startup' : '🚀 Register New Startup'}
                        </h2>
                        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
                            Logged in as <strong style={{ color: 'var(--teal)' }}>{user?.name || user?.email}</strong>
                            {' · '}Auto-linked to your account
                        </p>
                    </div>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>

                {/* Step Indicator */}
                <div style={{
                    display: 'flex', gap: 0, padding: '0 28px',
                    background: 'rgba(255,255,255,0.015)', borderBottom: '1px solid var(--border)'
                }}>
                    {[
                        { n: 1, label: 'Company Profile' },
                        { n: 2, label: 'About & Financials' }
                    ].map(({ n, label }) => (
                        <button
                            key={n}
                            type="button"
                            onClick={() => { if (n === 1) { setStep(1); setError(''); } else goToStep2(); }}
                            style={{
                                flex: 1, padding: '14px 0', background: 'none', border: 'none',
                                cursor: 'pointer', position: 'relative',
                                color: step === n ? 'var(--violet)' : 'var(--text-3)',
                                fontWeight: step === n ? 700 : 500, fontSize: 13,
                                transition: 'color 0.2s'
                            }}
                        >
                            <span style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                width: 22, height: 22, borderRadius: '50%', marginRight: 8, fontSize: 11,
                                fontWeight: 'bold',
                                background: step >= n ? 'var(--violet)' : 'rgba(255,255,255,0.08)',
                                color: step >= n ? '#fff' : 'var(--text-3)',
                                transition: 'all 0.2s'
                            }}>{step > n ? '✓' : n}</span>
                            {label}
                            {step === n && (
                                <span style={{
                                    position: 'absolute', bottom: 0, left: '10%', right: '10%',
                                    height: 2, background: 'var(--violet)', borderRadius: '2px 2px 0 0'
                                }} />
                            )}
                        </button>
                    ))}
                </div>

                {error && (
                    <div className="alert alert-error" style={{ margin: '16px 28px 0' }}>⚠ {error}</div>
                )}

                <form onSubmit={handleSubmit} style={{ padding: '20px 28px 24px' }}>

                    {/* ═══════════════════════════════════════ STEP 1 ═══════════════════════════════════════ */}
                    {step === 1 && (
                        <>
                            <SectionTitle icon="🏢" title="Company Profile" />
                            <div className="form-group">
                                <label className="form-label">Startup Name <Req /></label>
                                <input name="name" className="form-input" value={form.name || ''}
                                    onChange={handleChange} placeholder="e.g. TechVision AI" required />
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Brand Name</label>
                                    <input name="brandName" className="form-input" value={form.brandName || ''}
                                        onChange={handleChange} placeholder="Public brand name" />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Legal Company Name</label>
                                    <input name="legalCompanyName" className="form-input" value={form.legalCompanyName || ''}
                                        onChange={handleChange} placeholder="Registered legal name" />
                                </div>
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Website URL</label>
                                    <input name="websiteUrl" className="form-input" value={form.websiteUrl || ''}
                                        onChange={handleChange} placeholder="https://example.com" type="url" />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Industry / Sector <Req /></label>
                                    <select name="industry" className="form-select" value={form.industry || 'Technology'} onChange={handleChange}>
                                        {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Startup Stage <Req /></label>
                                    <select name="stage" className="form-select" value={form.stage || 'IDEA'} onChange={handleChange}>
                                        {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">City of Operation</label>
                                    <select name="cityOfOperation" className="form-select" value={form.cityOfOperation || ''} onChange={handleChange}>
                                        <option value="">Select City</option>
                                        {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Company Type</label>
                                    <select name="companyType" className="form-select" value={form.companyType || ''} onChange={handleChange}>
                                        <option value="">Select Type</option>
                                        {COMPANY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Business Model</label>
                                    <select name="businessModel" className="form-select" value={form.businessModel || ''} onChange={handleChange}>
                                        <option value="">Select Model</option>
                                        {BUSINESS_MODELS.map(b => <option key={b} value={b}>{b}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
                                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                                <button type="button" className="btn btn-primary" onClick={goToStep2} style={{ minWidth: 140 }}>
                                    Continue →
                                </button>
                            </div>
                        </>
                    )}

                    {/* ═══════════════════════════════════════ STEP 2 ═══════════════════════════════════════ */}
                    {step === 2 && (
                        <>
                            {/* About */}
                            <SectionTitle icon="📝" title="About Your Startup" />
                            <div className="form-group">
                                <label className="form-label">
                                    Description <Req />
                                    <span style={{
                                        float: 'right', fontSize: 11, fontWeight: 'normal',
                                        color: descLen > 450 ? (descLen > 500 ? '#ff4444' : 'var(--amber)') : 'var(--text-3)'
                                    }}>
                                        {descLen}/500
                                    </span>
                                </label>
                                <textarea
                                    name="description" className="form-textarea" rows={4}
                                    value={form.description || ''} onChange={handleChange}
                                    placeholder="Tell us what you are building — your product, market problem, and vision..."
                                    maxLength={500} required
                                />
                            </div>

                            {/* Pitch Deck */}
                            <SectionTitle icon="📎" title="Pitch Deck" subtitle="PDF, PPT, or PPTX — max 50 MB" />
                            <div style={{
                                border: '2px dashed var(--border)', borderRadius: 12,
                                padding: 20, textAlign: 'center', marginBottom: 20,
                                background: 'rgba(255,255,255,0.015)', transition: 'border-color 0.2s'
                            }}>
                                {form.pitchDeckFileName ? (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                                        <span style={{ fontSize: 24 }}>📄</span>
                                        <span style={{ color: 'var(--teal)', fontWeight: 600, fontSize: 14 }}>
                                            {form.pitchDeckFileName}
                                        </span>
                                        <button type="button" className="btn btn-ghost"
                                            style={{ padding: '4px 10px', fontSize: 12, color: '#ff4444' }}
                                            onClick={removePitchDeck}>✕ Remove</button>
                                    </div>
                                ) : (
                                    <>
                                        <input ref={fileInputRef} type="file"
                                            accept=".pdf,.ppt,.pptx" onChange={handleFileSelect}
                                            style={{ display: 'none' }} />
                                        <button type="button" className="btn btn-ghost"
                                            style={{ padding: '10px 24px' }}
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={uploading}>
                                            {uploading ? '⏳ Uploading…' : '📤 Choose File'}
                                        </button>
                                        <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '8px 0 0' }}>
                                            Drag & drop or click to upload presentation
                                        </p>
                                    </>
                                )}
                            </div>

                            {/* ── Financial Details & Unit Economics ── */}
                            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18, marginTop: 10 }}>
                                <div style={{ marginBottom: 14 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ fontSize: 18 }}>📊</span>
                                        <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-1)' }}>
                                            Financial Details & Unit Economics
                                        </span>
                                        <span style={{ fontSize: 11, color: 'var(--teal)', background: 'rgba(76,201,240,0.1)', padding: '2px 8px', borderRadius: 4 }}>
                                            Powers AI Evaluation
                                        </span>
                                    </div>
                                    <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '4px 0 0 26px' }}>
                                        Idea-stage & pre-revenue startups can enter 0 or leave blank.
                                    </p>
                                </div>

                                {/* 1. Essential Financial Fields (Visible by Default) */}
                                <div style={{
                                    background: 'rgba(255,255,255,0.02)', padding: '18px 20px',
                                    borderRadius: 12, border: '1px solid var(--border)', marginBottom: 16
                                }}>
                                    <div className="grid-2">
                                        <div className="form-group">
                                            <label className="form-label">Monthly Revenue (₹)</label>
                                            <input name="monthlyRevenue" type="number" className="form-input"
                                                value={form.monthlyRevenue || ''} onChange={handleChange}
                                                placeholder="₹0 for pre-revenue / idea stage" />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">Monthly Expenses (₹)</label>
                                            <input name="monthlyExpenses" type="number" className="form-input"
                                                value={form.monthlyExpenses || ''} onChange={handleChange}
                                                placeholder="e.g. 50000" />
                                        </div>
                                    </div>

                                    <div className="grid-2">
                                        <div className="form-group">
                                            <label className="form-label">Pre-money Valuation (₹)</label>
                                            <input name="preMoneyValuation" type="number" className="form-input"
                                                value={form.preMoneyValuation || ''} onChange={handleChange}
                                                placeholder="e.g. 10000000" />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">Funding Required (₹)</label>
                                            <input name="fundingGoal" type="number" className="form-input"
                                                value={form.fundingGoal || ''} onChange={handleChange}
                                                placeholder="e.g. 5000000" />
                                        </div>
                                    </div>

                                    <div className="grid-2" style={{ marginBottom: 0 }}>
                                        <div className="form-group">
                                            <label className="form-label">Previous Funding Received (₹)</label>
                                            <input name="previousFundingReceived" type="number" className="form-input"
                                                value={form.previousFundingReceived || ''} onChange={handleChange}
                                                placeholder="₹0 if bootstrapped / first round" />
                                        </div>
                                        <div className="form-group">
                                            <label className="form-label">Number of Employees</label>
                                            <input name="employeeCount" type="number" className="form-input"
                                                value={form.employeeCount || ''} onChange={handleChange}
                                                placeholder="e.g. 2" />
                                        </div>
                                    </div>
                                </div>

                                {/* 2. Collapsible: Advanced Financial Metrics (Optional) */}
                                <div style={{
                                    border: '1px solid var(--border)', borderRadius: 12,
                                    overflow: 'hidden', background: 'rgba(255,255,255,0.015)'
                                }}>
                                    <button
                                        type="button"
                                        onClick={() => setShowAdvanced(!showAdvanced)}
                                        style={{
                                            width: '100%', padding: '14px 18px', display: 'flex',
                                            justifyContent: 'space-between', alignItems: 'center',
                                            background: showAdvanced ? 'rgba(255,255,255,0.03)' : 'transparent',
                                            border: 'none', cursor: 'pointer', textAlign: 'left',
                                            transition: 'background 0.2s'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                            <span style={{ fontSize: 15 }}>⚙️</span>
                                            <div>
                                                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-1)' }}>
                                                    Advanced Financial Metrics
                                                </span>
                                                <span style={{ fontSize: 11, color: 'var(--text-3)', marginLeft: 8 }}>
                                                    (Optional — for operational or scaling ventures)
                                                </span>
                                            </div>
                                        </div>
                                        <span style={{
                                            fontSize: 12, color: 'var(--teal)', fontWeight: 600,
                                            padding: '4px 10px', borderRadius: 6, background: 'rgba(76,201,240,0.08)'
                                        }}>
                                            {showAdvanced ? '▲ Hide Advanced' : '▼ Expand (10 Metrics)'}
                                        </span>
                                    </button>

                                    {showAdvanced && (
                                        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
                                            <p style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 14 }}>
                                                Fill in any metrics available to you. Missing fields will not be treated as zero or penalized.
                                            </p>

                                            <div className="grid-2">
                                                <div className="form-group">
                                                    <label className="form-label">Annual Revenue (₹)</label>
                                                    <input name="annualRevenue" type="number" className="form-input"
                                                        value={form.annualRevenue || ''} onChange={handleChange}
                                                        placeholder="e.g. 2400000" />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Annual Revenue Growth (%)</label>
                                                    <input name="annualRevenueGrowth" type="number" className="form-input"
                                                        value={form.annualRevenueGrowth || ''} onChange={handleChange}
                                                        placeholder="e.g. 35" />
                                                </div>
                                            </div>

                                            <div className="grid-2">
                                                <div className="form-group">
                                                    <label className="form-label">Net Profit / Loss (₹)</label>
                                                    <input name="netProfitLoss" type="number" className="form-input"
                                                        value={form.netProfitLoss || ''} onChange={handleChange}
                                                        placeholder="e.g. -50000" />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Break-even Status</label>
                                                    <select name="breakEvenStatus" className="form-select"
                                                        value={form.breakEvenStatus || 'Pre-Breakeven'} onChange={handleChange}>
                                                        <option value="Pre-Breakeven">Pre-Breakeven</option>
                                                        <option value="At-Breakeven">At Breakeven</option>
                                                        <option value="Post-Breakeven">Post-Breakeven (Profitable)</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div className="grid-2">
                                                <div className="form-group">
                                                    <label className="form-label">Cash Balance (₹)</label>
                                                    <input name="cashBalance" type="number" className="form-input"
                                                        value={form.cashBalance || ''} onChange={handleChange}
                                                        placeholder="e.g. 800000" />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Monthly Burn Rate (₹)</label>
                                                    <input name="monthlyBurnRate" type="number" className="form-input"
                                                        value={form.monthlyBurnRate || ''} onChange={handleChange}
                                                        placeholder="e.g. 100000" />
                                                </div>
                                            </div>

                                            <div className="grid-2">
                                                <div className="form-group">
                                                    <label className="form-label">Runway (Months)</label>
                                                    <input name="runwayMonths" type="number" className="form-input"
                                                        value={form.runwayMonths || ''} onChange={handleChange}
                                                        placeholder="e.g. 12" />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Debt / Liabilities (₹)</label>
                                                    <input name="debt" type="number" className="form-input"
                                                        value={form.debt || ''} onChange={handleChange}
                                                        placeholder="e.g. 0" />
                                                </div>
                                            </div>

                                            <div className="grid-2" style={{ marginBottom: 0 }}>
                                                <div className="form-group">
                                                    <label className="form-label">Customer Acquisition Cost (CAC) (₹)</label>
                                                    <input name="cac" type="number" className="form-input"
                                                        value={form.cac || ''} onChange={handleChange}
                                                        placeholder="e.g. 300" />
                                                </div>
                                                <div className="form-group">
                                                    <label className="form-label">Customer Lifetime Value (LTV) (₹)</label>
                                                    <input name="ltv" type="number" className="form-input"
                                                        value={form.ltv || ''} onChange={handleChange}
                                                        placeholder="e.g. 2400" />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
                                <button type="button" className="btn btn-ghost" onClick={() => { setStep(1); setError(''); }}>
                                    ← Back
                                </button>
                                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={loading} style={{ minWidth: 160 }}>
                                    {loading ? '⏳ Saving…' : startup?.id ? '✏️ Update Startup' : '🚀 Register Startup'}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>
        </div>
    );
}

/* ── Tiny helper components ─────────────────────────────────────────── */

function Req() {
    return <span style={{ color: 'var(--violet)', marginLeft: 2 }}>*</span>;
}

function SectionTitle({ icon, title, subtitle }) {
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            marginBottom: 14, marginTop: 8
        }}>
            <span style={{ fontSize: 18 }}>{icon}</span>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-1)' }}>{title}</span>
            {subtitle && (
                <span style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 'normal' }}>{subtitle}</span>
            )}
        </div>
    );
}
