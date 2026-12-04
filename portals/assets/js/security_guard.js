import { ApiGateway } from './api_gateway.js';
import { normalizeRoleKey, syncSessionAcrossTabs, clearAllSessionStorage } from './core_config.js';

export const PORTAL_ROUTING_MATRIX = {
    'ROLE_DIRECTOR': 'director_terminal.html',
    'ROLE_DEPUTY_DIR_ACADEMICS': 'dd_academics.html',
    'ROLE_DEPUTY_DIR_ADMIN': 'dd_admin.html',
    'ROLE_ICT_ADMIN': 'ict_registry.html',
    'ROLE_ADMISSIONS_OFFICER': 'admission_officer.html',
    'ROLE_BURSAR': 'bursary_terminal.html',
    'ROLE_CHIEF_EXAMINER': 'chief_examiner.html',
    'ROLE_WEB_ADMIN': 'web_admin.html',
    'ROLE_CSO': 'cso_terminal.html',
    'ROLE_LIBRARY_MASTER': 'library_terminal.html',
    'ROLE_OFFICIAL': 'staff_portal.html',
    'ROLE_STAFF': 'staff_portal.html',
    'ROLE_STUDENT': 'student_portal.html'
};

(async function enforceStrictSecurity() {
    const currentPage = window.location.pathname.toLowerCase();

    if (
        currentPage.includes('staff_login.html') ||
        currentPage.includes('alumni_login.html') ||
        currentPage.includes('alumni_registration.html') ||
        currentPage.includes('index.html') ||
        currentPage.endsWith('/')
    ) {
        return;
    }

    if (currentPage.includes('alumni_dashboard.html') && !sessionStorage.getItem('guss_access_token') && localStorage.getItem('rinoba_access_token')) {
        sessionStorage.setItem('guss_access_token', localStorage.getItem('rinoba_access_token'));
        sessionStorage.setItem('rinoba_session', localStorage.getItem('rinoba_session_profile'));
        sessionStorage.setItem('guss_user_role', 'ROLE_ALUMNUS');
    }

    syncSessionAcrossTabs();

    const token = sessionStorage.getItem('guss_access_token');
    const userRole = sessionStorage.getItem('guss_user_role');
    const staffId = sessionStorage.getItem('guss_staff_id');

    const staffOnlyPortals = [
        'staff_portal.html', 'admission_officer.html', 'director_terminal.html',
        'teacher_grading.html', 'ict_registry.html', 'web_admin.html',
        'chief_examiner.html', 'dd_academics.html', 'dd_admin.html',
        'bursary_terminal.html', 'form_master.html', 'house_master.html',
        'cso_terminal.html', 'library_terminal.html'
    ];

    const isStaffPortal = staffOnlyPortals.some(page => currentPage.includes(page));
    const isAlumniPortal = currentPage.includes('alumni_dashboard.html');
    const isStudentPortal = currentPage.includes('student_portal.html');

    if (!token || !userRole) {
        if (isStaffPortal || isAlumniPortal || isStudentPortal) performLogout();
        return;
    }

    // 1. Validate JWT Expiration locally before rendering
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        if (payload.exp && (Date.now() >= payload.exp * 1000)) {
            performLogout();
            return;
        }
    } catch (e) {
        performLogout();
        return;
    }

    // 2. Hard Isolation Between Alumni, Students/Applicants, and Staff
    if (isAlumniPortal && userRole !== 'ROLE_ALUMNUS') {
        performLogout();
        return;
    }
    if (isStudentPortal && userRole !== 'ROLE_STUDENT') {
        performLogout();
        return;
    }
    if (isStaffPortal && (userRole === 'ROLE_ALUMNUS' || userRole === 'ROLE_STUDENT' || userRole === 'ROLE_APPLICANT')) {
        performLogout();
        return;
    }

    // 3. Executive, Statutory & Operational Portal Access Matrix (Restored)
    const accessMatrix = {
        'director_terminal.html': ['ROLE_DIRECTOR'],
        'dd_academics.html': ['ROLE_DEPUTY_DIR_ACADEMICS', 'ROLE_DIRECTOR'],
        'dd_admin.html': ['ROLE_DEPUTY_DIR_ADMIN', 'ROLE_DIRECTOR'],
        'ict_registry.html': ['ROLE_ICT_ADMIN', 'ROLE_DIRECTOR'],
        'admission_officer.html': ['ROLE_ADMISSIONS_OFFICER', 'ROLE_DIRECTOR', 'ROLE_ICT_ADMIN'],
        'bursary_terminal.html': ['ROLE_BURSAR', 'ROLE_DIRECTOR', 'ROLE_ICT_ADMIN'],
        'chief_examiner.html': ['ROLE_CHIEF_EXAMINER', 'ROLE_DIRECTOR'],
        'cso_terminal.html': ['ROLE_CSO', 'ROLE_DIRECTOR', 'ROLE_DEPUTY_DIR_ADMIN'],
        'web_admin.html': ['ROLE_WEB_ADMIN', 'ROLE_DIRECTOR', 'ROLE_ICT_ADMIN'],
        'library_terminal.html': ['ROLE_LIBRARY_MASTER'],
        'form_master.html': ['FORM_MASTER'],
        'teacher_grading.html': ['SUBJECT_TEACHER', 'SUBSTITUTE_TEACHER'],
        'house_master.html': ['HOUSE_WARDEN', 'ROLE_HOUSE_WARDEN'],
        'alumni_dashboard.html': ['ROLE_ALUMNUS'],
        'student_portal.html': ['ROLE_STUDENT']
    };

    let requiredRoles = [];
    for (const page in accessMatrix) {
        if (currentPage.includes(page)) {
            requiredRoles = accessMatrix[page];
            break;
        }
    }

    if (requiredRoles.length === 0) return;
    if (requiredRoles.includes(normalizeRoleKey(userRole))) return;

    if (staffId) {
        try {
            const assignedRoles = await ApiGateway.get(`/bridge/staff-portals?staffId=${encodeURIComponent(staffId)}`);
            if (assignedRoles && Array.isArray(assignedRoles)) {
                const hasDelegation = assignedRoles.some(role => requiredRoles.includes(normalizeRoleKey(role)));
                if (hasDelegation) return;
            }
        } catch (e) {
            console.error("Delegation Verification Failed:", e);
        }
    }

    alert("CLEARANCE DENIED: You lack the statutory or delegated clearance required for this terminal.");
    window.location.replace('staff_portal.html');
})();

window.addEventListener('pageshow', function (event) {
    const currentPage = window.location.pathname.toLowerCase();
    if (currentPage.includes('staff_login.html') || currentPage.includes('alumni_login.html')) return;

    const token = sessionStorage.getItem('guss_access_token');
    if (!token) {
        performLogout();
    } else if (event.persisted) {
        window.location.reload();
    }
});

window.executeSystemLogout = async function () {
    if (typeof Swal !== 'undefined') {
        const res = await Swal.fire({
            title: 'System Exit',
            text: 'Are you sure you want to terminate your active session?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ef4444',
            confirmButtonText: 'Yes, Terminate'
        });
        if (res.isConfirmed) performLogout();
    } else {
        if (confirm("SYSTEM EXIT: Are you sure you want to terminate your active session?")) {
            performLogout();
        }
    }
};

function performLogout() {
    const role = sessionStorage.getItem('guss_user_role');
    const isAlumni = role === 'ROLE_ALUMNUS' || window.location.pathname.toLowerCase().includes('alumni_');
    const isStudent = role === 'ROLE_STUDENT' || role === 'ROLE_APPLICANT' || window.location.pathname.toLowerCase().includes('student_portal');

    clearAllSessionStorage();
    localStorage.removeItem('rinoba_access_token');
    localStorage.removeItem('rinoba_session_profile');
    localStorage.removeItem('rinoba_pending_connect_id');
    document.documentElement.innerHTML = '<body style="background:#0b1120;"></body>';

    if (isAlumni) {
        window.location.replace('alumni_login.html');
    } else if (isStudent) {
        window.location.replace('application.html');
    } else {
        window.location.replace('staff_login.html');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const requiresSetup = sessionStorage.getItem('guss_requires_setup') === 'true';
    if (requiresSetup) {
        const checkAndBindModal = setInterval(() => {
            const setupModal = document.getElementById('staffFirstLoginModal');
            const setupContent = document.getElementById('staffFirstLoginContent');
            const setupForm = document.getElementById('staffFirstPasswordForm');

            if (setupModal && setupForm) {
                clearInterval(checkAndBindModal);
                setupModal.classList.remove('hidden');
                setupModal.classList.add('flex');
                if (setupContent) setTimeout(() => setupContent.classList.remove('scale-95', 'opacity-0'), 50);

                setupForm.addEventListener('submit', async function (e) {
                    e.preventDefault();
                    const currentPass = document.getElementById('act-current-pass').value;
                    const pass1 = document.getElementById('setupNewStaffPass').value;
                    const pass2 = document.getElementById('confirmNewStaffPass').value;
                    const btn = document.getElementById('btnSaveNewPass');

                    if (!currentPass) return Swal.fire('Validation Error', "Please enter your current temporary password.", 'error');
                    if (pass1 !== pass2) return Swal.fire('Mismatch', "Passwords do not match.", 'warning');
                    if (pass1.length < 8) return Swal.fire('Security Rule', "Password must be at least 8 characters long.", 'warning');

                    const originalHtml = btn.innerHTML;
                    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Encrypting...`;
                    btn.disabled = true;

                    try {
                        await ApiGateway.post('/auth/activate-account', {
                            nin: sessionStorage.getItem('guss_staff_id'),
                            oldPassword: currentPass,
                            newPassword: pass1
                        });

                        sessionStorage.removeItem('guss_requires_setup');
                        btn.innerHTML = `<i class="fa-solid fa-check mr-2"></i> Secured`;
                        btn.className = "w-full bg-emerald-500 text-white py-4 rounded-xl text-xs font-black uppercase tracking-widest";

                        setTimeout(() => {
                            if (setupContent) setupContent.classList.add('scale-95', 'opacity-0');
                            setTimeout(() => { setupModal.classList.add('hidden'); window.location.reload(); }, 300);
                        }, 800);
                    } catch (error) {
                        Swal.fire('Security Exception', error.message || "Current password provided is incorrect.", 'error');
                        btn.innerHTML = originalHtml;
                        btn.disabled = false;
                    }
                });
            }
        }, 100);
    }
});