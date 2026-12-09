import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import StartupsPage from './pages/StartupsPage';
import MyIdeasPage from './pages/MyIdeasPage';
import ExplorePage from './pages/ExplorePage';
import MyInvestmentsPage from './pages/MyInvestmentsPage';
import MentorsPage from './pages/MentorsPage';
import ResearchPage from './pages/ResearchPage';
import MessagesPage from './pages/MessagesPage';
import FundingApplicationsPage from './pages/FundingApplicationsPage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import UsersPage from './pages/UsersPage';
import AdminPanelPage from './pages/AdminPanelPage';
import DocumentVaultPage from './pages/DocumentVaultPage';
import ForumPage from './pages/ForumPage';
import ProfilePage from './pages/ProfilePage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import UserProfileViewPage from './pages/UserProfileViewPage';
import StartupTimelinePage from './pages/StartupTimelinePage';
import AiAdvisorPage from './pages/AiAdvisorPage';
import FinancialManagementPage from './pages/FinancialManagementPage';
import FinancialIntelligencePage from './pages/FinancialIntelligencePage';

// Spinner for initial auth check
function SplashLoader() {
    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#080c14' }}>
            <div style={{ textAlign: 'center' }}>
                <div style={{
                    width: 56, height: 56, borderRadius: 12,
                    background: 'linear-gradient(145deg, #7c6fcd, #3fb9c5)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    margin: '0 auto 20px',
                }}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                    </svg>
                </div>
                <div className="spinner" />
                <p style={{ color: 'var(--text-2)', marginTop: 16, fontSize: 14 }}>Loading VentureHub...</p>
            </div>
        </div>
    );
}

// Protected layout with sidebar
function AppLayout() {
    const { isAuthenticated, loading } = useAuth();
    const { pathname } = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);

    // Auto-close sidebar on mobile when navigating
    React.useEffect(() => {
        setIsSidebarOpen(false);
    }, [pathname]);

    if (loading) return <SplashLoader />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    return (
        <div className="app-layout">
            <div className={`sidebar-overlay ${isSidebarOpen ? 'mobile-open' : ''}`} onClick={() => setIsSidebarOpen(false)} />
            <Sidebar isOpen={isSidebarOpen} />
            <div className="main-wrapper" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <TopBar onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />
                <main className="main-content" style={{ flex: 1 }}>
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

// Admin-only route
function AdminRoute() {
    const { user } = useAuth();
    if (user?.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
    return <Outlet />;
}

// Role-specific route
function RoleRoute({ roles }) {
    const { user } = useAuth();
    if (!roles.includes(user?.role)) return <Navigate to="/dashboard" replace />;
    return <Outlet />;
}

// Public route - redirect to dashboard if already logged in
function PublicRoute({ children }) {
    const { isAuthenticated, loading } = useAuth();
    if (loading) return <SplashLoader />;
    if (isAuthenticated) return <Navigate to="/dashboard" replace />;
    return children;
}

function AppRoutes() {
    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
            <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />

            {/* Protected Routes */}
            <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />

                {/* Startups - founders, investors & admin */}
                <Route element={<RoleRoute roles={['STARTUP', 'ADMIN', 'INVESTOR']} />}>
                    <Route path="/startups" element={<StartupsPage />} />
                </Route>

                {/* My Ideas - founders only */}
                <Route element={<RoleRoute roles={['STARTUP']} />}>
                    <Route path="/my-ideas" element={<MyIdeasPage />} />
                </Route>

                {/* Explore - investors */}
                <Route element={<RoleRoute roles={['INVESTOR']} />}>
                    <Route path="/explore" element={<ExplorePage />} />
                </Route>

                {/* My Investments - investors only */}
                <Route element={<RoleRoute roles={['INVESTOR']} />}>
                    <Route path="/my-investments" element={<MyInvestmentsPage />} />
                </Route>

                {/* Common routes for all authenticated users */}
                <Route path="/timeline" element={<StartupTimelinePage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/funding-applications" element={<FundingApplicationsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/document-vault" element={<DocumentVaultPage />} />
                <Route path="/forum" element={<ForumPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/change-password" element={<ChangePasswordPage />} />
                <Route path="/users/:userId" element={<UserProfileViewPage />} />

                {/* AI Advisor - startup founders, investors, and admin */}
                <Route element={<RoleRoute roles={['STARTUP', 'INVESTOR', 'ADMIN']} />}>
                    <Route path="/ai-advisor" element={<AiAdvisorPage />} />
                </Route>
                {/* Financial Management - startup founders and admin */}
                <Route element={<RoleRoute roles={['STARTUP', 'ADMIN']} />}>
                    <Route path="/financials" element={<FinancialManagementPage />} />
                    <Route path="/financial-intelligence" element={<FinancialIntelligencePage />} />
                </Route>

                {/* AI Advisor - STARTUP and ADMIN */}
                <Route element={<RoleRoute roles={['STARTUP', 'ADMIN']} />}>
                    <Route path="/ai-advisor" element={<AiAdvisorPage />} />
                </Route>

                {/* Admin-only */}
                <Route element={<AdminRoute />}>
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/admin-panel" element={<AdminPanelPage />} />
                </Route>
            </Route>

            {/* Default redirect */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
    );
}

export default function App() {
    return (
        <ThemeProvider>
            <AuthProvider>
                <Router>
                    <AppRoutes />
                </Router>
            </AuthProvider>
        </ThemeProvider>
    );
}
