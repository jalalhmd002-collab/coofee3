// === p3 JS ===

/* =========================================================================
   محرك البيانات الأساسي (LocalStorage + IndexedDB + Firebase)
   مع دوال الربع الثالث (المخزن والوصفات + العمال والرواتب)
   ========================================================================= */

const p3_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_STORE_CLEAN_V3';
const p3_IDB_NAME = 'ABU_HAZEM_COMMERCIAL_IDB';
const p3_IDB_STORE = 'commercial_store_data';
const p3_CLOUD_OWNER_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1';
const p3_CLOUD_CHUNK_BYTES = 700 * 1024;
const p3_FIREBASE_CONFIG = null;

const p3_defaultData = {
    businessName: zainaAppName,
    security: {
        isLockEnabled: true,
        username: '',
        passwordHash: '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92',
        recoveryHash: '',
        password: '',
        recoveryCode: ''
    },
    paymentMethods: [
        { id: 'cash', name: 'دفع كاش' },
        { id: 'bank_palestine', name: 'بنك فلسطين' },
        { id: 'jawwal_pay', name: 'جوال باي' },
        { id: 'debt', name: 'على الحساب' }
    ],
    parties: [
        { id: 'cust_walkin', name: 'زبون عابر', type: 'customer', phone: '', notes: '', balance: 0, payments: [], createdAt: Date.now(), createdDate: '2026-11-03' },
        { id: 'supp_walkin', name: 'مورد عابر / نقدي', type: 'supplier', phone: '', notes: '', balance: 0, payments: [], createdAt: Date.now(), createdDate: '2026-11-03' }
    ],
    products: [],
    invoices: [],
    expenses: [],
    deposits: [],
    stockAdjustments: [],
    damaged: [],
    salaries: [],
    hasUnsavedChanges: false,
    importedBackupFileName: ''
};

let p3_appData = window.storeData;
let p3_idbDatabase = null;
let p3_firebaseAuth = null;
let p3_firestoreDb = null;
let p3_firebaseAuthFunctions = null;
let p3_firestoreFunctions = null;
let p3_cloudUser = null;
let p3_cloudHydrationComplete = false;
let p3_cloudSaveTimer = null;
let p3_cloudWriteChain = Promise.resolve();
let p3_cloudLastSavedSignature = null;
let p3_cloudPendingSignature = null;

function p3_toEnglishDigits(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
        .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
}

function p3_parseSafeFloat(val, defaultVal = 0) {
    if (val === null || val === undefined) return defaultVal;
    const cleaned = p3_toEnglishDigits(String(val)).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num : defaultVal;
}

function p3_formatCount(val) {
    const num = Math.round(p3_parseSafeFloat(val, 0));
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(num);
}

function p3_formatMoney(val) {
    const num = Math.round((p3_parseSafeFloat(val, 0)) * 100) / 100;
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
}

function p3_cloudDataSignature(jsonStr) {
    const data = JSON.parse(jsonStr);
    delete data._lastUpdated;
    return JSON.stringify(data);
}

function p3_scheduleCloudSave(jsonStr) {
    if (typeof window.unifiedScheduleCloudSave === 'function') {
        window.unifiedScheduleCloudSave(jsonStr);
    }
}

function p3_updateStatusDot(state, tooltipText) {
    const ind = document.getElementById('p3_cloudIndicator');
    if (!ind) return;
    ind.classList.remove('p3_status_dot_green', 'p3_status_dot_amber', 'p3_status_dot_red');
    if (state === 'green') ind.classList.add('p3_status_dot_green');
    else if (state === 'red') ind.classList.add('p3_status_dot_red');
    else ind.classList.add('p3_status_dot_amber');
    if (tooltipText) {
        ind.title = tooltipText;
        ind.setAttribute('aria-label', tooltipText);
    }
}

async function p3_initializeFirebaseCloud() {
    try {
        const uf = await waitForUnifiedFirebaseCloud();
        p3_firebaseAuth = uf.auth;
        p3_firestoreDb = uf.db;
        p3_firebaseAuthFunctions = uf.authSdk;
        p3_firestoreFunctions = uf.fsSdk;
        p3_cloudUser = uf.user;

        const updateDot = (user) => {
            p3_cloudUser = user;
            if (user) {
                p3_updateStatusDot('green', `سحابي: ${user.email || 'متصل'}`);
            } else {
                p3_updateStatusDot(navigator.onLine ? 'amber' : 'red', navigator.onLine ? 'التخزين: محلي + سحابي جاهز' : 'غير متصل بالإنترنت - حفظ محلي');
            }
        };
        updateDot(uf.user);
        if (typeof window.onUnifiedFirebaseAuth === 'function') {
            window.onUnifiedFirebaseAuth(updateDot);
        }
    } catch (e) {
        console.warn('Firebase offline/unavailable, falling back to local storage:', e);
        p3_updateStatusDot('red', 'التخزين السحابي غير متاح - حفظ محلي');
    }
}

function p3_enforceWesternNumeralInputs() {
    document.addEventListener('input', (e) => {
        const el = e.target;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && /[٠-٩۰-۹]/.test(el.value)) {
            const pos = el.selectionStart;
            el.value = p3_toEnglishDigits(el.value);
            if (typeof pos === 'number') {
                try { el.setSelectionRange(pos, pos); } catch (err) {}
            }
        }
    });
}

async function p3_loadData() {
    p3_appData = await window.unifiedLoadData();
    return p3_appData;
}

function p3_saveData() {
    const saved = window.unifiedSaveData();
    p3_updateHeaderBackupState();
    return saved;
}

/* =========================================================================
   دوال التواريخ والمحافظ والتنبيهات
   ========================================================================= */

function p3_formatDisplayDate(dateStr) {
    return window.formatStoreDisplayDate(dateStr);
}

function p3_getWesternDateString(date = new Date()) {
    const d = new Date(date);
    return p3_toEnglishDigits(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
}

function p3_getWesternTimeString(date = new Date()) {
    const d = new Date(date);
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${p3_toEnglishDigits(`${String(hours).padStart(2, '0')}:${minutes}`)} ${ampm}`;
}

function p3_isDebtPaymentMethod(pmOrId) {
    if (!pmOrId) return false;
    const pm = typeof pmOrId === 'object' ? pmOrId : (p3_appData.paymentMethods || []).find(p => p.id === pmOrId);
    if (pm) {
        const name = (pm.name || '').trim().toLowerCase();
        return name.includes('دين') || name.includes('آجل') || pm.id === 'debt';
    }
    return pmOrId === 'debt';
}

function p3_isCashWallet(walletId) {
    if (walletId === 'cash') return true;
    const pm = (p3_appData.paymentMethods || []).find(p => p.id === walletId);
    if (!pm) return false;
    const name = (pm.name || '').toLowerCase();
    return name.includes('كاش') || name.includes('نقدي') || name.includes('cash');
}

function p3_getPaymentMethodLabel(key) {
    const normKey = typeof window.normalizePaymentMethodId === 'function' ? window.normalizePaymentMethodId(key) : key;
    const found = (p3_appData.paymentMethods || []).find(p => p.id === normKey);
    if (found) return found.name;
    if (normKey === 'cash') return 'دفع كاش';
    if (normKey === 'bank_palestine') return 'بنك فلسطين';
    if (normKey === 'jawwal_pay') return 'جوال باي';
    if (normKey === 'debt') return 'على الحساب';
    return normKey;
}

function p3_getWalletCurrentBalance(walletId) {
    return window.getWalletCurrentBalance(walletId, p3_appData);
}

function p3_updateHeaderBackupState() {
    const warning = document.getElementById('unifiedBackupWarning');
    if (warning) {
        if (p3_appData.hasUnsavedChanges) warning.classList.remove('hidden');
        else warning.classList.add('hidden');
    }
    const cashEl = document.getElementById('p3_sidebarCashBalanceDisplay');
    if (cashEl) {
        const bal = p3_getWalletCurrentBalance('cash');
        cashEl.textContent = `${p3_formatMoney(bal)}`;
    }
}

function p3_showToast(msg, type = null) {
    const toast = document.getElementById('unifiedCustomToast');
    const toastText = document.getElementById('unifiedCustomToastText');
    const toastIcon = document.getElementById('unifiedCustomToastIcon');
    if (!toast) return;

    const isError = type === 'error' || (!type && (msg.includes('عفواً') || msg.includes('لا يمكن') || msg.includes('يرجى') || msg.includes('تنبيه')));
    toast.className = isError
        ? 'fixed bottom-20 inset-x-4 z-[100001] max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-2xl text-center border bg-rose-600 border-rose-700 text-white transition-all duration-300 flex items-center justify-center gap-2 font-bold'
        : 'fixed bottom-20 inset-x-4 z-[100001] max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-2xl text-center border bg-emerald-600 border-emerald-700 text-white transition-all duration-300 flex items-center justify-center gap-2 font-bold';
    if (toastIcon) {
        toastIcon.innerHTML = isError
            ? '<svg class="p3_svg_icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>'
            : '<svg class="p3_svg_icon" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>';
    }
    if (toastText) toastText.textContent = p3_toEnglishDigits(msg);

    toast.classList.remove('hidden');
    clearTimeout(window.p3_toastTimeout);
    window.p3_toastTimeout = setTimeout(() => toast.classList.add('hidden'), 1000);
}

function p3_highlightSearchText(text, query) {
    if (!text) return '';
    const str = String(text);
    if (!query) return window.escapeHtml(str);
    const q = query.trim();
    const idx = str.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return window.escapeHtml(str);
    return window.escapeHtml(str.substring(0, idx))
        + '<span class="text-theme-primary font-bold underline">' + window.escapeHtml(str.substr(idx, q.length)) + '</span>'
        + window.escapeHtml(str.substring(idx + q.length));
}

/* =========================================================================
   التنقل الرئيسي للربع الثالث
   ========================================================================= */

function p3_switchTab(tabId) {
    ['inventory', 'salaries'].forEach(t => {
        const sec = document.getElementById(`p3_tab-${t}`);
        if (sec) sec.classList.add('hidden');
    });

    const activeSec = document.getElementById(`p3_tab-${tabId}`);
    if (activeSec) activeSec.classList.remove('hidden');

    const navInv = document.getElementById('p3_nav-inventory');
    const navSal = document.getElementById('p3_nav-salaries');
    const mobInv = document.getElementById('p3_mobileNav-inventory');
    const mobSal = document.getElementById('p3_mobileNav-salaries');

    if (tabId === 'inventory') {
        if (navInv) navInv.className = 'w-full p-2.5 rounded-xl transition-all flex items-center justify-between text-xs text-right bg-emerald-700 text-white font-bold shadow-sm';
        if (navSal) navSal.className = 'w-full p-2.5 rounded-xl transition-all flex items-center justify-between text-xs text-right text-black hover:bg-emerald-100 font-bold';
        if (mobInv) mobInv.className = 'p3_bottom_nav_btn flex-1 py-2 rounded-xl flex flex-col items-center justify-center text-xs text-emerald-800 bg-emerald-50';
        if (mobSal) mobSal.className = 'p3_bottom_nav_btn flex-1 py-2 rounded-xl flex flex-col items-center justify-center text-xs text-slate-700';
        p3_renderInventoryList();
    } else {
        if (navSal) navSal.className = 'w-full p-2.5 rounded-xl transition-all flex items-center justify-between text-xs text-right bg-emerald-700 text-white font-bold shadow-sm';
        if (navInv) navInv.className = 'w-full p-2.5 rounded-xl transition-all flex items-center justify-between text-xs text-right text-black hover:bg-emerald-100 font-bold';
        if (mobSal) mobSal.className = 'p3_bottom_nav_btn flex-1 py-2 rounded-xl flex flex-col items-center justify-center text-xs text-emerald-800 bg-emerald-50';
        if (mobInv) mobInv.className = 'p3_bottom_nav_btn flex-1 py-2 rounded-xl flex flex-col items-center justify-center text-xs text-slate-700';
        p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
    }
}

/* =========================================================================
   p3_ التبديل اليدوي للعرض الهجين وقائمة الثلاث نقاط المستقلة
   ========================================================================= */

let p3_hybridViewMode = 'auto';

function p3_setHybridViewMode(mode) {
    p3_hybridViewMode = mode;
    document.body.classList.remove('p3_force_table', 'p3_force_cards');

    if (mode === 'table') {
        document.body.classList.add('p3_force_table');
    } else if (mode === 'cards') {
        document.body.classList.add('p3_force_cards');
    }
    p3_syncHybridToggleButtons();
}

function p3_syncHybridToggleButtons() {
    const btnTable = document.getElementById('p3_btnViewTable');
    const btnCards = document.getElementById('p3_btnViewCards');
    if (!btnTable || !btnCards) return;

    const effectiveMode = p3_hybridViewMode === 'auto'
        ? (window.innerWidth > 768 ? 'table' : 'cards')
        : p3_hybridViewMode;

    btnTable.setAttribute('aria-pressed', String(effectiveMode === 'table'));
    btnCards.setAttribute('aria-pressed', String(effectiveMode === 'cards'));
}

function p3_getMenuIconSvg(iconName) {
    const map = {
        'ph-pencil-simple': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
        'ph-chart-bar': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>',
        'ph-intersect': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
        'ph-sliders': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/></svg>',
        'ph-trash': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
        'ph-coins': '<svg class="p3_svg_icon" viewBox="0 0 24 24"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/></svg>'
    };
    return map[iconName] || '<svg class="p3_svg_icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>';
}

function p3_openActionMenu(title, actions) {
    const modal = document.getElementById('p3_actionSheetModal');
    const titleEl = document.getElementById('p3_actionMenuTitle');
    const listEl = document.getElementById('p3_actionMenuItems');
    if (!modal || !listEl) return;

    if (titleEl) titleEl.textContent = p3_toEnglishDigits(title || 'خيارات السجل');
    listEl.innerHTML = '';

    actions.forEach(act => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isDanger = act.variant === 'danger';
        const isPurple = act.variant === 'purple';
        btn.className = isDanger
            ? 'w-full px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-between transition-all'
            : (isPurple
                ? 'w-full px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#007AFF] border border-blue-200 flex items-center justify-between transition-all'
                : 'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-900 border border-slate-200 flex items-center justify-between transition-all');

        btn.innerHTML = `
            <span class="flex items-center gap-2">
                ${p3_getMenuIconSvg(act.icon)}
                <span>${act.label}</span>
            </span>
            <svg class="p3_svg_icon p3_svg_icon_sm opacity-60" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
        `;
        btn.onclick = () => {
            p3_closeActionMenu();
            if (typeof act.onClick === 'function') act.onClick();
        };
        listEl.appendChild(btn);
    });

    modal.classList.remove('hidden');
}

function p3_closeActionMenu() {
    const modal = document.getElementById('p3_actionSheetModal');
    if (modal) modal.classList.add('hidden');
}

function p3_openProductActionMenu(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    if (!prod) return;

    const actions = [
        {
            label: 'تعديل البيانات',
            icon: 'ph-pencil-simple',
            onClick: () => p3_loadProductIntoEmbeddedForm(prod.id)
        },
        {
            label: 'حركة الصنف والمبيعات',
            icon: 'ph-chart-bar',
            onClick: () => p3_openProductStatementModal(prod.id)
        }
    ];

    if (prod.isComposite) {
        actions.push({
            label: 'عرض مكونات الوصفة',
            icon: 'ph-intersect',
            variant: 'purple',
            onClick: () => p3_openViewComponentsModal(prod.id)
        });
    } else {
        actions.push({
            label: 'جرد / تسوية الكمية',
            icon: 'ph-sliders',
            onClick: () => p3_openStockAdjustModal(prod.id)
        });
    }

    actions.push({
        label: 'حذف الصنف',
        icon: 'ph-trash',
        variant: 'danger',
        onClick: () => p3_promptDeleteProduct(prod.id)
    });

    p3_openActionMenu(prod.name, actions);
}

function p3_openSalaryActionMenu(salId) {
    const sl = (p3_appData.salaries || []).find(s => s.id === salId);
    if (!sl) return;

    p3_openActionMenu(`${sl.employeeName} (${p3_formatMoney(sl.amount)})`, [
        {
            label: 'تعديل قيد الراتب',
            icon: 'ph-pencil-simple',
            onClick: () => p3_openEditSalaryModal(sl.id)
        },
        {
            label: 'حذف القيد',
            icon: 'ph-trash',
            variant: 'danger',
            onClick: () => p3_promptDeleteSalary(sl.id)
        }
    ]);
}

function p3_openEmployeeActionMenu(empId) {
    const emp = (p3_appData.parties || []).find(p => p.id === empId && p.type === 'employee');
    if (!emp) return;

    p3_openActionMenu(emp.name, [
        {
            label: 'تحديد لصرف راتب / سلفة',
            icon: 'ph-coins',
            variant: 'purple',
            onClick: () => p3_selectEmployeeForPayroll(emp.id)
        },
        {
            label: 'تعديل بيانات العامل',
            icon: 'ph-pencil-simple',
            onClick: () => p3_loadEmployeeIntoForm(emp.id)
        },
        {
            label: 'حذف العامل',
            icon: 'ph-trash',
            variant: 'danger',
            onClick: () => p3_deleteEmployee(emp.id)
        }
    ]);
}

/* =========================================================================
   1. محرك المخزن والمنتجات المركبة (الوصفات)
   ========================================================================= */

let p3_currentInventoryFilter = 'all';
let p3_showArchivedProducts = false;
let p3_currentRecipeComponents = [];
let p3_pendingDeleteProductId = null;
let p3_pendingAdjustProductId = null;
let p3_activeProductStatementId = null;

function p3_setInventoryFilter(filter) {
    p3_currentInventoryFilter = filter;
    const select = document.getElementById('p3_inventoryFilterSelect');
    if (select) select.value = filter;
    p3_renderInventoryList();
}

function p3_setupArchivedInventoryToggle() {
    const select = document.getElementById('p3_inventoryFilterSelect');
    if (!select || document.getElementById('p3_showArchivedProducts')) return;

    const label = document.createElement('label');
    label.style.cssText = 'display: flex; align-items: center; gap: .5rem; cursor: pointer; color: var(--text-main);';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.id = 'p3_showArchivedProducts';
    toggle.checked = p3_showArchivedProducts;
    toggle.className = 'h-5 w-5 shrink-0';
    toggle.style.cssText = 'min-height: 0 !important; accent-color: var(--color-primary);';
    toggle.onchange = () => {
        p3_showArchivedProducts = toggle.checked;
        p3_renderInventoryList();
    };
    label.append(toggle, 'إظهار الأصناف المؤرشفة');
    select.after(label);
}

function p3_renderInventoryList() {
    const container = document.getElementById('p3_inventoryCardsContainer');
    const searchInput = document.getElementById('p3_inventorySearchInput');
    const search = searchInput ? searchInput.value.trim().toLowerCase() : '';
    if (!container) return;
    p3_setupArchivedInventoryToggle();

    container.innerHTML = '';
    const allProducts = p3_appData.products || [];

    const lowCount = allProducts.filter(p => !p.isComposite && (p.stockQuantity || 0) <= (p.minAlertQty || 5)).length;
    const pulseDot = document.getElementById('p3_lowStockPulseDot');
    const sideBadge = document.getElementById('p3_sidebarLowStockBadge');
    if (pulseDot) pulseDot.classList.toggle('hidden', lowCount === 0);
    if (sideBadge) {
        sideBadge.textContent = p3_toEnglishDigits(lowCount);
        sideBadge.classList.toggle('hidden', lowCount === 0);
    }

    const totalItems = allProducts.length;
    const totalQty = allProducts.reduce((sum, p) => sum + (p.isComposite ? 0 : (p.stockQuantity || 0)), 0);
    const totalCostVal = allProducts.reduce((sum, p) => sum + (p.isComposite ? 0 : ((p.stockQuantity || 0) * (p.costPrice || 0))), 0);
    const totalRetailVal = allProducts.reduce((sum, p) => sum + (p.isComposite ? 0 : ((p.stockQuantity || 0) * (p.salePrice || 0))), 0);

    document.getElementById('p3_invStatTotalItems').textContent = p3_formatCount(totalItems);
    document.getElementById('p3_invStatTotalQty').textContent = p3_formatMoney(totalQty);
    document.getElementById('p3_invStatTotalCost').textContent = `${p3_formatMoney(totalCostVal)}`;
    document.getElementById('p3_invStatTotalRetail').textContent = `${p3_formatMoney(totalRetailVal)}`;

    const filtered = allProducts.filter(p => {
        if (p.archived === true && !p3_showArchivedProducts) return false;
        const matchesSearch = p.name.toLowerCase().includes(search) || (p.code && p.code.toLowerCase().includes(search)) || (p.unit && p.unit.toLowerCase().includes(search));
        if (!matchesSearch) return false;
        if (p3_currentInventoryFilter === 'single') return !p.isComposite;
        if (p3_currentInventoryFilter === 'composite') return !!p.isComposite;
        if (p3_currentInventoryFilter === 'raw_materials') return p.sellable === false;
        if (p3_currentInventoryFilter === 'low_stock') return !p.isComposite && (p.stockQuantity || 0) <= (p.minAlertQty || 5);
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <tr>
                <td colspan="5" class="text-center py-8 text-slate-500">
                    <p>لا توجد منتجات مطابقة في المخزن</p>
                </td>
            </tr>
        `;
        p3_updateInventoryHeaderActions();
        return;
    }

    filtered.forEach(p => {
        const row = document.createElement('tr');
        const isSel = p.id === window.p3_selectedProductId;
        row.className = `p3_hybrid_row cursor-pointer transition-colors ${isSel ? 'bg-sky-50 border-r-4 border-sky-600' : ''}`;
        row.onclick = () => p3_selectProductRow(p.id);

        let stockBadge = '';
        if (p.isComposite) {
            stockBadge = `<span class="text-sm px-2.5 py-0.5 rounded-lg bg-blue-50 text-[#007AFF] border border-blue-200 font-bold">منتج</span>`;
        } else if (p.stockQuantity <= 0) {
            stockBadge = `<span class="text-sm px-2.5 py-0.5 rounded-lg bg-rose-100 text-rose-700 border border-rose-200 font-bold">نفد من المخزن (0)</span>`;
        } else if (p.stockQuantity <= (p.minAlertQty || 5)) {
            stockBadge = `<span class="text-sm px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 font-bold">نقص: ${p3_toEnglishDigits(p.stockQuantity)} ${p.unit || ''}</span>`;
        } else {
            stockBadge = `<span class="text-sm px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">${p3_toEnglishDigits(p.stockQuantity)} ${p.unit || ''}</span>`;
        }

        const cleanCode = p.code ? p3_toEnglishDigits(String(p.code).replace(/^#/, '')) : '';

        row.innerHTML = `
            <td>
                <span class="p3_cell_label">الصنف:</span>
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="font-bold text-slate-900">${p3_highlightSearchText(p.name, search)}</span>
                    ${cleanCode ? `<span class="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg shrink-0">${window.escapeHtml(cleanCode)}</span>` : ''}
                </div>
            </td>
            <td>
                <span class="p3_cell_label">النوع:</span>
                <span class="text-slate-700">${p.isComposite ? 'منتج' : 'فردي'}${p.archived === true ? ' · مؤرشف' : ''}</span>
            </td>
            <td>
                <span class="p3_cell_label">التكلفة:</span>
                <span class="text-slate-800 font-bold">${p3_formatMoney(p.costPrice)}</span>
            </td>
            <td>
                <span class="p3_cell_label">سعر البيع:</span>
                <span class="text-emerald-700 font-bold">${p3_formatMoney(p.salePrice)}</span>
            </td>
            <td>
                <span class="p3_cell_label">المخزون:</span>
                ${stockBadge}
            </td>
        `;
        container.appendChild(row);
    });
    p3_updateInventoryHeaderActions();
}

function p3_loadProductIntoEmbeddedForm(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    if (!prod) return;
    if (prod.isComposite) {
        p3_openEditCompositeProductModal(prodId);
        return;
    }

    document.getElementById('p3_productModalTitle').textContent = `تعديل بيانات الصنف: ${prod.name}`;
    document.getElementById('p3_productActionId').value = prod.id;
    document.getElementById('p3_prodNameInput').value = prod.name;
    document.getElementById('p3_prodBarcodeInput').value = prod.code || '';
    document.getElementById('p3_prodUnitInput').value = prod.unit || 'قطعة';
    document.getElementById('p3_prodCostPriceInput').value = prod.costPrice || 0;
    document.getElementById('p3_prodSalePriceInput').value = prod.salePrice || 0;
    document.getElementById('p3_prodSellableInput').checked = prod.sellable !== false;
    document.getElementById('p3_prodStockQtyInput').value = prod.stockQuantity || 0;
    document.getElementById('p3_prodStockPerUnitInput').value = p1_getProductStockPerUnit(prod);
    document.getElementById('p3_prodMinAlertInput').value = prod.minAlertQty || 5;
    document.getElementById('p3_prodNotesInput').value = prod.notes || '';
    p3_currentProductOptions = Array.isArray(prod.options) ? prod.options.map(o => ({ ...o })) : [];
    p3_renderProductOptionsList();
}

let p3_currentProductOptions = [];

function p3_renderProductOptionsList() {
    const cont = document.getElementById('p3_prodOptionsList');
    if (!cont) return;
    if (!p3_currentProductOptions.length) {
        cont.innerHTML = '<div class="text-xs text-slate-400 font-semibold">لا توجد خيارات فرعية مضافة</div>';
        return;
    }
    cont.innerHTML = p3_currentProductOptions.map((opt, idx) => `
        <div class="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">
            <span class="font-bold text-[#0F172A] truncate">${window.escapeHtml(opt.label)}</span>
            <div class="flex items-center gap-2 shrink-0">
                <span class="font-mono font-extrabold text-[#0284C7]" lang="en">${p3_formatMoney(opt.price)}</span>
                <button type="button" onclick="p3_removeProductOption(${idx})" class="w-7 h-7 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 inline-flex items-center justify-center" title="حذف الخيار" aria-label="حذف الخيار">
                    <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                </button>
            </div>
        </div>
    `).join('');
}

function p3_addProductOption() {
    const lblInp = document.getElementById('p3_prodOptionLabelInput');
    const prcInp = document.getElementById('p3_prodOptionPriceInput');
    const label = (lblInp?.value || '').trim();
    const price = p3_parseSafeFloat(prcInp?.value, NaN);
    if (!label) {
        p3_showToast('يرجى كتابة اسم الخيار الفرعي', 'error');
        return;
    }
    if (!Number.isFinite(price) || price < 0) {
        p3_showToast('يرجى إدخال سعر صحيح للخيار', 'error');
        return;
    }
    p3_currentProductOptions.push({
        id: 'opt_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        label,
        price: Math.round(price * 100) / 100
    });
    if (lblInp) lblInp.value = '';
    if (prcInp) prcInp.value = '';
    p3_renderProductOptionsList();
}

function p3_removeProductOption(idx) {
    p3_currentProductOptions.splice(idx, 1);
    p3_renderProductOptionsList();
}

function p3_resetProductFormToNew() {
    p3_resetProductForm();
}

let p3_inventoryFormOpener = null;

function p3_setBottomSheetOpen(sheetId, open) {
    const sheet = document.getElementById(sheetId);
    if (!sheet) return;
    const wasOpen = sheet.classList.contains('is-sheet-open');
    sheet.classList.toggle('is-sheet-open', !!open);
    if (sheetId !== 'p3_inventoryFormSheet' || !window.matchMedia('(max-width: 767px)').matches || wasOpen === !!open) return;
    if (open) {
        p3_inventoryFormOpener = document.activeElement;
        sheet.querySelector('.p3_bottom_sheet_body').scrollTop = 0;
        sheet.querySelector('.p3_inventory_form_close').focus({ preventScroll: true });
    } else {
        const trigger = p3_inventoryFormOpener?.getClientRects().length
            ? p3_inventoryFormOpener : document.getElementById('p3_openInventoryFormBtn');
        trigger?.focus({ preventScroll: true });
        p3_inventoryFormOpener = null;
    }
}

function p3_toggleBottomSheet(sheetId) {
    const sheet = document.getElementById(sheetId);
    if (!sheet) return;
    p3_setBottomSheetOpen(sheetId, !sheet.classList.contains('is-sheet-open'));
}

window.p3_setBottomSheetOpen = p3_setBottomSheetOpen;
window.p3_toggleBottomSheet = p3_toggleBottomSheet;

function p3_handleInventoryFormKeydown(event) {
    const sheet = document.getElementById('p3_inventoryFormSheet');
    if (!sheet.classList.contains('is-sheet-open') || !window.matchMedia('(max-width: 767px)').matches) return;
    if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        p3_setBottomSheetOpen(sheet.id, false);
    } else if (event.key === 'Tab') {
        const controls = Array.from(sheet.querySelectorAll('button:not(:disabled), input:not(:disabled)'))
            .filter(control => control.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        const target = event.shiftKey && event.target === first ? last : (!event.shiftKey && event.target === last ? first : null);
        if (target) {
            event.preventDefault();
            target.focus();
        }
    }
}

function p3_openNewInventoryProduct() {
    p3_resetProductFormToNew();
    p3_setBottomSheetOpen('p3_inventoryFormSheet', true);
    if (window.matchMedia('(max-width: 767px)').matches) return;
    const nameInput = document.getElementById('p3_prodNameInput');
    nameInput.focus({ preventScroll: true });
    nameInput.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'center'
    });
}

function p3_resetProductForm() {
    document.getElementById('p3_productModalTitle').textContent = 'إضافة منتج جديد للمخزن';
    document.getElementById('p3_productActionId').value = '';
    document.getElementById('p3_prodNameInput').value = '';
    document.getElementById('p3_prodBarcodeInput').value = '';
    document.getElementById('p3_prodUnitInput').value = 'قطعة';
    document.getElementById('p3_prodCostPriceInput').value = '';
    document.getElementById('p3_prodSalePriceInput').value = '';
    document.getElementById('p3_prodSellableInput').checked = true;
    document.getElementById('p3_prodStockQtyInput').value = '';
    document.getElementById('p3_prodStockPerUnitInput').value = '1';
    document.getElementById('p3_prodMinAlertInput').value = '5';
    document.getElementById('p3_prodNotesInput').value = '';
    const optLbl = document.getElementById('p3_prodOptionLabelInput');
    const optPrc = document.getElementById('p3_prodOptionPriceInput');
    if (optLbl) optLbl.value = '';
    if (optPrc) optPrc.value = '';
    p3_currentProductOptions = [];
    p3_renderProductOptionsList();
}

async function p3_saveProductAction() {
    if (document.getElementById('p3_productActionId')?.value) { if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return; }
    const actionId = document.getElementById('p3_productActionId')?.value;
    const name = document.getElementById('p3_prodNameInput')?.value.trim();
    const code = document.getElementById('p3_prodBarcodeInput')?.value.trim();
    const unit = document.getElementById('p3_prodUnitInput')?.value.trim() || 'قطعة';
    const cost = p3_parseSafeFloat(document.getElementById('p3_prodCostPriceInput')?.value) || 0;
    const sale = p3_parseSafeFloat(document.getElementById('p3_prodSalePriceInput')?.value) || 0;
    const sellable = document.getElementById('p3_prodSellableInput')?.checked ?? true;
    const stock = p3_parseSafeFloat(document.getElementById('p3_prodStockQtyInput')?.value) || 0;
    const stockPerUnit = p1_parseDecimalInput(document.getElementById('p3_prodStockPerUnitInput')?.value, 1);
    const minAlert = p3_parseSafeFloat(document.getElementById('p3_prodMinAlertInput')?.value) || 5;
    const notes = document.getElementById('p3_prodNotesInput')?.value.trim() || '';

    if (!name) {
        p3_showToast("يرجى كتابة اسم المنتج", "error");
        return;
    }
    if (!Number.isFinite(stockPerUnit) || stockPerUnit <= 0) {
        p3_showToast('يرجى إدخال عدد وحدات أكبر من صفر للعبوة', 'error');
        return;
    }
    if (window.isDuplicateName && window.isDuplicateName(p3_appData.products || [], name, actionId || null)) {
        window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
        return;
    }

    if (actionId) {
        const prod = (p3_appData.products || []).find(p => p.id === actionId);
        if (prod) {
            prod.name = name;
            prod.code = code;
            prod.unit = unit;
            prod.costPrice = cost;
            prod.salePrice = sale;
            prod.sellable = sellable;
            prod.stockQuantity = stock;
            prod.stockPerUnit = stockPerUnit;
            prod.minAlertQty = minAlert;
            prod.notes = notes;
            prod.options = p3_currentProductOptions.map(o => ({ ...o }));
            p3_showToast("تم تحديث بيانات المنتج بنجاح", "success");
        }
    } else {
        const newProd = {
            id: 'prod_' + Date.now(),
            code: code || 'PRD-' + Math.floor(100 + Math.random() * 900),
            name,
            unit,
            costPrice: cost,
            salePrice: sale,
            sellable,
            stockQuantity: stock,
            stockPerUnit,
            minAlertQty: minAlert,
            isComposite: false,
            components: [],
            options: p3_currentProductOptions.map(o => ({ ...o })),
            notes
        };
        if (!p3_appData.products) p3_appData.products = [];
        p3_appData.products.push(newProd);
        p3_showToast("تمت إضافة المنتج الجديد للمخزن بنجاح", "success");
    }

    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_resetProductForm();
    p3_renderInventoryList();
    p3_setBottomSheetOpen('p3_inventoryFormSheet', false);
}

/* إدارة المنتجات المركبة (الوصفات) */
function p3_openAddCompositeProductModal() {
    document.getElementById('p3_compModalTitle').textContent = '+ منتج';
    document.getElementById('p3_compProductId').value = '';
    document.getElementById('p3_compNameInput').value = '';
    document.getElementById('p3_compBarcodeInput').value = 'CMP-' + Math.floor(100 + Math.random() * 900);
    document.getElementById('p3_compSalePriceInput').value = '';
    document.getElementById('p3_compSellableInput').checked = true;
    p3_currentRecipeComponents = [];

    p3_populateCompItemSelect();
    p3_renderRecipeItems();
    document.getElementById('p3_compositeProductModal').classList.remove('hidden');
}

function p3_openEditCompositeProductModal(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId && p.isComposite);
    if (!prod) return;

    document.getElementById('p3_compModalTitle').textContent = 'تعديل المنتج';
    document.getElementById('p3_compProductId').value = prod.id;
    document.getElementById('p3_compNameInput').value = prod.name;
    document.getElementById('p3_compBarcodeInput').value = prod.code || '';
    document.getElementById('p3_compSalePriceInput').value = prod.salePrice || 0;
    document.getElementById('p3_compSellableInput').checked = prod.sellable !== false;
    p3_currentRecipeComponents = Array.isArray(prod.components) ? JSON.parse(JSON.stringify(prod.components)) : [];

    p3_populateCompItemSelect();
    p3_renderRecipeItems();
    document.getElementById('p3_compositeProductModal').classList.remove('hidden');
}

function p3_closeCompositeProductModal() {
    document.getElementById('p3_compositeProductModal').classList.add('hidden');
    p3_currentRecipeComponents = [];
}

function p3_populateCompItemSelect() {
    const select = document.getElementById('p3_compItemSelect');
    if (!select) return;
    select.innerHTML = '<option value="">اختر مكوّناً</option>';
    const editingId = document.getElementById('p3_compProductId')?.value || '';
    (p3_appData.products || []).filter(p => p && p.id !== editingId).forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p3_toEnglishDigits(`${p.name} (تكلفة: ${p3_formatMoney(p.costPrice)} | مخزن: ${p.stockQuantity})`);
        select.appendChild(opt);
    });
    p3_syncPickerDisplay('p3_compItemSelect');
}

function p3_addComponentToRecipe() {
    const select = document.getElementById('p3_compItemSelect');
    const qtyInput = document.getElementById('p3_compItemQtyInput');
    const prodId = select ? select.value : '';
    const qty = p3_parseSafeFloat(qtyInput?.value) || 0;

    if (!prodId) { p3_showToast("يرجى اختيار صنف من القائمة لإضافته", "error"); return; }
    if (qty <= 0) { p3_showToast("يرجى تحديد كمية صحيحة للمكون", "error"); return; }

    const existing = p3_currentRecipeComponents.find(c => c.productId === prodId);
    if (existing) existing.quantity += qty;
    else p3_currentRecipeComponents.push({ productId: prodId, quantity: qty });

    p3_renderRecipeItems();
}

function p3_removeComponentFromRecipe(idx) {
    if (idx >= 0 && idx < p3_currentRecipeComponents.length) {
        p3_currentRecipeComponents.splice(idx, 1);
        p3_renderRecipeItems();
    }
}

function p3_renderRecipeItems() {
    const container = document.getElementById('p3_compRecipeItemsContainer');
    const costDisplay = document.getElementById('p3_compCalculatedCostDisplay');
    if (!container) return;

    container.innerHTML = '';
    let totalAssemblyCost = 0;

    if (p3_currentRecipeComponents.length === 0) {
        container.innerHTML = `<p class="text-base text-slate-600 text-center py-2">لم يتم إضافة مكونات بعد</p>`;
    } else {
        p3_currentRecipeComponents.forEach((cmp, idx) => {
            const p = (p3_appData.products || []).find(it => it.id === cmp.productId);
            const cost = p ? (p.costPrice || 0) * cmp.quantity : 0;
            totalAssemblyCost += cost;

            const itemRow = document.createElement('div');
            itemRow.className = 'flex items-center justify-between bg-white p-2 rounded-xl border border-slate-200';
            itemRow.innerHTML = `
                <div class="truncate flex-1">
                    <span class="font-bold text-slate-900">${window.escapeHtml(p ? p.name : 'صنف محذوف')}</span>
                    <span class="text-base text-slate-600">(${p3_formatMoney(cmp.quantity)} ${window.escapeHtml(p ? (p.unit || '') : '')} × ${p ? p3_formatMoney(p.costPrice) : '0'})</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="font-bold text-slate-900">${p3_formatMoney(cost)}</span>
                    <button type="button" class="text-rose-600 hover:text-rose-700 p-1.5" aria-label="${p ? 'إزالة المكوّن من الوصفة' : 'إزالة الصنف المحذوف من الوصفة'}">
                        ${p ? '<svg class="p3_svg_icon p3_svg_icon_sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/></svg>' : 'إزالة'}
                    </button>
                </div>
            `;
            itemRow.querySelector('button').addEventListener('click', () => p3_removeComponentFromRecipe(idx));
            container.appendChild(itemRow);
        });
    }

    if (costDisplay) costDisplay.textContent = `${p3_formatMoney(totalAssemblyCost)}`;
}

async function p3_saveCompositeProduct() {
    if (document.getElementById('p3_compProductId')?.value) { if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return; }
    const compId = document.getElementById('p3_compProductId')?.value;
    const products = p3_appData.products || [];
    const prod = compId ? products.find(p => p.id === compId && p.isComposite) : null;
    const name = document.getElementById('p3_compNameInput')?.value.trim();
    const code = document.getElementById('p3_compBarcodeInput')?.value.trim();
    const salePrice = p3_parseSafeFloat(document.getElementById('p3_compSalePriceInput')?.value) || 0;
    const sellable = document.getElementById('p3_compSellableInput')?.checked ?? true;

    if (compId && !prod) { p3_showToast('تعذر العثور على المنتج لتحديثه', 'error'); return; }
    if (!name) { p3_showToast("يرجى كتابة اسم المنتج المركب", "error"); return; }
    if (name !== prod?.name && window.isDuplicateName?.(products, name, compId || null)) {
        window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
        return;
    }

    const ingredients = new Map(products.filter(item => item.id !== compId).map(item => [item.id, item]));
    const isUsable = component => ingredients.has(component?.productId)
        && p3_parseSafeFloat(component.quantity) > 0;
    const usableComponents = p3_currentRecipeComponents.filter(isUsable);
    const hadUsableComponents = Array.isArray(prod?.components) && prod.components.some(isUsable);
    // A legacy recipe with no live ingredients can still be cleaned up and edited.
    if (!usableComponents.length && (!prod || hadUsableComponents)) {
        p3_showToast('أضف مكوّناً موجوداً في المخزن لحفظ الوصفة', 'error');
        return;
    }
    const calculatedCost = usableComponents.reduce((sum, cmp) =>
        sum + p3_parseSafeFloat(ingredients.get(cmp.productId).costPrice) * p3_parseSafeFloat(cmp.quantity), 0);
    const recipe = JSON.parse(JSON.stringify(p3_currentRecipeComponents));
    const costPrice = Math.round(calculatedCost * 100) / 100;

    if (prod) {
        prod.name = name;
        prod.code = code;
        prod.salePrice = salePrice;
        prod.sellable = sellable;
        if (usableComponents.length) prod.costPrice = costPrice;
        prod.components = recipe;
    } else {
        const newComp = {
            id: 'prod_' + Date.now(),
            code: code || 'CMP-' + Math.floor(100 + Math.random() * 900),
            name,
            unit: 'منتج',
            costPrice,
            salePrice,
            sellable,
            stockQuantity: 0,
            minAlertQty: 5,
            isComposite: true,
            components: recipe,
            notes: 'منتج تجميعي'
        };
        products.push(newComp);
        p3_appData.products = products;
    }

    p3_appData.hasUnsavedChanges = true;
    const saved = p3_saveData();
    p3_closeCompositeProductModal();
    p3_renderInventoryList();
    if (typeof p1_refreshProductAvailability === 'function') p1_refreshProductAvailability();
    if ((await saved) !== false) p3_showToast(prod ? 'تم تحديث المنتج بنجاح' : 'تم إنشاء المنتج بنجاح', 'success');
}

function p3_openStockAdjustModal(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    if (!prod) return;
    p3_pendingAdjustProductId = prodId;
    document.getElementById('p3_adjustProdId').value = prod.id;
    document.getElementById('p3_adjustProdNameDisplay').textContent = p3_toEnglishDigits(`${prod.name} (${prod.code || ''})`);
    document.getElementById('p3_adjustCurrentQtyDisplay').textContent = `${p3_formatMoney(prod.stockQuantity)} ${prod.unit || ''}`;
    document.getElementById('p3_adjustQtyInput').value = '';
    document.getElementById('p3_adjustReasonInput').value = '';
    document.getElementById('p3_stockAdjustModal').classList.remove('hidden');
}

function p3_closeStockAdjustModal() {
    document.getElementById('p3_stockAdjustModal').classList.add('hidden');
    p3_pendingAdjustProductId = null;
}

async function p3_saveStockAdjustment() {
    if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return;
    if (!p3_pendingAdjustProductId) return;
    const prod = (p3_appData.products || []).find(p => p.id === p3_pendingAdjustProductId);
    if (!prod) return;

    const type = document.getElementById('p3_adjustTypeSelect')?.value || 'set';
    const qtyVal = p3_parseSafeFloat(document.getElementById('p3_adjustQtyInput')?.value, NaN);
    const reason = document.getElementById('p3_adjustReasonInput')?.value.trim() || 'تسوية جردية';

    if (isNaN(qtyVal)) { p3_showToast("يرجى كتابة كمية صحيحة للتسوية", "error"); return; }

    const oldQty = prod.stockQuantity || 0;
    let newQty = oldQty;
    if (type === 'set') newQty = qtyVal;
    else if (type === 'add') newQty = oldQty + qtyVal;
    else if (type === 'sub') newQty = oldQty - qtyVal;

    prod.stockQuantity = Math.round(newQty * 100) / 100;

    const now = new Date();
    if (!p3_appData.stockAdjustments) p3_appData.stockAdjustments = [];
    p3_appData.stockAdjustments.unshift({
        id: 'ADJ_' + Date.now(),
        productId: prod.id,
        productName: prod.name,
        oldQty,
        newQty: prod.stockQuantity,
        changeQty: prod.stockQuantity - oldQty,
        reason,
        date: p3_getWesternDateString(now),
        time: p3_getWesternTimeString(now),
        timestamp: now.getTime()
    });

    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_closeStockAdjustModal();
    p3_renderInventoryList();
    p3_showToast(`تمت تسوية كمية (${prod.name}) إلى (${prod.stockQuantity} ${prod.unit})`, "success");
}

function p3_openPhysicalCount() {
    const dialog = document.getElementById('p3_physicalCountDialog');
    if (dialog.open) return;
    if (!dialog.dataset.appliedCount) {
        p3_appData = window.storeData || p3_appData;
        const products = (p3_appData.products || []).filter(product => !product.isComposite);
        const rows = document.getElementById('p3_physicalCountRows');
        rows.innerHTML = products.map((product, index) => {
            const systemQty = Math.round(p3_parseSafeFloat(product.stockQuantity) * 100) / 100;
            const name = window.escapeHtml(p3_toEnglishDigits(product.name));
            const details = window.escapeHtml(p3_toEnglishDigits([product.code, product.unit].filter(Boolean).join(' · ')));
            return `<tr class="border-b border-slate-100" data-product-id="${window.escapeHtml(String(product.id))}" data-system-qty="${systemQty}">
                <th scope="row" class="px-2 py-2 font-bold sm:px-4">${name}${details ? `<span class="block text-xs text-slate-600 font-normal">${details}</span>` : ''}</th>
                <td class="px-1 py-2 text-center"><bdi data-system-display>${p3_formatMoney(systemQty)}</bdi></td>
                <td class="px-1 py-2 text-center">
                    <input id="p3_physicalCountActual_${index}" type="text" lang="en" dir="ltr" inputmode="decimal" autocomplete="off" oninput="p3_updatePhysicalCountVariance(this)" aria-label="الكمية الفعلية: ${name}" class="p1_western_num w-full max-w-24 px-1 py-1 text-center font-bold">
                </td>
                <td class="px-1 py-2 text-center font-bold"><output for="p3_physicalCountActual_${index}" dir="ltr">—</output></td>
            </tr>`;
        }).join('') || '<tr><td colspan="4" class="p-4 text-center text-slate-600">لا توجد أصناف قابلة للجرد</td></tr>';
        document.getElementById('p3_physicalCountStatus').textContent = '';
        document.getElementById('p3_physicalCountSave').disabled = !products.length;
    }
    dialog.showModal();
}

function p3_closePhysicalCount() {
    const dialog = document.getElementById('p3_physicalCountDialog');
    if (!dialog.dataset.saving) dialog.close();
}

function p3_readPhysicalCountQty(value) {
    const text = p3_toEnglishDigits(value).trim().replace(/[،٫]/g, '.');
    if (!text) return null;
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text)) return NaN;
    const quantity = Number(text);
    return Number.isSafeInteger(Math.round(quantity * 100)) ? quantity : NaN;
}

function p3_updatePhysicalCountVariance(input) {
    const row = input.closest('tr');
    const actual = p3_readPhysicalCountQty(input.value);
    const valid = Number.isFinite(actual);
    const variance = valid ? Math.round((actual - Number(row.dataset.systemQty)) * 100) / 100 : 0;
    const output = row.querySelector('output');
    output.textContent = valid ? `${variance > 0 ? '+' : ''}${p3_formatMoney(variance)}` : '—';
    output.classList.toggle('text-rose-700', variance < 0);
    output.classList.toggle('text-emerald-700', variance > 0);
    input.setAttribute('aria-invalid', String(Number.isNaN(actual)));
}

async function p3_savePhysicalCount() {
    const dialog = document.getElementById('p3_physicalCountDialog');
    if (!dialog.open || dialog.dataset.saving) return;
    const status = document.getElementById('p3_physicalCountStatus');
    const save = document.getElementById('p3_physicalCountSave');
    const rows = document.getElementById('p3_physicalCountRows');

    if (!dialog.dataset.appliedCount) {
        p3_appData = window.storeData || p3_appData;
        const products = new Map((p3_appData.products || []).filter(product => !product.isComposite)
            .map(product => [String(product.id), product]));
        const changes = [];
        const stale = [];
        for (const row of rows.querySelectorAll('[data-product-id]')) {
            const input = row.querySelector('input');
            const newQty = p3_readPhysicalCountQty(input.value);
            if (newQty === null) continue;
            if (!Number.isFinite(newQty)) {
                status.textContent = 'يرجى إدخال كمية غير سالبة حتى منزلتين عشريتين.';
                p3_updatePhysicalCountVariance(input);
                input.focus();
                return;
            }
            const product = products.get(row.dataset.productId);
            if (!product) {
                status.textContent = 'تغيّرت قائمة الأصناف. أغلق الجرد وافتحه من جديد.';
                return;
            }
            const oldQty = Math.round(p3_parseSafeFloat(product.stockQuantity) * 100) / 100;
            if (oldQty !== Number(row.dataset.systemQty)) {
                stale.push({ row, input, oldQty });
            }
            const changeQty = Math.round((newQty - oldQty) * 100) / 100;
            if (changeQty !== 0) changes.push({ product, oldQty, newQty, changeQty });
        }
        if (stale.length) {
            stale.forEach(({ row, input, oldQty }) => {
                row.dataset.systemQty = String(oldQty);
                row.querySelector('[data-system-display]').textContent = p3_formatMoney(oldQty);
                p3_updatePhysicalCountVariance(input);
            });
            status.textContent = 'تغيّرت كمية النظام أثناء الجرد. راجع الفروق المحدّثة ثم احفظ.';
            return;
        }
        if (!changes.length) {
            status.textContent = 'لا توجد فروق للحفظ.';
            return;
        }

        const now = new Date();
        const timestamp = now.getTime();
        const batch = `${timestamp}_${Math.random().toString(36).slice(2, 8)}`;
        const date = p3_getWesternDateString(now);
        const time = p3_getWesternTimeString(now);
        const adjustments = [];
        const shortages = [];
        changes.forEach(({ product, oldQty, newQty, changeQty }, index) => {
            const id = `${batch}_${index}`;
            const record = { productId: product.id, productName: product.name, date, timestamp };
            product.stockQuantity = newQty;
            adjustments.push({ ...record, id: `ADJ_COUNT_${id}`, oldQty, newQty, changeQty, reason: 'جرد فعلي', time });
            if (changeQty < 0) {
                const quantity = -changeQty;
                const costPrice = Math.max(0, p3_parseSafeFloat(product.costPrice));
                shortages.push({ ...record, id: `DMG_COUNT_${id}`, type: 'stock_variance', quantity, costPrice,
                    costTotal: Math.round(quantity * costPrice * 100) / 100, reason: 'عجز جرد فعلي' });
            }
        });
        p3_appData.stockAdjustments = adjustments.concat(p3_appData.stockAdjustments || []);
        if (shortages.length) p3_appData.damaged = shortages.concat(p3_appData.damaged || []);
        p3_appData.hasUnsavedChanges = true;
        dialog.dataset.appliedCount = String(changes.length);
        rows.querySelectorAll('input').forEach(input => { input.disabled = true; });
    }

    dialog.dataset.saving = 'true';
    save.disabled = true;
    status.textContent = 'جارٍ حفظ الجرد…';
    try {
        if ((await p3_saveData()) === false) throw new Error('Physical count was not saved locally');
        const count = dialog.dataset.appliedCount;
        delete dialog.dataset.appliedCount;
        save.textContent = 'حفظ الجرد';
        dialog.close();
        p3_showToast(`تم تحديث مخزون ${count} صنف`, 'success');
    } catch {
        status.textContent = 'طُبّق الجرد في الجلسة الحالية. تعذّر حفظه على الجهاز. أعد المحاولة.';
        save.textContent = 'إعادة محاولة الحفظ';
    } finally {
        delete dialog.dataset.saving;
        save.disabled = false;
    }
    p3_renderInventoryList();
    if (typeof p1_refreshProductAvailability === 'function') p1_refreshProductAvailability();
    if (typeof p4_updateReportData === 'function') p4_updateReportData();
}

function p3_openViewComponentsModal(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId && p.isComposite);
    if (!prod) return;

    document.getElementById('p3_viewCompTitle').textContent = `مكونات: ${prod.name}`;
    const container = document.getElementById('p3_viewCompListContainer');
    container.innerHTML = '';
    (prod.components || []).forEach(cmp => {
        const sub = (p3_appData.products || []).find(p => p.id === cmp.productId);
        const row = document.createElement('div');
        row.className = 'p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between';
        row.innerHTML = `
            <div>
                <span class="font-bold text-slate-900 block">${window.escapeHtml(sub ? sub.name : 'صنف')}</span>
                <span class="text-base text-slate-600">الكمية لكل وصفة: ${p3_formatMoney(cmp.quantity)} ${window.escapeHtml(sub ? (sub.unit || '') : '')}</span>
            </div>
            <div class="text-left">
                <span class="text-base font-bold text-emerald-700">المتوفر بالمخزن: ${sub ? p3_formatMoney(sub.stockQuantity) : '0'}</span>
            </div>
        `;
        container.appendChild(row);
    });
    document.getElementById('p3_viewComponentsModal').classList.remove('hidden');
}

function p3_closeViewComponentsModal() {
    document.getElementById('p3_viewComponentsModal').classList.add('hidden');
}

function p3_isRecipeIngredient(productId) {
    return (p3_appData.products || []).some(product => product.id !== productId &&
        Array.isArray(product.components) && product.components.some(component => component.productId === productId));
}

function p3_hasProductAccountingLinks(prod) {
    if (!prod) return false;
    const hasItem = items => Array.isArray(items) && items.some(item => window.isStoredItemLinkedToProduct(item, prod));
    return Math.abs(p3_parseSafeFloat(prod.stockQuantity, 0)) > 0.0001 ||
        (p3_appData.invoices || []).some(inv => hasItem(inv.items)) ||
        (p3_appData.stockAdjustments || []).some(record => record.productId === prod.id) ||
        (p3_appData.damaged || []).some(record => record.productId === prod.id) ||
        p3_isRecipeIngredient(prod.id) ||
        (p3_appData.p1_tables || []).some(table => hasItem(table.order?.items)) ||
        hasItem(window.p1_currentInvoiceState?.items) || hasItem(window.pur_items);
}

function p3_promptDeleteProduct(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    const modal = document.getElementById('p3_deleteProductConfirmModal');
    if (!prod || !modal) return;
    const hasLinks = p3_hasProductAccountingLinks(prod);
    const deleteButton = modal.querySelector('[onclick="p3_executeDeleteProduct()"]');
    let archiveButton = modal.querySelector('#p3_archiveProductBtn');
    if (!archiveButton && deleteButton) {
        archiveButton = document.createElement('button');
        archiveButton.id = 'p3_archiveProductBtn';
        archiveButton.type = 'button';
        archiveButton.textContent = 'أرشفة / إخفاء';
        archiveButton.className = 'flex-1 px-2 py-2.5 p3_btn-glass-soft rounded-xl font-semibold';
        archiveButton.onclick = () => p3_setProductArchived(p3_pendingDeleteProductId, true);
        deleteButton.before(archiveButton);
    }
    if (archiveButton) {
        archiveButton.hidden = !hasLinks;
        archiveButton.disabled = prod.archived === true;
    }
    if (deleteButton) deleteButton.textContent = hasLinks ? 'حذف نهائي' : 'تأكيد الحذف';

    p3_pendingDeleteProductId = prodId;
    document.getElementById('p3_deleteProductDetailsText').textContent = hasLinks
        ? `للصنف «${prod.name}» مخزون أو سجلات مرتبطة. الأرشفة تخفيه من الكاشير ويمكن التراجع عنها. الحذف يزيله من المخزون نهائياً مع بقاء تفاصيل الفواتير السابقة.`
        : `هل أنت متأكد من حذف المنتج «${prod.name}» نهائياً من المخزن؟`;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'حذف المنتج');
    modal.setAttribute('aria-describedby', 'p3_deleteProductDetailsText');
    modal.onkeydown = event => {
        if (event.key === 'Escape') p3_closeDeleteProductConfirmModal();
    };
    modal.classList.remove('hidden');
    const focusTarget = hasLinks && archiveButton && !archiveButton.disabled
        ? archiveButton : modal.querySelector('[onclick="p3_closeDeleteProductConfirmModal()"]');
    focusTarget?.focus();
}

function p3_closeDeleteProductConfirmModal() {
    document.getElementById('p3_deleteProductConfirmModal').classList.add('hidden');
    p3_pendingDeleteProductId = null;
}

async function p3_executeDeleteProduct() {
    const productId = p3_pendingDeleteProductId;
    if (!productId) return;
    const recipeWarning = p3_isRecipeIngredient(productId) ? ' ستحتاج الوصفات التي تستخدم هذا الصنف إلى مراجعة.' : '';
    if (!(await window.appConfirm(`هل أنت متأكد من حذف الصنف نهائياً؟ لا يمكن التراجع عن الحذف.${recipeWarning}`))) return;
    if (p3_pendingDeleteProductId !== productId) return;
    const prod = (p3_appData.products || []).find(p => p.id === productId);
    if (!prod) {
        p3_closeDeleteProductConfirmModal();
        return;
    }

    window.preserveProductInvoiceItems(p3_appData, prod);
    p3_appData.products = (p3_appData.products || []).filter(p => p.id !== productId);
    if (p3_appData.products.length === 0) p3_appData._catalogExplicitlyEmptied = true;
    if (document.getElementById('p3_productActionId')?.value === productId) p3_resetProductForm();
    if (document.getElementById('p3_compProductId')?.value === productId) p3_closeCompositeProductModal();
    await p3_saveProductVisibilityChange(productId, `تم حذف المنتج (${prod.name}) من المخزن`);
}

async function p3_saveProductVisibilityChange(productId, message) {
    p3_appData.hasUnsavedChanges = true;
    const saved = p3_saveData();
    if (window.p3_selectedProductId === productId) {
        window.p3_selectedProductId = null;
        p3_closeProductDetailsModal();
    }
    p3_closeDeleteProductConfirmModal();
    p3_renderInventoryList();
    if (typeof p1_refreshProductAvailability === 'function') p1_refreshProductAvailability();
    if ((await saved) !== false) p3_showToast(message, 'success');
}

async function p3_setProductArchived(productId, archived) {
    if (!productId) return;
    const prod = (p3_appData.products || []).find(p => p.id === productId);
    if (!prod || (prod.archived === true) === archived) return;
    prod.archived = archived;
    const message = archived ? `تمت أرشفة (${prod.name})` : `تمت استعادة (${prod.name}) من الأرشيف`;
    await p3_saveProductVisibilityChange(productId, message);
}

function p3_openProductStatementModal(prodId) {
    p3_activeProductStatementId = prodId;
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    if (!prod) return;

    document.getElementById('p3_modalProdStatementName').textContent = prod.name;
    document.getElementById('p3_modalProdStatementSubtitle').textContent = p3_toEnglishDigits(`كود: ${prod.code || 'PRD'} • الوحدة: ${prod.unit || 'قطعة'}`);

    const container = document.getElementById('p3_modalProdTransactionsList');
    container.innerHTML = '';

    let totalSoldQty = 0, totalSoldRev = 0, totalSoldCost = 0, totalPurchasedQty = 0;
    const movements = [];

    (p3_appData.invoices || []).forEach(inv => {
        const isPurchase = inv.type === 'purchase' || inv.type === 'شراء';
        (inv.items || []).forEach(it => {
            if (window.isStoredItemLinkedToProduct(it, prod)) {
                const quantity = p3_parseSafeFloat(it.quantity ?? it.qty, 0);
                if (!isPurchase) {
                    totalSoldQty += quantity;
                    totalSoldRev += (it.total || 0);
                    totalSoldCost += quantity * (it.costPrice ?? it.cost ?? prod.costPrice ?? 0);
                    movements.push({ title: `بيع: ${inv.partyName}`, qty: quantity, total: it.total, isSale: true, date: inv.date, timestamp: inv.timestamp || 0 });
                } else {
                    const stockQty = p1_getPurchaseStockQty(it);
                    totalPurchasedQty += stockQty;
                    movements.push({ title: `شراء: ${inv.partyName}`, qty: stockQty, total: it.total, isSale: false, date: inv.date, timestamp: inv.timestamp || 0 });
                }
            }
        });
    });

    movements.sort((a, b) => b.timestamp - a.timestamp);
    document.getElementById('p3_statProdSoldQty').textContent = p3_formatMoney(totalSoldQty);
    document.getElementById('p3_statProdPurchasedQty').textContent = p3_formatMoney(totalPurchasedQty);
    document.getElementById('p3_statProdCurrentStock').textContent = prod.isComposite ? 'مركب' : p3_formatMoney(prod.stockQuantity);
    document.getElementById('p3_statProdProfit').textContent = `${p3_formatMoney(totalSoldRev - totalSoldCost)}`;
    document.getElementById('p3_modalProdTotalRevenue').textContent = `${p3_formatMoney(totalSoldRev)}`;

    if (movements.length === 0) {
        container.innerHTML = `<div class="text-center py-6 text-xs text-theme-textMuted bg-slate-50/50 rounded-xl">لا توجد حركات مسجلة لهذا الصنف</div>`;
    } else {
        movements.forEach(m => {
            const item = document.createElement('div');
            item.className = `tech-card p-3 rounded-xl border ${m.isSale ? 'border-r-4 border-r-emerald-500 bg-emerald-50/20' : 'border-r-4 border-r-blue-500 bg-blue-50/20'} flex items-center justify-between`;
            item.innerHTML = `
                <div>
                    <span class="font-bold text-slate-900 block">${window.escapeHtml(m.title)}</span>
                    <span class="text-base text-slate-600">${p3_formatDisplayDate(m.date)} • ${m.isSale ? 'الكمية المباعة' : 'الكمية المضافة للمخزون'}: <strong>${p3_formatMoney(m.qty)}</strong></span>
                </div>
                <div class="text-left">
                    <span class="font-bold ${m.isSale ? 'text-emerald-700' : 'text-blue-800'}">${p3_formatMoney(m.total)}</span>
                </div>
            `;
            container.appendChild(item);
        });
    }
    document.getElementById('p3_productStatementModal').classList.remove('hidden');
}

function p3_closeProductStatementModal() {
    document.getElementById('p3_productStatementModal').classList.add('hidden');
    p3_activeProductStatementId = null;
}

function p3_printInventoryGeneralReport() {
    const printArea = document.getElementById('unifiedPrintableArea');
    if (!printArea) return;
    const now = new Date();
    const allProducts = p3_appData.products || [];
    const totalCostVal = allProducts.reduce((sum, p) => sum + (p.isComposite ? 0 : ((p.stockQuantity || 0) * (p.costPrice || 0))), 0);

    let rowsHtml = allProducts.map(p => `
        <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 7px 6px; font-size: 11px; font-weight: bold;">${window.escapeHtml(p.name)}</td>
            <td style="padding: 7px 6px; font-size: 10px;">${p.isComposite ? 'منتج' : 'فردي'}</td>
            <td style="padding: 7px 6px; font-size: 11px; text-align: center;">${p.isComposite ? 'منتج' : `${p.stockQuantity} ${window.escapeHtml(p.unit || '')}`}</td>
            <td style="padding: 7px 6px; font-size: 11px; text-align: left;">${p3_formatMoney(p.costPrice)} شيكل</td>
            <td style="padding: 7px 6px; font-size: 11px; text-align: left;">${p3_formatMoney(p.salePrice)} شيكل</td>
        </tr>
    `).join('');

    printArea.innerHTML = `
        <div style="font-family: 'Tajawal', sans-serif; direction: rtl; text-align: right; color: #1e293b;">
            <h2 style="text-align: center; color: #059669;">${window.escapeHtml(p3_appData.businessName)} - تقرير جرد المخزن</h2>
            <p style="text-align: center; font-size: 11px;">التاريخ: ${p3_getWesternDateString(now)} | قيمة المخزن بالتكلفة: ${p3_formatMoney(totalCostVal)} شيكل</p>
            <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                <thead>
                    <tr style="background: #f1f5f9; font-size: 11px;">
                        <th style="padding: 6px; text-align: right;">الصنف</th>
                        <th style="padding: 6px; text-align: right;">النوع</th>
                        <th style="padding: 6px; text-align: center;">الكمية</th>
                        <th style="padding: 6px; text-align: left;">التكلفة</th>
                        <th style="padding: 6px; text-align: left;">البيع</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
    printArea.classList.remove('hidden');
    setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
}

function p3_printProductStatementCard() {
    window.print();
}

/* =========================================================================
   2. محرك العمال والرواتب والسلف (بادئة p3_ للإضافات الجديدة)
   ========================================================================= */

let p3_histSalariesFilterMode = 'today';
let p3_pendingDeleteSalaryId = null;

function p3_refreshSalariesScreen() {
    p3_populateSalariesEmployeeSelect();
    p3_populateSalariesWallets();
    p3_renderHistorySalariesModalList();
    p3_renderEmployeesList();
}

function p3_getPayrollDate(date, timestamp) {
    const normalized = p3_formatDisplayDate(date);
    if (normalized !== '--') return normalized;
    const recorded = new Date(timestamp ?? NaN);
    return Number.isFinite(recorded.getTime()) ? p3_getWesternDateString(recorded) : '';
}

function p3_getWorkerStartDate(emp) {
    return p3_getPayrollDate(emp.startDate) || p3_getPayrollDate(emp.createdDate, emp.createdAt);
}

function p3_getWorkerPayroll(empId) {
    return (p3_appData.salaries || []).filter(entry => (entry.employeeId ?? entry.partyId) === empId);
}

function p3_getWorkerLeavesByDate(empId) {
    const byDate = new Map();
    for (const leave of p3_appData.workerLeaves || []) {
        if (leave.employeeId !== empId) continue;
        const date = p3_getPayrollDate(leave.date, leave.timestamp);
        if (date && !byDate.has(date)) byDate.set(date, leave);
    }
    return byDate;
}

function p3_sumPayrollCents(entries) {
    return entries.reduce((sum, entry) => {
        if (['cafe_funding', 'cafe_funding_refund'].includes(entry.type) ||
            ['worker_price', 'free'].includes(entry.legacyConsumptionType)) return sum;
        const amount = Math.round(p3_parseSafeFloat(entry.amount, 0) * 100);
        return sum + (entry.type === 'payment_in' ? -amount : amount);
    }, 0);
}

function p3_getWorkerOpeningBalanceCents(emp, payroll) {
    if (emp.openingBalance != null) return Math.round(p3_parseSafeFloat(emp.openingBalance, 0) * 100);
    if (emp.initialBalance != null) return Math.round(p3_parseSafeFloat(emp.initialBalance, 0) * 100);
    if (emp.balance == null) return 0;
    // Legacy balances already subtract every posted entry, even one with a future date.
    return Math.round(p3_parseSafeFloat(emp.balance, 0) * 100) + p3_sumPayrollCents(payroll);
}

function p3_preserveWorkerOpeningBalance(emp) {
    if (emp && emp.openingBalance == null) {
        emp.openingBalance = p3_getWorkerOpeningBalanceCents(emp, p3_getWorkerPayroll(emp.id)) / 100;
    }
}

function p3_getAccruedCalendarMonths(start, end, totalDays) {
    if (totalDays === 0) return 0;
    const daysInMonth = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    const monthsApart = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
    const firstMonthDays = daysInMonth(start);
    if (monthsApart === 0) return totalDays / firstMonthDays;
    return (firstMonthDays - start.getUTCDate() + 1) / firstMonthDays +
        (monthsApart - 1) + end.getUTCDate() / daysInMonth(end);
}

function p3_computeWorkerBalanceStats(emp, asOfDateStr) {
    const asOf = p3_getPayrollDate(asOfDateStr) || p3_getWesternDateString(new Date());
    const startDate = p3_getWorkerStartDate(emp) || asOf;
    const start = new Date(startDate);
    const end = new Date(asOf);
    const totalDays = Math.max(0, (end.getTime() - start.getTime()) / 86400000 + 1);
    const leaveCount = [...p3_getWorkerLeavesByDate(emp.id).keys()].filter(date => date >= startDate && date <= asOf).length;
    const workedDays = totalDays - leaveCount;
    const wageType = emp.wageType || emp.salaryCycle || 'monthly';
    const rate = Math.max(0, p3_parseSafeFloat(emp.baseSalary, 0));
    // Daily wages follow attendance. Monthly wages are prorated by calendar days.
    const wageUnits = wageType === 'daily' ? workedDays : p3_getAccruedCalendarMonths(start, end, totalDays);
    const accruedCents = Math.round(wageUnits * rate * 100);
    const payroll = p3_getWorkerPayroll(emp.id);
    const paidCents = p3_sumPayrollCents(payroll.filter(entry => p3_getPayrollDate(entry.date, entry.timestamp) <= asOf));
    const openingCents = p3_getWorkerOpeningBalanceCents(emp, payroll);
    return {
        wageType, rate, totalDays, leaveCount, workedDays,
        accrued: accruedCents / 100,
        totalPaid: paidCents / 100,
        net: (openingCents + accruedCents - paidCents) / 100
    };
}

function p3_openNewEmployeeModal() {
    p3_resetEmployeeForm();
    document.getElementById('p3_employeeModal')?.classList.remove('hidden');
}

function p3_closeEmployeeModal() {
    document.getElementById('p3_employeeModal')?.classList.add('hidden');
}

function p3_openSalaryModal() {
    p3_populateSalariesEmployeeSelect();
    p3_populateSalariesWallets();
    if (typeof window.appUpgradeWalletSelect === 'function') window.appUpgradeWalletSelect('p3_salaryWalletSelect');
    const dt = document.getElementById('p3_salaryDateInput');
    if (dt && !dt.value) dt.value = p3_getWesternDateString(new Date());
    document.getElementById('p3_salaryModal')?.classList.remove('hidden');
}

function p3_closeSalaryModal() {
    document.getElementById('p3_salaryModal')?.classList.add('hidden');
}

function p3_populateWorkerSelectEl(selectId) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    sel.innerHTML = '<option value="">-- اختر العامل --</option>';
    (p3_appData.parties || []).filter(p => p.type === 'employee').forEach(emp => {
        const opt = document.createElement('option');
        opt.value = emp.id;
        opt.textContent = emp.name;
        sel.appendChild(opt);
    });
    if (window.p3_selectedEmployeeId) sel.value = window.p3_selectedEmployeeId;
}

function p3_openWorkerConsumptionModal() {
    p3_populateWorkerSelectEl('p3_consEmpSelect');
    const dt = document.getElementById('p3_consDateInput');
    if (dt) dt.value = p3_getWesternDateString(new Date());
    document.getElementById('p3_consItemInput').value = '';
    document.getElementById('p3_consAmountInput').value = '';
    document.getElementById('p3_consNoteInput').value = '';
    document.getElementById('p3_workerConsumptionModal')?.classList.remove('hidden');
}

function p3_closeWorkerConsumptionModal() {
    document.getElementById('p3_workerConsumptionModal')?.classList.add('hidden');
}

function p3_saveWorkerConsumption() {
    const empId = document.getElementById('p3_consEmpSelect')?.value;
    const item = document.getElementById('p3_consItemInput')?.value.trim() || 'مشروبات / أكل';
    const amount = p3_parseSafeFloat(document.getElementById('p3_consAmountInput')?.value) || 0;
    const date = document.getElementById('p3_consDateInput')?.value || p3_getWesternDateString(new Date());
    const note = document.getElementById('p3_consNoteInput')?.value.trim() || '';
    if (!empId) return p3_showToast('يرجى اختيار العامل', 'error');
    if (amount <= 0) return p3_showToast('يرجى إدخال مبلغ صحيح', 'error');
    const emp = (p3_appData.parties || []).find(p => p.id === empId);
    if (!emp) return;

    const now = new Date();
    const rec = {
        id: 'SAL_' + Date.now(),
        employeeId: emp.id,
        employeeName: emp.name,
        jobTitle: emp.jobTitle || 'عامل',
        type: 'deduction',
        subType: 'consumption',
        typeLabel: 'مشروبات / أكل',
        amount,
        wallet: 'cash',
        date,
        time: p3_getWesternTimeString(now),
        note: note ? `${item} - ${note}` : item,
        timestamp: now.getTime()
    };
    p3_preserveWorkerOpeningBalance(emp);
    if (!Array.isArray(p3_appData.salaries)) p3_appData.salaries = [];
    p3_appData.salaries.unshift(rec);
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_closeWorkerConsumptionModal();
    p3_refreshSalariesScreen();
    p3_showToast(`تم خصم ${p3_formatMoney(amount)} (${item}) من حساب ${emp.name}`, 'success');
}

function p3_openWorkerLeaveModal() {
    p3_populateWorkerSelectEl('p3_leaveEmpSelect');
    const dt = document.getElementById('p3_leaveDateInput');
    if (dt) dt.value = p3_getWesternDateString(new Date());
    document.getElementById('p3_leaveReasonInput').value = '';
    document.getElementById('p3_workerLeaveModal')?.classList.remove('hidden');
}

function p3_closeWorkerLeaveModal() {
    document.getElementById('p3_workerLeaveModal')?.classList.add('hidden');
}

function p3_saveWorkerLeave() {
    const empId = document.getElementById('p3_leaveEmpSelect')?.value;
    const date = document.getElementById('p3_leaveDateInput')?.value || p3_getWesternDateString(new Date());
    const reason = document.getElementById('p3_leaveReasonInput')?.value.trim() || 'إجازة / غياب';
    if (!empId) return p3_showToast('يرجى اختيار العامل', 'error');
    const emp = (p3_appData.parties || []).find(p => p.id === empId);
    if (!emp) return;
    if (p3_getWorkerLeavesByDate(empId).has(date)) {
        return p3_showToast('تم تسجيل إجازة لهذا العامل في هذا التاريخ مسبقاً', 'error');
    }
    if (!Array.isArray(p3_appData.workerLeaves)) p3_appData.workerLeaves = [];
    p3_appData.workerLeaves.unshift({
        id: 'LV_' + Date.now(),
        employeeId: emp.id,
        employeeName: emp.name,
        date,
        reason,
        timestamp: Date.now()
    });
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_closeWorkerLeaveModal();
    p3_refreshSalariesScreen();
    p3_showToast(`تم تسجيل إجازة/غياب للعامل (${emp.name}) بتاريخ ${date}`, 'success');
}

let p3_wlEmpId = null;
let p3_wlPeriod = 'all';

function p3_openSelectedWorkerLedger() {
    if (!window.p3_selectedEmployeeId) return;
    p3_openWorkerLedgerModal(window.p3_selectedEmployeeId);
}

function p3_openWorkerLedgerModal(empId) {
    p3_wlEmpId = empId;
    p3_setWorkerLedgerPeriod('all');
    document.getElementById('p3_workerLedgerModal')?.classList.remove('hidden');
}

function p3_closeWorkerLedgerModal() {
    document.getElementById('p3_workerLedgerModal')?.classList.add('hidden');
}

function p3_setWorkerLedgerPeriod(mode) {
    p3_wlPeriod = mode;
    const bToday = document.getElementById('p3_wlBtnToday');
    const bCustom = document.getElementById('p3_wlBtnCustom');
    const bAll = document.getElementById('p3_wlBtnAll');
    const box = document.getElementById('p3_wlCustomRange');
    const todayStr = p3_getWesternDateString(new Date());
    [
        [bToday, mode === 'today'],
        [bCustom, mode === 'custom'],
        [bAll, mode === 'all']
    ].forEach(([btn, active]) => {
        if (!btn) return;
        btn.className = active
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold p3_btn-glass-emerald'
            : 'px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-800';
    });
    if (box) box.classList.toggle('hidden', mode !== 'custom');
    if (mode === 'custom') {
        const sInp = document.getElementById('p3_wlStartDate');
        const eInp = document.getElementById('p3_wlEndDate');
        if (sInp && !sInp.value) sInp.value = todayStr;
        if (eInp && !eInp.value) eInp.value = todayStr;
    }
    p3_renderWorkerLedger();
}

function p3_renderWorkerLedger() {
    const emp = (p3_appData.parties || []).find(p => p.id === p3_wlEmpId && p.type === 'employee');
    if (!emp) return;
    const todayStr = p3_getWesternDateString(new Date());
    let s = '1970-01-01', e = '2099-12-31';
    if (p3_wlPeriod === 'today') { s = todayStr; e = todayStr; }
    else if (p3_wlPeriod === 'custom') {
        s = document.getElementById('p3_wlStartDate')?.value || todayStr;
        e = document.getElementById('p3_wlEndDate')?.value || todayStr;
        if (s > e) { const t = s; s = e; e = t; }
    }

    const stats = p3_computeWorkerBalanceStats(emp, e < todayStr ? e : todayStr);
    document.getElementById('p3_wlWorkerName').textContent = emp.name;
    document.getElementById('p3_wlWorkerMeta').textContent =
        `${emp.jobTitle || 'عامل'} • ${stats.wageType === 'daily' ? `أجر يومي (${p3_formatMoney(stats.rate)}/يوم • ${stats.workedDays} يوم عمل • ${stats.leaveCount} إجازة)` : `راتب شهري (${p3_formatMoney(stats.rate)})`}`;
    document.getElementById('p3_wlAccrued').textContent = p3_formatMoney(stats.accrued);
    document.getElementById('p3_wlPaid').textContent = p3_formatMoney(stats.totalPaid);
    document.getElementById('p3_wlNet').textContent = p3_formatMoney(stats.net);

    const entries = [];
    for (const entry of p3_getWorkerPayroll(emp.id)) {
        const date = p3_getPayrollDate(entry.date, entry.timestamp);
        if (date < s || date > e) continue;
        entries.push({
            date,
            title: entry.typeLabel || 'دفعة',
            note: entry.note || '',
            badgeClass: entry.type === 'deduction' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800',
            amountText: `-${p3_formatMoney(entry.amount)}`
        });
    }
    for (const [date, leave] of p3_getWorkerLeavesByDate(emp.id)) {
        if (date < s || date > e) continue;
        entries.push({
            date,
            title: 'إجازة / غياب',
            note: leave.reason || '',
            badgeClass: 'bg-slate-200 text-slate-800',
            amountText: 'يوم إجازة'
        });
    }
    entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const listEl = document.getElementById('p3_workerLedgerList');
    if (!listEl) return;
    if (entries.length === 0) {
        listEl.innerHTML = '<div class="text-center py-6 text-slate-500 font-bold">لا توجد حركات مسجلة في هذه الفترة</div>';
        return;
    }
    listEl.innerHTML = entries.map(en => `
        <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <div class="min-w-0">
                <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-md text-xs font-bold ${en.badgeClass}">${window.escapeHtml(en.title)}</span>
                    <span class="text-xs font-mono text-slate-500">${window.escapeHtml(p3_toEnglishDigits(en.date))}</span>
                </div>
                ${en.note ? `<div class="text-xs text-slate-700 font-semibold mt-1 truncate">${window.escapeHtml(en.note)}</div>` : ''}
            </div>
            <div class="font-mono font-extrabold text-sm text-slate-900 shrink-0">${en.amountText}</div>
        </div>
    `).join('');
}

window.p3_openNewEmployeeModal = p3_openNewEmployeeModal;
window.p3_closeEmployeeModal = p3_closeEmployeeModal;
window.p3_openSalaryModal = p3_openSalaryModal;
window.p3_closeSalaryModal = p3_closeSalaryModal;
window.p3_openWorkerConsumptionModal = p3_openWorkerConsumptionModal;
window.p3_closeWorkerConsumptionModal = p3_closeWorkerConsumptionModal;
window.p3_saveWorkerConsumption = p3_saveWorkerConsumption;
window.p3_openWorkerLeaveModal = p3_openWorkerLeaveModal;
window.p3_closeWorkerLeaveModal = p3_closeWorkerLeaveModal;
window.p3_saveWorkerLeave = p3_saveWorkerLeave;
window.p3_openSelectedWorkerLedger = p3_openSelectedWorkerLedger;
window.p3_openWorkerLedgerModal = p3_openWorkerLedgerModal;
window.p3_closeWorkerLedgerModal = p3_closeWorkerLedgerModal;
window.p3_setWorkerLedgerPeriod = p3_setWorkerLedgerPeriod;
window.p3_renderWorkerLedger = p3_renderWorkerLedger;

function p3_renderEmployeesList() {
    const employees = (p3_appData.parties || []).filter(p => p.type === 'employee');
    const countEl = document.getElementById('p3_statEmployeesCount');
    const baseSumEl = document.getElementById('p3_statBaseSalariesSum');
    const badgeEl = document.getElementById('p3_empListCountBadge');
    const container = document.getElementById('p3_employeesCardsContainer');

    const totalBase = employees.reduce((s, e) => s + (parseFloat(e.baseSalary) || 0), 0);
    if (countEl) countEl.textContent = p3_formatCount(employees.length);
    if (baseSumEl) baseSumEl.textContent = `${p3_formatMoney(totalBase)}`;
    if (badgeEl) badgeEl.textContent = `${p3_formatCount(employees.length)} عامل`;

    if (!container) return;
    container.innerHTML = '';

    if (employees.length === 0) {
        container.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-slate-400">لا يوجد عمال مسجلون بعد</td></tr>`;
        p3_updateEmployeeHeaderActions();
        return;
    }

    employees.forEach(emp => {
        const row = document.createElement('tr');
        const isSel = emp.id === window.p3_selectedEmployeeId;
        row.className = `p3_hybrid_row cursor-pointer transition-colors ${isSel ? 'bg-sky-50' : ''}`;
        row.dataset.recordId = emp.id;
        row.tabIndex = 0;
        row.setAttribute('aria-selected', String(isSel));
        row.onclick = () => {
            p3_selectEmployeeRow(emp.id);
            p3_openWorkerLedgerModal(emp.id);
        };
        row.onkeydown = event => { if (event.key === 'Enter') row.click(); };

        const stats = p3_computeWorkerBalanceStats(emp);
        const bal = stats.net;
        const balBadge = bal < 0
            ? `<span class="text-amber-700 font-bold">سلف: ${p3_formatMoney(Math.abs(bal))}</span>`
            : (bal > 0 ? `<span class="text-emerald-700 font-bold">+${p3_formatMoney(bal)}</span>` : `<span class="text-slate-500">خالص</span>`);

        row.innerHTML = `
            <td>
                <span class="p3_cell_label">العامل:</span>
                <div class="flex items-center justify-between gap-2 w-full">
                    <span class="font-bold text-slate-900">${window.escapeHtml(emp.name)}</span>
                    <span class="text-xs font-bold bg-blue-50 text-[#007AFF] px-2 py-0.5 rounded-lg shrink-0">${window.escapeHtml(emp.jobTitle || 'عامل')} (${stats.wageType === 'daily' ? 'يومي' : 'شهري'})</span>
                </div>
            </td>
            <td>
                <span class="p3_cell_label">الهاتف:</span>
                <span class="text-slate-700" dir="ltr">${window.escapeHtml(p3_toEnglishDigits(emp.phone || '--'))}</span>
            </td>
            <td>
                <span class="p3_cell_label">الأساسي:</span>
                <span class="text-slate-900 font-bold">${p3_formatMoney(emp.baseSalary || 0)}</span>
            </td>
            <td>
                <span class="p3_cell_label">الرصيد:</span>
                ${balBadge}
            </td>
        `;
        container.appendChild(row);
    });
    p3_updateEmployeeHeaderActions();
}

function p3_selectEmployeeForPayroll(empId) {
    const select = document.getElementById('p3_salaryEmployeeSelect');
    if (select) {
        select.value = empId;
        p3_syncPickerDisplay('p3_salaryEmployeeSelect');
        p3_handleSalaryEmployeeChange();
        const emp = (p3_appData.parties || []).find(p => p.id === empId);
        if (emp && emp.baseSalary > 0) {
            document.getElementById('p3_salaryAmountInput').value = emp.baseSalary;
        }
    }
}

function p3_loadEmployeeIntoForm(empId) {
    const emp = (p3_appData.parties || []).find(p => p.id === empId && p.type === 'employee');
    if (!emp) return;
    document.getElementById('p3_editEmployeeId').value = emp.id;
    document.getElementById('p3_empNameInput').value = emp.name || '';
    document.getElementById('p3_empJobTitleInput').value = emp.jobTitle || '';
    document.getElementById('p3_empPhoneInput').value = emp.phone || '';
    document.getElementById('p3_empBaseSalaryInput').value = emp.baseSalary || 0;
    document.getElementById('p3_empNotesInput').value = emp.notes || '';
    const wt = document.getElementById('p3_empWageTypeSelect');
    if (wt) wt.value = emp.wageType || emp.salaryCycle || 'monthly';
    const sd = document.getElementById('p3_empStartDateInput');
    if (sd) sd.value = p3_getWorkerStartDate(emp) || p3_getWesternDateString(new Date());
    document.getElementById('p3_btnDeleteEmployeeInModal')?.classList.remove('hidden');
}

function p3_resetEmployeeForm() {
    document.getElementById('p3_editEmployeeId').value = '';
    document.getElementById('p3_empNameInput').value = '';
    document.getElementById('p3_empJobTitleInput').value = '';
    document.getElementById('p3_empPhoneInput').value = '';
    document.getElementById('p3_empBaseSalaryInput').value = '';
    document.getElementById('p3_empNotesInput').value = '';
    const wt = document.getElementById('p3_empWageTypeSelect');
    if (wt) wt.value = 'monthly';
    const sd = document.getElementById('p3_empStartDateInput');
    if (sd) sd.value = p3_getWesternDateString(new Date());
    document.getElementById('p3_btnDeleteEmployeeInModal')?.classList.add('hidden');
}

async function p3_saveEmployeeRecord() {
    if (document.getElementById('p3_editEmployeeId')?.value) { if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return; }
    const editId = document.getElementById('p3_editEmployeeId')?.value;
    const name = document.getElementById('p3_empNameInput')?.value.trim();
    const jobTitle = document.getElementById('p3_empJobTitleInput')?.value.trim() || 'عامل';
    const phone = document.getElementById('p3_empPhoneInput')?.value.trim() || '';
    const baseSalary = p3_parseSafeFloat(document.getElementById('p3_empBaseSalaryInput')?.value) || 0;
    const notes = document.getElementById('p3_empNotesInput')?.value.trim() || '';
    const wageType = document.getElementById('p3_empWageTypeSelect')?.value || 'monthly';
    const startDate = document.getElementById('p3_empStartDateInput')?.value || p3_getWesternDateString(new Date());

    if (!name) {
        p3_showToast("يرجى إدخال اسم العامل أو الموظف", "error");
        return;
    }
    if (window.isDuplicateName && window.isDuplicateName((p3_appData.parties || []).filter(p => p.type === 'employee'), name, editId || null)) {
        window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
        return;
    }

    if (editId) {
        const emp = (p3_appData.parties || []).find(p => p.id === editId);
        if (emp) {
            emp.name = name;
            emp.jobTitle = jobTitle;
            emp.phone = phone;
            emp.baseSalary = baseSalary;
            emp.notes = notes;
            emp.wageType = wageType;
            emp.salaryCycle = wageType;
            emp.startDate = startDate;
            p3_showToast("تم تحديث بيانات العامل بنجاح", "success");
        }
    } else {
        const now = new Date();
        const newEmp = {
            id: 'party_' + Date.now(),
            name,
            type: 'employee',
            phone,
            notes,
            openingBalance: 0,
            jobTitle,
            baseSalary,
            wageType,
            salaryCycle: wageType,
            startDate,
            createdAt: now.getTime(),
            createdDate: p3_getWesternDateString(now),
            payments: []
        };
        if (!p3_appData.parties) p3_appData.parties = [];
        p3_appData.parties.push(newEmp);
        p3_showToast("تمت إضافة العامل الجديد بنجاح", "success");
    }

    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_resetEmployeeForm();
    p3_closeEmployeeModal();
    p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
}

async function p3_deleteEmployee(empId) {
    const emp = (p3_appData.parties || []).find(p => p.id === empId);
    if (!emp) return;
    const hasBalance = p3_computeWorkerBalanceStats(emp).net !== 0;
    const hasSalaries = p3_getWorkerPayroll(emp.id).length > 0;
    if (hasBalance || hasSalaries) {
        window.appAlert('لا يمكن الحذف لوجود ديون أو قيود مالية أو حركات مرتبطة بهذا السجل', 'error');
        return;
    }
    if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
    p3_appData.parties = (p3_appData.parties || []).filter(p => p.id !== empId);
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
    p3_showToast(`تم حذف العامل (${emp.name}) من القائمة`, "success");
}

async function p3_deleteEmployeeFromModal() {
    const empId = document.getElementById('p3_editEmployeeId')?.value;
    if (!empId) return;
    await p3_deleteEmployee(empId);
    const stillExists = (p3_appData.parties || []).some(p => p.id === empId);
    if (!stillExists) {
        p3_resetEmployeeForm();
        p3_closeEmployeeModal();
    }
}

function p3_populateSalariesEmployeeSelect() {
    const select = document.getElementById('p3_salaryEmployeeSelect');
    if (!select) return;
    const curVal = select.value;
    select.innerHTML = '<option value="">-- اختر موظفاً من القائمة --</option>';

    (p3_appData.parties || []).filter(p => p.type === 'employee').forEach(emp => {
        const opt = document.createElement('option');
        opt.value = emp.id;
        opt.textContent = p3_toEnglishDigits(`${emp.name} (${emp.jobTitle || 'موظف'} - راتب: ${p3_formatMoney(emp.baseSalary || 0)})`);
        select.appendChild(opt);
    });
    if (curVal) select.value = curVal;
    p3_syncPickerDisplay('p3_salaryEmployeeSelect');
    p3_handleSalaryEmployeeChange();
}

function p3_populateSalariesWallets() {
    const select = document.getElementById('p3_salaryWalletSelect');
    if (!select) return;
    const curVal = select.value;
    select.innerHTML = '';
    (p3_appData.paymentMethods || []).filter(pm => !p3_isDebtPaymentMethod(pm)).forEach(pm => {
        const opt = document.createElement('option');
        opt.value = pm.id;
        opt.textContent = pm.name;
        select.appendChild(opt);
    });
    if (curVal) select.value = curVal;
    p3_syncPickerDisplay('p3_salaryWalletSelect');
}

function p3_handleSalaryEmployeeChange() {
    const select = document.getElementById('p3_salaryEmployeeSelect');
    const empId = select ? select.value : '';
    const emp = (p3_appData.parties || []).find(p => p.id === empId && p.type === 'employee');

    const baseDisplay = document.getElementById('p3_salaryEmpBaseDisplay');
    const titleDisplay = document.getElementById('p3_salaryEmpTitleDisplay');
    const balDisplay = document.getElementById('p3_salaryEmpBalDisplay');

    if (emp) {
        if (baseDisplay) baseDisplay.textContent = `${p3_formatMoney(emp.baseSalary || 0)}`;
        if (titleDisplay) titleDisplay.textContent = emp.jobTitle || 'موظف';
        if (balDisplay) {
            const bal = p3_computeWorkerBalanceStats(emp).net;
            balDisplay.innerHTML = bal > 0
                ? `مستحقات له: <strong class="text-emerald-700">${p3_formatMoney(bal)}</strong>`
                : (bal < 0 ? `سلف عليه: <strong class="text-amber-700">${p3_formatMoney(Math.abs(bal))}</strong>` : 'حسابه خالص');
        }
    } else {
        if (baseDisplay) baseDisplay.textContent = '0';
        if (titleDisplay) titleDisplay.textContent = '--';
        if (balDisplay) balDisplay.textContent = 'الرصيد: 0';
    }
}

function p3_canFundSalary(type, wallet, amount, previous) {
    const normalizedWallet = window.normalizePaymentMethodId(wallet);
    if (type === 'deduction' || p3_isCashWallet(normalizedWallet)) return true;

    const oldOutflow = previous && previous.type !== 'deduction' &&
        window.normalizePaymentMethodId(previous.wallet) === normalizedWallet
        ? p3_parseSafeFloat(previous.amount, 0) : 0;
    const available = p3_getWalletCurrentBalance(normalizedWallet) + oldOutflow;
    if (amount <= available + 0.0001) return true;

    p3_showToast(`عفواً، لا يتوفر رصيد كافٍ في محفظة (${p3_getPaymentMethodLabel(normalizedWallet)}). المتاح: ${p3_formatMoney(available)} شيكل`, 'error');
    return false;
}

function p3_saveNewSalaryRecord() {
    const empId = document.getElementById('p3_salaryEmployeeSelect')?.value;
    const type = document.getElementById('p3_salaryTypeSelect')?.value || 'salary';
    const wallet = document.getElementById('p3_salaryWalletSelect')?.value || 'cash';
    const amount = p3_parseSafeFloat(document.getElementById('p3_salaryAmountInput')?.value) || 0;
    const note = document.getElementById('p3_salaryNoteInput')?.value.trim() || '';
    const now = new Date();
    const chosenDate = document.getElementById('p3_salaryDateInput')?.value || p3_getWesternDateString(now);

    if (!empId) { p3_showToast("يرجى اختيار الموظف أو العامل من القائمة", "error"); return; }
    const emp = (p3_appData.parties || []).find(p => p.id === empId);
    if (!emp) return;
    if (amount <= 0) { p3_showToast("يرجى إدخال مبلغ صحيح أكبر من صفر", "error"); return; }

    if (!p3_canFundSalary(type, wallet, amount)) return;

    const typeLabels = {
        salary: 'صرف راتب دوري',
        advance: 'سلفة على الراتب',
        bonus: 'مكافأة تشجيعية',
        deduction: 'خصم / جزاء مالي'
    };

    const recObj = {
        id: 'SAL_' + Date.now(),
        employeeId: emp.id,
        employeeName: emp.name,
        jobTitle: emp.jobTitle || 'موظف',
        type,
        typeLabel: typeLabels[type] || 'دفعة راتب',
        amount,
        wallet,
        date: chosenDate,
        time: p3_getWesternTimeString(now),
        note: note || typeLabels[type],
        timestamp: now.getTime()
    };

    p3_preserveWorkerOpeningBalance(emp);
    if (!p3_appData.salaries) p3_appData.salaries = [];
    p3_appData.salaries.unshift(recObj);

    p3_appData.hasUnsavedChanges = true;
    p3_saveData();

    document.getElementById('p3_salaryAmountInput').value = '';
    document.getElementById('p3_salaryNoteInput').value = '';

    p3_showToast(`تم تسجيل ${typeLabels[type]} للموظف (${emp.name}) بقيمة ${p3_formatMoney(amount)} شيكل`, "success");
    p3_closeSalaryModal();
    p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
}

function p3_setHistSalariesFilter(mode) {
    p3_histSalariesFilterMode = mode;
    const bToday = document.getElementById('p3_btnHistSalariesToday');
    const bAll = document.getElementById('p3_btnHistSalariesAll');
    const bCustom = document.getElementById('p3_btnHistSalariesCustom');
    const row = document.getElementById('p3_histSalariesCustomDateRow');
    const todayStr = p3_getWesternDateString(new Date());

    if (bAll) bAll.className = (mode === 'all') ? 'px-4 rounded-xl p3_btn-glass-emerald text-white shadow-xs' : 'px-4 rounded-xl bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 shadow-2xs';
    if (mode === 'all') {
        if (bToday) bToday.className = 'px-4 rounded-xl bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 shadow-2xs';
        if (bCustom) bCustom.className = 'px-4 rounded-xl bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 shadow-2xs';
        if (row) row.classList.add('hidden');
    } else if (mode === 'today') {
        if (bToday) bToday.className = 'px-3 py-1 rounded-xl text-xs btn-glass-emerald text-white shadow-xs';
        if (bCustom) bCustom.className = 'px-3 py-1 rounded-xl text-xs bg-white text-emerald-800 border border-emerald-400 hover:bg-emerald-50 shadow-2xs';
        if (row) row.classList.add('hidden');
        document.getElementById('p3_histSalariesStartDate').value = todayStr;
        document.getElementById('p3_histSalariesEndDate').value = todayStr;
    } else {
        if (bCustom) bCustom.className = 'px-3 py-1 rounded-xl text-xs btn-glass-emerald text-white shadow-xs';
        if (bToday) bToday.className = 'px-3 py-1 rounded-xl text-xs bg-white text-emerald-800 border border-emerald-400 hover:bg-emerald-50 shadow-2xs';
        if (row) row.classList.remove('hidden');
    }
    p3_renderHistorySalariesModalList();
}

function p3_getHistSalariesDateRange() {
    const todayStr = p3_getWesternDateString(new Date());
    if (p3_histSalariesFilterMode === 'all') return { start: '1970-01-01', end: '2099-12-31' };
    if (p3_histSalariesFilterMode === 'today') return { start: todayStr, end: todayStr };
    let s = document.getElementById('p3_histSalariesStartDate')?.value || todayStr;
    let e = document.getElementById('p3_histSalariesEndDate')?.value || todayStr;
    if (s > e) { const tmp = s; s = e; e = tmp; }
    return { start: s, end: e };
}

let p3_selectedSalaryId = null;

function p3_selectSalaryRow(salId) {
    p3_selectedSalaryId = salId || null;
    document.querySelectorAll('#p3_historyModalSalariesContainer tr[data-record-id]').forEach(row => {
        const match = !!p3_selectedSalaryId && row.dataset.recordId === String(p3_selectedSalaryId);
        row.classList.toggle('bg-sky-50', match);
        row.setAttribute('aria-selected', String(match));
    });
    const btn = document.getElementById('p3_salActMenuBtn');
    if (btn) btn.disabled = !p3_selectedSalaryId;
    if (p3_selectedSalaryId) p3_openSalaryDetailsModal(p3_selectedSalaryId);
}

function p3_openSalaryDetailsModal(salId) {
    const sl = (p3_appData.salaries || []).find(s => String(s.id) === String(salId));
    const modal = document.getElementById('p3_salaryDetailsModal');
    const body = document.getElementById('p3_salDetailsBody');
    const titleEl = document.getElementById('p3_salDetailsModalTitle');
    if (!sl || !modal || !body) return;

    p3_selectedSalaryId = sl.id;
    if (titleEl) titleEl.textContent = sl.employeeName || 'تفاصيل الدفعة';
    const dtText = `${p3_formatDisplayDate(sl.date)}${sl.time ? ' • ' + sl.time : ''}`;

    body.innerHTML = `
        <div class="grid grid-cols-2 gap-2.5 text-sm">
            <div class="p3_sal_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">الموظف</div>
                <div class="text-slate-900 font-semibold">${window.escapeHtml(sl.employeeName || '')}</div>
            </div>
            <div class="p3_sal_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">نوع الدفعة</div>
                <div class="text-slate-800">${window.escapeHtml(sl.typeLabel || 'راتب')}</div>
            </div>
            <div class="p3_sal_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">المحفظة</div>
                <div class="text-slate-800">${window.escapeHtml(p3_getPaymentMethodLabel(sl.wallet || 'cash'))}</div>
            </div>
            <div class="p3_sal_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">التاريخ</div>
                <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(dtText)}</div>
            </div>
            <div class="p3_sal_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">المبلغ</div>
                <div class="font-mono text-rose-600" lang="en">-${p3_formatMoney(sl.amount)}</div>
            </div>
            <div class="p3_sal_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">البيان / ملاحظات</div>
                <div class="text-slate-700">${window.escapeHtml((sl.note || '').trim() || 'لا توجد ملاحظات')}</div>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
}

function p3_closeSalaryDetailsModal() {
    document.getElementById('p3_salaryDetailsModal')?.classList.add('hidden');
}

function p3_editSalaryFromDetailsModal() {
    const id = p3_selectedSalaryId;
    p3_closeSalaryDetailsModal();
    if (id) p3_openEditSalaryModal(id);
}

function p3_deleteSalaryFromDetailsModal() {
    const id = p3_selectedSalaryId;
    p3_closeSalaryDetailsModal();
    if (id) p3_promptDeleteSalary(id);
}

window.p3_openSelectedSalaryMenu = function() {
    if (p3_selectedSalaryId && typeof p3_openSalaryActionMenu === 'function') {
        p3_openSalaryActionMenu(p3_selectedSalaryId);
    }
};

function p3_renderHistorySalariesModalList() {
    const container = document.getElementById('p3_historyModalSalariesContainer');
    const totalBadge = document.getElementById('p3_historySalariesModalTotalBadge');
    const topBadge = document.getElementById('p3_historySalariesBadgeTotal');
    const topStat = document.getElementById('p3_statPaidSalariesPeriod');
    if (!container) return;

    const range = p3_getHistSalariesDateRange();
    const list = (p3_appData.salaries || []).filter(s => s.date >= range.start && s.date <= range.end);
    const total = list.filter(s => s.type !== 'deduction').reduce((sum, s) => sum + (s.amount || 0), 0);

    if (totalBadge) totalBadge.textContent = `${p3_formatMoney(total)}`;
    if (topBadge) topBadge.textContent = `${p3_formatMoney(total)}`;
    if (topStat) topStat.textContent = `${p3_formatMoney(total)}`;

    container.innerHTML = '';
    p3_selectedSalaryId = null;
    const salBtn = document.getElementById('p3_salActMenuBtn');
    if (salBtn) salBtn.disabled = true;
    if (list.length === 0) {
        container.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-500">لا توجد دفعات رواتب أو سلف مسجلة في هذه الفترة</td></tr>`;
        return;
    }

    list.forEach(sl => {
        const isAdvance = sl.type === 'advance';
        const row = document.createElement('tr');
        row.className = 'p3_hybrid_row cursor-pointer';
        row.dataset.recordId = String(sl.id);
        row.onclick = () => p3_selectSalaryRow(sl.id);
        row.innerHTML = `
            <td>
                <span class="p3_cell_label">الموظف:</span>
                <span class="text-slate-900 font-bold">${window.escapeHtml(sl.employeeName)}</span>
            </td>
            <td>
                <span class="p3_cell_label">نوع الدفعة:</span>
                <span class="text-sm px-2.5 py-0.5 rounded-lg ${isAdvance ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-[#007AFF]'} font-bold">${window.escapeHtml(sl.typeLabel)}</span>
            </td>
            <td>
                <span class="p3_cell_label">المحفظة:</span>
                <span class="text-slate-700">${window.escapeHtml(p3_getPaymentMethodLabel(sl.wallet))}</span>
            </td>
            <td>
                <span class="p3_cell_label">التاريخ:</span>
                <span class="text-slate-600">${p3_formatDisplayDate(sl.date)} ${sl.time ? '• ' + sl.time : ''}</span>
            </td>
            <td>
                <span class="p3_cell_label">المبلغ:</span>
                <span class="font-bold text-rose-600">-${p3_formatMoney(sl.amount)}</span>
            </td>
        `;
        container.appendChild(row);
    });
}

function p3_openEditSalaryModal(salId) {
    const sl = (p3_appData.salaries || []).find(s => s.id === salId);
    if (!sl) return;

    document.getElementById('p3_editSalaryId').value = sl.id;
    document.getElementById('p3_editSalaryEmpName').value = sl.employeeName;
    document.getElementById('p3_editSalaryAmount').value = sl.amount;
    document.getElementById('p3_editSalaryDate').value = sl.date;
    document.getElementById('p3_editSalaryNote').value = sl.note || '';

    const tSelect = document.getElementById('p3_editSalaryTypeSelect');
    if (tSelect) { tSelect.value = sl.type || 'salary'; p3_syncPickerDisplay('p3_editSalaryTypeSelect'); }

    const wSelect = document.getElementById('p3_editSalaryWalletSelect');
    if (wSelect) {
        wSelect.innerHTML = '';
        (p3_appData.paymentMethods || []).filter(pm => !p3_isDebtPaymentMethod(pm)).forEach(pm => {
            const opt = document.createElement('option');
            opt.value = pm.id;
            opt.textContent = pm.name;
            wSelect.appendChild(opt);
        });
        wSelect.value = sl.wallet || 'cash';
        p3_syncPickerDisplay('p3_editSalaryWalletSelect');
    }
    document.getElementById('p3_editSalaryModal').classList.remove('hidden');
}

function p3_closeEditSalaryModal() {
    document.getElementById('p3_editSalaryModal').classList.add('hidden');
}

async function p3_saveEditedSalary() {
    if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return;
    const salId = document.getElementById('p3_editSalaryId')?.value;
    const sl = (p3_appData.salaries || []).find(s => s.id === salId);
    if (!sl) return;

    const newAmount = p3_parseSafeFloat(document.getElementById('p3_editSalaryAmount')?.value) || 0;
    const newDate = document.getElementById('p3_editSalaryDate')?.value || sl.date;
    const newType = document.getElementById('p3_editSalaryTypeSelect')?.value || sl.type;
    const newWallet = document.getElementById('p3_editSalaryWalletSelect')?.value || sl.wallet;
    const newNote = document.getElementById('p3_editSalaryNote')?.value.trim() || '';

    if (newAmount <= 0) { p3_showToast("يرجى إدخال مبلغ صحيح أكبر من صفر", "error"); return; }
    if (!p3_canFundSalary(newType, newWallet, newAmount, sl)) return;

    const typeLabels = { salary: 'صرف راتب دوري', advance: 'سلفة على الراتب', bonus: 'مكافأة تشجيعية', deduction: 'خصم / جزاء مالي' };
    const emp = (p3_appData.parties || []).find(p => p.id === (sl.employeeId ?? sl.partyId));
    p3_preserveWorkerOpeningBalance(emp);

    sl.amount = newAmount;
    sl.date = newDate;
    sl.type = newType;
    sl.typeLabel = typeLabels[newType] || 'دفعة راتب';
    sl.wallet = newWallet;
    sl.note = newNote || sl.typeLabel;

    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_closeEditSalaryModal();
    p3_showToast("تم تعديل قيد الراتب بنجاح", "success");
    p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
}

function p3_promptDeleteSalary(salId) {
    const sl = (p3_appData.salaries || []).find(s => s.id === salId);
    if (!sl) return;
    p3_pendingDeleteSalaryId = salId;
    document.getElementById('p3_deleteSalaryDetailsText').innerHTML = `هل أنت متأكد من حذف دفعة <span class="font-bold text-slate-900">"${window.escapeHtml(sl.employeeName)}"</span> بقيمة <span class="text-purple-700 font-bold">${p3_formatMoney(sl.amount)} شيكل</span>؟`;
    document.getElementById('p3_deleteSalaryConfirmModal').classList.remove('hidden');
}

function p3_closeDeleteSalaryConfirmModal() {
    document.getElementById('p3_deleteSalaryConfirmModal').classList.add('hidden');
    p3_pendingDeleteSalaryId = null;
}

async function p3_executeDeleteSalary() {
    if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
    if (!p3_pendingDeleteSalaryId) return;
    const sl = (p3_appData.salaries || []).find(s => s.id === p3_pendingDeleteSalaryId);
    if (sl) {
        const emp = (p3_appData.parties || []).find(p => p.id === (sl.employeeId ?? sl.partyId));
        p3_preserveWorkerOpeningBalance(emp);
        p3_appData.salaries = (p3_appData.salaries || []).filter(s => s.id !== p3_pendingDeleteSalaryId);
        p3_appData.hasUnsavedChanges = true;
        p3_saveData();
        p3_showToast("تم حذف دفعة الراتب واستعادة الرصيد", "success");
        p3_refreshSalariesScreen(); if (typeof p3_syncPickerDisplay === 'function') p3_syncPickerDisplay('p3_salaryEmployeeSelect');
    }
    p3_closeDeleteSalaryConfirmModal();
}

function p3_printHistorySalariesModal() {
    const range = p3_getHistSalariesDateRange();
    const list = (p3_appData.salaries || []).filter(s => s.date >= range.start && s.date <= range.end);
    const printArea = document.getElementById('unifiedPrintableArea');
    if (!printArea) return;
    const total = list.filter(s => s.type !== 'deduction').reduce((sum, s) => sum + (s.amount || 0), 0);

    let rowsHtml = list.map(sl => `
        <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 8px 6px; font-size: 11px; font-weight: bold;">${window.escapeHtml(sl.employeeName)}</td>
            <td style="padding: 8px 6px; font-size: 10px;">${window.escapeHtml(sl.typeLabel)}</td>
            <td style="padding: 8px 6px; font-size: 10px;">${window.escapeHtml(p3_getPaymentMethodLabel(sl.wallet))}</td>
            <td style="padding: 8px 6px; font-size: 10px;">${window.escapeHtml(p3_formatDisplayDate(sl.date))}</td>
            <td style="padding: 8px 6px; font-size: 11px; text-align: left; font-weight: bold;">-${p3_formatMoney(sl.amount)} شيكل</td>
        </tr>
    `).join('');

    printArea.innerHTML = `
        <div style="font-family: 'Tajawal', sans-serif; direction: rtl; text-align: right; color: #1e293b;">
            <h2 style="text-align: center; color: #7e22ce;">${window.escapeHtml(p3_appData.businessName)} - كشف رواتب وسلف العمال</h2>
            <p style="text-align: center; font-size: 11px;">إجمالي المنصرف: ${p3_formatMoney(total)} شيكل</p>
            <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                <thead>
                    <tr style="background: #f1f5f9; font-size: 11px;">
                        <th style="padding: 6px; text-align: right;">الموظف</th>
                        <th style="padding: 6px; text-align: right;">النوع</th>
                        <th style="padding: 6px; text-align: right;">المحفظة</th>
                        <th style="padding: 6px; text-align: right;">التاريخ</th>
                        <th style="padding: 6px; text-align: left;">المبلغ</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
    printArea.classList.remove('hidden');
    setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
}

/* =========================================================================
   نظام الاختيار الموحد (Universal Picker)
   ========================================================================= */

let p3_currentPickerTargetSelectId = null;

function p3_openAppPickerForSelect(selectId, pickerTitle) {
    p3_currentPickerTargetSelectId = selectId;
    const select = document.getElementById(selectId);
    if (!select) return;

    document.getElementById('p3_universalPickerTitle').textContent = pickerTitle || 'يرجى الاختيار';
    document.getElementById('p3_universalPickerSearch').value = '';
    const options = Array.from(select.options);
    document.getElementById('p3_universalPickerSearchBox').classList.toggle('hidden', options.length <= 4);

    p3_renderAppPickerOptions(options, select.value);
    document.getElementById('p3_appUniversalPickerModal').classList.remove('hidden');
}

function p3_renderAppPickerOptions(options, selectedVal, filterQuery = '') {
    const listEl = document.getElementById('p3_universalPickerOptionsList');
    if (!listEl) return;
    listEl.innerHTML = '';

    const q = (filterQuery || '').trim().toLowerCase();
    const filtered = options.filter(opt => !q || opt.textContent.toLowerCase().includes(q));

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="text-center py-6 text-xs text-theme-textMuted">لا توجد خيارات مطابقة</div>`;
        return;
    }

    filtered.forEach(opt => {
        const isSelected = opt.value === selectedVal;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `w-full p-2.5 rounded-xl border text-right text-xs transition-all flex items-center justify-between ${
            isSelected ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
        }`;
        item.onclick = () => {
            const select = document.getElementById(p3_currentPickerTargetSelectId);
            if (select) {
                select.value = opt.value;
                p3_syncPickerDisplay(p3_currentPickerTargetSelectId);
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            p3_closeAppUniversalPickerModal();
        };
        item.innerHTML = `<span class="truncate">${window.escapeHtml(opt.textContent)}</span>`;
        listEl.appendChild(item);
    });
}

function p3_handleUniversalPickerSearch(val) {
    if (!p3_currentPickerTargetSelectId) return;
    const select = document.getElementById(p3_currentPickerTargetSelectId);
    if (select) p3_renderAppPickerOptions(Array.from(select.options), select.value, val);
}

function p3_closeAppUniversalPickerModal() {
    document.getElementById('p3_appUniversalPickerModal').classList.add('hidden');
    p3_currentPickerTargetSelectId = null;
}

function p3_syncPickerDisplay(selectId) {
    const select = document.getElementById(selectId);
    const displayEl = document.getElementById(`${selectId}_display`);
    if (select && displayEl && select.options[select.selectedIndex]) {
        displayEl.textContent = select.options[select.selectedIndex].textContent;
    }
}

/* =========================================================================
   تهيئة وتشغيل الربع الثالث
   ========================================================================= */

function p3_startHeaderClock() {
    function updateClock() {
        const now = new Date();
        const clockEl = null /* unifiedClock managed by p1 */;
        const dateEl = null /* unifiedDate managed by p1 */;
        if (clockEl) clockEl.textContent = p3_getWesternTimeString(now);
        if (dateEl) dateEl.textContent = p3_getWesternDateString(now);
    }
    updateClock();
    /* clock managed by p1 */
}

async function p3_initModule() {
    p3_appData = window.storeData;
    p3_enforceWesternNumeralInputs();
    p3_initializeFirebaseCloud();

    p3_startHeaderClock();
    const todayStr = p3_getWesternDateString(new Date());
    ['p3_salaryDateInput', 'p3_histSalariesStartDate', 'p3_histSalariesEndDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = todayStr;
    });

    p3_updateHeaderBackupState();
    p3_setHybridViewMode('auto');
    p3_switchTab('inventory');

    window.addEventListener('resize', () => p3_setHybridViewMode('auto'));
    window.addEventListener('online', () => {
        p3_updateStatusDot(p3_cloudUser ? 'green' : 'amber', p3_cloudUser ? 'التخزين: متزامن سحابياً' : 'التخزين: محلي + سحابي جاهز');
    });
    window.addEventListener('offline', () => {
        p3_updateStatusDot('red', 'غير متصل بالإنترنت - حفظ محلي');
    });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'F3') { e.preventDefault(); p3_switchTab('inventory'); }
        if (e.key === 'F4') { e.preventDefault(); p3_switchTab('salaries'); }
        if (e.key === 'Escape') {
            document.querySelectorAll('div[id$="Modal"]').forEach(m => m.classList.add('hidden'));
        }
    });
}

/* =========================================================================
   قسم المصاريف التشغيلية المستقل (#p3_expensesPanel)
   ========================================================================= */
function p3_populateExpenseWallets() {
    const sel = document.getElementById('p3_expWalletSelect');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';
    (p3_appData.paymentMethods || []).filter(pm => !p3_isDebtPaymentMethod(pm)).forEach(pm => {
        const opt = document.createElement('option');
        opt.value = pm.id;
        opt.textContent = pm.name;
        sel.appendChild(opt);
    });
    if (prev && Array.from(sel.options).some(o => o.value === prev)) sel.value = prev;
}

let p3_selectedExpenseId = null;

function p3_selectExpenseRow(expId) {
    p3_selectedExpenseId = expId || null;
    document.querySelectorAll('#p3_expensesTableContainer tr[data-record-id]').forEach(r => {
        const match = !!p3_selectedExpenseId && r.dataset.recordId === String(p3_selectedExpenseId);
        r.classList.toggle('bg-sky-50', match);
        r.setAttribute('aria-selected', String(match));
    });
    const delBtn = document.getElementById('p3_expActDeleteBtn');
    if (delBtn) delBtn.disabled = !p3_selectedExpenseId;
}

window.p3_selectExpenseRow = p3_selectExpenseRow;
window.p3_deleteSelectedExpense = function() {
    if (p3_selectedExpenseId) p3_deleteExpense(p3_selectedExpenseId);
};

function p3_openNewExpenseModal() {
    p3_populateExpenseWallets();
    const editInp = document.getElementById('p3_editExpenseId');
    if (editInp) editInp.value = '';
    const titleInp = document.getElementById('p3_expTitleInput');
    if (titleInp) titleInp.value = '';
    const amtInp = document.getElementById('p3_expAmountInput');
    if (amtInp) amtInp.value = '';
    const notesInp = document.getElementById('p3_expNotesInput');
    if (notesInp) notesInp.value = '';
    const dateInp = document.getElementById('p3_expDateInput');
    if (dateInp) dateInp.value = p3_getWesternDateString(new Date());
    const walletSel = document.getElementById('p3_expWalletSelect');
    if (walletSel) {
        walletSel.value = 'cash';
        walletSel.dispatchEvent(new Event('change'));
    }
    if (typeof window.appInitCustomWalletSelects === 'function') window.appInitCustomWalletSelects();
    const modalTitle = document.getElementById('p3_expModalTitle');
    if (modalTitle) modalTitle.textContent = 'تسجيل مصروف';
    document.getElementById('p3_btnDeleteExpenseInModal')?.classList.add('hidden');
    document.getElementById('p3_expenseModal')?.classList.remove('hidden');
}

function p3_openEditExpenseModal(expId) {
    const ex = (p3_appData.expenses || []).find(e => e.id === expId);
    if (!ex) return;
    p3_populateExpenseWallets();
    const editInp = document.getElementById('p3_editExpenseId');
    if (editInp) editInp.value = ex.id;
    const titleInp = document.getElementById('p3_expTitleInput');
    if (titleInp) titleInp.value = ex.title || '';
    const amtInp = document.getElementById('p3_expAmountInput');
    if (amtInp) amtInp.value = ex.amount || '';
    const notesInp = document.getElementById('p3_expNotesInput');
    if (notesInp) notesInp.value = ex.notes || '';
    const dateInp = document.getElementById('p3_expDateInput');
    if (dateInp) dateInp.value = ex.date || p3_getWesternDateString(new Date());
    const walletSel = document.getElementById('p3_expWalletSelect');
    if (walletSel) {
        walletSel.value = ex.wallet || 'cash';
        walletSel.dispatchEvent(new Event('change'));
    }
    if (typeof window.appInitCustomWalletSelects === 'function') window.appInitCustomWalletSelects();
    const modalTitle = document.getElementById('p3_expModalTitle');
    if (modalTitle) modalTitle.textContent = 'تعديل مصروف';
    document.getElementById('p3_btnDeleteExpenseInModal')?.classList.remove('hidden');
    document.getElementById('p3_expenseModal')?.classList.remove('hidden');
}

function p3_closeExpenseModal() {
    document.getElementById('p3_expenseModal')?.classList.add('hidden');
}

async function p3_deleteExpenseFromModal() {
    const expId = document.getElementById('p3_editExpenseId')?.value;
    if (!expId) return;
    await p3_deleteExpense(expId);
    const stillExists = (p3_appData.expenses || []).some(e => e.id === expId);
    if (!stillExists) p3_closeExpenseModal();
}

let p3_expDateMode = 'all';

function p3_setExpDateMode(mode) {
    p3_expDateMode = mode;
    const bAll = document.getElementById('p3_expBtnAll');
    const bToday = document.getElementById('p3_expBtnToday');
    const bCustom = document.getElementById('p3_expBtnCustom');
    const box = document.getElementById('p3_expCustomRangeContainer');
    const todayStr = p3_getWesternDateString(new Date());
    const fromInp = document.getElementById('p3_expDateFrom');
    const toInp = document.getElementById('p3_expDateTo');

    if (bAll) bAll.className = (mode === 'all' ? 'p4_btn_primary px-3' : 'p4_btn_secondary px-3');
    if (bToday) bToday.className = (mode === 'today' ? 'p4_btn_primary px-3' : 'p4_btn_secondary px-3');
    if (bCustom) bCustom.className = (mode === 'custom' ? 'p4_btn_primary px-3' : 'p4_btn_secondary px-3');

    if (mode === 'custom') {
        if (box) box.classList.remove('hidden');
        if (fromInp && !fromInp.value) fromInp.value = todayStr;
        if (toInp && !toInp.value) toInp.value = todayStr;
    } else {
        if (box) box.classList.add('hidden');
        if (fromInp) fromInp.value = mode === 'today' ? todayStr : '';
        if (toInp) toInp.value = mode === 'today' ? todayStr : '';
    }
    p3_renderExpensesList();
}

function p3_renderExpensesList() {
    const cont = document.getElementById('p3_expensesTableContainer');
    if (!cont) return;
    p3_selectedExpenseId = null;
    const delBtn = document.getElementById('p3_expActDeleteBtn');
    if (delBtn) delBtn.disabled = true;
    const q = (document.getElementById('p3_expSearchInput')?.value || '').trim().toLowerCase();
    const todayStr = p3_getWesternDateString(new Date());
    const dFrom = p3_expDateMode === 'today' ? todayStr : (p3_expDateMode === 'all' ? '' : (document.getElementById('p3_expDateFrom')?.value || ''));
    const dTo = p3_expDateMode === 'today' ? todayStr : (p3_expDateMode === 'all' ? '' : (document.getElementById('p3_expDateTo')?.value || ''));

    const all = Array.isArray(p3_appData.expenses) ? p3_appData.expenses : [];
    const filtered = all.filter(ex => {
        const dt = ex.date || '';
        const matchQ = !q || (ex.title || '').toLowerCase().includes(q) || (ex.notes || '').toLowerCase().includes(q);
        const matchFrom = !dFrom || !dt || dt >= dFrom;
        const matchTo = !dTo || !dt || dt <= dTo;
        return matchQ && matchFrom && matchTo;
    });

    const monthPrefix = todayStr.slice(0, 7);
    const totalFiltered = filtered.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    const totalToday = all.filter(e => e.date === todayStr).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    const totalMonth = all.filter(e => (e.date || '').startsWith(monthPrefix)).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
    const tfEl = document.getElementById('p3_expTotalFiltered');
    const ttEl = document.getElementById('p3_expTotalToday');
    const cfEl = document.getElementById('p3_expCountFiltered');
    const tmEl = document.getElementById('p3_expTotalMonth');
    if (tfEl) tfEl.textContent = `${p3_formatMoney(totalFiltered)}`;
    if (ttEl) ttEl.textContent = `${p3_formatMoney(totalToday)}`;
    if (cfEl) cfEl.textContent = p3_toEnglishDigits(filtered.length);
    if (tmEl) tmEl.textContent = `${p3_formatMoney(totalMonth)}`;

    if (filtered.length === 0) {
        cont.innerHTML = '<div class="text-center py-8 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 font-bold">لا توجد مصاريف مسجلة مطابقة للبحث</div>';
        return;
    }
    cont.innerHTML = `
        <table class="app-data-table p3_expenses_table w-full text-sm text-right">
            <thead class="bg-slate-100 text-slate-700 font-bold">
                <tr>
                    <th class="p-2.5 min-w-[180px]">البيان</th>
                    <th class="p-2.5">المحفظة</th>
                    <th class="p-2.5">التاريخ</th>
                    <th class="p-2.5">المبلغ</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(ex => `
                    <tr data-record-id="${ex.id}" onclick="p3_openEditExpenseModal('${ex.id}')" class="border-b border-slate-100 hover:bg-slate-50 cursor-pointer">
                        <td class="p-2.5">
                            <div class="font-bold text-[#0F172A]">${window.escapeHtml(ex.title || 'مصروف')}</div>
                            ${ex.notes ? `<div class="text-xs text-slate-500">${window.escapeHtml(ex.notes)}</div>` : ''}
                        </td>
                        <td class="p-2.5 text-slate-700">${window.escapeHtml(p3_getPaymentMethodLabel(ex.wallet || 'cash'))}</td>
                        <td class="p-2.5 font-mono text-xs" dir="ltr">${window.escapeHtml(p3_formatDisplayDate(ex.date))}</td>
                        <td class="p-2.5 font-mono font-extrabold text-rose-600" lang="en">-${p3_formatMoney(ex.amount)}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

async function p3_saveExpense() {
    const editId = (document.getElementById('p3_editExpenseId')?.value || '').trim();
    const title = (document.getElementById('p3_expTitleInput')?.value || '').trim();
    const amount = parseFloat(document.getElementById('p3_expAmountInput')?.value) || 0;
    const wallet = document.getElementById('p3_expWalletSelect')?.value || 'cash';
    const date = document.getElementById('p3_expDateInput')?.value || p3_getWesternDateString(new Date());
    const notes = (document.getElementById('p3_expNotesInput')?.value || '').trim();
    if (!title) return p3_showToast('يرجى إدخال بيان المصروف', 'error');
    if (amount <= 0) return p3_showToast('يرجى إدخال مبلغ صحيح', 'error');

    const existing = editId ? (p3_appData.expenses || []).find(e => e.id === editId) : null;
    if (wallet !== 'cash' && typeof window.getWalletCurrentBalance === 'function') {
        const refundPrev = (existing && (existing.wallet || 'cash') === wallet) ? (parseFloat(existing.amount) || 0) : 0;
        const avail = window.getWalletCurrentBalance(wallet, p3_appData) + refundPrev;
        if (amount > avail + 0.0001) {
            return p3_showToast(`رصيد المحفظة غير كافٍ (المتاح: ${p3_formatMoney(avail)})`, 'error');
        }
    }

    if (existing) {
        if (!(await window.appConfirm('هل توافق على حفظ التعديلات على هذا المصروف؟'))) return;
        existing.title = title;
        existing.amount = Math.round(amount * 100) / 100;
        existing.wallet = wallet;
        existing.date = date;
        existing.notes = notes;
    } else {
        if (!Array.isArray(p3_appData.expenses)) p3_appData.expenses = [];
        p3_appData.expenses.unshift({
            id: 'EXP_' + Date.now(),
            title,
            amount: Math.round(amount * 100) / 100,
            wallet,
            date,
            notes,
            timestamp: Date.now()
        });
    }
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
    if (typeof p4_updateReportData === 'function') p4_updateReportData();
    if (document.getElementById('p3_editExpenseId')) document.getElementById('p3_editExpenseId').value = '';
    document.getElementById('p3_expTitleInput').value = '';
    document.getElementById('p3_expAmountInput').value = '';
    document.getElementById('p3_expNotesInput').value = '';
    p3_closeExpenseModal();
    p3_renderExpensesList();
    p3_showToast(existing ? 'تم تحديث المصروف بنجاح' : 'تم حفظ المصروف وخصمه من المحفظة بنجاح');
}

async function p3_deleteExpense(expId) {
    if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
    p3_appData.expenses = (p3_appData.expenses || []).filter(e => e.id !== expId);
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
    if (typeof p4_updateReportData === 'function') p4_updateReportData();
    p3_renderExpensesList();
    p3_showToast('تم حذف المصروف واستعادة الرصيد');
}

function p3_initExpenses() {
    if (typeof window.syncModuleFromLocalStore === 'function') {
        p3_appData = window.syncModuleFromLocalStore(p3_appData);
    }
    const dInp = document.getElementById('p3_expDateInput');
    if (dInp && !dInp.value) dInp.value = p3_getWesternDateString(new Date());
    p3_populateExpenseWallets();
    p3_renderExpensesList();
}

window.p3_initExpenses = p3_initExpenses;
window.p3_setExpDateMode = p3_setExpDateMode;
window.p3_renderExpensesList = p3_renderExpensesList;
window.p3_saveExpense = p3_saveExpense;
window.p3_deleteExpense = p3_deleteExpense;
window.p3_openNewExpenseModal = p3_openNewExpenseModal;
window.p3_openEditExpenseModal = p3_openEditExpenseModal;
window.p3_closeExpenseModal = p3_closeExpenseModal;
window.p3_deleteExpenseFromModal = p3_deleteExpenseFromModal;

/* =========================================================================
   تسجيل البضاعة التالفة / الهالك (#p3_damagedModal)
   ========================================================================= */
function p3_openDamagedModal() {
    if (typeof window.syncModuleFromLocalStore === 'function') {
        p3_appData = window.syncModuleFromLocalStore(p3_appData);
    }
    const sel = document.getElementById('p3_dmgProductSelect');
    if (sel) {
        sel.innerHTML = '<option value="">-- اختر صنفاً --</option>';
        (p3_appData.products || []).forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = `${p.name} (متاح: ${p.stockQuantity ?? 0} | تكلفة: ${p.costPrice ?? 0})`;
            sel.appendChild(opt);
        });
    }
    const qInp = document.getElementById('p3_dmgQtyInput');
    const dInp = document.getElementById('p3_dmgDateInput');
    const rInp = document.getElementById('p3_dmgReasonInput');
    if (qInp) qInp.value = '1';
    if (dInp) dInp.value = p3_getWesternDateString(new Date());
    if (rInp) rInp.value = '';
    document.getElementById('p3_damagedModal')?.classList.remove('hidden');
}

function p3_closeDamagedModal() {
    document.getElementById('p3_damagedModal')?.classList.add('hidden');
}

function p3_saveDamagedStock() {
    const prodId = document.getElementById('p3_dmgProductSelect')?.value;
    const qty = parseFloat(document.getElementById('p3_dmgQtyInput')?.value) || 0;
    const date = document.getElementById('p3_dmgDateInput')?.value || p3_getWesternDateString(new Date());
    const reason = (document.getElementById('p3_dmgReasonInput')?.value || '').trim() || 'تالف / هالك';
    if (!prodId) return p3_showToast('يرجى اختيار الصنف أولاً', 'error');
    if (qty <= 0) return p3_showToast('يرجى إدخال كمية صحيحة', 'error');

    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    if (!prod) return;

    const costPrice = parseFloat(prod.costPrice) || 0;
    const costTotal = Math.round((qty * costPrice) * 100) / 100;

    if (prod.isComposite && Array.isArray(prod.components)) {
        prod.components.forEach(cmp => {
            const sub = (p3_appData.products || []).find(sp => sp.id === cmp.productId);
            if (sub) {
                sub.stockQuantity = Math.max(0, Math.round(((parseFloat(sub.stockQuantity) || 0) - (qty * (parseFloat(cmp.quantity) || 0))) * 100) / 100);
            }
        });
    } else {
        prod.stockQuantity = Math.max(0, Math.round(((parseFloat(prod.stockQuantity) || 0) - qty) * 100) / 100);
    }

    if (!Array.isArray(p3_appData.damaged)) p3_appData.damaged = [];
    p3_appData.damaged.unshift({
        id: 'DMG_' + Date.now(),
        productId: prod.id,
        productName: prod.name,
        quantity: qty,
        costPrice,
        costTotal,
        reason,
        date,
        timestamp: Date.now()
    });
    p3_appData.hasUnsavedChanges = true;
    p3_saveData();
    p3_closeDamagedModal();
    p3_renderInventoryList();
    if (typeof p4_updateReportData === 'function') p4_updateReportData();
    p3_showToast(`تم تسجيل التالف (${prod.name}) وخصمه من المخزون`);
}

window.p3_selectedProductId = null;
window.p3_selectedEmployeeId = null;

function p3_updateInventoryHeaderActions() {
    const hasSel = !!window.p3_selectedProductId && (p3_appData.products || []).some(p => p.id === window.p3_selectedProductId);
    ['p3_invActEdit', 'p3_invActDamaged', 'p3_invActDelete'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.disabled = !hasSel;
    });
}

function p3_selectProductRow(prodId) {
    window.p3_selectedProductId = prodId;
    p3_renderInventoryList();
    p3_openProductDetailsModal(prodId);
}

function p3_openProductDetailsModal(prodId) {
    const prod = (p3_appData.products || []).find(p => p.id === prodId);
    const modal = document.getElementById('p3_productDetailsModal');
    const body = document.getElementById('p3_prodDetailsBody');
    const titleEl = document.getElementById('p3_prodDetailsModalTitle');
    if (!prod || !modal || !body) return;

    window.p3_selectedProductId = prod.id;
    if (titleEl) titleEl.textContent = prod.name || 'تفاصيل الصنف';
    let restoreButton = modal.querySelector('#p3_restoreProductBtn');
    if (!restoreButton && prod.archived === true) {
        const deleteButton = modal.querySelector('[onclick="p3_deleteProductFromDetailsModal()"]');
        if (deleteButton) {
            restoreButton = document.createElement('button');
            restoreButton.id = 'p3_restoreProductBtn';
            restoreButton.type = 'button';
            restoreButton.className = 'h-[42px] px-3.5 rounded-xl p3_btn-glass-emerald font-semibold';
            restoreButton.textContent = 'استعادة من الأرشيف';
            restoreButton.onclick = () => p3_setProductArchived(window.p3_selectedProductId, false);
            deleteButton.before(restoreButton);
        }
    }
    if (restoreButton) restoreButton.hidden = prod.archived !== true;

    const cleanCode = prod.code ? p3_toEnglishDigits(String(prod.code).replace(/^#/, '')) : '—';
    const typeLabel = prod.isComposite ? 'منتج مركب' : 'فردي';
    const stockText = prod.isComposite
        ? 'منتج'
        : `${p3_toEnglishDigits(prod.stockQuantity || 0)} ${prod.unit || ''}`.trim();
    const alertText = prod.isComposite ? '—' : p3_toEnglishDigits(prod.minAlertQty || 5);
    const notesText = (prod.notes || '').trim() || 'لا توجد ملاحظات';

    body.innerHTML = `
        <div class="grid grid-cols-2 gap-2.5 text-sm">
            <div class="p3_prod_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">الاسم</div>
                <div class="text-slate-900 font-semibold">${window.escapeHtml(prod.name || '')}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">الرمز / الباركود</div>
                <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(cleanCode)}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">النوع</div>
                <div class="text-slate-800">${window.escapeHtml(typeLabel)}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">سعر التكلفة</div>
                <div class="font-mono text-slate-800" lang="en">${p3_formatMoney(prod.costPrice)}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">سعر البيع</div>
                <div class="font-mono text-emerald-700" lang="en">${p3_formatMoney(prod.salePrice)}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">المخزون</div>
                <div class="text-slate-800">${window.escapeHtml(stockText)}</div>
            </div>
            <div class="p3_prod_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">حد التنبيه</div>
                <div class="font-mono text-slate-800" lang="en">${window.escapeHtml(alertText)}</div>
            </div>
            <div class="p3_prod_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <div class="text-xs text-slate-500 mb-0.5">ملاحظات</div>
                <div class="text-slate-700">${window.escapeHtml(notesText)}</div>
            </div>
        </div>
    `;
    modal.classList.remove('hidden');
}

function p3_closeProductDetailsModal() {
    document.getElementById('p3_productDetailsModal')?.classList.add('hidden');
}

function p3_editProductFromDetailsModal() {
    p3_closeProductDetailsModal();
    p3_editSelectedProduct();
}

function p3_damagedProductFromDetailsModal() {
    p3_closeProductDetailsModal();
    p3_openSelectedProductDamaged();
}

async function p3_deleteProductFromDetailsModal() {
    const targetId = window.p3_selectedProductId;
    if (!targetId) return;
    p3_closeProductDetailsModal();
    await p3_promptDeleteProduct(targetId);
}

function p3_editSelectedProduct() {
    if (!window.p3_selectedProductId) return;
    p3_loadProductIntoEmbeddedForm(window.p3_selectedProductId);
    const prod = (p3_appData.products || []).find(p => p.id === window.p3_selectedProductId);
    if (prod && !prod.isComposite) {
        p3_setBottomSheetOpen('p3_inventoryFormSheet', true);
    }
}

function p3_openSelectedProductDamaged() {
    p3_openDamagedModal();
    if (window.p3_selectedProductId) {
        const sel = document.getElementById('p3_dmgProductSelect');
        if (sel) sel.value = window.p3_selectedProductId;
    }
}

function p3_deleteSelectedProduct() {
    if (!window.p3_selectedProductId) return;
    p3_promptDeleteProduct(window.p3_selectedProductId);
}

function p3_updateEmployeeHeaderActions() {
    const hasSel = !!window.p3_selectedEmployeeId && (p3_appData.parties || []).some(p => p.type === 'employee' && p.id === window.p3_selectedEmployeeId);
    ['p3_empActLedger', 'p3_empActEdit', 'p3_empActDelete'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.disabled = !hasSel;
    });
}

function p3_selectEmployeeRow(empId) {
    window.p3_selectedEmployeeId = empId;
    document.querySelectorAll('#p3_employeesCardsContainer tr[data-record-id]').forEach(row => {
        const selected = row.dataset.recordId === empId;
        row.classList.toggle('bg-sky-50', selected);
        row.setAttribute('aria-selected', String(selected));
    });
    p3_updateEmployeeHeaderActions();
}

function p3_editSelectedEmployee() {
    if (!window.p3_selectedEmployeeId) return;
    p3_loadEmployeeIntoForm(window.p3_selectedEmployeeId);
    document.getElementById('p3_employeeModal')?.classList.remove('hidden');
}

function p3_deleteSelectedEmployee() {
    if (!window.p3_selectedEmployeeId) return;
    p3_deleteEmployee(window.p3_selectedEmployeeId);
}

window.p3_openDamagedModal = p3_openDamagedModal;
window.p3_closeDamagedModal = p3_closeDamagedModal;
window.p3_saveDamagedStock = p3_saveDamagedStock;
window.p3_selectProductRow = p3_selectProductRow;
window.p3_openProductDetailsModal = p3_openProductDetailsModal;
window.p3_closeProductDetailsModal = p3_closeProductDetailsModal;
window.p3_editProductFromDetailsModal = p3_editProductFromDetailsModal;
window.p3_damagedProductFromDetailsModal = p3_damagedProductFromDetailsModal;
window.p3_deleteProductFromDetailsModal = p3_deleteProductFromDetailsModal;
window.p3_editSelectedProduct = p3_editSelectedProduct;
window.p3_openSelectedProductDamaged = p3_openSelectedProductDamaged;
window.p3_deleteSelectedProduct = p3_deleteSelectedProduct;
window.p3_openSalaryDetailsModal = p3_openSalaryDetailsModal;
window.p3_closeSalaryDetailsModal = p3_closeSalaryDetailsModal;
window.p3_editSalaryFromDetailsModal = p3_editSalaryFromDetailsModal;
window.p3_deleteSalaryFromDetailsModal = p3_deleteSalaryFromDetailsModal;
window.p3_selectEmployeeRow = p3_selectEmployeeRow;
window.p3_editSelectedEmployee = p3_editSelectedEmployee;
window.p3_deleteSelectedEmployee = p3_deleteSelectedEmployee;
window.p3_deleteEmployeeFromModal = p3_deleteEmployeeFromModal;
window.p3_addProductOption = p3_addProductOption;
window.p3_removeProductOption = p3_removeProductOption;

