export const ENV = {
    isDev: window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1',
    isStaging: window.location.hostname.includes('vercel.app'),
    get API_BASE_URL() {
        return this.isDev ? 'http://127.0.0.1:8080' : window.location.origin;
    }
};

// ============================================================================
// BROWSER-WIDE CROSS-TAB SESSION SYNCHRONIZER (Facebook / X / IG Standard)
// Automatically mirrors active session keys across all tabs in the browser
// ============================================================================
const PERSISTENT_SESSION_KEYS = [
    'guss_access_token', 'guss_user_role', 'guss_staff_id', 'guss_user_name',
    'guss_photo_url', 'guss_email', 'guss_staff_type', 'guss_signature_url',
    'guss_student_session_nin', 'rinoba_session'
];

export function syncSessionAcrossTabs() {
    const masterToken = localStorage.getItem('guss_access_token') || localStorage.getItem('rinoba_access_token');
    const tabToken = sessionStorage.getItem('guss_access_token');

    // Case 1: User just logged in on THIS tab -> promote to localStorage for all tabs
    if (tabToken && !masterToken) {
        PERSISTENT_SESSION_KEYS.forEach(k => {
            const val = sessionStorage.getItem(k);
            if (val !== null) localStorage.setItem(k, val);
        });
        return;
    }

    // Case 2: No master token exists in localStorage -> ensure this tab's sessionStorage is also clean
    if (!masterToken) {
        sessionStorage.clear();
        return;
    }

    // Case 3: Master token exists -> validate expiration & hydrate this tab's sessionStorage
    try {
        const payload = JSON.parse(atob(masterToken.split('.')[1]));
        if (payload.exp && Date.now() < payload.exp * 1000) {
            PERSISTENT_SESSION_KEYS.forEach(k => {
                const val = localStorage.getItem(k);
                if (val !== null && !sessionStorage.getItem(k)) sessionStorage.setItem(k, val);
            });
            if (!sessionStorage.getItem('guss_access_token')) {
                sessionStorage.setItem('guss_access_token', masterToken);
            }
            if (!sessionStorage.getItem('rinoba_session') && localStorage.getItem('rinoba_session_profile')) {
                sessionStorage.setItem('rinoba_session', localStorage.getItem('rinoba_session_profile'));
                sessionStorage.setItem('guss_user_role', 'ROLE_ALUMNUS');
            }
        } else {
            clearAllSessionStorage();
        }
    } catch (_) {
        clearAllSessionStorage();
    }
}

export function clearAllSessionStorage() {
    sessionStorage.clear();
    PERSISTENT_SESSION_KEYS.forEach(k => localStorage.removeItem(k));
    localStorage.removeItem('rinoba_access_token');
    localStorage.removeItem('rinoba_session_profile');
    localStorage.removeItem('rinoba_pending_connect_id');
    localStorage.setItem('guss_logout_pulse', Date.now().toString());
}

if (typeof window !== 'undefined') {
    syncSessionAcrossTabs();
    window.syncSessionAcrossTabs = syncSessionAcrossTabs;
    window.clearAllSessionStorage = clearAllSessionStorage;

    // Cross-Tab Logout Listener: If another tab logs out, immediately wipe this tab and reload
    window.addEventListener('storage', (e) => {
        if (e.key === 'guss_logout_pulse') {
            sessionStorage.clear();
            window.location.reload();
        }
    });
}

export function normalizeRoleKey(rawKey) {
    if (!rawKey) return 'ROLE_STAFF';
    const key = String(rawKey).trim().toUpperCase()
        .replace(/^GUSS_STATUTORY_/, '')
        .replace(/^GUSS_/, '')
        .replace(/^ROLE_/, '');

    switch (key) {
        case 'DIRECTOR': return 'ROLE_DIRECTOR';
        case 'DD_ADMIN':
        case 'DEPUTY_DIR_ADMIN': return 'ROLE_DEPUTY_DIR_ADMIN';
        case 'DD_ACADEMICS':
        case 'DEPUTY_DIR_ACADEMICS': return 'ROLE_DEPUTY_DIR_ACADEMICS';
        case 'BURSAR': return 'ROLE_BURSAR';
        case 'CHIEF_EXAMINER': return 'ROLE_CHIEF_EXAMINER';
        case 'ICT_ADMIN': return 'ROLE_ICT_ADMIN';
        case 'ADMISSIONS_OFFICER':
        case 'ADMISSIONS_DIRECTOR': return 'ROLE_ADMISSIONS_OFFICER';
        case 'CSO': return 'ROLE_CSO';
        case 'WEB_ADMIN': return 'ROLE_WEB_ADMIN';
        case 'LIBRARY_MASTER': return 'ROLE_LIBRARY_MASTER';
        case 'HOUSE_WARDEN': return 'ROLE_HOUSE_WARDEN';
        case 'OFFICIAL': return 'ROLE_OFFICIAL';
        case 'STAFF': return 'ROLE_STAFF';
        case 'STUDENT': return 'ROLE_STUDENT';
        case 'APPLICANT': return 'ROLE_APPLICANT';
        case 'ALUMNUS': return 'ROLE_ALUMNUS';
        default: return `ROLE_${key}`;
    }
}

export function resolveMediaUrl(url, fallbackName = 'User') {
    if (!url || String(url).trim() === '' || String(url).includes('ui-avatars.com')) {
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(fallbackName)}&background=0F172A&color=fff&bold=true`;
    }
    const clean = String(url).trim();
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:')) {
        return clean;
    }
    let path = clean.replace(/^\/+/, '');
    if (!path.startsWith('uploads/')) {
        path = `uploads/${path}`;
    }
    return `${ENV.API_BASE_URL}/${path}`;
}

if (typeof window !== 'undefined') {
    window.resolveMediaUrl = resolveMediaUrl;
    window.normalizeRoleKey = normalizeRoleKey;
}

export function getAuthHeaders() {
    syncSessionAcrossTabs();
    const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (sessionStorage.getItem('guss_access_token') || '')
    };
    return headers;
}

export function getMultipartAuthHeaders() {
    syncSessionAcrossTabs();
    const headers = {
        'Authorization': 'Bearer ' + (sessionStorage.getItem('guss_access_token') || '')
    };
    return headers;
}

// ============================================================================
// ENTERPRISE URL MASKING ENGINE (Works on Vercel & Localhost)
// ============================================================================
const SEMANTIC_ROUTE_MAP = {
    'staff_login.html': '/Account/StaffLogin',
    'alumni_login.html': '/Account/AlumniLogin',
    'alumni_registration.html': '/Account/SignUp',
    'application.html': '/Admissions/Apply',
    'verify.html': '/Identity/Verify',
    'student_portal.html': '/Student/Dashboard',
    'staff_portal.html': '/Staff/Workspace',
    'director_terminal.html': '/Executive/DirectorNode',
    'dd_academics.html': '/Executive/AcademicAffairs',
    'dd_admin.html': '/Executive/Administration',
    'ict_registry.html': '/Registry/CentralIct',
    'admission_officer.html': '/Admissions/ScreeningConsole',
    'bursary_terminal.html': '/Bursary/TreasuryControl',
    'chief_examiner.html': '/Examinations/ChiefExaminer',
    'teacher_grading.html': '/Academics/SubjectGrading',
    'form_master.html': '/Academics/FormMaster',
    'house_master.html': '/Boarding/HouseWarden',
    'cso_terminal.html': '/Security/PerimeterCommand',
    'web_admin.html': '/Governance/WebAdmin',
    'alumni_dashboard.html': '/Alumni/CommandDashboard'
};

export function resolvePortalRoute(htmlFile) {
    const cleanFile = String(htmlFile).split('/').pop().split('?')[0];
    return SEMANTIC_ROUTE_MAP[cleanFile] || htmlFile;
}

if (typeof window !== 'undefined') {
    window.resolvePortalRoute = resolvePortalRoute;

    // 1. Mask the URL immediately on page load
    const currentFile = window.location.pathname.split('/').pop();
    if (currentFile && currentFile.endsWith('.html')) {
        let cleanPath = window.location.pathname;

        // If it's a portal file, use the semantic route
        if (SEMANTIC_ROUTE_MAP[currentFile]) {
            cleanPath = SEMANTIC_ROUTE_MAP[currentFile];
        } else {
            // Otherwise, just strip the .html extension
            cleanPath = window.location.pathname.replace(/\.html$/, '');
        }

        // Preserve query parameters (like ?ReturnUrl=)
        cleanPath += window.location.search + window.location.hash;
        window.history.replaceState({}, document.title, cleanPath);
    }

    // 2. Intercept all link clicks to maintain the illusion
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (!link) return;

        const href = link.getAttribute('href');
        // Ignore external links, anchors, and javascript links
        if (!href || href.startsWith('http') || href.startsWith('#') || href.startsWith('javascript') || href.startsWith('mailto') || href.startsWith('tel')) return;

        e.preventDefault();

        const targetFile = href.split('/').pop().split('?')[0];
        let maskedUrl = href;

        if (SEMANTIC_ROUTE_MAP[targetFile]) {
            maskedUrl = SEMANTIC_ROUTE_MAP[targetFile];
        } else if (href.endsWith('.html')) {
            maskedUrl = href.replace(/\.html$/, '');
        }

        // Push the clean URL to the address bar
        window.history.pushState({}, '', maskedUrl);

        // Actually navigate to the real HTML file
        window.location.replace(href);
    });
}