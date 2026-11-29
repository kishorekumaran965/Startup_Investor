import React, { useEffect, useState } from 'react';
import { startupsApi, fundingAppApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import StartupRegistrationModal from '../components/StartupRegistrationModal';

export default function MyIdeasPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [ideas, setIdeas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [interestedMap, setInterestedMap] = useState({});
    const [expandedId, setExpandedId] = useState(null);

    const fetchIdeas = async () => {
        setLoading(true);
        try {
            const all = await startupsApi.getAll();
            const mine = all.filter(s => s.userId === user?.id || s.founder?.id === user?.id);
            setIdeas(mine);

            // Fetch interest counts for each idea
            try {
                const apps = await fundingAppApi.getAll();
                const counts = {};
                mine.forEach(i => {
                    counts[i.id] = apps.filter(a => a.startup?.id === i.id).length;
                });
                setInterestedMap(counts);
            } catch {
                // If funding applications fail to load, proceed without counts
            }
        } catch (e) {
            console.error('Failed to load ideas:', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchIdeas();
    }, [user?.id]);

    const handleSave = async (form) => {
        if (form.id) {
            await startupsApi.update(form.id, form);
        } else {
            await startupsApi.create(form);
        }
        fetchIdeas();
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this idea? This cannot be undone.')) return;
        try {
            await startupsApi.delete(id);
            setIdeas(prev => prev.filter(i => i.id !== id));
        } catch (e) {
            alert('Failed to delete: ' + e.message);
        }
    };

    const stageColors = {
        IDEA: 'badge-amber',
        MVP: 'badge-cyan',
        GROWTH: 'badge-green',
        SCALING: 'badge-violet',
    };

    return (
        <div className="page-container">
            {showModal && (
                <StartupRegistrationModal
                    startup={selected}
                    onClose={() => { setShowModal(false); setSelected(null); }}
                    onSave={handleSave}
                />
            )}

            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
                <div>
                    <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span>💡</span> My Startup Ideas
                    </h1>
                    <p style={{ color: 'var(--text-3)', fontSize: 14, margin: '4px 0 0' }}>
                        Manage your venture concepts, explore interest, and track your startup portfolio.
                    </p>
                </div>
                <button
                    className="btn btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                    onClick={() => { setSelected(null); setShowModal(true); }}
                >
                    <span>+</span> Register Startup / Idea
                </button>
            </div>

            {/* Ideas List */}
            {loading ? (
                <div className="loading-screen"><div className="spinner" /><p>Loading ideas...</p></div>
            ) : ideas.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon">💡</div>
                    <h3>No startup ideas yet</h3>
                    <p>Register your first startup venture or concept to begin connecting with investors.</p>
                    <button
                        className="btn btn-primary"
                        style={{ marginTop: 16 }}
                        onClick={() => { setSelected(null); setShowModal(true); }}
                    >
                        Register New Startup
                    </button>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 20 }}>
                    {ideas.map((idea) => {
                        const isExpanded = expandedId === idea.id;
                        const interestCount = interestedMap[idea.id] || 0;
                        return (
                            <div
                                key={idea.id}
                                className="card"
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    transition: 'border-color 0.2s',
                                    position: 'relative',
                                }}
                            >
                                <div>
                                    {/* Top Row: Stage & Sector */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <span className={`badge ${stageColors[idea.stage] || 'badge-amber'}`} style={{ fontSize: 11 }}>
                                            {idea.stage || 'IDEA'}
                                        </span>
                                        <span style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 500 }}>
                                            {idea.industry || 'Technology'}
                                        </span>
                                    </div>

                                    {/* Idea Name */}
                                    <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px', color: 'var(--text-1)' }}>
                                        {idea.name}
                                    </h3>

                                    {/* Description */}
                                    <p style={{
                                        color: 'var(--text-2)',
                                        fontSize: 13,
                                        lineHeight: 1.6,
                                        marginBottom: 16,
                                        display: '-webkit-box',
                                        WebkitLineClamp: isExpanded ? 'unset' : 3,
                                        WebkitBoxOrient: 'vertical',
                                        overflow: 'hidden',
                                    }}>
                                        {idea.description || 'No description provided.'}
                                    </p>
                                    {idea.description && idea.description.length > 140 && (
                                        <button
                                            type="button"
                                            onClick={() => setExpandedId(isExpanded ? null : idea.id)}
                                            style={{ background: 'none', border: 'none', color: 'var(--teal)', fontSize: 12, cursor: 'pointer', padding: 0, marginBottom: 12 }}
                                        >
                                            {isExpanded ? 'Show less ▲' : 'Read more ▼'}
                                        </button>
                                    )}

                                    {/* Key Details pill row */}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                                        {idea.fundingGoal && (
                                            <span style={{
                                                fontSize: 12,
                                                padding: '4px 8px',
                                                borderRadius: 6,
                                                background: 'rgba(76,201,240,0.1)',
                                                color: 'var(--teal)',
                                                fontWeight: 600
                                            }}>
                                                Goal: ₹{Number(idea.fundingGoal).toLocaleString('en-IN')}
                                            </span>
                                        )}
                                        {idea.companyValuation && (
                                            <span style={{
                                                fontSize: 12,
                                                padding: '4px 8px',
                                                borderRadius: 6,
                                                background: 'rgba(255,255,255,0.05)',
                                                color: 'var(--text-2)'
                                            }}>
                                                Val: ₹{Number(idea.companyValuation).toLocaleString('en-IN')}
                                            </span>
                                        )}
                                        {interestCount > 0 && (
                                            <span style={{
                                                fontSize: 12,
                                                padding: '4px 8px',
                                                borderRadius: 6,
                                                background: 'rgba(247,37,133,0.12)',
                                                color: 'var(--violet)',
                                                fontWeight: 600
                                            }}>
                                                🎯 {interestCount} Interested
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Actions footer */}
                                <div style={{
                                    display: 'flex',
                                    gap: 8,
                                    borderTop: '1px solid var(--border)',
                                    paddingTop: 12,
                                    marginTop: 8,
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                }}>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button
                                            className="btn btn-ghost"
                                            style={{ fontSize: 12, padding: '4px 10px' }}
                                            onClick={() => { setSelected(idea); setShowModal(true); }}
                                        >
                                            ✏️ Edit
                                        </button>
                                        <button
                                            className="btn btn-ghost"
                                            style={{ fontSize: 12, padding: '4px 10px', color: '#ff4d4d' }}
                                            onClick={() => handleDelete(idea.id)}
                                        >
                                            🗑 Delete
                                        </button>
                                    </div>
                                    <button
                                        className="btn btn-secondary"
                                        style={{ fontSize: 12, padding: '4px 12px' }}
                                        onClick={() => navigate('/timeline')}
                                    >
                                        ⏱️ Timeline
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
