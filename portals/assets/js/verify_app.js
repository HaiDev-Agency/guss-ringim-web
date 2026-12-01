import { ENV } from './core_config.js';

window.resolveMediaUrl = function (url) {
    if (!url) return 'https://ui-avatars.com/api/?name=User&background=0F172A&color=fff';
    if (url.startsWith('http') || url.startsWith('data:')) return url;
    let cleanUrl = url.replace(/^\/+/, '');
    if (!cleanUrl.startsWith('uploads/')) cleanUrl = 'uploads/' + cleanUrl;
    return `${ENV.API_BASE_URL}/${cleanUrl}`;
};

document.addEventListener('DOMContentLoaded', () => {
    const verifyForm = document.getElementById('verifyForm');

    const urlParams = new URLSearchParams(window.location.search);
    const scannedId = urlParams.get('id') || urlParams.get('ref');

    if (scannedId) {
        const verifyInput = document.getElementById('verifyInput');
        if (verifyInput) verifyInput.value = scannedId;
        executeDocumentVerification(scannedId);
    }

    if (verifyForm) {
        verifyForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const input = document.getElementById('verifyInput').value.trim();
            if (input) executeDocumentVerification(input);
        });
    }
});

async function executeDocumentVerification(query) {
    const btn = document.getElementById('verifyBtn');
    const pane = document.getElementById('resultPane');
    let ogText = "Verify";

    if (btn) {
        ogText = btn.innerHTML;
        btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i>`;
        btn.disabled = true;
    }
    if (pane) pane.classList.add('hidden');

    try {
        const response = await fetch(`${ENV.API_BASE_URL}/api/public/verify?query=${encodeURIComponent(query)}`);
        const data = await response.json();

        if (response.ok && pane) {
            const rawPhoto = data.photoUrl ? data.photoUrl : '';
            const safePhoto = rawPhoto
                ? window.resolveMediaUrl(rawPhoto)
                : `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name || 'GUSS')}&background=0F172A&color=fff`;

            let statusBadge = "";
            let screeningHtml = "";
            let cardTheme = "";
            let icon = "";
            let docTitle = "";

            if (data.physicalClearanceStatus) {
                const isScreened = data.physicalClearanceStatus === 'CLEARED';
                screeningHtml = isScreened
                    ? `<div class="mt-3 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-start gap-2.5">
                        <i class="fa-solid fa-user-check text-emerald-400 mt-0.5"></i>
                        <div>
                            <span class="block text-[10px] font-black uppercase tracking-widest text-emerald-300">Physical Screening: CLEARED &amp; VERIFIED</span>
                            <span class="text-[11px] text-emerald-200/90 font-medium">${DOMPurify.sanitize(data.screeningNote || 'Original credentials verified by Admissions Officer.')}</span>
                        </div>
                       </div>`
                    : `<div class="mt-3 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-start gap-2.5">
                        <i class="fa-solid fa-clipboard-question text-amber-400 mt-0.5 animate-pulse"></i>
                        <div>
                            <span class="block text-[10px] font-black uppercase tracking-widest text-amber-300">Physical Screening: PENDING ORIGINAL CREDENTIALS</span>
                            <span class="text-[11px] text-amber-200/90 font-medium">${DOMPurify.sanitize(data.screeningNote || 'Candidate must present original credentials for physical clearance.')}</span>
                        </div>
                       </div>`;
            }

            if (data.docType === 'SERVICE_CERTIFICATE') {
                cardTheme = "bg-amber-900/20 border-amber-500/30";
                icon = "fa-award text-amber-400";
                docTitle = "Official Certificate of Service";
                statusBadge = data.status === 'HONORABLY DISCHARGED'
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-check-double mr-1"></i> Honorably Discharged</span>`
                    : `<span class="bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-500/50 shadow-sm"><i class="fa-solid fa-clock mr-1"></i> Active Duty</span>`;
            } else if (data.docType === 'BURSARY_RECEIPT') {
                const isVerified = data.status === 'VERIFIED' || data.status === 'PARTIALLY_REFUNDED';
                cardTheme = "bg-emerald-900/20 border-emerald-500/30";
                icon = "fa-receipt text-emerald-400";
                docTitle = "Official Bursary Payment Receipt";
                statusBadge = isVerified
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-check-double mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`
                    : `<span class="bg-amber-500/20 text-amber-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-amber-500/50 shadow-sm"><i class="fa-solid fa-clock mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`;
            } else if (data.docType === 'EXPENDITURE_VOUCHER') {
                const isDisbursed = data.status === 'APPROVED_DISBURSED';
                cardTheme = "bg-blue-900/20 border-blue-500/30";
                icon = "fa-file-invoice-dollar text-blue-400";
                docTitle = "Official Treasury Disbursement Voucher";
                statusBadge = isDisbursed
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-check-double mr-1"></i> Approved &amp; Disbursed</span>`
                    : `<span class="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-500/50 shadow-sm"><i class="fa-solid fa-ban mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`;
            } else if (data.docType === 'ADMISSION_LETTER') {
                cardTheme = "bg-blue-900/20 border-blue-500/30";
                icon = "fa-file-contract text-blue-400";
                docTitle = "Official Admission Letter";
                statusBadge = data.status === 'AUTHENTIC & ADMITTED'
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-check-circle mr-1"></i> Authentic &amp; Admitted</span>`
                    : `<span class="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-500/50 shadow-sm animate-pulse"><i class="fa-solid fa-skull mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`;
            } else if (data.docType === 'STAFF_ID') {
                const isActive = data.status === 'APPROVED' || data.status === 'ACTIVATED';
                if (data.role === 'NYSC' || data.role === 'TP') {
                    cardTheme = "bg-orange-900/20 border-orange-500/30";
                    icon = "fa-id-badge text-orange-400";
                    docTitle = "Transient Personnel ID";
                } else {
                    cardTheme = "bg-purple-900/20 border-purple-500/30";
                    icon = "fa-id-card-clip text-purple-400";
                    docTitle = "Permanent Faculty ID";
                }
                statusBadge = isActive
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-shield-check mr-1"></i> Active Personnel</span>`
                    : `<span class="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-500/50 shadow-sm"><i class="fa-solid fa-ban mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`;
            } else {
                const isActive = data.status === 'ADMITTED';
                cardTheme = "bg-emerald-900/20 border-emerald-500/30";
                icon = "fa-graduation-cap text-emerald-400";
                docTitle = "Institutional Student ID";
                statusBadge = isActive
                    ? `<span class="bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/50 shadow-sm"><i class="fa-solid fa-check-circle mr-1"></i> Active Student</span>`
                    : `<span class="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-500/50 shadow-sm animate-pulse"><i class="fa-solid fa-skull mr-1"></i> ${DOMPurify.sanitize(data.status)}</span>`;
            }

            pane.innerHTML = `
                <div class="${cardTheme} border rounded-2xl p-6 shadow-xl relative overflow-hidden backdrop-blur-md">
                    <div class="absolute -right-6 -top-6 opacity-10 text-9xl"><i class="fa-solid ${icon.split(' ')[0]}"></i></div>
                    <div class="flex items-center gap-2 mb-4 border-b border-white/10 pb-3 relative z-10">
                        <i class="fa-solid ${icon} text-xl"></i>
                        <h4 class="font-black text-slate-300 uppercase tracking-widest text-xs">${docTitle}</h4>
                    </div>
                    <div class="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
                        <img src="${DOMPurify.sanitize(safePhoto)}" class="w-28 h-28 rounded-xl object-cover border-2 border-white/20 shadow-md bg-slate-800 shrink-0">
                        <div class="w-full text-center sm:text-left">
                            <h3 class="text-xl font-black text-white uppercase tracking-wide mb-2">${DOMPurify.sanitize(data.name)}</h3>
                            <p class="text-sm font-mono font-black text-slate-300 mb-1 bg-black/30 inline-block px-2 py-1 rounded border border-white/10">${DOMPurify.sanitize(data.identity)}</p>
                            <p class="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">${DOMPurify.sanitize(data.role)}</p>
                            <div class="flex justify-center sm:justify-start">${statusBadge}</div>
                            ${screeningHtml}
                        </div>
                    </div>
                    <div class="mt-5 p-3 bg-black/20 rounded-xl border border-white/5 text-[10px] text-slate-400 font-bold flex items-start gap-2 relative z-10 shadow-inner">
                        <i class="fa-solid fa-lock text-emerald-500 mt-0.5 text-sm"></i>
                        <p>This document has been cryptographically verified in real time against the central PostgreSQL database of Government Unity Secondary School, Ringim.</p>
                    </div>
                </div>
            `;
            pane.classList.remove('hidden');
        } else if (pane) {
            pane.innerHTML = `
                <div class="bg-red-900/20 border border-red-500/30 rounded-2xl p-6 shadow-xl flex items-start gap-4 backdrop-blur-md">
                    <i class="fa-solid fa-circle-xmark text-red-500 text-4xl"></i>
                    <div>
                        <h3 class="text-lg font-black text-red-400 uppercase tracking-wide mb-1">Verification Failed</h3>
                        <p class="text-sm text-red-300/80 font-medium">${DOMPurify.sanitize(data.message || data.error || 'No authentic record found matching this identity parameter.')}</p>
                    </div>
                </div>
            `;
            pane.classList.remove('hidden');
        }
    } catch (error) {
        if (pane) {
            pane.innerHTML = `<div class="text-center text-red-400 font-bold text-sm bg-red-900/20 p-4 rounded-xl border border-red-500/30 backdrop-blur-md"><i class="fa-solid fa-wifi mr-2"></i> Network connection failed.</div>`;
            pane.classList.remove('hidden');
        }
    } finally {
        if (btn) {
            btn.innerHTML = ogText;
            btn.disabled = false;
        }
    }
}