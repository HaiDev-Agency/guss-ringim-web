import { ENV, syncSessionAcrossTabs, clearAllSessionStorage } from './core_config.js';

export const ApiGateway = {

    get baseURL() {
        return `${ENV.API_BASE_URL}/api`;
    },

    parseErrorPayload(rawText, fallbackStatus) {
        if (!rawText) return `HTTP Error ${fallbackStatus}`;
        try {
            const parsed = JSON.parse(rawText);
            return parsed.message || parsed.error || rawText;
        } catch (_) {
            return rawText;
        }
    },

    isPublicAuthEndpoint(endpoint) {
        return endpoint.startsWith('/auth/staff-login')
            || endpoint.startsWith('/auth/login')
            || endpoint.startsWith('/auth/register')
            || endpoint.startsWith('/auth/student-login')
            || endpoint.startsWith('/auth/verify-identity')
            || endpoint.startsWith('/auth/recover')
            || endpoint.startsWith('/auth/emergency-recovery')
            || endpoint === '/alumni/login'
            || endpoint === '/alumni/register'
            || endpoint === '/alumni/forgot-password'
            || endpoint === '/alumni/reset-password';
    },

    async request(endpoint, options = {}) {
        syncSessionAcrossTabs();
        const token = sessionStorage.getItem('guss_access_token');
        const isPublicAuth = this.isPublicAuthEndpoint(endpoint);

        const headers = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            ...options.headers
        };
        if (ENV.isStaging) headers['ngrok-skip-browser-warning'] = 'true';
        if (token && !isPublicAuth) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(`${this.baseURL}${endpoint}`, {
                ...options,
                headers
            });

            const isAuthFlow = isPublicAuth
                || endpoint.includes('/change-password')
                || endpoint.includes('/update-password')
                || endpoint.includes('/activate-account')
                || endpoint.includes('/activate-password');

            if (response.status === 401 && !isAuthFlow) {
                this.triggerSecurityLockout("Session expired or invalid token detected.");
                return null;
            }

            const data = await response.json().catch(() => null);

            if (response.status === 403) {
                const errMsg = data?.message || data?.error || "Security Clearance Denied for this action.";
                console.warn(`[API Gateway] 403 Forbidden on ${endpoint}. ${errMsg}`);
                throw new Error(errMsg);
            }

            if (!response.ok) {
                throw new Error(data?.message || data?.error || `HTTP Error ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error(`[API Gateway Error] ${endpoint}:`, error);
            throw error;
        }
    },

    async get(endpoint) {
        return this.request(endpoint, { method: 'GET' });
    },

    async post(endpoint, body) {
        return this.request(endpoint, {
            method: 'POST',
            body: JSON.stringify(body)
        });
    },

    async put(endpoint, body) {
        return this.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(body)
        });
    },

    async delete(endpoint) {
        return this.request(endpoint, { method: 'DELETE' });
    },

    async sendFormData(endpoint, method, formData) {
        syncSessionAcrossTabs();
        const token = sessionStorage.getItem('guss_access_token');
        const isPublicAuth = this.isPublicAuthEndpoint(endpoint);

        const headers = {
            'Accept': 'application/json'
        };
        if (ENV.isStaging) headers['ngrok-skip-browser-warning'] = 'true';
        if (token && !isPublicAuth) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        try {
            const response = await fetch(`${this.baseURL}${endpoint}`, {
                method,
                headers,
                body: formData
            });

            if (response.status === 401 && !isPublicAuth) {
                this.triggerSecurityLockout("Session expired or invalid token detected.");
                return null;
            }

            const data = await response.json().catch(() => null);

            if (response.status === 403) {
                const errMsg = data?.message || data?.error || "Security Clearance Denied for this action.";
                throw new Error(errMsg);
            }

            if (!response.ok) {
                throw new Error(data?.message || data?.error || `HTTP Error ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error(`[API Gateway Form Error] ${endpoint}:`, error);
            throw error;
        }
    },

    async postFormData(endpoint, formData) {
        return this.sendFormData(endpoint, 'POST', formData);
    },

    async putFormData(endpoint, formData) {
        return this.sendFormData(endpoint, 'PUT', formData);
    },

    async getBlob(endpoint, acceptMime = 'application/pdf') {
        syncSessionAcrossTabs();
        const token = sessionStorage.getItem('guss_access_token');
        const headers = { 'Accept': acceptMime };
        if (ENV.isStaging) headers['ngrok-skip-browser-warning'] = 'true';
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const response = await fetch(`${this.baseURL}${endpoint}`, { method: 'GET', headers });
        if (response.status === 401) {
            this.triggerSecurityLockout("Session expired during document download.");
            return null;
        }
        if (!response.ok) {
            const errText = await response.text().catch(() => "");
            throw new Error(this.parseErrorPayload(errText, response.status));
        }
        return response.blob();
    },

    async postBlob(endpoint, body, acceptMime = 'application/pdf') {
        syncSessionAcrossTabs();
        const token = sessionStorage.getItem('guss_access_token');
        const headers = {
            'Content-Type': 'application/json',
            'Accept': acceptMime
        };
        if (ENV.isStaging) headers['ngrok-skip-browser-warning'] = 'true';
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        });

        if (response.status === 401) {
            this.triggerSecurityLockout("Session expired during document generation.");
            return null;
        }
        if (!response.ok) {
            const errText = await response.text().catch(() => "");
            throw new Error(this.parseErrorPayload(errText, response.status));
        }
        return response.blob();
    },

    triggerSecurityLockout(reason) {
        console.warn("Security Lockout Triggered:", reason);
        const role = sessionStorage.getItem('guss_user_role');
        clearAllSessionStorage();

        const currentPath = window.location.pathname.toLowerCase();
        if (role === 'ROLE_ALUMNUS' || currentPath.includes('alumni_')) {
            window.location.replace('alumni_login.html');
        } else if (role === 'ROLE_APPLICANT' || role === 'ROLE_STUDENT' || currentPath.includes('application.html') || currentPath.includes('student')) {
            window.location.replace('application.html');
        } else {
            window.location.replace('staff_login.html');
        }
    }
};