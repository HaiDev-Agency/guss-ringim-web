// =========================================================================
// G.U.S.S. RINGIM — ENTERPRISE BURSARY & TREASURY CONTROLLER
// Location: portals/assets/js/bursary_terminal_app.js
// =========================================================================
import { ApiGateway } from './api_gateway.js';
import { SessionManager } from './session_manager.js';
import { CoreUI } from './core_ui.js';

let treasurySummary = {};
let feeSchedules = [];
let paymentLedger = [];
let expendituresLedger = [];
let refundsLedger = [];
let defaultersLedger = [];
let currentActiveTab = 'schedules';

const fmtMoney = (val) =>
    `₦${Number(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const safeText = (val) =>
    (typeof DOMPurify !== 'undefined' ? DOMPurify.sanitize(String(val ?? '')) : String(val ?? ''));

async function promptZeroTrust(title, htmlMessage, confirmColor = '#0F172A') {
    const res = await Swal.fire({
        title,
        html: `${htmlMessage}<br><br>Enter Bursar / Admin Password to authorize:`,
        input: 'password',
        inputAttributes: { autocapitalize: 'off', autocorrect: 'off' },
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: confirmColor,
        confirmButtonText: 'Authorize'
    });
    return (res.isConfirmed && res.value) ? res.value : null;
}

// =========================================================================
// ENTERPRISE NIBSS BANK RESOLUTION & OMNI-SEARCH
// =========================================================================
let nigerianBanks = [];
let resolvedAccountName = "";

window.addEventListener('DOMContentLoaded', async () => {
    // Fetch live banks immediately for dropdowns
    ApiGateway.get('/bursary/banks').then(data => {
        if (data && Array.isArray(data)) nigerianBanks = data.sort((a, b) => a.name.localeCompare(b.name));
        let options = '<option value="">Select NIBSS Bank...</option>';
        nigerianBanks.forEach(b => options += `<option value="${DOMPurify.sanitize(b.code)}">${DOMPurify.sanitize(b.name)}</option>`);

        const expBank = document.getElementById('expBankCode');
        const refBank = document.getElementById('refBankCode');
        if (expBank) expBank.innerHTML = options;
        if (refBank) refBank.innerHTML = options;
    }).catch(e => console.warn("Failed to load NIBSS banks", e));
});

window.resolveBankAccount = async function (accountInputId, bankSelectId, nameDisplayId) {
    const accountNo = document.getElementById(accountInputId).value;
    const bankCode = document.getElementById(bankSelectId).value;
    const nameDisplay = document.getElementById(nameDisplayId);

    if (accountNo.length === 10 && bankCode) {
        nameDisplay.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-blue-500"></i> Resolving...`;
        try {
            const data = await ApiGateway.get(`/bursary/resolve-account?accountNumber=${accountNo}&bankCode=${bankCode}`);
            resolvedAccountName = data.account_name;
            nameDisplay.innerHTML = `<i class="fa-solid fa-check-circle text-emerald-500 mr-1"></i> ${DOMPurify.sanitize(resolvedAccountName)}`;
            nameDisplay.className = "text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-2 block";
        } catch (e) {
            resolvedAccountName = "";
            nameDisplay.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-red-500 mr-1"></i> Invalid Account`;
            nameDisplay.className = "text-[10px] font-black uppercase tracking-widest text-red-500 mt-2 block";
        }
    } else {
        resolvedAccountName = "";
        if (nameDisplay) nameDisplay.innerHTML = '';
    }
};

window.toggleExpBankDetails = function (method) {
    const block = document.getElementById('expBankDetailsBlock');
    if (method === 'BANK_TRANSFER') {
        block.classList.remove('hidden');
        block.classList.add('grid');
    } else {
        block.classList.add('hidden');
        block.classList.remove('grid');
        resolvedAccountName = "";
        document.getElementById('expResolvedName').innerHTML = '';
        document.getElementById('expAcctNo').value = '';
    }
};

window.toggleRefBankDetails = function (method) {
    const block = document.getElementById('refBankDetailsBlock');
    if (method === 'BANK_TRANSFER') {
        block.classList.remove('hidden');
        block.classList.add('grid');
    } else {
        block.classList.add('hidden');
        block.classList.remove('grid');
        resolvedAccountName = "";
        document.getElementById('refResolvedName').innerHTML = '';
        document.getElementById('refAcctNo').value = '';
    }
};

window.executeOmniSearch = async function () {
    const inputEl = document.getElementById('omniSearchInput');
    const input = inputEl ? inputEl.value.trim() : '';
    const resultsBox = document.getElementById('omniSearchResults');
    if (!resultsBox) return;

    // Unlock parent card overflow so dropdown floats above the table below without clipping
    const parentCard = resultsBox.closest('.overflow-hidden');
    if (parentCard) {
        parentCard.classList.remove('overflow-hidden');
        parentCard.classList.add('overflow-visible', 'z-40');
    }
    resultsBox.className = "absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border-2 border-slate-200 max-h-80 overflow-y-auto z-[120]";

    if (input.length < 3) {
        resultsBox.classList.add('hidden');
        return;
    }

    resultsBox.classList.remove('hidden');
    resultsBox.innerHTML = `<div class="p-4 text-center text-xs text-slate-400 font-bold"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Searching Vault...</div>`;

    try {
        const results = await ApiGateway.get(`/bursary/omnisearch?query=${encodeURIComponent(input)}`);
        if (!results || results.length === 0) {
            resultsBox.innerHTML = `<div class="p-4 text-center text-xs text-red-500 font-bold">No financial records found.</div>`;
            return;
        }

        resultsBox.innerHTML = results.map(r => {
            const isInflow = r.type.includes('INFLOW');
            const icon = isInflow ? 'fa-arrow-down text-emerald-600 bg-emerald-50' : 'fa-arrow-up text-rose-600 bg-rose-50';
            return `
            <div class="flex items-center justify-between p-3.5 border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors" onclick="printDocument('${r.type}', '${DOMPurify.sanitize(r.reference)}')">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${icon}"><i class="fa-solid ${icon.split(' ')[0]}"></i></div>
                    <div class="min-w-0">
                        <p class="text-xs font-black text-slate-800 uppercase truncate">${DOMPurify.sanitize(r.name)}</p>
                        <p class="text-[10px] font-mono text-slate-500">${DOMPurify.sanitize(r.reference)} • <span class="font-bold text-gussNavy">${DOMPurify.sanitize(r.status)}</span></p>
                    </div>
                </div>
                <div class="text-right shrink-0 ml-3">
                    <p class="text-sm font-black text-gussNavy font-mono">₦${Number(r.amount).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</p>
                    <p class="text-[9px] font-black text-blue-600 uppercase tracking-widest"><i class="fa-solid fa-print mr-1"></i> Print PDF</p>
                </div>
            </div>`;
        }).join('');
    } catch (e) {
        resultsBox.innerHTML = `<div class="p-4 text-center text-xs text-red-500 font-bold">Search Failed.</div>`;
    }
};

const bursaryTextCache = new Map();

window.viewBursaryFullText = function (key, title) {
    const text = bursaryTextCache.get(key) || '';
    Swal.fire({
        title: title || 'Full Details',
        html: `<div class="text-left text-xs text-slate-700 leading-relaxed p-4 bg-slate-50 rounded-xl border border-slate-200">${DOMPurify.sanitize(text)}</div>`,
        confirmButtonColor: '#0F172A'
    });
};

window.printDocument = async function (type, reference) {
    try {
        let endpoint;
        if (type === 'REFUND_VOUCHER') {
            endpoint = `/bursary/refund-voucher/${encodeURIComponent(reference)}`;
        } else if (type === 'STUDENT_STATEMENT') {
            endpoint = `/bursary/student-statement?admNo=${encodeURIComponent(reference)}`;
        } else if (type.includes('INFLOW')) {
            endpoint = `/bursary/receipt/${encodeURIComponent(reference)}`;
        } else {
            endpoint = `/bursary/expenditure-voucher?voucherNo=${encodeURIComponent(reference)}`;
        }
        const blob = await ApiGateway.getBlob(endpoint);
        if (blob) {
            const url = window.URL.createObjectURL(blob);
            window.open(url, '_blank');
        }
    } catch (e) {
        Swal.fire('PDF Error', e.message || 'Document generation failed.', 'error');
    }
};

// =========================================================================
// 1. BOOTSTRAP & ARCHIVE IMMUTABILITY GUARD
// =========================================================================
window.onload = async function () {
    CoreUI.init();
    await SessionManager.initHeaderDropdown();

    const nameDisplay = document.getElementById('activeBursarNameDisplay');
    if (nameDisplay) {
        nameDisplay.textContent = sessionStorage.getItem('guss_user_name') || 'Central Bursar';
    }

    const expDateEl = document.getElementById('expDate');
    if (expDateEl) {
        expDateEl.value = new Date().toISOString().split('T')[0];
    }

    await refreshAllTreasuryData();
    window.applyArchiveReadonlyState();
    window.switchTab('schedules');
};

window.addEventListener('gussTimeMachineChanged', async () => {
    await refreshAllTreasuryData();
    window.applyArchiveReadonlyState();
    window.switchTab(currentActiveTab);
});

async function refreshAllTreasuryData() {
    const activeContext = SessionManager.getCurrentContextString();
    const encSession = encodeURIComponent(activeContext);

    try {
        const [sumRes, schRes, ledRes, expRes, refRes, defRes] = await Promise.all([
            ApiGateway.get(`/bursary/summary?session=${encSession}`).catch(() => ({})),
            ApiGateway.get('/bursary/schedules').catch(() => []),
            ApiGateway.get(`/bursary/ledger?session=${encSession}&status=ALL`).catch(() => []),
            ApiGateway.get(`/bursary/expenditures?session=${encSession}`).catch(() => []),
            ApiGateway.get('/bursary/refunds').catch(() => []),
            ApiGateway.get(`/bursary/defaulters?session=${encSession}`).catch(() => [])
        ]);

        treasurySummary = sumRes || {};
        feeSchedules = Array.isArray(schRes) ? schRes : [];
        paymentLedger = Array.isArray(ledRes) ? ledRes : [];
        expendituresLedger = Array.isArray(expRes) ? expRes : [];
        refundsLedger = Array.isArray(refRes) ? refRes : [];
        defaultersLedger = Array.isArray(defRes) ? defRes : [];

        hydrateTreasuryKpis();
    } catch (err) {
        console.error('Treasury synchronization error:', err);
    }
}

function hydrateTreasuryKpis() {
    const elNetInflow = document.getElementById('kpiNetInflow');
    const elGrossBreak = document.getElementById('kpiGrossBreakdown');
    const elTotalExp = document.getElementById('kpiTotalExpenditures');
    const elNetBal = document.getElementById('kpiNetBalance');
    const elAlumniEndow = document.getElementById('kpiAlumniEndowment');
    const elPending = document.getElementById('kpiPendingQueue');
    const elFailed = document.getElementById('kpiFailedSubtext');

    if (elNetInflow) elNetInflow.textContent = fmtMoney(treasurySummary.netInflow);
    if (elGrossBreak) {
        elGrossBreak.textContent = `Gross: ${fmtMoney(treasurySummary.grossInflow)} | Refunds: ${fmtMoney(treasurySummary.totalRefunds)}`;
    }
    if (elTotalExp) elTotalExp.textContent = fmtMoney(treasurySummary.totalExpenditures);
    if (elNetBal) elNetBal.textContent = fmtMoney(treasurySummary.netTreasuryBalance);
    if (elAlumniEndow) {
        elAlumniEndow.textContent = `Alumni Endowment: ${fmtMoney(treasurySummary.alumniEndowmentCleared)}`;
    }
    if (elPending) elPending.textContent = `${Number(treasurySummary.pendingCount || 0)} Pending`;
    if (elFailed) {
        elFailed.textContent = `${Number(treasurySummary.failedCount || 0)} Failed — Click to Resolve`;
    }

    const toggleEl = document.getElementById('paymentGatewayToggle');
    if (toggleEl) toggleEl.checked = (treasurySummary.gatewayStatus || 'OPEN') === 'OPEN';

    const deadlineEl = document.getElementById('financeDeadlineInput');
    if (deadlineEl && treasurySummary.paymentDeadline) {
        deadlineEl.value = treasurySummary.paymentDeadline;
    }

    evaluateFinancialDeadlineBadge();
}

function evaluateFinancialDeadlineBadge() {
    const timerDisplay = document.getElementById('gradingTimerDisplay');
    if (!timerDisplay) return;

    const gatewayStatus = treasurySummary.gatewayStatus || 'OPEN';
    if (gatewayStatus === 'CLOSED') {
        timerDisplay.innerHTML = `<i class="fa-solid fa-lock text-red-400"></i> GATEWAY CLOSED`;
        timerDisplay.className = "hidden sm:flex items-center gap-2 bg-slate-900/80 text-red-400 px-3 py-0.5 rounded-full border border-red-800/50 text-[10px] shadow-inner ml-4";
        return;
    }

    const deadlineStr = treasurySummary.paymentDeadline;
    if (!deadlineStr) {
        timerDisplay.innerHTML = `<i class="fa-solid fa-infinity text-blue-400"></i> Open Timeline`;
        timerDisplay.className = "hidden sm:flex items-center gap-2 bg-slate-800 border border-slate-700 text-blue-300 px-3 py-1 rounded-md text-[10px] shadow-inner ml-4";
        return;
    }

    const distance = new Date(deadlineStr + "T23:59:59").getTime() - Date.now();
    if (distance < 0) {
        timerDisplay.innerHTML = `<i class="fa-solid fa-lock text-red-400"></i> DEADLINE PASSED`;
        timerDisplay.className = "hidden sm:flex items-center gap-2 bg-slate-900/80 text-red-400 px-3 py-0.5 rounded-full border border-red-800/50 text-[10px] shadow-inner ml-4";
    } else {
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        timerDisplay.innerHTML = `<i class="fa-solid fa-clock text-amber-400"></i> ${days} Days Left`;
        timerDisplay.className = "hidden sm:flex items-center gap-2 bg-amber-900/40 text-amber-200 px-3 py-0.5 rounded-full border border-amber-800/50 text-[10px] shadow-inner ml-4";
    }
}

window.applyArchiveReadonlyState = function () {
    const isHistorical = SessionManager.isHistoricalArchiveMode();
    const mainContent = document.querySelector('main');
    if (!mainContent) return;

    const oldBanner = document.getElementById('bursaryHistoricalBanner');
    if (oldBanner) oldBanner.remove();

    if (isHistorical) {
        const banner = document.createElement('div');
        banner.id = 'bursaryHistoricalBanner';
        banner.className = 'bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl shadow-sm w-full flex items-center justify-between';
        banner.innerHTML = `
            <div>
                <h3 class="text-red-800 font-black uppercase tracking-widest text-xs"><i class="fa-solid fa-lock mr-2"></i> HISTORICAL ARCHIVE ENFORCED</h3>
                <p class="text-red-700 text-[10px] mt-1 font-bold">You are viewing a sealed academic term. Manual clearances, refunds, vouchers, and fee schedule modifications are locked.</p>
            </div>
            <span class="bg-red-100 text-red-800 text-[9px] font-black uppercase px-3 py-1 rounded-full border border-red-300 shrink-0">Read-Only</span>
        `;
        mainContent.prepend(banner);
    }
};

// =========================================================================
// 2. TAB ROUTER
// =========================================================================
window.switchTab = function (tabId) {
    currentActiveTab = tabId;
    const tabs = ['schedules', 'ledger', 'reconcile', 'expenditures', 'refunds', 'enforcement', 'alumni'];

    tabs.forEach(id => {
        const cap = id.charAt(0).toUpperCase() + id.slice(1);
        const btn = document.getElementById(`tabBtn${cap}`);
        const content = document.getElementById(`tabContent${cap}`);
        if (!btn || !content) return;

        if (id === tabId) {
            btn.className = "whitespace-nowrap px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all bg-white shadow text-gussNavy border border-slate-200";
            content.classList.remove('hidden');
            content.classList.add(id === 'schedules' ? 'block' : 'flex');
        } else {
            btn.className = "whitespace-nowrap px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all text-slate-500 hover:text-gussNavy";
            content.classList.add('hidden');
            content.classList.remove('block', 'flex');
        }
    });

    if (tabId === 'schedules') window.renderFeeSchedules();
    if (tabId === 'ledger') window.renderAuditLedger();
    if (tabId === 'reconcile') window.renderReconcileQueue();
    if (tabId === 'expenditures') window.renderExpendituresTable();
    if (tabId === 'refunds') window.renderRefundsTable();
    if (tabId === 'enforcement') window.renderDefaultersMatrix();
    if (tabId === 'alumni') window.renderAlumniEndowment();
};

// =========================================================================
// 3. GATEWAY CONTROLS, DEADLINE, BROADCAST & CSV CASHBOOK EXPORT
// =========================================================================
window.togglePaymentGateway = async function () {
    const toggle = document.getElementById('paymentGatewayToggle');
    if (SessionManager.isHistoricalArchiveMode()) {
        toggle.checked = !toggle.checked;
        return Swal.fire('Archive Lockout', 'Cannot modify gateway in historical view.', 'error');
    }

    const newStatus = toggle.checked ? 'OPEN' : 'CLOSED';
    const adminPassword = await promptZeroTrust('Payment Gateway Control', `Switch the Student Payment Portal to <b>${newStatus}</b>?`, '#005A36');
    if (!adminPassword) {
        toggle.checked = !toggle.checked;
        return;
    }

    try {
        await ApiGateway.post('/bursary/controls', {
            gatewayStatus: newStatus,
            paymentDeadline: document.getElementById('financeDeadlineInput')?.value || '',
            adminPassword
        });
        await refreshAllTreasuryData();
        Swal.fire('Synchronized', `Payment portal is now ${newStatus}.`, 'success');
    } catch (err) {
        toggle.checked = !toggle.checked;
        Swal.fire('Failed', err.message, 'error');
    }
};

window.setFinancialDeadline = async function () {
    if (SessionManager.isHistoricalArchiveMode()) {
        return Swal.fire('Archive Lockout', 'Cannot modify deadline in historical view.', 'error');
    }
    const dateVal = document.getElementById('financeDeadlineInput')?.value;
    if (!dateVal) return Swal.fire('Validation Error', 'Select a valid deadline date.', 'warning');

    const adminPassword = await promptZeroTrust('Enforce Payment Deadline', `Set global fee deadline to <b>${safeText(dateVal)}</b>?`, '#0F172A');
    if (!adminPassword) return;

    try {
        await ApiGateway.post('/bursary/controls', {
            gatewayStatus: document.getElementById('paymentGatewayToggle')?.checked ? 'OPEN' : 'CLOSED',
            paymentDeadline: dateVal,
            adminPassword
        });
        await refreshAllTreasuryData();
        Swal.fire('Enforced', `Payment deadline locked to ${dateVal}.`, 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.pushBursaryAnnouncement = async function () {
    if (SessionManager.isHistoricalArchiveMode()) {
        return Swal.fire('Archive Lockout', 'Cannot broadcast in historical view.', 'error');
    }
    const input = document.getElementById('bursaryBroadcastInput');
    const message = input?.value.trim();
    if (!message) return Swal.fire('Validation Error', 'Enter a financial notice to broadcast.', 'warning');

    const adminPassword = await promptZeroTrust('Bursary Broadcast', `Transmit financial circular to all Student Portals?`, '#2563eb');
    if (!adminPassword) return;

    try {
        await ApiGateway.post('/bursary/broadcast', { message, adminPassword });
        input.value = '';
        Swal.fire('Broadcast Live', 'Financial notice published to all students.', 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.exportCashbookCsv = async function () {
    try {
        const session = encodeURIComponent(SessionManager.getCurrentContextString());
        const blob = await ApiGateway.getBlob(`/bursary/export/cashbook?session=${session}`, 'text/csv');
        if (!blob) return;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GUSS_Treasury_Cashbook_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    } catch (err) {
        Swal.fire('Export Error', err.message || 'Could not export cashbook.', 'error');
    }
};

// =========================================================================
// DYNAMIC FEE BUILDER & LINE ITEM CONTROLLER
// =========================================================================
let dynamicFeeItems = [];

window.addFeeLineItem = function (name = '', amount = 0) {
    dynamicFeeItems.push({ id: Date.now() + Math.random(), name, amount });
    renderFeeLineItems();
};

window.removeFeeLineItem = function (id) {
    dynamicFeeItems = dynamicFeeItems.filter(item => item.id !== id);
    renderFeeLineItems();
};

window.updateFeeLineItem = function (id, field, value) {
    const item = dynamicFeeItems.find(i => i.id === id);
    if (item) {
        item[field] = field === 'amount' ? (parseFloat(value) || 0) : value;
        renderFeeLineItems();
    }
};

window.renderFeeLineItems = function () {
    const container = document.getElementById('dynamicFeeItemsContainer');
    if (!container) return;

    let total = 0;
    if (dynamicFeeItems.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 italic text-center py-4">No line items added. Click "Add Line Item" to build the fee structure.</p>`;
    } else {
        container.innerHTML = dynamicFeeItems.map(item => {
            total += item.amount;
            return `
            <div class="flex gap-3 items-center bg-slate-50 p-2 rounded-lg border border-slate-200">
                <input type="text" placeholder="Item Name (e.g. Tuition, Sports, MSSN)" value="${DOMPurify.sanitize(item.name)}" onchange="updateFeeLineItem(${item.id}, 'name', this.value)" class="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold focus:outline-none focus:border-gussGreen">
                <div class="relative w-40">
                    <span class="absolute left-3 top-2 text-xs font-black text-slate-400">₦</span>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value="${item.amount}" onchange="updateFeeLineItem(${item.id}, 'amount', this.value)" class="w-full bg-white border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-xs font-mono font-bold focus:outline-none focus:border-gussGreen">
                </div>
                <button type="button" onclick="removeFeeLineItem(${item.id})" class="text-red-500 hover:bg-red-100 bg-red-50 p-2 rounded-lg transition-colors"><i class="fa-solid fa-trash"></i></button>
            </div>`;
        }).join('');
    }
    document.getElementById('dynamicFeeTotal').innerText = fmtMoney(total);
};

window.prefillScheduleForEdit = function (scopeKey) {
    const sch = feeSchedules.find(s => (s.scope || s.scopeKey) === scopeKey);
    if (!sch) return;

    if (sch.studentCategory && document.getElementById('schCategory')) {
        document.getElementById('schCategory').value = sch.studentCategory;
    }
    if (sch.academicLevel && document.getElementById('schLevel')) {
        document.getElementById('schLevel').value = sch.academicLevel;
    }
    if (sch.department && document.getElementById('schDept')) {
        document.getElementById('schDept').value = sch.department;
    }
    if (sch.specialization && document.getElementById('schSpec')) {
        document.getElementById('schSpec').value = sch.specialization;
    }

    dynamicFeeItems = [];
    const itemsObj = sch.lineItems || sch.items || {};
    Object.entries(itemsObj).forEach(([name, amount]) => {
        dynamicFeeItems.push({ id: Date.now() + Math.random(), name, amount: Number(amount) });
    });
    renderFeeLineItems();

    const form = document.getElementById('newTemplateForm');
    if (form) {
        form.classList.remove('hidden');
        form.scrollIntoView({ behavior: 'smooth' });
    }
};

window.saveFeeSchedule = async function (e) {
    e.preventDefault();
    if (SessionManager.isHistoricalArchiveMode()) return Swal.fire('Archive Lockout', 'Fee templates cannot be altered in historical view.', 'error');

    if (dynamicFeeItems.length === 0) return Swal.fire('Validation Error', 'You must add at least one fee line item.', 'warning');

    const studentCategory = document.getElementById('schCategory').value;
    const academicLevel = document.getElementById('schLevel').value;
    const department = document.getElementById('schDept').value;
    const specialization = document.getElementById('schSpec').value;

    let lineItemsMap = {};
    let total = 0;
    dynamicFeeItems.forEach(item => {
        if (item.name.trim()) {
            lineItemsMap[item.name.trim()] = item.amount;
            total += item.amount;
        }
    });

    const adminPassword = await promptZeroTrust(
        'Deploy Dynamic Fee Schedule',
        `Deploy billing template (Total: <b>${fmtMoney(total)}</b>)?`,
        '#059669'
    );
    if (!adminPassword) return;

    try {
        await ApiGateway.post('/bursary/schedules', {
            studentCategory, academicLevel, department, specialization,
            lineItems: lineItemsMap, adminPassword
        });
        document.getElementById('newTemplateForm')?.classList.add('hidden');
        dynamicFeeItems = [];
        await refreshAllTreasuryData();
        window.renderFeeSchedules();
        Swal.fire('Deployed', `Template synchronized with PostgreSQL Vault.`, 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.renderFeeSchedules = function () {
    const grid = document.getElementById('schedulesGrid');
    if (!grid) return;

    if (!Array.isArray(feeSchedules) || feeSchedules.length === 0) {
        grid.innerHTML = `<div class="col-span-2 text-center py-8 text-slate-400 font-bold text-xs"><i class="fa-solid fa-file-invoice block text-3xl mb-3 opacity-30"></i> No billing templates configured.</div>`;
        return;
    }

    const isHistorical = SessionManager.isHistoricalArchiveMode();
    grid.innerHTML = feeSchedules.map(sch => {
        const scopeLabel = sch.scope || sch.scopeKey || 'TEMPLATE';
        const itemsObj = sch.lineItems || sch.items || {};
        let itemsHtml = '';
        Object.entries(itemsObj).forEach(([name, amt]) => {
            itemsHtml += `<div class="flex justify-between text-xs font-medium"><span class="text-slate-500">${DOMPurify.sanitize(name)}</span><span class="font-mono text-slate-800">${fmtMoney(amt)}</span></div>`;
        });

        return `
        <div class="border border-slate-200 rounded-2xl p-5 hover:shadow-md transition-shadow bg-slate-50 relative overflow-hidden">
            <div class="absolute top-0 right-0 ${sch.isActive ? 'bg-emerald-600' : 'bg-slate-400'} text-white text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-bl-lg">${sch.isActive ? 'Active' : 'Inactive'}</div>
            <div class="flex items-center justify-between mb-4 pr-16">
                <h3 class="font-black text-slate-800 uppercase tracking-wide text-xs">
                    <i class="fa-solid fa-layer-group text-slate-400 mr-1.5"></i> ${safeText(scopeLabel)}
                </h3>
                ${!isHistorical ? `<button onclick="prefillScheduleForEdit('${safeText(scopeLabel)}')" class="text-[10px] font-black text-blue-600 hover:underline uppercase"><i class="fa-solid fa-pen mr-1"></i> Edit</button>` : ''}
            </div>
            <div class="space-y-2 mb-4 border-b border-slate-200 pb-4">
                ${itemsHtml || '<p class="text-[10px] text-slate-400 italic">No line items</p>'}
            </div>
            <div class="flex justify-between items-center">
                <span class="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Termly Obligation</span>
                <span class="text-lg font-black text-gussGreen font-mono">${fmtMoney(sch.totalAmount)}</span>
            </div>
        </div>`;
    }).join('');
};


// =========================================================================
// ALUMNI ENDOWMENT MANAGEMENT TOOLS
// =========================================================================
window.renderAlumniEndowment = async function () {
    const tbody = document.getElementById('alumniEndowmentBody');
    const catList = document.getElementById('adminDonationCategoriesList');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-8 text-slate-400"><i class="fa-solid fa-spinner fa-spin text-2xl mb-2"></i><br>Syncing Ledger...</td></tr>';

    try {
        const [res, cats] = await Promise.all([
            ApiGateway.get('/bursary/endowment/ledger'),
            ApiGateway.get('/bursary/donations/categories').catch(() => [])
        ]);

        const donations = res?.transactions || [];
        document.getElementById('alumniTotalCleared').innerText = fmtMoney(res?.totalClearedFunds || 0);

        if (catList && Array.isArray(cats)) {
            catList.innerHTML = cats.map(c => `
                <div class="flex justify-between items-center p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <div>
                        <p class="text-xs font-black text-slate-800 uppercase">${DOMPurify.sanitize(c.name)}</p>
                        <p class="text-[9px] text-slate-400">${DOMPurify.sanitize(c.description || '')}</p>
                    </div>
                    <button onclick="deleteDonationCategory('${c.id}', '${DOMPurify.sanitize(c.name.replace(/'/g, "\\'"))}')" class="text-red-500 hover:text-red-700 text-xs"><i class="fa-solid fa-trash"></i></button>
                </div>
            `).join('') || '<p class="text-xs text-slate-400">No categories defined.</p>';
        }

        if (donations.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="px-6 py-8 text-center text-slate-400 font-bold">No alumni contributions found.</td></tr>`;
            return;
        }

        tbody.innerHTML = donations.map(d => {
            let badge = `<span class="bg-amber-100 text-amber-700 px-2 py-1 rounded text-[9px] font-black uppercase">Pending</span>`;
            if (d.status === 'CLEARED') badge = `<span class="bg-emerald-100 text-emerald-600 px-2 py-1 rounded text-[9px] font-black uppercase"><i class="fa-solid fa-check"></i> Cleared</span>`;
            if (d.status === 'FAILED') badge = `<span class="bg-red-100 text-red-600 px-2 py-1 rounded text-[9px] font-black uppercase"><i class="fa-solid fa-xmark"></i> Failed</span>`;

            return `
            <tr class="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                <td class="px-3 py-4 font-mono text-[10px] font-bold text-blue-700">${DOMPurify.sanitize(d.txId)}<br><span class="text-[8px] text-slate-400">${DOMPurify.sanitize(d.date)}</span></td>
                <td class="px-3 py-4"><p class="font-bold text-slate-800 text-xs uppercase">${DOMPurify.sanitize(d.name)}</p><p class="text-[9px] text-slate-500 font-mono">${DOMPurify.sanitize(d.id)}</p></td>
                <td class="px-3 py-4 text-slate-700 text-xs font-bold">${DOMPurify.sanitize(d.purpose)}</td>
                <td class="px-3 py-4 text-emerald-600 font-black font-mono">${fmtMoney(d.amount)}</td>
                <td class="px-3 py-4 text-center">${badge}</td>
            </tr>`;
        }).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5" class="px-6 py-8 text-center text-red-500 font-bold">Failed to load alumni ledger.</td></tr>`;
    }
};

window.submitDonationCategory = async function (e) {
    e.preventDefault();
    const name = document.getElementById('catName').value.trim();
    const description = document.getElementById('catDesc').value.trim();

    const adminPassword = await promptZeroTrust('Add Donation Category', `Create category <b>${DOMPurify.sanitize(name)}</b>?`, '#1E3A8A');
    if (!adminPassword) return;

    try {
        await ApiGateway.post('/bursary/donations/categories', { name, description, adminPassword });
        e.target.reset();
        await window.renderAlumniEndowment();
        Swal.fire('Success', 'Donation category added.', 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.deleteDonationCategory = async function (id, name) {
    const adminPassword = await promptZeroTrust('Delete Category', `Deactivate donation category <b>${DOMPurify.sanitize(name)}</b>?`, '#ef4444');
    if (!adminPassword) return;

    try {
        await ApiGateway.post(`/bursary/donations/categories/${encodeURIComponent(id)}/delete`, { adminPassword });
        await window.renderAlumniEndowment();
        Swal.fire('Removed', 'Category deactivated.', 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

// =========================================================================
// 5. TAB 2: AUDIT LEDGER
// =========================================================================
window.renderAuditLedger = function () {
    const ledgerBody = document.getElementById('ledgerBody');
    if (!ledgerBody) return;

    const statusFilter = document.getElementById('ledgerStatusFilter')?.value || 'ALL';
    const isHistorical = SessionManager.isHistoricalArchiveMode();

    const rows = paymentLedger.filter(p => statusFilter === 'ALL' || p.status === statusFilter);
    if (rows.length === 0) {
        ledgerBody.innerHTML = `<tr><td colspan="6" class="py-12 text-center text-slate-400 font-bold text-xs"><i class="fa-solid fa-inbox text-3xl mb-3 opacity-30 block"></i> No transactions match the selected filter.</td></tr>`;
        return;
    }

    ledgerBody.innerHTML = rows.map(rec => {
        const st = (rec.status || 'PENDING').toUpperCase();
        let badge = `<span class="bg-amber-100 text-amber-800 px-2 py-1 rounded text-[9px] font-black uppercase border border-amber-200">Pending</span>`;
        if (st === 'VERIFIED') badge = `<span class="bg-emerald-100 text-emerald-800 px-2 py-1 rounded text-[9px] font-black uppercase border border-emerald-200"><i class="fa-solid fa-check-double mr-1"></i> Verified</span>`;
        else if (st === 'PARTIALLY_REFUNDED') badge = `<span class="bg-purple-100 text-purple-800 px-2 py-1 rounded text-[9px] font-black uppercase border border-purple-200">Partial Refund</span>`;
        else if (st === 'REFUNDED') badge = `<span class="bg-red-100 text-red-800 px-2 py-1 rounded text-[9px] font-black uppercase border border-red-200">Refunded</span>`;
        else if (st === 'FAILED' || st === 'VOIDED') badge = `<span class="bg-slate-200 text-slate-700 px-2 py-1 rounded text-[9px] font-black uppercase">${safeText(st)}</span>`;

        const refundable = Math.max(0, Number(rec.amount || 0) - Number(rec.refundedAmount || 0));
        const pdfBtn = `<button onclick="printDocument('INFLOW_RECEIPT', '${safeText(rec.reference)}')" class="bg-slate-100 hover:bg-slate-200 text-gussNavy border border-slate-300 px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1"><i class="fa-solid fa-print mr-1"></i> ${st === 'PENDING' ? 'Invoice' : 'Receipt'}</button>`;
        let actionHtml = `${pdfBtn}<span class="text-[10px] text-slate-400 font-bold uppercase">Closed</span>`;

        if (!isHistorical) {
            if (st === 'PENDING' || st === 'FAILED') {
                actionHtml = `
                    ${pdfBtn}
                    <button onclick="syncWithGateway('${safeText(rec.reference)}')" class="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1" title="Query Paystack"><i class="fa-solid fa-rotate mr-1"></i> Sync</button>
                    <button onclick="forceClearManualPayment('${safeText(rec.reference)}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1"><i class="fa-solid fa-check mr-1"></i> Clear</button>
                    <button onclick="voidPendingTransaction('${safeText(rec.reference)}')" class="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-2 py-1 rounded text-[9px] font-black uppercase"><i class="fa-solid fa-ban"></i></button>
                `;
            } else if ((st === 'VERIFIED' || st === 'PARTIALLY_REFUNDED') && refundable > 0) {
                actionHtml = `${pdfBtn}<button onclick="prefillRefundForm('${safeText(rec.reference)}', ${refundable})" class="bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 px-3 py-1 rounded text-[9px] font-black uppercase"><i class="fa-solid fa-rotate-left mr-1"></i> Refund</button>`;
            }
        }

        const subChannel = rec.tellerNumber ? `${rec.channel} (Teller: ${rec.tellerNumber})` : rec.channel;

        return `
        <tr class="hover:bg-slate-50 transition-colors ledger-row border-b border-slate-100">
            <td class="py-3 px-4">
                <div class="font-black text-slate-800 text-xs uppercase student-name-search">${safeText(rec.studentName)}</div>
                <div class="text-[9px] font-mono text-slate-500 student-id-search">${safeText(rec.admNo)} • ${safeText(rec.className)}</div>
            </td>
            <td class="py-3 px-4">
                <div class="text-xs font-bold text-slate-700">${safeText(rec.paymentType.replace(/_/g, ' '))}</div>
                <div class="text-[9px] text-slate-400 font-mono">${safeText(subChannel)}</div>
            </td>
            <td class="py-3 px-4 font-mono font-bold text-blue-700 text-xs rrr-search">${safeText(rec.reference)}</td>
            <td class="py-3 px-4 font-mono font-black text-gussNavy">
                ${fmtMoney(rec.amount)}
                ${Number(rec.refundedAmount || 0) > 0 ? `<span class="block text-[9px] text-purple-600">Refunded: ${fmtMoney(rec.refundedAmount)}</span>` : ''}
            </td>
            <td class="py-3 px-4 text-center">${badge}</td>
            <td class="py-3 px-4 text-right">${actionHtml}</td>
        </tr>`;
    }).join('');
};

// =========================================================================
// 6. TAB 3: RECONCILIATION, DISPUTES & OFFLINE RECEIPTING
// =========================================================================
window.renderReconcileQueue = function () {
    const tbody = document.getElementById('reconcileQueueBody');
    if (!tbody) return;

    const unresolved = paymentLedger.filter(p => p.status === 'PENDING' || p.status === 'FAILED');
    if (unresolved.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-12 text-center text-emerald-600 font-bold text-xs"><i class="fa-solid fa-circle-check text-3xl mb-2 block opacity-40"></i> Zero unresolved or stuck transactions.</td></tr>`;
        return;
    }

    const isHistorical = SessionManager.isHistoricalArchiveMode();
    tbody.innerHTML = unresolved.map(p => `
        <tr class="hover:bg-amber-50/40 border-b border-slate-100">
            <td class="py-3 px-3">
                <div class="font-black text-slate-800 uppercase">${safeText(p.studentName)}</div>
                <div class="text-[9px] font-mono text-slate-500">${safeText(p.admNo)}</div>
            </td>
            <td class="py-3 px-3 font-mono font-bold text-blue-700">${safeText(p.reference)}</td>
            <td class="py-3 px-3 font-mono font-black text-slate-800">${fmtMoney(p.amount)}</td>
            <td class="py-3 px-3 text-center">
                <span class="px-2 py-0.5 rounded text-[9px] font-black uppercase ${p.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}">${safeText(p.status)}</span>
            </td>
            <td class="py-3 px-3 text-right">
                ${isHistorical ? '<span class="text-slate-400">Sealed</span>' : `
                    <button onclick="syncWithGateway('${safeText(p.reference)}')" class="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1">Sync Gateway</button>
                    <button onclick="forceClearManualPayment('${safeText(p.reference)}')" class="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1">Teller Clear</button>
                    <button onclick="voidPendingTransaction('${safeText(p.reference)}')" class="bg-slate-200 hover:bg-red-100 text-red-700 px-2 py-1 rounded text-[9px] font-black uppercase">Void</button>
                `}
            </td>
        </tr>
    `).join('');
};

window.syncByInputReference = async function () {
    const ref = document.getElementById('reconcileRefInput')?.value.trim();
    if (!ref) return Swal.fire('Missing Reference', 'Enter a transaction reference to query.', 'warning');
    await window.syncWithGateway(ref);
};

window.syncWithGateway = async function (reference) {
    if (!reference || !reference.toUpperCase().startsWith('GUSS-PAY-')) {
        return Swal.fire('Invalid Paystack Reference', 'Only online Paystack checkout references (starting with GUSS-PAY-) can be queried against Paystack. For offline deposits or vouchers, use Omni-Search.', 'warning');
    }
    Swal.fire({ title: 'Querying Paystack Gateway...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const res = await ApiGateway.post(`/bursary/sync-gateway?reference=${encodeURIComponent(reference)}`, {});
        await refreshAllTreasuryData();
        window.renderAuditLedger();
        window.renderReconcileQueue();
        Swal.fire('Gateway Synchronized', res.message || 'Transaction verified.', 'success');
    } catch (err) {
        await refreshAllTreasuryData();
        window.renderReconcileQueue();
        Swal.fire('Gateway Report', err.message || 'Transaction not successful at gateway.', 'error');
    }
};

window.forceClearManualPayment = async function (reference) {
    const { value: formVals } = await Swal.fire({
        title: 'Manual Bank Teller Clearance',
        html: `
            <p class="text-xs text-slate-500 mb-3">Clear reference <b>${safeText(reference)}</b> using a verified physical bank teller.</p>
            <input id="swalTellerNo" class="w-full p-3 border border-slate-300 rounded-xl text-xs mb-3 font-mono uppercase" placeholder="Official Bank Teller / Receipt No">
            <input id="swalTellerNote" class="w-full p-3 border border-slate-300 rounded-xl text-xs mb-3" placeholder="Bank Name & Branch (Optional)">
            <input id="swalTellerPass" type="password" class="w-full p-3 border border-slate-300 rounded-xl text-xs" placeholder="Enter Bursar Password">
        `,
        showCancelButton: true,
        confirmButtonColor: '#059669',
        confirmButtonText: 'Authorize Clearance',
        preConfirm: () => {
            const tellerNumber = document.getElementById('swalTellerNo').value.trim();
            const note = document.getElementById('swalTellerNote').value.trim();
            const adminPassword = document.getElementById('swalTellerPass').value;
            if (!tellerNumber || !adminPassword) {
                Swal.showValidationMessage('Bank Teller Number and Bursar Password are required.');
                return false;
            }
            return { tellerNumber, note, adminPassword };
        }
    });
    if (!formVals) return;

    try {
        await ApiGateway.post('/bursary/manual-clear', {
            reference,
            tellerNumber: formVals.tellerNumber,
            note: formVals.note,
            adminPassword: formVals.adminPassword
        });
        await refreshAllTreasuryData();
        window.renderAuditLedger();
        window.renderReconcileQueue();
        Swal.fire('Cleared', 'Transaction manually verified and any Bursary result-hold automatically lifted.', 'success');
    } catch (err) {
        Swal.fire('Failed', err.message, 'error');
    }
};

window.voidPendingTransaction = async function (reference) {
    const { value: formVals } = await Swal.fire({
        title: 'Void Abandoned Transaction',
        html: `
            <input id="swalVoidReason" class="w-full p-3 border border-slate-300 rounded-xl text-xs mb-3" placeholder="Reason for voiding (e.g. Duplicate abandoned checkout)">
            <input id="swalVoidPass" type="password" class="w-full p-3 border border-slate-300 rounded-xl text-xs" placeholder="Enter Bursar Password">
        `,
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'Void Transaction',
        preConfirm: () => {
            const reason = document.getElementById('swalVoidReason').value.trim();
            const adminPassword = document.getElementById('swalVoidPass').value;
            if (!reason || !adminPassword) {
                Swal.showValidationMessage('Reason and Password are required.');
                return false;
            }
            return { reason, adminPassword };
        }
    });
    if (!formVals) return;

    try {
        await ApiGateway.post('/bursary/void-pending', {
            reference,
            reason: formVals.reason,
            adminPassword: formVals.adminPassword
        });
        await refreshAllTreasuryData();
        window.renderAuditLedger();
        window.renderReconcileQueue();
        Swal.fire('Voided', 'Transaction marked as voided.', 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.submitOfflineReceipt = async function (e) {
    e.preventDefault();
    if (SessionManager.isHistoricalArchiveMode()) {
        return Swal.fire('Archive Lockout', 'Cannot issue receipts in historical view.', 'error');
    }

    const admNo = document.getElementById('offAdmNo').value.trim();
    const paymentType = document.getElementById('offPaymentType').value;
    const amount = parseFloat(document.getElementById('offAmount').value);
    const tellerNumber = document.getElementById('offTellerNo').value.trim();
    const bankChannel = document.getElementById('offBankChannel').value;
    const note = document.getElementById('offNote').value.trim();

    const adminPassword = await promptZeroTrust(
        'Issue Official Receipt',
        `Log verified deposit of <b>${fmtMoney(amount)}</b> for <b>${safeText(admNo)}</b> (Teller: <b>${safeText(tellerNumber)}</b>)?`,
        '#005A36'
    );
    if (!adminPassword) return;

    try {
        const res = await ApiGateway.post('/bursary/offline-receipt', {
            admNo, paymentType, amount, tellerNumber, bankChannel, note, adminPassword
        });
        e.target.reset();
        await refreshAllTreasuryData();
        window.renderReconcileQueue();
        Swal.fire('Receipt Issued', `Official Reference Generated: ${res.reference}`, 'success');
    } catch (err) {
        Swal.fire('Failed', err.message, 'error');
    }
};

// =========================================================================
// 7. TAB 4: INSTITUTIONAL EXPENDITURES (MONEY OUT)
// =========================================================================
window.submitExpenditure = async function (e) {
    e.preventDefault();
    if (SessionManager.isHistoricalArchiveMode()) return Swal.fire('Error', 'Archive locked.', 'error');

    const amount = parseFloat(document.getElementById('expAmount').value);
    const method = document.getElementById('expMethod').value;

    let bankName = null, acctNo = null;
    if (method === 'BANK_TRANSFER') {
        const bankSelect = document.getElementById('expBankCode');
        bankName = bankSelect.options[bankSelect.selectedIndex].text;
        acctNo = document.getElementById('expAcctNo').value;
        if (!resolvedAccountName) return Swal.fire('Validation', 'You must resolve a valid NUBAN account name first.', 'error');
    }

    const authRes = await Swal.fire({
        title: 'Issue Payment Voucher',
        html: `Draft disbursement voucher for <b>₦${amount.toLocaleString()}</b>?<br>It will await Director approval.<br><br>Enter Bursar Password:`,
        input: 'password', inputAttributes: { autocapitalize: 'off', autocorrect: 'off' }, icon: 'warning',
        showCancelButton: true, confirmButtonColor: '#e11d48'
    });
    if (!authRes.isConfirmed || !authRes.value) return;

    try {
        await ApiGateway.post('/bursary/expenditures', {
            category: document.getElementById('expCategory').value,
            beneficiary: document.getElementById('expBeneficiary').value,
            description: document.getElementById('expDescription').value,
            amount: amount,
            paymentMethod: method,
            bankName: bankName,
            accountNumber: acctNo,
            accountName: resolvedAccountName,
            approvalRef: document.getElementById('expApprovalRef').value,
            incurredDate: document.getElementById('expDate').value,
            adminPassword: authRes.value
        });
        Swal.fire('Voucher Drafted', 'Sent to Executive Director for Maker-Checker approval.', 'success');
        e.target.reset();
        resolvedAccountName = "";
        document.getElementById('expResolvedName').innerHTML = '';
        if (typeof refreshAllTreasuryData === 'function') await refreshAllTreasuryData();
        if (typeof renderExpendituresTable === 'function') renderExpendituresTable();
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

window.approveExpenditureByDirector = async function (id, voucherNo) {
    const { value: formVals } = await Swal.fire({
        title: `Approve Voucher ${voucherNo}`,
        html: `<input id="swalApproveNotes" class="w-full p-3 border rounded-xl text-xs mb-3" placeholder="Director Remarks (Optional)"><input id="swalApprovePass" type="password" class="w-full p-3 border rounded-xl text-xs" placeholder="Director Password">`,
        showCancelButton: true, confirmButtonText: 'Authorize Disbursement', confirmButtonColor: '#10b981',
        preConfirm: () => {
            const pass = document.getElementById('swalApprovePass').value;
            if (!pass) { Swal.showValidationMessage('Password required.'); return false; }
            return { remarks: document.getElementById('swalApproveNotes').value, pass };
        }
    });
    if (!formVals) return;

    try {
        await ApiGateway.post(`/bursary/expenditures/${id}/approve`, { remarks: formVals.remarks, adminPassword: formVals.pass });
        Swal.fire('Disbursed', 'Voucher officially approved.', 'success');
        if (typeof refreshAllTreasuryData === 'function') await refreshAllTreasuryData();
        if (typeof renderExpendituresTable === 'function') renderExpendituresTable();
    } catch (e) { Swal.fire('Error', e.message, 'error'); }
};

window.voidExpenditureVoucher = async function (id, voucherNo) {
    const { value: formVals } = await Swal.fire({
        title: `Void Voucher ${voucherNo}`,
        html: `<p class="text-xs text-rose-600 font-bold mb-3">Vouchers are immutable. Voiding reverses the amount from net outflow.</p><input id="swalExpVoidReason" class="w-full p-3 border rounded-xl text-xs mb-3" placeholder="Mandatory reason for voiding"><input id="swalExpVoidPass" type="password" class="w-full p-3 border rounded-xl text-xs" placeholder="Bursar Password">`,
        showCancelButton: true, confirmButtonColor: '#e11d48', confirmButtonText: 'Authorize Void',
        preConfirm: () => {
            const reason = document.getElementById('swalExpVoidReason').value.trim();
            const pass = document.getElementById('swalExpVoidPass').value;
            if (!reason || !pass) { Swal.showValidationMessage('Reason and Password are required.'); return false; }
            return { reason, adminPassword: pass };
        }
    });
    if (!formVals) return;

    try {
        await ApiGateway.post(`/bursary/expenditures/${id}/void`, formVals);
        Swal.fire('Voucher Voided', `${voucherNo} has been reversed.`, 'success');
        if (typeof refreshAllTreasuryData === 'function') await refreshAllTreasuryData();
        if (typeof renderExpendituresTable === 'function') renderExpendituresTable();
    } catch (err) { Swal.fire('Error', err.message, 'error'); }
};


window.renderExpendituresTable = function () {
    const tbody = document.getElementById('expendituresBody');
    if (!tbody) return;

    if (expendituresLedger.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-12 text-center text-slate-400 font-bold text-xs">No expenditure vouchers recorded for this term.</td></tr>`;
        return;
    }

    const isHistorical = SessionManager.isHistoricalArchiveMode();
    tbody.innerHTML = expendituresLedger.map(e => {
        const isVoid = e.status === 'VOIDED';
        const isApproved = e.status === 'APPROVED_DISBURSED';
        let badge = `<span class="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[9px] font-black uppercase border border-amber-200">Awaiting Director</span>`;
        if (isApproved) badge = `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[9px] font-black uppercase border border-emerald-200">Disbursed</span>`;
        if (isVoid) badge = `<span class="bg-slate-200 text-slate-600 px-2 py-0.5 rounded text-[9px] font-black uppercase">Voided</span>`;

        const descKey = `EXP_${e.id}`;
        bursaryTextCache.set(descKey, e.description || '');
        const rawDesc = String(e.description || '');
        const shortDesc = rawDesc.length > 50
            ? `${safeText(rawDesc.substring(0, 50))}... <button type="button" onclick="viewBursaryFullText('${descKey}', 'Voucher ${safeText(e.voucherNo)}')" class="text-blue-600 font-black hover:underline ml-1">Read More</button>`
            : safeText(rawDesc);

        const printBtn = `<button onclick="printDocument('OUTFLOW_VOUCHER', '${safeText(e.voucherNo)}')" class="bg-slate-100 hover:bg-slate-200 text-gussNavy border border-slate-300 px-2.5 py-1 rounded text-[9px] font-black uppercase mr-1"><i class="fa-solid fa-print mr-1"></i> PDF</button>`;
        const actionHtml = (!isHistorical && !isVoid)
            ? `${printBtn}<button onclick="voidExpenditureVoucher('${safeText(e.id)}', '${safeText(e.voucherNo)}')" class="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-1 rounded text-[9px] font-black uppercase">Void</button>`
            : `${printBtn}<span class="text-[9px] text-slate-400 font-bold">${isVoid ? safeText(e.voidReason) : 'Locked'}</span>`;

        return `
        <tr class="${isVoid ? 'opacity-50 line-through bg-slate-50' : 'hover:bg-slate-50'} border-b border-slate-100">
            <td class="py-3 px-4 font-mono font-black text-rose-800">${safeText(e.voucherNo)}</td>
            <td class="py-3 px-4 font-mono text-slate-500">${safeText(e.incurredDate)}</td>
            <td class="py-3 px-4 max-w-xs whitespace-normal">
                <div class="font-black text-slate-800 uppercase">${safeText(e.beneficiary)}</div>
                <div class="text-[10px] text-slate-500"><span class="font-bold text-slate-700">${safeText(e.category.replace(/_/g, ' '))}:</span> ${shortDesc}</div>
            </td>
            <td class="py-3 px-4 font-mono font-black text-rose-700">${fmtMoney(e.amount)}</td>
            <td class="py-3 px-4 text-center">${badge}</td>
            <td class="py-3 px-4 text-right">${actionHtml}</td>
        </tr>`;
    }).join('');
};

// =========================================================================
// 8. TAB 5: REFUNDS DESK
// =========================================================================
window.prefillRefundForm = function (reference, maxRefundable) {
    window.switchTab('refunds');
    const refInput = document.getElementById('refTxReference');
    const amtInput = document.getElementById('refAmount');
    if (refInput) refInput.value = reference;
    if (amtInput) amtInput.value = maxRefundable;
};

window.submitRefund = async function (e) {
    e.preventDefault();
    if (SessionManager.isHistoricalArchiveMode()) {
        return Swal.fire('Archive Lockout', 'Cannot process refunds in historical view.', 'error');
    }

    const reference = document.getElementById('refTxReference').value.trim();
    const rawAmt = document.getElementById('refAmount').value;
    const amount = rawAmt ? parseFloat(rawAmt) : null;
    const refundMethod = document.getElementById('refMethod').value;
    const reason = document.getElementById('refReason').value.trim();

    let recipientAccount = "ORIGINAL_PAYMENT_SOURCE";
    if (refundMethod === 'BANK_TRANSFER') {
        const bankSelect = document.getElementById('refBankCode');
        const bankName = bankSelect.options[bankSelect.selectedIndex].text;
        const acctNo = document.getElementById('refAcctNo').value;
        if (!resolvedAccountName) return Swal.fire('Validation', 'You must resolve a valid NUBAN account name first.', 'error');
        recipientAccount = `${bankName} - ${acctNo} (${resolvedAccountName})`;
    }

    const adminPassword = await promptZeroTrust(
        'Authorize Deposit Refund',
        `Process refund on <b>${safeText(reference)}</b> via <b>${safeText(refundMethod)}</b>?`,
        '#7e22ce'
    );
    if (!adminPassword) return;

    try {
        const res = await ApiGateway.post('/bursary/refund', {
            reference, amount, refundMethod, recipientAccount, reason, adminPassword
        });
        e.target.reset();
        resolvedAccountName = "";
        document.getElementById('refResolvedName').innerHTML = '';
        window.toggleRefBankDetails('PAYSTACK_API');
        await refreshAllTreasuryData();
        window.renderRefundsTable();
        Swal.fire('Refund Processed', `Refunded ${fmtMoney(res.refundedAmount)} (${res.status}).`, 'success');
    } catch (err) {
        Swal.fire('Refund Rejected', err.message, 'error');
    }
};

window.renderRefundsTable = function () {
    const tbody = document.getElementById('refundsBody');
    if (!tbody) return;

    if (refundsLedger.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-12 text-center text-slate-400 font-bold text-xs">No deposit refunds processed yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = refundsLedger.map(r => {
        const refKey = `REF_${r.id}`;
        bursaryTextCache.set(refKey, r.reason || '');
        const rawReason = String(r.reason || '');
        const shortReason = rawReason.length > 45
            ? `${safeText(rawReason.substring(0, 45))}... <button type="button" onclick="viewBursaryFullText('${refKey}', 'Refund Reason (${safeText(r.reference)})')" class="text-purple-600 font-black hover:underline ml-1">Read More</button>`
            : safeText(rawReason);

        return `
        <tr class="hover:bg-slate-50 border-b border-slate-100">
            <td class="py-3 px-3">
                <div class="font-black text-slate-800 uppercase">${safeText(r.studentName)} (${safeText(r.admNo)})</div>
                <div class="text-[9px] font-mono text-purple-700">${safeText(r.reference)}</div>
            </td>
            <td class="py-3 px-3 font-mono font-black text-purple-800">${fmtMoney(r.amount)}</td>
            <td class="py-3 px-3">
                <div class="font-bold text-slate-700">${safeText(r.method)}</div>
                <div class="text-[9px] font-mono text-slate-400">${safeText(r.recipientAccount)}</div>
            </td>
            <td class="py-3 px-3 text-slate-600 max-w-xs whitespace-normal text-xs">${shortReason}</td>
            <td class="py-3 px-3 text-right">
                <div class="font-bold text-slate-700">${safeText(r.processedBy)}</div>
                <div class="text-[9px] text-slate-400 mb-1">${new Date(r.processedAt).toLocaleDateString('en-GB')}</div>
                <button onclick="printDocument('REFUND_VOUCHER', '${safeText(r.id)}')" class="bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 px-2.5 py-0.5 rounded text-[8px] font-black uppercase"><i class="fa-solid fa-print mr-1"></i> Voucher PDF</button>
            </td>
        </tr>`;
    }).join('');
};

// =========================================================================
// 9. TAB 6: DEFAULTERS MATRIX & REAL POSTGRESQL RESULT-HOLD ENFORCEMENT
// =========================================================================
window.renderDefaultersMatrix = function () {
    const tbody = document.getElementById('defaultersBody');
    if (!tbody) return;

    if (defaultersLedger.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="py-12 text-center text-emerald-600 font-bold text-xs"><i class="fa-solid fa-shield-check text-3xl mb-3 opacity-50 block"></i> All admitted students have cleared their termly financial obligations.</td></tr>`;
        return;
    }

    const isHistorical = SessionManager.isHistoricalArchiveMode();
    tbody.innerHTML = defaultersLedger.map(d => {
        const statusBadge = d.isWithheld
            ? `<span class="bg-red-100 text-red-800 px-2.5 py-1 rounded text-[9px] font-black uppercase border border-red-200"><i class="fa-solid fa-lock mr-1"></i> Result Withheld</span>`
            : `<span class="bg-amber-100 text-amber-800 px-2.5 py-1 rounded text-[9px] font-black uppercase border border-amber-200">${safeText(d.paymentState)} (Paid: ${fmtMoney(d.paidAmount)})</span>`;

        const stmtBtn = `<button onclick="printDocument('STUDENT_STATEMENT', '${safeText(d.admNo)}')" class="bg-slate-100 hover:bg-slate-200 text-gussNavy border border-slate-300 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase mr-1.5 shadow-sm"><i class="fa-solid fa-file-invoice mr-1"></i> Statement PDF</button>`;

        const holdBtn = isHistorical
            ? `<span class="text-slate-400 text-[10px] font-bold">Sealed</span>`
            : (d.isWithheld
                ? `<span class="text-[10px] text-red-500 font-black uppercase"><i class="fa-solid fa-shield-halved mr-1"></i> Hold Active</span>`
                : `<button onclick="enforceDefaulterPenalty('${safeText(d.admNo)}')" class="bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-sm"><i class="fa-solid fa-gavel mr-1"></i> Enforce Result Hold</button>`);

        return `
        <tr class="hover:bg-red-50/40 transition-colors border-b border-red-100">
            <td class="py-3 px-4">
                <div class="font-black text-slate-800 text-xs uppercase">${safeText(d.name)}</div>
                <div class="text-[9px] font-mono text-slate-500">${safeText(d.admNo)} • ${safeText(d.scope)}</div>
            </td>
            <td class="py-3 px-4 text-xs font-bold text-slate-600">${safeText(d.className)}</td>
            <td class="py-3 px-4 font-mono font-black text-red-700">${fmtMoney(d.balanceDue)} <span class="text-[9px] text-slate-400 font-normal">/ ${fmtMoney(d.expectedAmount)}</span></td>
            <td class="py-3 px-4 text-center">${statusBadge}</td>
            <td class="py-3 px-4 text-right">${stmtBtn}${holdBtn}</td>
        </tr>`;
    }).join('');
};

window.enforceDefaulterPenalty = async function (admNo) {
    const adminPassword = await promptZeroTrust(
        'Enforce Arrears Result-Hold',
        `Lock terminal report card access for <b>${safeText(admNo)}</b> in PostgreSQL? (Automatically lifts once payment clears).`,
        '#dc2626'
    );
    if (!adminPassword) return;

    try {
        await ApiGateway.post('/bursary/defaulters/enforce', { admNo, adminPassword });
        await refreshAllTreasuryData();
        window.renderDefaultersMatrix();
        Swal.fire('Hold Enforced', `Report card access locked for ${admNo}.`, 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};

// =========================================================================
// 10. SELF-SERVICE LEAVE REQUEST
// =========================================================================
window.submitLeaveRequest = async function (e) {
    e.preventDefault();
    const type = document.getElementById('leaveType').value;
    const startDate = document.getElementById('leaveStart').value;
    const endDate = document.getElementById('leaveEnd').value;
    const notes = document.getElementById('leaveNotes').value.trim();

    if (new Date(endDate) <= new Date(startDate)) {
        return Swal.fire('Validation Error', 'Expected Return Date must be after Start Date.', 'error');
    }

    try {
        await ApiGateway.post('/ict/operations/leave/request', { type, startDate, endDate, notes });
        e.target.reset();
        document.getElementById('leaveModal')?.classList.add('hidden');
        Swal.fire('Transmitted', 'Leave request submitted to DD Administration.', 'success');
    } catch (err) {
        Swal.fire('Error', err.message, 'error');
    }
};