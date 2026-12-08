import React, { useState, useEffect, useRef } from 'react';
import { financialDocumentsApi } from '../api';

const STATUS_BADGE = {
    UPLOADED: 'badge-cyan',
    PROCESSING: 'badge-amber',
    EXTRACTING: 'badge-amber',
    VERIFICATION_REQUIRED: 'badge-violet',
    APPROVED: 'badge-green',
    FAILED: 'badge-danger',
    CANCELLED: 'badge-purple',
};

export default function FinancialDocumentExtractorPanel({ startupId, onApproved }) {
    const fileInputRef = useRef(null);
    const [selectedFiles, setSelectedFiles] = useState([]);
    const [dragActive, setDragActive] = useState(false);
    const [stage, setStage] = useState(''); // '', 'UPLOADED', 'PROCESSING', 'EXTRACTING', 'VERIFICATION_REQUIRED', 'APPROVED', 'FAILED'
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const [documents, setDocuments] = useState([]);
    const [activeExtraction, setActiveExtraction] = useState(null);
    const [reviewFields, setReviewFields] = useState([]);
    const [targetMonth, setTargetMonth] = useState(new Date().toISOString().slice(0, 7));
    const [overwriteMonth, setOverwriteMonth] = useState(false);

    const loadDocumentsAndPending = async () => {
        if (!startupId) return;
        try {
            const [docs, exts] = await Promise.all([
                financialDocumentsApi.getDocuments(startupId).catch(() => []),
                financialDocumentsApi.getExtractions(startupId).catch(() => []),
            ]);
            setDocuments(Array.isArray(docs) ? docs : []);
            const pending = Array.isArray(exts) ? exts.find((e) => e.status === 'VERIFICATION_REQUIRED') : null;
            if (pending) {
                const details = await financialDocumentsApi.getExtractionDetails(pending.id);
                setActiveExtraction(details);
                setReviewFields(details.fields || []);
                setTargetMonth(details.targetRecordMonth || new Date().toISOString().slice(0, 7));
                setStage('VERIFICATION_REQUIRED');
            }
        } catch {
            // ignore initial load errors
        }
    };

    useEffect(() => {
        setActiveExtraction(null);
        setReviewFields([]);
        setStage('');
        loadDocumentsAndPending();
    }, [startupId]);

    const handleFilesChosen = (fileList) => {
        const arr = Array.from(fileList || []);
        if (arr.length === 0) return;
        setSelectedFiles((prev) => [...prev, ...arr]);
        setError('');
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragActive(false);
        handleFilesChosen(e.dataTransfer.files);
    };

    const removeSelectedFile = (idx) => {
        setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleUploadAndExtract = async () => {
        if (selectedFiles.length === 0) return;
        setUploading(true);
        setError('');
        setStage('UPLOADED');
        try {
            setTimeout(() => setStage((s) => (s === 'UPLOADED' ? 'EXTRACTING' : s)), 350);
            const details = await financialDocumentsApi.uploadAndExtract(startupId, selectedFiles);
            setActiveExtraction(details);
            setReviewFields((details.fields || []).map((f) => ({ ...f, approvalStatus: 'APPROVED' })));
            setTargetMonth(details.targetRecordMonth || new Date().toISOString().slice(0, 7));
            setSelectedFiles([]);
            setStage('VERIFICATION_REQUIRED');
            const docs = await financialDocumentsApi.getDocuments(startupId).catch(() => []);
            setDocuments(Array.isArray(docs) ? docs : []);
        } catch (err) {
            setStage('FAILED');
            setError(err.message || 'Document extraction failed.');
        } finally {
            setUploading(false);
        }
    };

    const updateFieldValue = (id, val) => {
        setReviewFields((prev) => prev.map((f) => (f.id === id ? { ...f, editedValue: val } : f)));
    };

    const toggleFieldStatus = (id) => {
        setReviewFields((prev) =>
            prev.map((f) =>
                f.id === id
                    ? { ...f, approvalStatus: f.approvalStatus === 'REJECTED' ? 'APPROVED' : 'REJECTED' }
                    : f
            )
        );
    };

    const handleApproveAndSave = async () => {
        if (!activeExtraction) return;
        setSaving(true);
        setError('');
        try {
            const payload = {
                targetRecordMonth: targetMonth,
                overwriteExistingMonth: overwriteMonth,
                fields: reviewFields.map((f) => ({
                    id: f.id,
                    metricKey: f.metricKey,
                    value: Number(f.editedValue),
                    approvalStatus: f.approvalStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED',
                })),
            };
            await financialDocumentsApi.approveExtraction(activeExtraction.extractionId, payload);
            setStage('APPROVED');
            setActiveExtraction(null);
            setReviewFields([]);
            loadDocumentsAndPending();
            if (onApproved) onApproved();
        } catch (err) {
            setError(err.message || 'Failed to save approved financial data.');
        } finally {
            setSaving(false);
        }
    };

    const handleCancelExtraction = async () => {
        if (!activeExtraction) return;
        try {
            await financialDocumentsApi.cancelExtraction(activeExtraction.extractionId);
            setActiveExtraction(null);
            setReviewFields([]);
            setStage('');
            loadDocumentsAndPending();
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div style={{ marginBottom: 24 }}>
            {/* 1. Upload Financial Documents */}
            <div className="card" style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                    <div>
                        <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>
                            📄 AI Financial Document Extraction
                        </h3>
                        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
                            Upload PDF, Excel (.xlsx/.xls), CSV, Word (.docx), or scanned images (.png/.jpg). All extracted values require your verification before saving.
                        </p>
                    </div>
                    {stage && (
                        <span className={`badge ${STATUS_BADGE[stage] || 'badge-cyan'}`}>
                            Status: {stage.replace(/_/g, ' ')}
                        </span>
                    )}
                </div>

                {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>⚠ {error}</div>}

                {/* Drag & Drop Zone */}
                <div
                    onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                        border: `2px dashed ${dragActive ? 'var(--teal)' : 'var(--border)'}`,
                        background: dragActive ? 'rgba(76, 201, 240, 0.06)' : 'rgba(255,255,255,0.015)',
                        borderRadius: 12,
                        padding: '26px 20px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                    }}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg"
                        style={{ display: 'none' }}
                        onChange={(e) => handleFilesChosen(e.target.files)}
                    />
                    <div style={{ fontSize: 28, marginBottom: 6 }}>📤</div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-1)' }}>
                        Drag & drop financial statements here, or click to browse
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                        Supports PDF, XLSX, XLS, CSV, DOCX, PNG, JPG (up to 25 MB per file, multiple files supported)
                    </div>
                </div>

                {selectedFiles.length > 0 && (
                    <div style={{ marginTop: 14 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                            {selectedFiles.map((f, idx) => (
                                <span
                                    key={idx}
                                    style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 8,
                                        padding: '6px 12px', borderRadius: 8, fontSize: 12,
                                        background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)'
                                    }}
                                >
                                    📎 {f.name} ({(f.size / 1024).toFixed(1)} KB)
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); removeSelectedFile(idx); }}
                                        style={{ background: 'none', border: 'none', color: '#ff4d4d', cursor: 'pointer', fontWeight: 700 }}
                                    >
                                        ✕
                                    </button>
                                </span>
                            ))}
                        </div>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleUploadAndExtract}
                            disabled={uploading}
                        >
                            {uploading ? '⏳ Extracting Financial Data…' : `⚡ Extract Data from ${selectedFiles.length} File(s)`}
                        </button>
                    </div>
                )}
            </div>

            {/* 4 & 5. Financial Data Verification & Review Screen */}
            {activeExtraction && (
                <div className="card" style={{ marginBottom: 20, borderLeft: '3px solid var(--violet)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                        <div>
                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>
                                🔍 Financial Data Verification & Review (Extraction #{activeExtraction.extractionId})
                            </h3>
                            <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>
                                Review, edit, approve, or reject extracted values before saving to MySQL.
                            </p>
                        </div>

                        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                            <div>
                                <label className="form-label" style={{ fontSize: 10, marginBottom: 2 }}>Target Period (YYYY-MM)</label>
                                <input
                                    type="month"
                                    className="form-input"
                                    style={{ padding: '6px 10px', fontSize: 12 }}
                                    value={targetMonth}
                                    onChange={(e) => setTargetMonth(e.target.value)}
                                />
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-2)', cursor: 'pointer', marginTop: 14 }}>
                                <input
                                    type="checkbox"
                                    checked={overwriteMonth}
                                    onChange={(e) => setOverwriteMonth(e.target.checked)}
                                />
                                Overwrite if period exists
                            </label>
                        </div>
                    </div>

                    {/* Warnings */}
                    {activeExtraction.warnings?.length > 0 && (
                        <div style={{ padding: 10, borderRadius: 8, background: 'rgba(252,163,17,0.1)', border: '1px solid rgba(252,163,17,0.3)', marginBottom: 12, fontSize: 12, color: 'var(--amber)' }}>
                            {activeExtraction.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
                        </div>
                    )}

                    {/* 7. Conflicting Data */}
                    {activeExtraction.conflicts?.length > 0 && (
                        <div style={{ padding: 12, borderRadius: 8, background: 'rgba(247,37,133,0.08)', border: '1px solid rgba(247,37,133,0.3)', marginBottom: 14, fontSize: 12 }}>
                            <strong style={{ color: 'var(--violet)' }}>⚡ Conflicting Values Detected Across Documents:</strong>
                            {activeExtraction.conflicts.map((c, idx) => (
                                <div key={idx} style={{ marginTop: 4, color: 'var(--text-2)' }}>
                                    • <strong>{c.metricLabel}</strong>:{' '}
                                    {c.candidates.map((cand, ci) => (
                                        <span key={ci} style={{ marginRight: 10 }}>
                                            ₹{Number(cand.value).toLocaleString('en-IN')} ({cand.sourceDocument})
                                        </span>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Extracted Fields Table */}
                    {reviewFields.length === 0 ? (
                        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                            No recognizable financial metrics were extracted from the uploaded file(s).
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto', marginBottom: 16 }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                        <th style={{ padding: '10px 12px' }}>Financial Metric</th>
                                        <th style={{ padding: '10px 12px' }}>Extracted Value (Editable)</th>
                                        <th style={{ padding: '10px 12px' }}>Source Document</th>
                                        <th style={{ padding: '10px 12px' }}>Period</th>
                                        <th style={{ padding: '10px 12px' }}>Confidence</th>
                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {reviewFields.map((f) => {
                                        const rejected = f.approvalStatus === 'REJECTED';
                                        return (
                                            <tr key={f.id} style={{ borderBottom: '1px solid var(--border)', opacity: rejected ? 0.45 : 1 }}>
                                                <td style={{ padding: '10px 12px' }}>
                                                    <div style={{ fontWeight: 700 }}>{f.metricLabel}</div>
                                                    <div style={{ fontSize: 10, color: 'var(--text-3)' }}>{f.category}</div>
                                                </td>
                                                <td style={{ padding: '10px 12px' }}>
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        className="form-input"
                                                        style={{ maxWidth: 160, padding: '5px 8px', fontSize: 12 }}
                                                        value={f.editedValue ?? ''}
                                                        disabled={rejected}
                                                        onChange={(e) => updateFieldValue(f.id, e.target.value)}
                                                    />
                                                    {f.originalValue && (
                                                        <div style={{ fontSize: 10, color: 'var(--text-3)', marginTop: 2 }}>
                                                            Raw: {f.originalValue}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '10px 12px' }}>
                                                    <div>{f.sourceDocumentName}</div>
                                                    <span className="badge badge-cyan" style={{ fontSize: 9 }}>{f.statementType}</span>
                                                </td>
                                                <td style={{ padding: '10px 12px' }}>
                                                    {f.reportingPeriod} <span style={{ fontSize: 10, color: 'var(--text-3)' }}>({f.granularity})</span>
                                                </td>
                                                <td style={{ padding: '10px 12px', color: 'var(--teal)', fontWeight: 600 }}>
                                                    {Math.round((f.confidence || 0.8) * 100)}%
                                                </td>
                                                <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                    <button
                                                        type="button"
                                                        className={`btn ${rejected ? 'btn-secondary' : 'btn-ghost'}`}
                                                        style={{ padding: '4px 10px', fontSize: 11 }}
                                                        onClick={() => toggleFieldStatus(f.id)}
                                                    >
                                                        {rejected ? 'Restore' : 'Reject'}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* 6. Missing Information */}
                    {activeExtraction.missingFields?.length > 0 && (
                        <div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', marginBottom: 16, fontSize: 11, color: 'var(--text-3)' }}>
                            <strong>Missing Core Metrics (not found in uploaded files):</strong>{' '}
                            {activeExtraction.missingFields.map((m) => m.metricLabel).join(' · ')}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                        <button type="button" className="btn btn-secondary" onClick={handleCancelExtraction}>
                            Cancel Extraction
                        </button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleApproveAndSave}
                            disabled={saving || reviewFields.filter((f) => f.approvalStatus !== 'REJECTED').length === 0}
                        >
                            {saving ? '⏳ Saving…' : '✓ Approve and Save Financial Data'}
                        </button>
                    </div>
                </div>
            )}

            {/* 2. Uploaded Documents History */}
            {documents.length > 0 && (
                <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
                    <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 700, fontSize: 14 }}>
                        🗂️ Uploaded Financial Documents ({documents.length})
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-3)' }}>
                                <th style={{ padding: '10px 16px' }}>File Name</th>
                                <th style={{ padding: '10px 16px' }}>Classification</th>
                                <th style={{ padding: '10px 16px' }}>Period</th>
                                <th style={{ padding: '10px 16px' }}>Currency</th>
                                <th style={{ padding: '10px 16px' }}>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {documents.map((d) => (
                                <tr key={d.id} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '10px 16px', fontWeight: 600 }}>{d.fileName}</td>
                                    <td style={{ padding: '10px 16px' }}>{d.statementType || '—'}</td>
                                    <td style={{ padding: '10px 16px', color: 'var(--text-3)' }}>{d.reportingPeriod || '—'}</td>
                                    <td style={{ padding: '10px 16px' }}>{d.currency || 'INR'}</td>
                                    <td style={{ padding: '10px 16px' }}>
                                        <span className={`badge ${STATUS_BADGE[d.status] || 'badge-cyan'}`} style={{ fontSize: 10 }}>
                                            {d.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
