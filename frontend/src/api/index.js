const BASE_URL = '/api';

const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}),
    };
};

const handleResponse = async (res) => {
    if (res.status === 401) {
        if (res.url && res.url.includes('/auth/login')) {
            const text = await res.text();
            throw new Error(text || 'Invalid email or password');
        }
        
        console.warn('Unauthorized request detected. Clearing session...');
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        // Only redirect if not already on the login page to avoid loops
        if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
            window.location.href = '/login';
        }
        throw new Error('Your session has expired. Please log in again.');
    }
    if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
    }
    const ct = res.headers.get('content-type');
    if (ct && ct.includes('application/json')) return res.json();
    return res.text();
};

export const api = {
    get: (path) => fetch(`${BASE_URL}${path}`, { headers: getHeaders() }).then(handleResponse),
    post: (path, body) => fetch(`${BASE_URL}${path}`, {
        method: 'POST',
        headers: getHeaders(),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    }).then(handleResponse),
    put: (path, body) => fetch(`${BASE_URL}${path}`, {
        method: 'PUT',
        headers: getHeaders(),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    }).then(handleResponse),
    del: (path) => fetch(`${BASE_URL}${path}`, { method: 'DELETE', headers: getHeaders() }).then(handleResponse),
};

// Auth
export const authApi = {
    login: (data) => api.post('/auth/login', data),
    register: (data) => api.post('/auth/register', data),
};

// Users
export const usersApi = {
    getAll: () => api.get('/users'),
    getById: (id) => api.get(`/users/${id}`),
    getProjects: (id) => api.get(`/users/${id}/projects`),
    getStartups: (id) => api.get(`/users/${id}/startups`),
    update: (id, data) => api.put(`/users/${id}`, data),
    delete: (id, reason = '') => api.del(`/users/${id}${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`),
};

// Startups
export const startupsApi = {
    getAll: () => api.get('/startups'),
    getById: (id) => api.get(`/startups/${id}`),
    create: (data) => api.post('/startups', data),
    update: (id, data) => api.put(`/startups/${id}`, data),
    delete: (id) => api.del(`/startups/${id}`),
    getFundings: (id) => api.get(`/startups/${id}/fundings`),
    assignMentor: (id, mentorId) => api.put(`/startups/${id}/mentor/${mentorId}`),
    evaluateAi: (id) => api.post(`/startups/${id}/evaluate-ai`),
    uploadPitchDeck: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        const token = localStorage.getItem('token');
        return fetch(`${BASE_URL}/startups/upload-pitch-deck`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token.trim()}` } : {},
            body: formData,
        }).then(handleResponse);
    },
};

// Funding Applications
export const fundingAppApi = {
    getAll: () => api.get('/funding-applications'),
    apply: (data) => api.post('/funding-applications', data),
    getByInvestor: (id) => api.get(`/funding-applications/investor/${id}`),
    getByStartup: (id) => api.get(`/funding-applications/startup/${id}`),
    updateStatus: (id, status) => fetch(`${BASE_URL}/funding-applications/${id}/status?status=${status}`, { method: 'PUT', headers: getHeaders() }).then(handleResponse),
};

// Fundings & Rounds
export const fundingsApi = {
    getAll: () => api.get('/fundings'),
    getById: (id) => api.get(`/fundings/${id}`),
    create: (data) => api.post('/fundings', data),
    update: (id, data) => api.put(`/fundings/${id}`, data),
    delete: (id) => api.del(`/fundings/${id}`),
};

// Investments
export const investmentsApi = {
    getAll: () => api.get('/investments'),
    getById: (id) => api.get(`/investments/${id}`),
    create: (data) => api.post('/investments', data),
    update: (id, data) => api.put(`/investments/${id}`, data),
    delete: (id) => api.del(`/investments/${id}`),
};

// Notifications
export const notificationsApi = {
    getByUser: (userId) => api.get(`/notifications/user/${userId}`),
    getUnread: (userId) => api.get(`/notifications/user/${userId}/unread`),
    markRead: (id) => api.put(`/notifications/${id}/read`),
    markAllRead: (userId) => api.put(`/notifications/user/${userId}/read-all`),
    broadcastAnnouncement: (message) => fetch(`${BASE_URL}/notifications/broadcast?message=${encodeURIComponent(message)}`, { method: 'POST', headers: getHeaders() }).then(handleResponse),
    broadcastToRole: (message, role) => fetch(`${BASE_URL}/notifications/broadcast-by-role?message=${encodeURIComponent(message)}&role=${role}`, { method: 'POST', headers: getHeaders() }).then(handleResponse),
};


// Messages
export const messagesApi = {
    send: (data) => api.post('/messages', data),
    getConversation: (otherUserId) => api.get(`/messages/conversation/${otherUserId}`),
    getRecentConversations: () => api.get('/messages/recent-conversations'),
    markRead: (id) => api.put(`/messages/${id}/read`),
};

// Mentors
export const mentorsApi = {
    getAll: () => api.get('/mentors'),
    getById: (id) => api.get(`/mentors/${id}`),
    getByUserId: (userId) => api.get(`/mentors/user/${userId}`),
    create: (data) => api.post('/mentors', data),
    update: (id, data) => api.put(`/mentors/${id}`, data),
    delete: (id) => api.del(`/mentors/${id}`),
    approve: (id, status) => fetch(`${BASE_URL}/mentors/${id}/approve?status=${status}`, { method: 'PUT', headers: getHeaders() }).then(handleResponse),
    getPending: () => api.get('/mentors/pending'),
};

// Mentorship Requests (the new flow)
export const mentorshipRequestsApi = {
    create: (startupId, mentorId, message = '') => api.post(`/mentorship-requests/startup/${startupId}/mentor/${mentorId}?message=${encodeURIComponent(message)}`),
    getForMentor: (userId) => api.get(`/mentorship-requests/mentor/${userId}`),
    getForStartup: (userId) => api.get(`/mentorship-requests/startup/${userId}`),
    updateStatus: (requestId, status) => fetch(`${BASE_URL}/mentorship-requests/${requestId}/status?status=${status}`, { method: 'PUT', headers: getHeaders() }).then(handleResponse),
};

// Research Projects
export const projectsApi = {
    getAll: () => api.get('/projects'),
    getByResearcher: (userId) => api.get(`/projects/researcher/${userId}`),
    getById: (id) => api.get(`/projects/${id}`),

    create: (data) => api.post('/projects', data),
    update: (id, data) => api.put(`/projects/${id}`, data),
    delete: (id) => api.del(`/projects/${id}`),
    getPatents: (id) => api.get(`/projects/${id}/patents`),
};

// Patents
export const patentsApi = {
    create: (data) => api.post('/patents', data),
    update: (id, data) => api.put(`/patents/${id}`, data),
    delete: (id) => api.del(`/patents/${id}`),
};

// Investor Profiles

export const investorProfilesApi = {
    getByUserId: (userId) => api.get(`/investor-profiles/user/${userId}`),
    updateByUserId: (userId, data) => api.put(`/investor-profiles/user/${userId}`, data),
    getMatchingStartups: (userId) => api.get(`/investor-profiles/user/${userId}/matching-startups`),
};

// Documents (Vault)
export const documentsApi = {
    upload: (formData) => fetch(`${BASE_URL}/documents/upload`, {
        method: 'POST',
        headers: {
            ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token').trim()}` } : {}),
        },
        body: formData
    }).then(handleResponse),
    getByStartup: (startupId) => api.get(`/documents/startup/${startupId}`),
    delete: (documentId) => api.del(`/documents/${documentId}`),
    download: (documentId, userId) => {
        const token = localStorage.getItem('token');
        const url = `${BASE_URL}/documents/download/${documentId}?userId=${userId}`;
        return fetch(url, {
            headers: {
                ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}),
            }
        }).then(res => {
            if (!res.ok) throw new Error('Download failed');
            return res.blob();
        });
    },
    grantPermission: (data) => api.post('/documents/permissions/grant', data),
    revokePermission: (documentId, investorId) => api.del(`/documents/permissions/revoke?documentId=${documentId}&investorId=${investorId}`),
    getSharedForInvestor: (investorId) => api.get(`/documents/shared/${investorId}`),
};

// Feedback & Reputation
export const feedbackApi = {
    leave: (data) => api.post('/feedback', data),
    update: (id, data) => api.put(`/feedback/${id}`, data),
    getForTarget: (targetId, type) => api.get(`/feedback/target/${targetId}?type=${type}`),
    delete: (id) => api.del(`/feedback/${id}`),
};

// Forums
export const forumApi = {
    createPost: (data) => api.post('/forum/posts', data),
    getPosts: (category) => api.get(`/forum/posts${category ? `?category=${encodeURIComponent(category)}` : ''}`),
    getPost: (id) => api.get(`/forum/posts/${id}`),
    addComment: (data) => api.post('/forum/comments', data),
    getComments: (postId) => api.get(`/forum/posts/${postId}/comments`),
};

// Cap Table
export const capTableApi = {
    getForStartup: (startupId) => api.get(`/captable/startup/${startupId}`),
};

// AI Business Advisor (RAG)
export const aiApi = {
    // Documents
    uploadDocument: (startupId, name, file) => {
        const formData = new FormData();
        formData.append('startupId', startupId);
        formData.append('name', name);
        formData.append('file', file);
        const token = localStorage.getItem('token');
        return fetch(`${BASE_URL}/ai/documents/upload`, {
            method: 'POST',
            headers: { ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}) },
            body: formData,
        }).then(handleResponse);
    },
    getDocuments: (startupId) => api.get(`/ai/documents/startup/${startupId}`),
    deleteDocument: (docId) => api.del(`/ai/documents/${docId}`),

    // Chat
    chat: (data) => api.post('/ai/chat', data),
    getConversations: (startupId) => api.get(`/ai/conversations${startupId ? `?startupId=${startupId}` : ''}`),
    getConversation: (id) => api.get(`/ai/conversations/${id}`),
    deleteConversation: (id) => api.del(`/ai/conversations/${id}`),
};

// Financial Management Module
export const financialApi = {
    getOverview: (startupId, period = 'ALL') => api.get(`/financial/overview/${startupId}?period=${period}`),
    updateOpeningBalance: (startupId, initialCashBalance) => api.put(`/financial/opening-balance/${startupId}`, { initialCashBalance }),

    // Income
    getIncomes: (startupId) => api.get(`/financial/income/${startupId}`),
    addIncome: (data) => api.post('/financial/income', data),
    updateIncome: (id, data) => api.put(`/financial/income/${id}`, data),
    deleteIncome: (id) => api.del(`/financial/income/${id}`),

    // Expenses
    getExpenses: (startupId) => api.get(`/financial/expenses/${startupId}`),
    addExpense: (data) => api.post('/financial/expenses', data),
    updateExpense: (id, data) => api.put(`/financial/expenses/${id}`, data),
    deleteExpense: (id) => api.del(`/financial/expenses/${id}`),
    uploadReceipt: (expenseId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        const token = localStorage.getItem('token');
        return fetch(`${BASE_URL}/financial/expenses/${expenseId}/receipt`, {
            method: 'POST',
            headers: { ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}) },
            body: formData,
        }).then(handleResponse);
    },
    downloadReceipt: (expenseId) => {
        const token = localStorage.getItem('token');
        return fetch(`${BASE_URL}/financial/expenses/${expenseId}/receipt`, {
            headers: { ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}) },
        }).then(res => {
            if (!res.ok) throw new Error('Receipt download failed');
            return res.blob();
        });
    },

    // Reports
    getReports: (startupId) => api.get(`/financial/reports/${startupId}`),
    generateReport: (startupId, reportType, startDate, endDate) => {
        const params = new URLSearchParams({ reportType });
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);
        return api.post(`/financial/reports/generate/${startupId}?${params.toString()}`);
    },

    // AI Insights
    generateAiInsights: (startupId) => api.post(`/financial/ai-insights/${startupId}`),
    getSavedAiInsights: (startupId) => api.get(`/financial/ai-insights/${startupId}`),

    // Investor Sharing Permissions
    getSharingPermissions: (startupId) => api.get(`/financial/sharing/${startupId}`),
    updateSharingPermissions: (startupId, data) => api.put(`/financial/sharing/${startupId}`, data),
    getInvestorSummary: (startupId) => api.get(`/financial/investor-summary/${startupId}`),
};

// Financial Health & Bankruptcy Risk Prediction (XGBoost + Random Forest + Linear Regression + Isolation Forest + SHAP)
export const financialHealthApi = {
    addRecord: (data) => api.post('/financial-health/records', data),
    updateRecord: (id, data) => api.put(`/financial-health/records/${id}`, data),
    getCurrentRecord: (startupId) => api.get(`/financial-health/records/current/${startupId}`),
    getHistory: (startupId) => api.get(`/financial-health/records/history/${startupId}`),
    analyze: (startupId) => api.post(`/financial-health/analyze/${startupId}`),
    getLatestAnalysis: (startupId) => api.get(`/financial-health/analysis/${startupId}`),
    getInvestorOverview: (startupId) => api.get(`/financial-health/investor-overview/${startupId}`),
};

// AI Financial Document Extraction
export const financialDocumentsApi = {
    uploadAndExtract: (startupId, files) => {
        const formData = new FormData();
        files.forEach((f) => formData.append('files', f));
        const token = localStorage.getItem('token');
        return fetch(`${BASE_URL}/financial-documents/upload/${startupId}`, {
            method: 'POST',
            headers: { ...(token ? { Authorization: `Bearer ${token.trim()}` } : {}) },
            body: formData,
        }).then(handleResponse);
    },
    getDocuments: (startupId) => api.get(`/financial-documents/${startupId}`),
    getExtractions: (startupId) => api.get(`/financial-documents/extractions/${startupId}`),
    getExtractionDetails: (extractionId) => api.get(`/financial-documents/extraction/${extractionId}`),
    approveExtraction: (extractionId, payload) => api.post(`/financial-documents/extraction/${extractionId}/approve`, payload),
    cancelExtraction: (extractionId) => api.post(`/financial-documents/extraction/${extractionId}/cancel`),
};
