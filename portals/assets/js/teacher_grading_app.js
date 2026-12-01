import { ApiGateway } from './api_gateway.js';
import { ENV, getAuthHeaders } from './core_config.js';
import { SessionManager } from './session_manager.js';
import { CoreUI } from './core_ui.js';

let activeTeacherId = sessionStorage.getItem('guss_staff_id');
let activeTeacherName = sessionStorage.getItem('guss_user_name') || "Valued Staff";
let RAM_VAULT = {};

async function syncPostgresToLocal() {
    try {
        const epochRes = await ApiGateway.get('/director/epoch/current').catch(() => null);
        if (epochRes) {
            RAM_VAULT['current_epoch'] = epochRes;
        }
    } catch (error) {
        console.error("Critical Relational Sync Error:", error);
    }
}
window.syncConfigFromCloud = syncPostgresToLocal;

window.onload = async function () {
    CoreUI.init();
    await SessionManager.initHeaderDropdown();
    await syncPostgresToLocal();
    resolveTeacherIdentity();
    evaluateTemporalLock();
    enforceTeacherAllocations();
};

//  LISTEN FOR TIME TRAVEL
window.addEventListener('gussTimeMachineChanged', () => {
    if (document.getElementById('classSelector').value && document.getElementById('subjectSelector').value) {
        window.loadStudentRoster();
    }
    window.applyArchiveReadonlyState();
});

function resolveTeacherIdentity() {
    if (!activeTeacherId) {
        document.getElementById('activeTeacherNameDisplay').textContent = "UNAUTHORIZED ACCESS";
        Swal.fire('Authentication Error', 'Identity resolution failed. Please log in again.', 'error').then(() => {
            window.location.href = 'staff_login.html';
        });
        return;
    }
    document.getElementById('activeTeacherNameDisplay').textContent = activeTeacherName;
}

window.executeSystemLogout = async function () {
    const res = await Swal.fire({
        title: 'System Logout',
        text: 'Terminate Academic Session?',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#005A36',
        confirmButtonText: 'Yes, Sign Out'
    });
    if (res.isConfirmed) {
        sessionStorage.clear();
        window.location.href = "staff_login.html";
    }
};

// ================= DYNAMIC WORKLOAD & SUBSTITUTES (RELATIONAL) =================
async function enforceTeacherAllocations() {
    if (!activeTeacherId) return;

    const classSelect = document.getElementById('classSelector');
    const subjectSelect = document.getElementById('subjectSelector');
    if (!classSelect || !subjectSelect) return;

    try {
        //   Pass the Time Machine session to the backend
        const activeContext = SessionManager.getCurrentContextString();
        const myWorkload = await ApiGateway.get(`/academics/grades/my-workload?session=${encodeURIComponent(activeContext)}`);

        window.teacherActiveWorkload = myWorkload;

        const uniqueClasses = [...new Set(myWorkload.map(w => w.class))].sort();

        let classOptionsHtml = '<option value="">Select Assigned Class...</option>';
        uniqueClasses.forEach(cls => {
            classOptionsHtml += `<option value="${DOMPurify.sanitize(cls)}">${DOMPurify.sanitize(cls)}</option>`;
        });
        classSelect.innerHTML = classOptionsHtml;

        classSelect.onchange = function () {
            const selectedCls = this.value;
            if (!selectedCls) {
                subjectSelect.innerHTML = '<option value="">Awaiting Class Selection...</option>';
                document.getElementById('substituteBanner').classList.add('hidden');
                return;
            }

            const validSubjects = window.teacherActiveWorkload.filter(w => w.class === selectedCls);

            let subjectOptionsHtml = '<option value="">Select Subject Matrix...</option>';
            validSubjects.forEach(w => {
                //  Handle Amendment Tags
                let tag = "";
                if (w.isAmendment) tag = " (Remarking Order)";
                else if (w.isCover) tag = " (Substitute)";

                subjectOptionsHtml += `<option value="${DOMPurify.sanitize(w.subject)}" data-cover="${w.isCover}" data-amendment="${w.isAmendment}">${DOMPurify.sanitize(w.subject)}${tag}</option>`;
            });
            subjectSelect.innerHTML = subjectOptionsHtml;

            document.getElementById('gradingTableBody').innerHTML = `
                <tr><td colspan="7" class="py-12 text-center text-slate-400 font-medium text-xs">
                    <i class="fa-solid fa-shield-halved text-3xl mb-3 opacity-20 block"></i>
                    Subject allocation verified. Click Load Roster to proceed.
                </td></tr>`;
            document.getElementById('saveGradesBtn').classList.add('hidden');
            document.getElementById('saveGradesBtn').classList.remove('flex');
        };

        subjectSelect.onchange = function () {
            const selectedOption = this.options[this.selectedIndex];
            if (!selectedOption) return;
            const isCover = selectedOption.getAttribute('data-cover') === 'true';
            const isAmendment = selectedOption.getAttribute('data-amendment') === 'true';
            const subBanner = document.getElementById('substituteBanner');

            if (isCover || isAmendment) {
                subBanner.classList.remove('hidden');
                subBanner.classList.add('flex');
                if (isAmendment) {
                    subBanner.querySelector('h4').textContent = "Surgical Remarking Order Active";
                    subBanner.querySelector('p').textContent = "You have been granted temporary write access to remark specific students in this class.";
                } else {
                    subBanner.querySelector('h4').textContent = "Temporary Delegation Active";
                    subBanner.querySelector('p').textContent = "You are currently accessing this class as a temporary substitute. Your actions are being logged.";
                }
            } else {
                subBanner.classList.add('hidden');
                subBanner.classList.remove('flex');
            }
        };

    } catch (e) {
        console.error("Workload Error:", e);
        classSelect.innerHTML = '<option value="">Error fetching workload...</option>';
    }
}

// ================= GRADING LOGIC (100% RELATIONAL EPOCH) =================
function evaluateTemporalLock() {
    const timerDisplay = document.getElementById('gradingTimerDisplay');
    const banner = document.getElementById('extensionNotificationBanner');
    const reasonText = document.getElementById('extensionReasonText');
    const epoch = RAM_VAULT['current_epoch'] || {};

    const globalLockString = epoch.globalDeadline || `${new Date().getFullYear()}-12-31`;
    const globalReason = epoch.timelineNote || "No active directives.";
    const temporalState = epoch.temporalState || "COMMENCED";
    const caStatus = epoch.caStatus || 'OPEN';
    const examStatus = epoch.examStatus || 'OPEN';

    const distance = new Date(globalLockString + "T23:59:59").getTime() - new Date().getTime();
    if (timerDisplay) {
        if (distance < 0) {
            timerDisplay.innerHTML = `<i class="fa-solid fa-lock text-red-400"></i> PORTAL LOCKED`;
            timerDisplay.className = "hidden sm:flex items-center gap-2 bg-slate-900/80 text-red-400 px-3 py-0.5 rounded-full border border-red-800/50 text-[10px]";
        } else {
            const days = Math.floor(distance / (1000 * 60 * 60 * 24));
            timerDisplay.innerHTML = `<i class="fa-solid fa-lock-open text-emerald-400"></i> ${days} Days Remaining`;
            timerDisplay.className = "hidden sm:flex items-center gap-2 bg-emerald-900/40 text-emerald-200 px-3 py-0.5 rounded-full border border-emerald-800/50 text-[10px]";
        }
    }

    if (banner && reasonText) {
        banner.classList.remove('hidden');
        let phaseNotice = `<span class="px-2 py-0.5 rounded text-[9px] font-black mr-2 ${caStatus === 'OPEN' ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-500'}">C.A: ${caStatus}</span>`;
        phaseNotice += `<span class="px-2 py-0.5 rounded text-[9px] font-black mr-2 ${examStatus === 'OPEN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-200 text-slate-500'}">EXAM: ${examStatus}</span>`;

        let displayTitle = "Assessment Commenced";
        let displayColor = "bg-blue-50 border-blue-400 text-blue-800";
        let iconColor = "text-blue-500";

        if (temporalState === "EXTENDED") {
            displayTitle = "Deadline Extended";
            displayColor = "bg-emerald-50 border-emerald-400 text-emerald-800";
            iconColor = "text-emerald-500";
            banner.classList.remove('animate-pulse');
        } else if (temporalState === "SQUEEZED") {
            displayTitle = "URGENT: Deadline Squeezed";
            displayColor = "bg-red-50 border-red-400 text-red-800";
            iconColor = "text-red-500";
            banner.classList.add('animate-pulse');
        }

        reasonText.innerHTML = `<div class="mb-2">${phaseNotice}</div><strong>${displayTitle}:</strong> ${DOMPurify.sanitize(globalReason)}`;
        banner.className = `${displayColor} border-l-4 p-4 rounded-r-xl shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6`;
        document.getElementById('bannerIcon').className = `${iconColor} text-2xl mt-0.5`;
        document.getElementById('bannerTitle').className = `text-xs font-black uppercase tracking-widest mb-1`;
    }
}

// ================= SECURE ROSTER FETCHING =================
window.loadStudentRoster = async function () {
    await syncPostgresToLocal();
    evaluateTemporalLock();

    const selectedClass = document.getElementById('classSelector').value;
    const selectedSubject = document.getElementById('subjectSelector').value;
    const tbody = document.getElementById('gradingTableBody');

    if (!selectedClass || !selectedSubject) {
        Swal.fire('Missing Parameters', 'Please ensure both a Class and Subject are selected before loading the roster.', 'warning');
        return;
    }

    document.getElementById('sheetStatusText').innerHTML = `Currently grading <strong>${DOMPurify.sanitize(selectedSubject)}</strong> for <strong>${DOMPurify.sanitize(selectedClass)}</strong>`;
    tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-slate-400 font-medium text-xs"><i class="fa-solid fa-spinner fa-spin text-3xl mb-3 opacity-50 block"></i> Connecting to Central Registry...</td></tr>`;

    try {
        const epoch = RAM_VAULT['current_epoch'] || {};
        const activeSession = epoch.label || "2026/2027 SESSION | 1ST TERM";

        const activeContext = SessionManager.getCurrentContextString();
        const students = await ApiGateway.get(`/academics/grades/roster?className=${encodeURIComponent(selectedClass)}&subjectName=${encodeURIComponent(selectedSubject)}&session=${encodeURIComponent(activeContext)}`);

        if (!students || students.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-slate-400 font-medium text-xs">
                <i class="fa-solid fa-users-slash text-3xl mb-3 opacity-20 block"></i>
                No admitted students found allocated to ${DOMPurify.sanitize(selectedClass)}.
            </td></tr>`;
            document.getElementById('saveGradesBtn').classList.add('hidden');
            document.getElementById('saveGradesBtn').classList.remove('flex');
            return;
        }

        const globalLockString = epoch.globalDeadline || `${new Date().getFullYear()}-12-31`;
        const caStatus = epoch.caStatus || 'OPEN';
        const examStatus = epoch.examStatus || 'OPEN';
        const isTimeLocked = new Date(globalLockString + "T23:59:59").getTime() - new Date().getTime() < 0;

        let htmlBuffer = '';
        let hasAnyUnlockedRow = false;

        students.forEach((student, index) => {
            const isClassPublished = student.isClassPublished === true;
            const isAmendmentUnlocked = student.isAmendmentUnlocked === true;

            let caDisabled = false;
            let examDisabled = false;
            let rowStyle = "";
            let badgeHtml = "";

            if (isClassPublished) {
                if (isAmendmentUnlocked) {
                    //  SURGICAL UNLOCK: This student has an official remark order!
                    caDisabled = false;
                    examDisabled = false;
                    rowStyle = "bg-emerald-50/60 border-2 border-emerald-400";
                    badgeHtml = `<span class="bg-emerald-100 text-emerald-800 text-[8px] font-black px-2 py-0.5 rounded uppercase tracking-widest border border-emerald-300 ml-2 animate-pulse"><i class="fa-solid fa-lock-open mr-1"></i> Authorized Remark</span>`;
                    hasAnyUnlockedRow = true;
                } else {
                    // Published & Sealed: Lock inputs completely
                    caDisabled = true;
                    examDisabled = true;
                    rowStyle = "opacity-60 bg-slate-50";
                }
            } else {
                // Routine Pre-Publication Checks
                if (isTimeLocked || caStatus !== 'OPEN') caDisabled = true;
                if (isTimeLocked || examStatus !== 'OPEN') examDisabled = true;
                if (!caDisabled || !examDisabled) hasAnyUnlockedRow = true;
            }

            const caClass = caDisabled
                ? "w-full bg-slate-100 text-slate-400 text-center font-bold py-2 rounded border border-slate-200 cursor-not-allowed"
                : "w-full bg-white text-center font-bold py-2 rounded border border-blue-200 focus:ring-2 focus:ring-blue-400 focus:outline-none transition-all";

            const examClass = examDisabled
                ? "w-full bg-slate-100 text-slate-400 text-center font-bold py-2 rounded border border-slate-200 cursor-not-allowed"
                : "w-full bg-white text-center font-bold py-2 rounded border border-purple-200 focus:ring-2 focus:ring-purple-400 focus:outline-none transition-all";

            const safeCleanId = (student.admNo || '').replace(/\//g, '');
            const safeCa = student.ca !== null && student.ca !== undefined && student.ca !== '' ? student.ca : '';
            const safeExam = student.exam !== null && student.exam !== undefined && student.exam !== '' ? student.exam : '';

            htmlBuffer += `
                <tr class="hover:bg-slate-50 transition-colors group border-b border-slate-100 ${rowStyle}">
                    <td class="py-3 px-4 text-center text-xs font-bold text-slate-400">${index + 1}</td>
                    <td class="py-3 px-4">
                        <div class="font-black text-slate-800 text-xs uppercase flex items-center">
                            ${DOMPurify.sanitize(student.name)}
                            ${badgeHtml}
                        </div>
                        <div class="text-[10px] font-mono text-slate-500">${DOMPurify.sanitize(student.admNo)}</div>
                        ${isAmendmentUnlocked ? `<div class="text-[9px] text-emerald-700 italic font-medium mt-0.5">Order Note: ${DOMPurify.sanitize(student.amendmentNotes)}</div>` : ''}
                    </td>
                    <td class="py-2 px-3 bg-blue-50/20">
                        <input type="number" min="0" max="40" data-type="ca" data-id="${student.admNo}" value="${safeCa}" 
                               onkeyup="window.calculateRowData(this)" onchange="window.calculateRowData(this)" placeholder="-" 
                               class="${caClass}" ${caDisabled ? 'disabled' : ''}>
                    </td>
                    <td class="py-2 px-3 bg-purple-50/20">
                        <input type="number" min="0" max="60" data-type="exam" data-id="${student.admNo}" value="${safeExam}" 
                               onkeyup="window.calculateRowData(this)" onchange="window.calculateRowData(this)" placeholder="-" 
                               class="${examClass}" ${examDisabled ? 'disabled' : ''}>
                    </td>
                    <td class="py-3 px-4 text-center font-black text-gussNavy text-sm" id="total-${safeCleanId}">${student.total}</td>
                    <td class="py-3 px-4 text-center font-black" id="grade-${safeCleanId}">${renderGradeBadge(student.grade, student.colorClass)}</td>
                    <td class="py-3 px-4 text-center text-xs font-bold uppercase text-slate-600" id="remark-${safeCleanId}">${student.remark}</td>
                </tr>
            `;
        });

        tbody.innerHTML = htmlBuffer;

        applyArchiveReadonlyState(); // Apply readonly state for historical archives

        const saveBtn = document.getElementById('saveGradesBtn');
        if (hasAnyUnlockedRow) {
            saveBtn.classList.remove('hidden');
            saveBtn.classList.add('flex');
        } else {
            saveBtn.classList.add('hidden');
            saveBtn.classList.remove('flex');
        }
    } catch (e) {
        console.error(e);
        Swal.fire('Database Error', 'Failed to retrieve academic roster from the server.', 'error');
    }
};

//   Lock UI for Historical Archives
window.applyArchiveReadonlyState = function () {
    const currentSession = sessionStorage.getItem('guss_selected_session');
    const currentTerm = sessionStorage.getItem('guss_selected_term');
    const liveSession = sessionStorage.getItem('guss_live_session');
    const liveTerm = sessionStorage.getItem('guss_live_term');

    const isHistorical = (currentSession !== liveSession || currentTerm !== liveTerm);

    const saveBtn = document.getElementById('saveGradesBtn');
    const inputs = document.querySelectorAll('#gradingTableBody input');
    const statusText = document.getElementById('sheetStatusText');

    if (isHistorical) {
        if (saveBtn) saveBtn.classList.add('hidden');
        inputs.forEach(input => {
            input.disabled = true;
            input.classList.add('bg-slate-100', 'cursor-not-allowed', 'opacity-60');
        });

        if (statusText && !statusText.innerHTML.includes('HISTORICAL ARCHIVE')) {
            statusText.innerHTML = `<span class="text-red-500 font-bold"><i class="fa-solid fa-lock"></i> HISTORICAL ARCHIVE: Grading is disabled for past terms.</span>`;
        }
    } else {
        inputs.forEach(input => {
            // Only re-enable if the row itself isn't locked by publication/timeline
            if (!input.classList.contains('cursor-not-allowed')) {
                input.disabled = false;
                input.classList.remove('bg-slate-100', 'opacity-60');
            }
        });
    }
}

// ASYNCHRONOUS ZERO-TRUST PREVIEW CALCULATOR
window.calculateRowData = async function (inputElement) {
    if (inputElement.disabled) return;

    const studentId = inputElement.getAttribute('data-id').replace(/\//g, '');
    const type = inputElement.getAttribute('data-type');
    const row = inputElement.closest('tr');

    let val = parseFloat(inputElement.value);
    if (isNaN(val) || val < 0) { inputElement.value = ''; val = 0; }
    if (type === 'ca' && val > 40) { inputElement.value = 40; val = 40; }
    if (type === 'exam' && val > 60) { inputElement.value = 60; val = 60; }

    const caInputVal = parseFloat(row.querySelector('input[data-type="ca"]').value);
    const examInputVal = parseFloat(row.querySelector('input[data-type="exam"]').value);

    let isOverwrite = false;

    if (inputElement.value !== inputElement.defaultValue) {
        if (inputElement.defaultValue !== '') isOverwrite = true;

        inputElement.classList.add('bg-yellow-50', 'border-yellow-400', 'text-yellow-900');
        inputElement.classList.remove('bg-white', 'border-blue-200', 'border-purple-200');

        inputElement.setAttribute('data-modified', 'true');
        if (isOverwrite) inputElement.setAttribute('data-overwrite', 'true');
        else inputElement.removeAttribute('data-overwrite');
    } else {
        inputElement.classList.remove('bg-yellow-50', 'border-yellow-400', 'text-yellow-900');
        inputElement.classList.add('bg-white');
        if (type === 'ca') inputElement.classList.add('border-blue-200');
        if (type === 'exam') inputElement.classList.add('border-purple-200');

        inputElement.removeAttribute('data-modified');
        inputElement.removeAttribute('data-overwrite');
    }

    if (isNaN(caInputVal) && isNaN(examInputVal)) {
        document.getElementById(`total-${studentId}`).textContent = '-';
        document.getElementById(`grade-${studentId}`).innerHTML = renderGradeBadge('-', 'bg-slate-200 text-slate-700');
        document.getElementById(`remark-${studentId}`).textContent = '-';
        return;
    }

    document.getElementById(`grade-${studentId}`).innerHTML = `<i class="fa-solid fa-spinner fa-spin text-slate-300"></i>`;

    clearTimeout(window[`calcTimer_${studentId}`]);
    window[`calcTimer_${studentId}`] = setTimeout(async () => {
        try {
            //   Using ApiGateway
            const data = await ApiGateway.get(`/academics/grades/calculate?ca=${caInputVal || 0}&exam=${examInputVal || 0}`);
            if (data) {
                document.getElementById(`total-${studentId}`).textContent = data.total;
                document.getElementById(`grade-${studentId}`).innerHTML = renderGradeBadge(data.grade, data.colorClass);
                document.getElementById(`remark-${studentId}`).textContent = data.remark;
            }
        } catch (e) {
            console.error("Calculation Error:", e);
        }
    }, 300);
};

function renderGradeBadge(grade, colorClass) {
    if (grade === '-' || !grade) return '-';
    const safeColor = colorClass || 'bg-slate-200 text-slate-700 border-slate-300';
    return `<span class="px-2 py-0.5 rounded border ${safeColor}">${grade}</span>`;
}

// ================= ZERO-TRUST GRADING SYNC ENGINE =================
window.saveGradesToCloud = async function () {
    const selectedClass = document.getElementById('classSelector').value;
    const selectedSubject = document.getElementById('subjectSelector').value;

    if (!selectedClass || !selectedSubject) {
        return Swal.fire('Validation Error', 'Class or Subject matrix is missing.', 'error');
    }

    const hasOverwrites = document.querySelector('input[data-overwrite="true"]') !== null;
    if (hasOverwrites) {
        const conf = await Swal.fire({
            title: 'Overwrite Warning',
            text: 'You are about to commit changes that will OVERWRITE previously saved grades. Are you sure you want to proceed?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d97706',
            confirmButtonText: 'Yes, Overwrite Grades'
        });
        if (!conf.isConfirmed) return;
    }

    const btn = document.getElementById('saveGradesBtn');
    const ogText = btn.innerHTML;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Syncing to Vault...`;
    btn.disabled = true;

    try {
        const rows = document.getElementById('gradingTableBody').querySelectorAll('tr');
        let gradePayloads = [];

        for (let row of rows) {
            const caInput = row.querySelector('input[data-type="ca"]');
            const examInput = row.querySelector('input[data-type="exam"]');

            if (caInput && examInput && (!caInput.disabled || !examInput.disabled)) {
                const rawId = caInput.getAttribute('data-id');
                let caVal = parseFloat(caInput.value);
                let examVal = parseFloat(examInput.value);

                if (!isNaN(caVal) || !isNaN(examVal)) {
                    gradePayloads.push({
                        studentAdmNo: rawId,
                        caScore: isNaN(caVal) ? null : caVal,
                        examScore: isNaN(examVal) ? null : examVal
                    });
                }
            }
        }

        if (gradePayloads.length === 0) {
            Swal.fire('No Data', 'No grade entries detected for transmission.', 'info');
            btn.innerHTML = ogText;
            btn.disabled = false;
            return;
        }

        //   Pass the active Time Machine session to the backend
        const activeContext = SessionManager.getCurrentContextString();

        await ApiGateway.post('/academics/grades/submit-batch', {
            targetClass: selectedClass,
            subject: selectedSubject,
            session: activeContext,
            grades: gradePayloads
        });

        Swal.fire('Grades Transmitted', `Success: Raw scores for ${DOMPurify.sanitize(selectedSubject)} securely transmitted to the Relational Database.`, 'success');

        document.querySelectorAll('input[data-modified="true"]').forEach(input => {
            input.defaultValue = input.value;
            input.removeAttribute('data-modified');
            input.removeAttribute('data-overwrite');
            input.classList.remove('bg-yellow-50', 'border-yellow-400', 'text-yellow-900');
            input.classList.add('bg-white');
            if (input.getAttribute('data-type') === 'ca') input.classList.add('border-blue-200');
            if (input.getAttribute('data-type') === 'exam') input.classList.add('border-purple-200');
        });
    } catch (error) {
        console.error("Grading Sync Error:", error);
        Swal.fire('Security Exception', error.message || 'Failed to process grading data.', 'error');
    } finally {
        btn.innerHTML = ogText;
        btn.disabled = false;
    }
};