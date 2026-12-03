import { ApiGateway } from './api_gateway.js';
import { resolveMediaUrl, normalizeRoleKey } from './core_config.js';
import { CoreUI } from './core_ui.js';
import { SessionManager } from './session_manager.js';

let activeStaffProfile = null;
const leaveNotesCache = new Map();

window.onload = async function () {
    CoreUI.init();
    await SessionManager.initHeaderDropdown();
    evaluateGreetingTime();
    initializeStaffProfile();
    renderBroadcasts();
};

window.addEventListener('gussTimeMachineChanged', () => {
    evaluateAndRenderCapabilities();
});

function evaluateGreetingTime() {
    const hour = new Date().getHours();
    const greetingEl = document.getElementById('greetingTime');
    if (!greetingEl) return;
    if (hour < 12) greetingEl.textContent = "Good Morning,";
    else if (hour < 17) greetingEl.textContent = "Good Afternoon,";
    else greetingEl.textContent = "Good Evening,";
}

function initializeStaffProfile() {
    const sessionStaffId = sessionStorage.getItem('guss_staff_id') || "GUSS/STF/UNKNOWN";
    const staffName = sessionStorage.getItem('guss_user_name') || "Valued Employee";
    const rawPhoto = sessionStorage.getItem('guss_photo_url') || "";
    let email = sessionStorage.getItem('guss_email') || "";
    const staffType = sessionStorage.getItem('guss_staff_type') || "Official";

    const resolvedPhotoUrl = resolveMediaUrl(rawPhoto, staffName);
    if (!email) email = `${sessionStaffId.replace(/\//g, '').toLowerCase()}@guss-ringim-web.vercel.app`;

    activeStaffProfile = {
        id: sessionStaffId,
        name: staffName,
        staffType: staffType,
        email: email,
        photoUrl: resolvedPhotoUrl
    };

    const nameEl = document.getElementById('userName');
    const idEl = document.getElementById('userIdDisplay');
    const emailEl = document.getElementById('userEmailDisplay');
    const trackEl = document.getElementById('staffTrackText');
    const avatarEl = document.getElementById('userAvatar');

    if (nameEl) nameEl.textContent = activeStaffProfile.name;
    if (idEl) idEl.textContent = activeStaffProfile.id;
    if (emailEl) emailEl.textContent = activeStaffProfile.email;
    if (trackEl) trackEl.textContent = `${activeStaffProfile.staffType} Track`;
    if (avatarEl) avatarEl.src = activeStaffProfile.photoUrl;

    evaluateAndRenderCapabilities();
}

async function evaluateAndRenderCapabilities() {
    const grid = document.getElementById('capabilityGrid');
    if (!grid) return;

    const capabilities = [];
    const staffId = activeStaffProfile.id;
    const activeRolesSet = new Set([normalizeRoleKey(sessionStorage.getItem('guss_user_role') || 'ROLE_STAFF')]);

    try {
        const delegations = await ApiGateway.get(`/bridge/staff-portals?staffId=${encodeURIComponent(staffId)}`);
        if (delegations && Array.isArray(delegations)) {
            delegations.forEach(r => activeRolesSet.add(normalizeRoleKey(r)));
        }
    } catch (e) {
        console.warn("Could not fetch secondary capabilities.");
    }

    try {
        const activeContext = SessionManager.getCurrentContextString();
        const opRoles = await ApiGateway.get(`/ict/operational/staff?staffId=${encodeURIComponent(staffId)}&session=${encodeURIComponent(activeContext)}`);
        if (opRoles && Array.isArray(opRoles)) {
            opRoles.forEach(r => activeRolesSet.add(r.type));
        }
    } catch (e) {
        console.warn("Could not fetch operational capabilities.");
    }

    const hasSubjectTeacherRole = activeRolesSet.has('SUBJECT_TEACHER') || activeRolesSet.has('SUBSTITUTE_TEACHER') ||
        (staffId.includes('STF') && (activeStaffProfile.staffType || '').toUpperCase().includes('ACADEMIC'));

    if (hasSubjectTeacherRole) {
        capabilities.push({
            title: "Academic Grading Suite",
            desc: "Continuous Assessment (CA), Exam Marksheets & Subject Analytics.",
            icon: "fa-chalkboard-user",
            color: "from-emerald-900/40 to-slate-900 border-emerald-500/30 text-emerald-400",
            badge: "Subject Teacher",
            url: "teacher_grading.html",
            actionText: "Launch Grading Suite"
        });
    }

    if (activeRolesSet.has('ROLE_DIRECTOR')) {
        capabilities.push({
            title: "Executive Director Node",
            desc: "Institutional command, staff delegations & global oversight terminal.",
            icon: "fa-user-tie",
            color: "from-emerald-950 to-slate-900 border-gussGold text-gussGold",
            badge: "Executive Director",
            url: "director_terminal.html",
            actionText: "Open Director Terminal"
        });
    }

    if (activeRolesSet.has('ROLE_ICT_ADMIN')) {
        capabilities.push({
            title: "ICT & Central Registry",
            desc: "Identity, security, systems management & staff onboarding.",
            icon: "fa-network-wired",
            color: "from-blue-950 to-slate-900 border-blue-500 text-blue-400",
            badge: "ICT Administrator",
            url: "ict_registry.html",
            actionText: "Open ICT Command Center"
        });
    }

    if (activeRolesSet.has('ROLE_ADMISSIONS_OFFICER')) {
        capabilities.push({
            title: "Admissions Console",
            desc: "Placement matrix, verification triage & batch publishing.",
            icon: "fa-id-card-clip",
            color: "from-purple-950 to-slate-900 border-purple-500 text-purple-400",
            badge: "Admissions Officer",
            url: "admission_officer.html",
            actionText: "Open Admissions Console"
        });
    }

    if (activeRolesSet.has('ROLE_BURSAR')) {
        capabilities.push({
            title: "Central Bursary Terminal",
            desc: "Fee collection ledgers, payment verification, and audit reports.",
            icon: "fa-vault",
            color: "from-emerald-950 to-slate-900 border-gussGold/50 text-gussGold",
            badge: "Central Bursar",
            url: "bursary_terminal.html",
            actionText: "Open Bursary Console"
        });
    }

    if (activeRolesSet.has('ROLE_CSO')) {
        capabilities.push({
            title: "Security Operations (CSO)",
            desc: "Gate pass scanner, exeat logs & campus security management.",
            icon: "fa-shield-halved",
            color: "from-red-950 to-slate-900 border-red-500/40 text-red-400",
            badge: "Chief Security Officer",
            url: "cso_terminal.html",
            actionText: "Open Security Console"
        });
    }

    if (activeRolesSet.has('ROLE_DEPUTY_DIR_ADMIN')) {
        capabilities.push({
            title: "DD Administration Console",
            desc: "Operations oversight, non-academic approvals & leave management.",
            icon: "fa-user-shield",
            color: "from-blue-950 to-slate-900 border-blue-500/50 text-blue-300",
            badge: "DD Admin",
            url: "dd_admin.html",
            actionText: "Open DD Admin Terminal"
        });
    }

    if (activeRolesSet.has('ROLE_DEPUTY_DIR_ACADEMICS')) {
        capabilities.push({
            title: "DD Academics Console",
            desc: "Curriculum oversight, teaching staff approvals & academic audit.",
            icon: "fa-graduation-cap",
            color: "from-emerald-950 to-slate-900 border-emerald-500/50 text-emerald-300",
            badge: "DD Academics",
            url: "dd_academics.html",
            actionText: "Open DD Academics Terminal"
        });
    }

    if (activeRolesSet.has('ROLE_CHIEF_EXAMINER')) {
        capabilities.push({
            title: "Chief Examiner Terminal",
            desc: "Master Broadsheets, Grading Deadlines & Terminal Report Publishing.",
            icon: "fa-scale-balanced",
            color: "from-blue-950 to-slate-900 border-blue-400 text-blue-300",
            badge: "Chief Examiner",
            url: "chief_examiner.html",
            actionText: "Open Examination Terminal"
        });
    }

    if (activeRolesSet.has('ROLE_WEB_ADMIN')) {
        capabilities.push({
            title: "Web Administration",
            desc: "CMS management, Alumni directory moderation & ELECO controls.",
            icon: "fa-globe",
            color: "from-cyan-950 to-slate-900 border-cyan-500/50 text-cyan-300",
            badge: "Web Admin",
            url: "web_admin.html",
            actionText: "Open Web Admin Console"
        });
    }

    capabilities.push({
        title: "Employee Service Desk",
        desc: "Request bio-data verification, apply for leave, and view official records.",
        icon: "fa-user-gear",
        color: "from-blue-900/40 to-slate-900 border-blue-500/30 text-blue-400",
        badge: "Self-Service",
        actionBtnOnClick: "openProfileRequestModal()",
        actionText: "Request Profile Correction"
    });

    if (activeRolesSet.has('FORM_MASTER')) {
        capabilities.push({
            title: "Form Master Portal",
            desc: "Pastoral evaluations, class audits, and result management.",
            icon: "fa-users-rectangle",
            color: "from-purple-900/40 to-slate-900 border-purple-500/30 text-purple-400",
            badge: "Pastoral Node",
            url: "form_master.html",
            actionText: "Open Pastoral Console"
        });
    }

    if (activeRolesSet.has('HOUSE_WARDEN') || activeRolesSet.has('ROLE_HOUSE_WARDEN')) {
        capabilities.push({
            title: "House Master Portal",
            desc: "Hostel roster, exeat gate passes, and disciplinary logging.",
            icon: "fa-building-user",
            color: "from-amber-900/40 to-slate-900 border-amber-500/30 text-amber-400",
            badge: "Boarding Node",
            url: "house_master.html",
            actionText: "Open Boarding Console"
        });
    }

    const countEl = document.getElementById('activeCapabilitiesCount');
    if (countEl) countEl.textContent = `${capabilities.length} Workspaces Unlocked`;

    let cardsHtmlBuffer = '';
    capabilities.forEach(cap => {
        const actionHandler = cap.url
            ? `onclick="window.location.href='${cap.url}'"`
            : `onclick="${cap.actionBtnOnClick}"`;

        cardsHtmlBuffer += `
            <div class="bg-gradient-to-br ${cap.color} border rounded-3xl p-6 shadow-xl flex flex-col justify-between hover:scale-[1.02] transition-all duration-300 group">
                <div>
                    <div class="flex justify-between items-start mb-4">
                        <div class="w-12 h-12 rounded-2xl bg-slate-900/80 border border-slate-700/80 flex items-center justify-center text-xl shadow-inner">
                            <i class="fa-solid ${cap.icon}"></i>
                        </div>
                        <span class="text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-slate-300">${cap.badge}</span>
                    </div>
                    <h3 class="text-base font-black text-white uppercase tracking-wide group-hover:text-gussGold transition-colors mb-2">${cap.title}</h3>
                    <p class="text-xs text-slate-400 font-medium leading-relaxed mb-6">${cap.desc}</p>
                </div>
                <button ${actionHandler} class="w-full bg-slate-900 hover:bg-black text-white font-black py-3 rounded-xl text-[10px] uppercase tracking-widest border border-slate-700 shadow-lg transition-all flex items-center justify-center gap-2 group-hover:border-gussGold">
                    <span>${cap.actionText}</span> <i class="fa-solid fa-arrow-right text-gussGold transition-transform group-hover:translate-x-1"></i>
                </button>
            </div>
        `;
    });

    grid.innerHTML = cardsHtmlBuffer;
}

window.openProfileRequestModal = function () {
    Swal.fire({
        title: 'Institutional Policy Notice',
        html: `Modifications to legal bio-data, official names, qualifications, or photos cannot be performed directly on self-service portals.<br><br>Please present your official documents at the <b>ICT & Central Registry Node</b> for biometric re-capture and record updating.`,
        icon: 'info',
        confirmButtonColor: '#005A36'
    });
};

async function renderBroadcasts() {
    const container = document.getElementById('broadcastContainer');
    if (!container) return;

    try {
        const announcements = await ApiGateway.get('/config/broadcasts');
        if (!announcements || announcements.length === 0) {
            container.innerHTML = `<p class="text-xs text-slate-500 font-medium text-center py-4">No active broadcasts transmitted from Administration.</p>`;
            return;
        }

        let htmlBuffer = '';
        announcements.forEach(notice => {
            htmlBuffer += `
                <div class="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex items-start gap-3 shadow-sm">
                    <i class="fa-solid fa-circle-info text-blue-400 mt-0.5 text-sm"></i>
                    <div>
                        <p class="text-xs font-bold text-slate-200 leading-relaxed">${DOMPurify.sanitize(notice)}</p>
                        <span class="text-[8px] font-mono text-slate-500 uppercase tracking-widest mt-1 block">Official Circular</span>
                    </div>
                </div>
            `;
        });
        container.innerHTML = htmlBuffer;
    } catch (error) {
        container.innerHTML = `<p class="text-xs text-slate-500 font-medium text-center py-4">Unable to load institutional broadcasts.</p>`;
    }
}

window.openDigitalIdModal = function () {
    const modalPhoto = document.getElementById('modalIdPhoto');
    const modalName = document.getElementById('modalIdName');
    const modalRole = document.getElementById('modalIdRole');
    const modalNumber = document.getElementById('modalIdNumber');
    const modal = document.getElementById('digitalIdModal');

    if (modalPhoto) modalPhoto.src = activeStaffProfile.photoUrl || '';
    if (modalName) modalName.textContent = activeStaffProfile.name;
    if (modalRole) modalRole.textContent = `OFFICIAL STAFF`;
    if (modalNumber) modalNumber.textContent = activeStaffProfile.id;

    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
};

window.closeDigitalIdModal = function () {
    const modal = document.getElementById('digitalIdModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
};

// ================= EXEAT & LEAVE MANAGEMENT =================
window.openLeaveModal = function () {
    const modal = document.getElementById('leaveModal');
    if (modal) modal.classList.remove('hidden');
    window.switchLeaveTab('apply');
};

window.closeLeaveModal = function () {
    const modal = document.getElementById('leaveModal');
    if (modal) modal.classList.add('hidden');
};

window.switchLeaveTab = function (tabId) {
    const isHistory = tabId === 'history';
    document.getElementById('contentLeaveApply').classList.toggle('hidden', isHistory);
    document.getElementById('contentLeaveHistory').classList.toggle('hidden', !isHistory);

    document.getElementById('tabLeaveApply').className = isHistory
        ? "pb-3 text-xs font-black uppercase tracking-widest text-slate-500 border-b-2 border-transparent hover:text-slate-300 transition-colors"
        : "pb-3 text-xs font-black uppercase tracking-widest text-amber-500 border-b-2 border-amber-500 transition-colors";

    document.getElementById('tabLeaveHistory').className = isHistory
        ? "pb-3 text-xs font-black uppercase tracking-widest text-amber-500 border-b-2 border-amber-500 transition-colors"
        : "pb-3 text-xs font-black uppercase tracking-widest text-slate-500 border-b-2 border-transparent hover:text-slate-300 transition-colors";

    if (isHistory) window.fetchMyLeaveHistory();
};

window.toggleCustomLeaveType = function (value) {
    const container = document.getElementById('customLeaveTypeContainer');
    const input = document.getElementById('customLeaveType');
    if (value === 'Other') {
        container.classList.remove('hidden');
        container.classList.add('flex');
        input.required = true;
    } else {
        container.classList.add('hidden');
        container.classList.remove('flex');
        input.required = false;
        input.value = '';
    }
};

window.viewLeaveNoteById = function (reqId) {
    const text = leaveNotesCache.get(reqId) || '---';
    Swal.fire({
        title: 'Leave Notes',
        html: `<div class="text-left text-sm text-slate-700 leading-relaxed p-4 bg-slate-50 rounded-xl border border-slate-200">${DOMPurify.sanitize(text)}</div>`,
        confirmButtonColor: '#0F172A',
        confirmButtonText: 'Close'
    });
};

window.submitStaffLeave = async function (e) {
    e.preventDefault();
    let type = document.getElementById('leaveType').value;
    if (type === 'Other') {
        type = document.getElementById('customLeaveType').value.trim();
        if (!type) return Swal.fire('Validation Error', "Please specify the custom leave category.", 'error');
    }

    const start = document.getElementById('leaveStart').value;
    const end = document.getElementById('leaveEnd').value;
    const notes = document.getElementById('leaveNotes').value.trim();

    if (new Date(end) <= new Date(start)) {
        return Swal.fire('Validation Error', "Expected Return Date must be after the Commencement Date.", 'error');
    }

    const btn = e.target.querySelector('button[type="submit"]');
    const ogHtml = btn ? btn.innerHTML : "";
    if (btn) {
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Submitting...`;
        btn.disabled = true;
    }

    try {
        await ApiGateway.post('/ict/operations/leave/request', {
            type: type,
            startDate: start,
            endDate: end,
            notes: notes
        });

        Swal.fire('Transmitted', `Success: Your ${type} Leave application has been securely transmitted to the DD Administration console.`, 'success');
        e.target.reset();
        window.toggleCustomLeaveType('Casual');
        window.switchLeaveTab('history');
    } catch (err) {
        Swal.fire('Critical Error', err.message || "Failed to transmit leave application.", 'error');
    } finally {
        if (btn) {
            btn.innerHTML = ogHtml;
            btn.disabled = false;
        }
    }
};

window.fetchMyLeaveHistory = async function () {
    const tbody = document.getElementById('myLeaveHistoryBody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="4" class="py-8 text-center text-slate-500 font-bold text-xs"><i class="fa-solid fa-spinner fa-spin text-2xl mb-2 block"></i> Loading history...</td></tr>';

    try {
        const history = await ApiGateway.get('/ict/operations/leave/history');

        if (!history || history.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="py-8 text-center text-slate-500 font-bold text-xs">No leave requests found.</td></tr>';
            return;
        }

        leaveNotesCache.clear();
        let html = '';
        history.forEach(req => {
            let badge = "bg-slate-800 text-slate-400";
            if (req.status === 'PENDING') badge = "bg-amber-900/40 text-amber-400 border border-amber-800 animate-pulse";
            if (req.status === 'APPROVE' || req.status === 'APPROVED') badge = "bg-emerald-900/40 text-emerald-400 border border-emerald-800";
            if (req.status === 'REJECT' || req.status === 'REJECTED') badge = "bg-red-900/40 text-red-400 border border-red-800";

            const safeId = DOMPurify.sanitize(String(req.id));
            const rawNotes = req.handoverNotes || '---';
            leaveNotesCache.set(safeId, rawNotes);

            const actionBtn = req.status === 'PENDING'
                ? `<button onclick="window.revokeLeaveRequest('${safeId}')" class="bg-red-900/50 hover:bg-red-800 text-red-400 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-colors border border-red-800/50"><i class="fa-solid fa-trash-can"></i> Revoke</button>`
                : `<span class="text-[9px] text-slate-500 font-bold uppercase"><i class="fa-solid fa-lock"></i> Locked</span>`;

            const safeNotes = DOMPurify.sanitize(rawNotes);
            const displayNotes = safeNotes.length > 30
                ? `${safeNotes.substring(0, 30)}... <span class="text-blue-400 cursor-pointer hover:underline" onclick="window.viewLeaveNoteById('${safeId}')">Read More</span>`
                : safeNotes;

            html += `
                <tr class="hover:bg-slate-800/50 transition-colors">
                    <td class="py-3 px-2">
                        <div class="font-black text-slate-200 uppercase tracking-wide">${DOMPurify.sanitize(req.leaveType)}</div>
                        <div class="text-[9px] font-bold text-slate-500 mt-1 max-w-[150px]">Note: ${displayNotes}</div>
                    </td>
                    <td class="py-3 px-2 font-mono text-[10px] text-slate-400">${DOMPurify.sanitize(req.startDate)}<br>to ${DOMPurify.sanitize(req.endDate)}</td>
                    <td class="py-3 px-2 text-center"><span class="px-2 py-1 rounded text-[9px] font-black uppercase tracking-widest ${badge}">${DOMPurify.sanitize(req.status)}</span></td>
                    <td class="py-3 px-2 text-right">${actionBtn}</td>
                </tr>
            `;
        });
        tbody.innerHTML = html;
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="4" class="py-8 text-center text-red-500 font-bold text-xs">Failed to load history.</td></tr>';
    }
};

window.revokeLeaveRequest = async function (leaveId) {
    const res = await Swal.fire({
        title: 'Revoke Request?',
        text: 'Are you sure you want to cancel and delete this pending leave request?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'Yes, Revoke'
    });

    if (!res.isConfirmed) return;

    try {
        await ApiGateway.delete(`/ict/operations/leave/revoke/${leaveId}`);
        Swal.fire('Revoked', 'Your leave request has been successfully cancelled.', 'success');
        window.fetchMyLeaveHistory();
    } catch (error) {
        Swal.fire('Error', error.message || 'Failed to revoke request.', 'error');
    }
};