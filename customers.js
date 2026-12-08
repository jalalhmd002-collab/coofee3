// === p2 JS ===

    /* =========================================================================
       1. محرك التخزين الأساسي المشترك (localStorage + IndexedDB + Firebase)
       ========================================================================= */
    const p2_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_STORE_CLEAN_V3';
    const p2_IDB_NAME = 'ABU_HAZEM_COMMERCIAL_IDB';
    const p2_IDB_STORE = 'commercial_store_data';
    const p2_CLOUD_OWNER_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1';
    const p2_CLOUD_CHUNK_BYTES = 700 * 1024;
    const p2_FIREBASE_CONFIG = null;

    const p2_defaultData = {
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
        hasUnsavedChanges: false
    };

    let p2_appData = window.storeData;
    let p2_idbDatabase = null;
    let p2_firebaseAuth = null;
    let p2_firestoreDb = null;
    let p2_firestoreFunctions = null;
    let p2_cloudUser = null;
    let p2_cloudHydrationComplete = false;
    let p2_cloudSaveTimer = null;
    let p2_cloudWriteChain = Promise.resolve();
    let p2_cloudLastSavedSignature = null;

    /* أدوات التنسيق والأرقام الإنجليزية */
    function p2_toEnglishDigits(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
            .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
    }

    function p2_parseSafeFloat(val, defaultVal = 0) {
        if (val === null || val === undefined) return defaultVal;
        const s = p2_toEnglishDigits(String(val)).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
        const num = parseFloat(s);
        return isNaN(num) ? defaultVal : num;
    }

    function p2_formatMoney(val) {
        const num = Math.round((p2_parseSafeFloat(val, 0)) * 100) / 100;
        return new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
    }

    function p2_getWesternDateString(date = new Date()) {
        const d = new Date(date);
        return p2_toEnglishDigits(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }

    function p2_getWesternTimeString(date = new Date()) {
        const d = new Date(date);
        let hours = d.getHours();
        const minutes = String(d.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return p2_toEnglishDigits(`${String(hours).padStart(2, '0')}:${minutes}`) + ' ' + ampm;
    }

    function p2_formatDisplayDate(dateStr) {
        return window.formatStoreDisplayDate(dateStr);
    }

    function p2_isDebtPaymentMethod(pmOrId) {
        const pm = typeof pmOrId === 'object' ? pmOrId : (p2_appData.paymentMethods || []).find(p => p.id === pmOrId);
        if (pm) {
            const name = (pm.name || '').trim().toLowerCase();
            return name.includes('دين') || name.includes('آجل') || name.includes('اجل') || pm.id === 'debt';
        }
        return pmOrId === 'debt';
    }

    function p2_getPaymentMethodLabel(key) {
        const normKey = typeof window.normalizePaymentMethodId === 'function' ? window.normalizePaymentMethodId(key) : key;
        const found = (p2_appData.paymentMethods || []).find(p => p.id === normKey);
        if (found) return found.name;
        if (normKey === 'cash') return 'دفع كاش';
        if (normKey === 'bank_palestine') return 'بنك فلسطين';
        if (normKey === 'jawwal_pay') return 'جوال باي';
        if (normKey === 'debt') return 'على الحساب';
        return normKey || 'دفع كاش';
    }

    /* Unified Storage & Cloud Sync Wrappers (delegated to storage.js) */
    function p2_scheduleCloudSave(jsonStr) {
        if (typeof window.unifiedScheduleCloudSave === 'function') {
            window.unifiedScheduleCloudSave(jsonStr);
        }
    }

    async function p2_initializeFirebaseCloud() {
        try {
            const uf = await waitForUnifiedFirebaseCloud();
            p2_firebaseAuth = uf.auth;
            p2_firestoreDb = uf.db;
            p2_firestoreFunctions = uf.fsSdk;
            p2_cloudUser = uf.user;
            const updateBadge = (user) => {
                p2_cloudUser = user;
                const badge = document.getElementById('p2_cloudStatusBadge');
                if (badge) badge.textContent = user ? `متصل: ${user.email || 'Firebase'}` : 'محلي (غير مسجل سحابياً)';
            };
            updateBadge(uf.user);
            if (typeof window.onUnifiedFirebaseAuth === 'function') {
                window.onUnifiedFirebaseAuth(updateBadge);
            }
        } catch (e) {
            const badge = document.getElementById('p2_cloudStatusBadge');
            if (badge) badge.textContent = 'تخزين محلي';
        }
    }

    async function p2_loadData() {
        p2_appData = await window.unifiedLoadData();
        return p2_appData;
    }

    function p2_saveData() {
        window.unifiedSaveData();
    }

    function p2_showToast(msg, type = 'success') {
        const toast = document.getElementById('unifiedCustomToast');
        const text = document.getElementById('unifiedCustomToastText');
        const icon = document.getElementById('unifiedCustomToastIcon');
        if (!toast) return;

        const isError = type === 'error';
        toast.className = isError
            ? 'fixed bottom-6 inset-x-4 z-[100001] max-w-md mx-auto text-base px-4 py-3 rounded-2xl shadow-2xl text-center border bg-rose-600 border-rose-700 text-white transition-all flex items-center justify-center gap-2 font-bold'
            : 'fixed bottom-6 inset-x-4 z-[100001] max-w-md mx-auto text-base px-4 py-3 rounded-2xl shadow-2xl text-center border bg-emerald-600 border-emerald-700 text-white transition-all flex items-center justify-center gap-2 font-bold';
        if (icon) {
            icon.innerHTML = isError
                ? '<svg class="p2_svg_icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>'
                : '<svg class="p2_svg_icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
        }
        if (text) text.textContent = p2_toEnglishDigits(msg);

        toast.classList.remove('hidden');
        clearTimeout(window.p2_toastTimer);
        window.p2_toastTimer = setTimeout(() => toast.classList.add('hidden'), 1000);
    }

    /* =========================================================================
       2. منطق الربع الثاني (دليل الزبائن والديون وسندات القبض) - بادئة p2_
       ========================================================================= */
    let p2_debtFilter = 'all'; // 'all' | 'debtors' | 'clear'
    let p2_sortMode = 'newest'; // 'newest' | 'highest_debt' | 'oldest_debt'
    let p2_activeCustomerId = null;
    const p2_CUSTOMERS_PER_PAGE = 30;
    let p2_currentCustomerPage = 1;
    let p2_manualViewOverride = 'auto';
    let p2_supplierViewOverride = 'auto';

    function p2_getEffectiveViewMode(override = p2_manualViewOverride) {
        return override && override !== 'auto' ? override : (window.innerWidth <= 768 ? 'cards' : 'table');
    }

    function p2_applyHybridViewClasses() {
        p2_applyDirectoryView(p2_manualViewOverride, 'p2_customersHybridWrapper', 'p2_toggleViewLabel', 'p2_toggleViewIcon');
        p2_applyDirectoryView(p2_supplierViewOverride, 'p2_suppliersListContainer', 'p2_supplierToggleViewLabel', 'p2_supplierToggleViewIcon');
    }

    function p2_applyDirectoryView(override, wrapperId, labelId, iconId) {
        const mode = p2_getEffectiveViewMode(override);
        const wrapper = document.getElementById(wrapperId);
        const label = document.getElementById(labelId);
        const icon = document.getElementById(iconId);
        wrapper?.classList.toggle('p2_view_cards', mode === 'cards');
        wrapper?.classList.toggle('p2_view_table', mode === 'table');
        if (label && icon) {
            if (mode === 'table') {
                label.textContent = 'بطاقات';
                icon.innerHTML = '<svg class="p2_svg_icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>';
            } else {
                label.textContent = 'جدول';
                icon.innerHTML = '<svg class="p2_svg_icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/></svg>';
            }
        }
    }

    function p2_toggleManualViewMode() {
        const current = p2_getEffectiveViewMode(p2_manualViewOverride);
        p2_manualViewOverride = current === 'table' ? 'cards' : 'table';
        p2_applyHybridViewClasses();
    }

    function p2_toggleSupplierViewMode() {
        const current = p2_getEffectiveViewMode(p2_supplierViewOverride);
        p2_supplierViewOverride = current === 'table' ? 'cards' : 'table';
        p2_applyHybridViewClasses();
    }

    function p2_closeAllActionMenus() {
        document.querySelectorAll('.p2_action_dropdown').forEach(menu => menu.classList.add('hidden'));
    }

    function p2_toggleStandaloneMenu(event, menuId) {
        if (event) event.stopPropagation();
        const target = document.getElementById(menuId);
        if (!target) return;
        const wasHidden = target.classList.contains('hidden');
        p2_closeAllActionMenus();
        if (wasHidden) target.classList.remove('hidden');
    }

    function p2_switchQuarterNotice(quarterLabel) {
        p2_showToast(`هذا القسم (${quarterLabel}) محذوف مؤقتاً لتسريع التطوير وسيُدمج عند التجميع النهائي`, 'error');
    }

    function p2_focusPartiesWorkspace() {
        p2_renderDashboardStats();
        p2_renderCustomersList();
    }

    function p2_populateReceiptWallets() {
        const select = document.getElementById('p2_receiptWalletSelect');
        if (!select) return;
        select.innerHTML = '';
        (p2_appData.paymentMethods || [])
            .filter(pm => !p2_isDebtPaymentMethod(pm))
            .forEach(pm => {
                const opt = document.createElement('option');
                opt.value = pm.id;
                opt.textContent = pm.name;
                select.appendChild(opt);
            });
    }

    function p2_getCustomers() {
        return (p2_appData.parties || []).filter(p => p.type === 'customer' && p.id !== 'cust_walkin');
    }

    function p2_renderDashboardStats() {
        const customers = p2_getCustomers();
        const todayStr = p2_getWesternDateString();
        const invoicesById = new Map();
        const invoicesByName = new Map();
        for (const invoice of p2_appData.invoices || []) {
            if (invoice.type && invoice.type !== 'sale' && invoice.type !== 'بيع') continue;
            const id = p2_getInvoiceCustomerId(invoice);
            const groups = id ? invoicesById : invoicesByName;
            const key = id ? String(id) : (invoice.partyName || invoice.customerName || '').trim();
            if (!key) continue;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(invoice);
        }

        let totalDebt = 0;
        let todayNewDebt = 0;
        let debtorsCount = 0;
        let totalCredits = 0;
        let creditCustomersCount = 0;
        let allReceiptsTotal = 0;
        let collectedDebtTotal = 0;
        let todayReceiptsTotal = 0;

        for (const customer of customers) {
            const balance = p2_parseSafeFloat(customer.balance, 0);
            if (balance > 0) {
                totalDebt += balance;
                debtorsCount++;
            } else if (balance < 0) {
                totalCredits -= balance;
                creditCustomersCount++;
            }

            const combinedReceipts = new Map();
            for (const payment of customer.payments || []) {
                if (payment.type && payment.type !== 'receipt') continue;
                const amount = p2_parseSafeFloat(payment.amount, 0);
                allReceiptsTotal += amount;
                if (p2_getTransactionDate(payment) === todayStr) todayReceiptsTotal += amount;
                const purpose = payment.receiptPurpose;
                if (purpose === 'future_credit' || (!purpose && payment.note === 'سند قبض - رصيد مستقبلي')) continue;
                if (!purpose && payment.invoiceId && payment.note?.startsWith('فرق المقبوض من الفاتورة ')) {
                    combinedReceipts.set(payment.id, amount);
                } else {
                    collectedDebtTotal += amount;
                }
            }

            const invoices = [
                ...(invoicesById.get(String(customer.id)) || []),
                ...(invoicesByName.get((customer.name || '').trim()) || [])
            ];
            if (!combinedReceipts.size && !invoices.some(invoice => p2_getTransactionDate(invoice) === todayStr)) continue;

            for (const action of p2_getStatementHistory(customer, invoices)) {
                if (action.kind === 'initial') continue;
                const priorDebt = Math.max(0, action.balanceBefore);
                if (action.kind === 'invoice' && action.balanceDelta > 0 && p2_getTransactionDate(action) === todayStr) {
                    // A sale first consumes any existing customer credit.
                    todayNewDebt += Math.max(0, action.balanceBefore + action.balanceDelta) - priorDebt;
                } else if (action.kind === 'receipt' && combinedReceipts.has(action.id)) {
                    collectedDebtTotal += Math.min(priorDebt, combinedReceipts.get(action.id));
                }
            }
        }

        const metrics = {
            p2_statTotalCustomerDebt: totalDebt, p2_statTodayNewDebt: todayNewDebt,
            p2_statTotalCollectedDebt: collectedDebtTotal, p2_statTodayReceipts: todayReceiptsTotal,
            p2_statCustomersCount: customers.length, p2_statDebtorsCountText: debtorsCount,
            p2_statCustomerCredits: totalCredits, p2_statCreditCustomersCount: creditCustomersCount,
            p2_sidebarReceiptsTotal: allReceiptsTotal
        };
        for (const [id, value] of Object.entries(metrics)) {
            const metric = document.getElementById(id);
            if (metric) metric.textContent = p2_formatMoney(value);
        }
    }

    function p2_setDebtFilter(filter) {
        p2_debtFilter = filter;
        const select = document.getElementById('p2_debtFilterSelect');
        if (select) select.value = filter;
        p2_searchCustomers();
    }

    function p2_setSortMode(mode) {
        p2_sortMode = mode;
        const select = document.getElementById('p2_sortModeSelect');
        if (select) select.value = mode;
        p2_searchCustomers();
    }

    function p2_searchCustomers() {
        p2_currentCustomerPage = 1;
        p2_renderCustomersList();
    }

    function p2_changeCustomerPage(offset) {
        p2_currentCustomerPage += offset;
        p2_renderCustomersList();
    }

    function p2_jumpCustomerPage() {
        const jump = document.getElementById('p2_customerPageJump');
        const page = parseInt(jump?.value, 10);
        if (!Number.isInteger(page) || page < 1) return;
        p2_currentCustomerPage = page;
        p2_renderCustomersList();
    }

    function p2_toggleCustomerFavorite(custId) {
        const cust = (p2_appData.parties || []).find(p => p.id === custId && p.type === 'customer');
        if (!cust) return;
        cust.isFavorite = !cust.isFavorite;
        p2_appData.hasUnsavedChanges = true;
        if (typeof p2_saveData === 'function') p2_saveData();
        p2_renderCustomersList();
    }

    window.p2_toggleCustomerFavorite = p2_toggleCustomerFavorite;

    function p2_updateCustomerPagination(total) {
        const pageCount = Math.max(1, Math.ceil(total / p2_CUSTOMERS_PER_PAGE));
        p2_currentCustomerPage = Math.min(pageCount, Math.max(1, p2_currentCustomerPage));
        const footer = document.getElementById('p2_customerPagination');
        if (!footer) return;
        footer.classList.toggle('hidden', total === 0);
        document.getElementById('p2_customerPagePrev').disabled = p2_currentCustomerPage === 1;
        document.getElementById('p2_customerPageNext').disabled = p2_currentCustomerPage === pageCount;
        const infoEl = document.getElementById('p2_customerPageInfo');
        if (infoEl) infoEl.textContent = `صفحة ${p2_currentCustomerPage} من ${pageCount}`;
        const jump = document.getElementById('p2_customerPageJump');
        if (jump) {
            let opts = '';
            for (let p = 1; p <= pageCount; p++) {
                opts += `<option value="${p}">صفحة ${p} من ${pageCount}</option>`;
            }
            jump.innerHTML = opts;
            jump.value = String(p2_currentCustomerPage);
        }
    }

    function p2_getActivityTimestamp(value) {
        if (value == null || value === '') return 0;
        const numeric = Number(value);
        const timestamp = Number.isFinite(numeric) ? numeric : Date.parse(value);
        return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
    }

    function p2_sortCustomersByActivity(customers) {
        const latestById = new Map();
        const latestByName = new Map();
        for (const invoice of p2_appData.invoices || []) {
            if (invoice.type && invoice.type !== 'sale' && invoice.type !== 'بيع') continue;
            const id = p2_getInvoiceCustomerId(invoice);
            const index = id ? latestById : latestByName;
            const key = id ? String(id) : (invoice.partyName || invoice.customerName || '').trim();
            if (!key) continue;
            const timestamp = p2_getActivityTimestamp(invoice.timestamp) || p2_getPostedTime(invoice);
            if (timestamp > (index.get(key) || 0)) index.set(key, timestamp);
        }
        return customers.map(customer => {
            const created = p2_getActivityTimestamp(customer.createdAt) || p2_getPostedTime({ date: customer.createdDate });
            let latest = Math.max(
                latestById.get(String(customer.id)) || 0,
                latestByName.get((customer.name || '').trim()) || 0,
                p2_getActivityTimestamp(customer.balanceUpdatedAt ?? customer.updatedAt)
            );
            for (const payment of customer.payments || []) {
                const timestamp = p2_getActivityTimestamp(payment.timestamp) || p2_getPostedTime(payment);
                latest = Math.max(latest, timestamp);
            }
            return { customer, latest: latest || created, created };
        }).sort((a, b) => b.latest - a.latest || b.created - a.created).map(entry => entry.customer);
    }

    function p2_renderCustomersList() {
        const container = document.getElementById('p2_customersListContainer');
        if (!container) return;
        p2_applyHybridViewClasses();

        const search = document.getElementById('p2_customerSearchInput')?.value || '';
        const clear = document.getElementById('p2_customerSearchClearButton');
        if (clear) clear.hidden = search === '';
        const query = search.trim().toLowerCase();
        let list = p2_getCustomers().filter(c => {
            if (p2_debtFilter === 'debtors' && (c.balance || 0) <= 0) return false;
            if (p2_debtFilter === 'clear' && (c.balance || 0) > 0) return false;
            if (!query) return true;
            return (c.name || '').toLowerCase().includes(query) ||
                   (c.phone || '').includes(query) ||
                   (c.address || '').toLowerCase().includes(query);
        });

        if (p2_sortMode === 'highest_debt') {
            list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
        } else if (p2_sortMode === 'oldest_debt') {
            list.sort((a, b) => {
                const aDebt = (a.balance || 0) > 0 ? 1 : 0;
                const bDebt = (b.balance || 0) > 0 ? 1 : 0;
                if (aDebt !== bDebt) return bDebt - aDebt;
                return (a.createdAt || 0) - (b.createdAt || 0);
            });
        } else {
            list = p2_sortCustomersByActivity(list);
        }

        p2_updateCustomerPagination(list.length);
        if (list.length === 0) {
            container.innerHTML = `
                <div class="text-center text-slate-600 app-surface-card">
                    <svg class="p2_svg_icon mx-auto mb-2 text-slate-400" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    <p class="font-bold">لا يوجد زبائن مطابقون للبحث أو التصفية</p>
                </div>`;
            p2_updateCustomerHeaderActions();
            return;
        }

        const first = (p2_currentCustomerPage - 1) * p2_CUSTOMERS_PER_PAGE;
        const pagedList = list.slice(first, first + p2_CUSTOMERS_PER_PAGE);
        const rowsHtml = pagedList.map(cust => {
            const isFav = !!cust.isFavorite;
            const bal = p2_parseSafeFloat(cust.balance, 0);
            const receiptsCount = p2_toEnglishDigits((cust.payments || []).length);
            const phoneDisplay = p2_toEnglishDigits(cust.phone || 'بدون هاتف');

            let balHtml = `<span class="font-bold text-slate-600">0</span>`;
            let statusLabel = 'خالص';
            if (bal > 0) {
                balHtml = `<span class="font-extrabold text-rose-600">+${p2_formatMoney(bal)}</span>`;
                statusLabel = 'عليه دين';
            } else if (bal < 0) {
                balHtml = `<span class="font-extrabold text-emerald-700">${p2_formatMoney(-bal)}</span>`;
                statusLabel = 'له رصيد';
            }
            const statusColor = bal < 0 ? 'text-emerald-700' : 'text-slate-600';

            return `
                <tr data-record-id="${window.escapeHtml(cust.id)}" tabindex="0" onclick="p2_selectCustomerRow(this.dataset.recordId)" ondblclick="p2_openCustomerDetailModal(this.dataset.recordId)" onkeydown="if(event.key==='Enter') this.click()" class="cursor-pointer transition-colors">
                    <td class="p2_card_main_col">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <button type="button" onclick="event.stopPropagation(); p2_toggleCustomerFavorite('${window.escapeHtml(cust.id)}')" class="p2_fav_star_btn shrink-0" style="color: ${isFav ? '#f59e0b' : '#94a3b8'};" title="${isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}" aria-label="تبديل المفضلة" aria-pressed="${isFav}">${isFav ? '★' : '☆'}</button>
                                <span class="font-bold text-[#111827] hover:text-sky-600 truncate transition">${window.escapeHtml(cust.name)}</span>
                            </div>
                            <div class="p2_mobile_only_meta text-left shrink-0">
                                ${balHtml}
                            </div>
                        </div>
                        <div class="p2_mobile_only_meta flex items-center justify-between text-sm text-slate-600 mt-1">
                            <span dir="ltr">${window.escapeHtml(phoneDisplay)}</span>
                            <span><span class="${statusColor}">${statusLabel}</span>${(cust.payments || []).length > 0 ? ' • ' + receiptsCount + ' سند قبض' : ''}</span>
                        </div>
                    </td>
                    <td class="p2_desktop_only_cell text-[#111827] whitespace-nowrap" dir="ltr">
                        ${window.escapeHtml(phoneDisplay)}
                    </td>
                    <td class="p2_desktop_only_cell text-[#111827]">
                        ${window.escapeHtml(cust.address || '--')}
                    </td>
                    <td class="p2_desktop_only_cell whitespace-nowrap">
                        <div>${balHtml}</div>
                        <span class="text-sm ${statusColor}">${statusLabel}</span>
                    </td>
                    <td class="p2_desktop_only_cell text-[#111827] whitespace-nowrap">
                        ${receiptsCount} سند
                    </td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div class="p2_table_wrapper">
                <table class="p2_hybrid_table">
                    <thead>
                        <tr>
                            <th class="min-w-[160px]">اسم الزبون</th>
                            <th>رقم الهاتف</th>
                            <th class="min-w-[160px]">العنوان / المنطقة</th>
                            <th>الرصيد / الدين</th>
                            <th>سندات القبض</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            </div>
        `;
        p2_updateCustomerHeaderActions();
    }

    function p2_syncDirectorySelection(containerId, selectedId) {
        const rows = document.getElementById(containerId)?.querySelectorAll('tr[data-record-id]') || [];
        let hasSelection = false;
        rows.forEach(row => {
            const selected = row.dataset.recordId === selectedId;
            row.classList.toggle('p2_row_active', selected);
            row.setAttribute('aria-selected', String(selected));
            if (selected) hasSelection = true;
        });
        return hasSelection;
    }

    function p2_updateCustomerHeaderActions() {
        const hasSel = p2_syncDirectorySelection('p2_customersListContainer', p2_activeCustomerId);
        ['p2_custActOpen', 'p2_custActEdit', 'p2_custActDelete'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.disabled = !hasSel;
        });
    }

    function p2_selectCustomerRow(custId) {
        p2_activeCustomerId = custId;
        p2_updateCustomerHeaderActions();
        p2_openCustomerQuickModal(custId);
    }

    function p2_openCustomerQuickModal(custId) {
        const cust = p2_getCustomers().find(c => c.id === custId);
        const modal = document.getElementById('p2_customerQuickModal');
        const body = document.getElementById('p2_custQuickBody');
        const titleEl = document.getElementById('p2_custQuickModalTitle');
        const favBtn = document.getElementById('p2_custQuickFavBtn');
        const actions = document.getElementById('p2_custQuickActions');
        if (!cust || !modal || !body) return;

        p2_activeCustomerId = cust.id;
        if (actions) actions.open = false;
        if (titleEl) titleEl.textContent = cust.name || 'تفاصيل الزبون';
        if (favBtn) {
            favBtn.setAttribute('aria-pressed', String(!!cust.isFavorite));
            favBtn.textContent = cust.isFavorite ? '★ إزالة من المفضلة' : '★ المفضلة';
        }

        const bal = p2_parseSafeFloat(cust.balance, 0);
        const balCls = bal > 0 ? 'text-rose-600' : (bal < 0 ? 'text-emerald-700' : 'text-slate-700');

        body.innerHTML = `
            <div class="grid grid-cols-2 gap-2.5 text-sm">
                <div class="p2_quick_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الاسم</div>
                    <div class="text-slate-900 font-semibold">${window.escapeHtml(cust.name || '')}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الهاتف</div>
                    <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(p2_toEnglishDigits(cust.phone || '—'))}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الرصيد</div>
                    <div class="font-mono ${balCls}" lang="en">${p2_getCustomerBalanceText(bal)}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">العنوان</div>
                    <div class="text-slate-800">${window.escapeHtml(cust.address || '—')}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">تاريخ التسجيل</div>
                    <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(p2_toEnglishDigits(cust.createdDate || '—'))}</div>
                </div>
                <div class="p2_quick_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">ملاحظات</div>
                    <div class="text-slate-700">${window.escapeHtml((cust.notes || '').trim() || 'لا توجد ملاحظات')}</div>
                </div>
            </div>
        `;
        modal.classList.remove('hidden');
    }

    function p2_closeCustomerQuickModal() {
        document.getElementById('p2_customerQuickModal')?.classList.add('hidden');
        const actions = document.getElementById('p2_custQuickActions');
        if (actions) actions.open = false;
    }

    function p2_toggleCustomerFavoriteFromQuickModal() {
        if (!p2_activeCustomerId) return;
        p2_toggleCustomerFavorite(p2_activeCustomerId);
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        const favBtn = document.getElementById('p2_custQuickFavBtn');
        if (favBtn && cust) {
            favBtn.setAttribute('aria-pressed', String(!!cust.isFavorite));
            favBtn.textContent = cust.isFavorite ? '★ إزالة من المفضلة' : '★ المفضلة';
        }
        const actions = document.getElementById('p2_custQuickActions');
        if (actions?.open) {
            actions.open = false;
            actions.querySelector('summary')?.focus();
        }
    }

    function p2_openSelectedCustomerDetail() {
        if (p2_activeCustomerId) p2_openCustomerDetailModal(p2_activeCustomerId);
    }

    function p2_editSelectedCustomer() {
        if (!p2_activeCustomerId) return;
        p2_selectCustomer(p2_activeCustomerId);
        p2_openEditCustomerModal();
    }

    function p2_deleteSelectedCustomer() {
        if (!p2_activeCustomerId) return;
        p2_promptDeleteCustomer();
    }

    function p2_selectCustomer(custId) {
        const cust = p2_getCustomers().find(c => c.id === custId);
        if (!cust) return;
        p2_activeCustomerId = cust.id;

        document.getElementById('p2_activeCustomerName').textContent = cust.name;
        document.getElementById('p2_activeCustomerPhone').textContent = p2_toEnglishDigits(cust.phone || 'بدون هاتف مسجل');

        const bal = p2_parseSafeFloat(cust.balance, 0);
        const balEl = document.getElementById('p2_activeCustomerBalance');
        const statusEl = document.getElementById('p2_activeCustomerStatus');
        statusEl.classList.toggle('text-emerald-700', bal < 0);
        statusEl.classList.toggle('text-slate-600', bal >= 0);
        if (bal > 0) {
            balEl.textContent = `+${p2_formatMoney(bal)}`;
            balEl.className = 'font-extrabold text-rose-600';
            statusEl.textContent = 'عليه دين قائم للمحل';
        } else if (bal < 0) {
            balEl.textContent = p2_formatMoney(-bal);
            balEl.className = 'font-extrabold text-emerald-700';
            statusEl.textContent = 'له رصيد';
        } else {
            balEl.textContent = '0';
            balEl.className = 'font-extrabold text-[#111827]';
            statusEl.textContent = 'الحساب خالص';
        }

        const limitBadge = document.getElementById('p2_activeCustomerLimitBadge');
        if (cust.creditLimit > 0) {
            limitBadge.textContent = `سقف الدين: ${p2_formatMoney(cust.creditLimit)}`;
            limitBadge.classList.remove('hidden');
        } else {
            limitBadge.classList.add('hidden');
        }

        const notesBox = document.getElementById('p2_activeCustomerNotesBox');
        const notesText = document.getElementById('p2_activeCustomerNotesText');
        if (cust.notes && cust.notes.trim()) {
            notesText.textContent = cust.notes.trim();
            notesBox.classList.remove('hidden');
        } else {
            notesBox.classList.add('hidden');
        }

        p2_renderCustomerHistory(cust);
        p2_renderCustomersList();
    }

    function p2_fillFullDebtReceipt() {
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        if (!cust || (cust.balance || 0) <= 0) {
            p2_showToast('لا يوجد دين قائم على هذا الزبون', 'error');
            return;
        }
        document.getElementById('p2_receiptAmountInput').value = cust.balance;
    }

    function p2_recordReceiptVoucher() {
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        if (!cust) {
            p2_showToast('يرجى اختيار زبون أولاً لإصدار سند قبض', 'error');
            return;
        }

        const amount = p2_parseSafeFloat(document.getElementById('p2_receiptAmountInput')?.value, 0);
        const wallet = document.getElementById('p2_receiptWalletSelect')?.value || 'cash';
        const note = document.getElementById('p2_receiptNoteInput')?.value.trim() || 'سند قبض سداد دين';
        const chosenDate = document.getElementById('p2_receiptDateInput')?.value || p2_getWesternDateString();

        if (amount <= 0) {
            p2_showToast('يرجى إدخال مبلغ سند القبض بشكل صحيح', 'error');
            return;
        }

        const currentDebt = p2_parseSafeFloat(cust.balance, 0);
        if (currentDebt <= 0) {
            if (typeof window.appAlert === 'function') {
                window.appAlert('لا يوجد دين قائم على هذا الزبون لإصدار سند قبض.', 'error');
            } else {
                p2_showToast('لا يوجد دين قائم على هذا الزبون', 'error');
            }
            return;
        }
        if (amount > currentDebt + 0.0001) {
            if (typeof window.appAlert === 'function') {
                window.appAlert(`المبلغ المدخل (${p2_formatMoney(amount)}) أكبر من الدين المتبقي (${p2_formatMoney(currentDebt)}).`, 'error');
            } else {
                p2_showToast('المبلغ المدخل أكبر من الدين المتبقي', 'error');
            }
            return;
        }

        const now = new Date();
        const voucher = {
            id: 'PAY_' + Date.now(),
            amount: amount,
            wallet: wallet,
            type: 'receipt',
            receiptPurpose: 'debt_settlement',
            note: note,
            date: chosenDate,
            time: p2_getWesternTimeString(now),
            timestamp: now.getTime()
        };

        recordCustomerReceipt(cust, voucher);

        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        if (typeof p1_refreshPartySuggestions === 'function') p1_refreshPartySuggestions();

        document.getElementById('p2_receiptAmountInput').value = '';
        document.getElementById('p2_receiptNoteInput').value = '';

        p2_renderDashboardStats();
        p2_selectCustomer(cust.id);
        p2_showToast(`تم تسجيل سند قبض بقيمة ${p2_formatMoney(amount)} للزبون (${cust.name})`);
    }

    function p2_getCustomerBalanceText(balance) {
        if (balance > 0) return `${p2_formatMoney(balance)} (عليه دين)`;
        if (balance < 0) return `${p2_formatMoney(-balance)} (له رصيد)`;
        return '0 (متوازن)';
    }

    function p2_getInvoiceCustomerId(invoice) {
        return [invoice.partyId, invoice.customerId].find(id => id && id !== 'cust_walkin');
    }

    function p2_getCustomerHistory(cust, invoices = p2_appData.invoices || []) {
        const actions = [];
        const initialBalance = p2_parseSafeFloat(cust.initialBalance, 0);

        if (initialBalance !== 0) {
            actions.push({
                kind: 'initial',
                title: 'رصيد افتتاحي',
                amount: initialBalance,
                date: cust.createdDate || '--',
                time: '',
                timestamp: cust.createdAt || 0
            });
        }

        // فواتير المبيعات المرتبطة بالزبون (للتكامل مع الربع الأول)
        invoices
            .filter(inv => {
                if (inv.type && inv.type !== 'sale' && inv.type !== 'بيع') return false;
                const customerId = p2_getInvoiceCustomerId(inv);
                if (customerId) return String(customerId) === String(cust.id);
                return (inv.partyName || inv.customerName || '').trim() === (cust.name || '').trim();
            })
            .forEach(inv => {
                const itemNames = Array.isArray(inv.items) ? inv.items.map(item => item.name).filter(Boolean).join(' + ') : '';
                actions.push({
                    kind: 'invoice',
                    id: inv.id,
                    title: `فاتورة مبيعات: ${inv.servicesText || itemNames || 'أصناف'}`,
                    total: p2_parseSafeFloat(inv.totalAmount ?? inv.total ?? inv.totalCost, 0),
                    paid: p2_parseSafeFloat(inv.paidAmount ?? inv.paid, 0),
                    remaining: inv.remaining,
                    note: inv.notes,
                    date: inv.date,
                    time: inv.time || '',
                    timestamp: inv.timestamp || 0
                });
            });

        // سندات القبض
        (cust.payments || []).forEach(pay => {
            const payout = pay.type === 'payout';
            actions.push({
                kind: 'receipt',
                id: pay.id,
                title: `${pay.note || (payout ? 'دفعة للزبون' : 'سند قبض')} (${p2_getPaymentMethodLabel(pay.wallet)})`,
                amount: p2_parseSafeFloat(pay.amount, 0),
                balanceEffect: payout ? 1 : -1,
                balanceDelta: pay.legacyBalanceDelta,
                date: pay.date,
                time: pay.time || '',
                timestamp: pay.timestamp || 0
            });
        });

        const dateKey = action => Number(action.timestamp) || Date.parse(p2_formatDisplayDate(action.date)) || 0;
        return actions.sort((a, b) => dateKey(b) - dateKey(a));
    }

    function p2_getPostedTime(action, timestamp = 0) {
        const posted = new Date(p2_formatDisplayDate(action.date) + 'T00:00:00');
        if (!Number.isFinite(posted.getTime())) return timestamp;
        const recorded = timestamp ? new Date(timestamp) : posted;
        const time = p2_toEnglishDigits(action.time).trim();
        const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|ص|م)?$/i.exec(time);
        const period = clock?.[4]?.toUpperCase();
        let hours = clock ? Number(clock[1]) : recorded.getHours();
        if (period) hours = hours % 12 + (period === 'PM' || period === 'م' ? 12 : 0);
        const minutes = clock ? Number(clock[2]) : recorded.getMinutes();
        const seconds = clock ? Number(clock[3] || 0) : recorded.getSeconds();
        return posted.setHours(hours, minutes, seconds, 0);
    }

    function p2_getTransactionDate(record) {
        const date = p2_formatDisplayDate(record.date);
        if (date !== '--') return date;
        const timestamp = p2_getActivityTimestamp(record.timestamp);
        return timestamp ? p2_getWesternDateString(new Date(timestamp)) : '';
    }

    function p2_getStatementHistory(cust, invoices) {
        const actions = p2_getCustomerHistory(cust, invoices);
        const opening = actions.find(action => action.kind === 'initial');
        const movements = actions.filter(action => action.kind !== 'initial').map(action => {
            const timestamp = p2_getActivityTimestamp(action.timestamp);
            const postedAt = p2_getPostedTime(action, timestamp);
            const delta = action.kind === 'invoice'
                ? p2_parseSafeFloat(action.remaining, action.total - action.paid)
                : p2_parseSafeFloat(action.balanceDelta, action.balanceEffect * action.amount);
            return { action, postedAt, timestamp, cents: Math.round(delta * 100) };
        });
        movements.sort((a, b) => a.postedAt - b.postedAt || a.timestamp - b.timestamp);

        const openingBalance = p2_parseSafeFloat(cust.initialBalance, null);
        const currentBalance = p2_parseSafeFloat(cust.balance, null);
        let balanceCents = Math.round((openingBalance ?? currentBalance ?? 0) * 100);
        if (openingBalance === null && currentBalance !== null) {
            balanceCents -= movements.reduce((sum, movement) => sum + movement.cents, 0);
        }
        const history = movements.map(({ action, cents }) => {
            const row = { ...action, balanceBefore: balanceCents / 100, balanceDelta: cents / 100 };
            balanceCents += cents;
            return row;
        }).reverse();
        if (opening) history.push(opening);
        return history;
    }

    function p2_renderCustomerHistory(cust) {
        const listEl = document.getElementById('p2_customerHistoryList');
        const countEl = document.getElementById('p2_customerHistoryCount');
        if (!listEl) return;

        const actions = p2_getStatementHistory(cust);
        countEl.textContent = `${p2_toEnglishDigits(actions.length)} حركة`;

        if (actions.length === 0) {
            listEl.innerHTML = `<div class="text-center py-6 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">لا توجد حركات أو سندات قبض مسجلة لهذا الزبون</div>`;
            return;
        }

        listEl.innerHTML = '';
        actions.forEach(act => {
            const row = document.createElement('div');
            row.className = 'p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 shadow-2xs';

            if (act.kind === 'initial') {
                row.innerHTML = `
                    <div class="flex-1 min-w-0">
                        <span class="font-bold text-amber-800 block">${window.escapeHtml(act.title)}</span>
                        <span class="text-sm text-slate-500" dir="ltr">${p2_formatDisplayDate(act.date)}</span>
                    </div>
                    <span class="font-bold ${act.amount > 0 ? 'text-rose-600' : 'text-emerald-700'} shrink-0" dir="ltr">${act.amount > 0 ? '+' : ''}${p2_formatMoney(act.amount)}</span>
                `;
            } else if (act.kind === 'invoice') {
                const rem = p2_parseSafeFloat(act.remaining, act.total - act.paid);
                row.innerHTML = `
                    <div class="flex-1 min-w-0">
                        <span class="font-bold text-[#111827] block break-words">${window.escapeHtml(act.title)}</span>
                        ${p2_statementRowMeta(act)}
                    </div>
                    <div class="text-left shrink-0">
                        <span class="font-bold text-[#111827] block">${p2_formatMoney(act.total)}</span>
                        <span class="text-sm font-bold ${rem > 0 ? 'text-rose-600' : 'text-emerald-700'}">${rem > 0 ? 'متبقي دين: +' + p2_formatMoney(rem) : rem < 0 ? 'رصيد للزبون: ' + p2_formatMoney(-rem) : 'مدفوع كامل'}</span>
                    </div>
                `;
            } else {
                row.innerHTML = `
                    <div class="flex-1 min-w-0">
                        <span class="font-bold text-emerald-700 block break-words">${window.escapeHtml(act.title)}</span>
                        <div class="flex flex-wrap items-center justify-between gap-x-2 text-sm text-slate-600 mt-0.5">
                            ${p2_statementRowMeta(act)}
                            <span class="font-bold text-emerald-700 shrink-0">${act.balanceEffect > 0 ? '+' : '-'}${p2_formatMoney(act.amount)}</span>
                        </div>
                    </div>
                    <div class="shrink-0 flex items-center gap-1.5">
                        <button type="button" onclick="p2_printSingleReceipt('${cust.id}', '${act.id}')" class="w-9 h-9 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs inline-flex items-center justify-center transition" title="طباعة سند القبض" aria-label="طباعة سند القبض"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg></button>
                        <button type="button" onclick="p2_promptCancelReceipt('${cust.id}', '${act.id}')" class="w-9 h-9 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 shadow-xs inline-flex items-center justify-center transition" title="إلغاء سند القبض" aria-label="إلغاء سند القبض"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>
                    </div>
                `;
            }
            listEl.appendChild(row);
        });
    }

    function p2_statementRowMeta(action) {
        const prior = action.balanceBefore;
        const priorText = prior < 0 ? `الرصيد السابق: ${p2_formatMoney(-prior)} له` : `الدين السابق: ${p2_formatMoney(prior)}`;
        const time = p2_toEnglishDigits(action.time).trim();
        const timestamp = p2_formatDisplayDate(action.date) + (time ? ' • ' + time : '');
        return `<span class="p2_statement_row_meta"><bdi dir="ltr">${window.escapeHtml(timestamp)}</bdi> • ${priorText}</span>`;
    }

    /* إضافة وتعديل وحذف الزبون */
    function p2_openNewCustomerModal() {
        document.getElementById('p2_customerModalTitle').innerHTML = '<svg class="p2_svg_icon text-[#007AFF]" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/></svg><span>إضافة زبون جديد</span>';
        document.getElementById('p2_editCustomerId').value = '';
        document.getElementById('p2_custNameInput').value = '';
        document.getElementById('p2_custPhoneInput').value = '';
        document.getElementById('p2_custCreditLimitInput').value = '';
        document.getElementById('p2_custAddressInput').value = '';
        document.getElementById('p2_custInitialBalanceInput').value = '';
        document.getElementById('p2_custNotesInput').value = '';
        document.getElementById('p2_initialBalanceContainer').classList.remove('hidden');
        document.getElementById('p2_customerFormModal').classList.remove('hidden');
        setTimeout(() => document.getElementById('p2_custNameInput')?.focus(), 100);
    }

    function p2_openEditCustomerModal() {
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        if (!cust) {
            p2_showToast('اختر زبوناً أولاً لتعديل بياناته', 'error');
            return;
        }
        document.getElementById('p2_customerModalTitle').innerHTML = '<svg class="p2_svg_icon text-[#007AFF]" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg><span>تعديل بيانات الزبون</span>';
        document.getElementById('p2_editCustomerId').value = cust.id;
        document.getElementById('p2_custNameInput').value = cust.name || '';
        document.getElementById('p2_custPhoneInput').value = p2_toEnglishDigits(cust.phone || '');
        document.getElementById('p2_custCreditLimitInput').value = cust.creditLimit ? p2_toEnglishDigits(cust.creditLimit) : '';
        document.getElementById('p2_custAddressInput').value = cust.address || '';
        document.getElementById('p2_custNotesInput').value = cust.notes || '';
        document.getElementById('p2_initialBalanceContainer').classList.add('hidden');
        document.getElementById('p2_customerFormModal').classList.remove('hidden');
    }

    function p2_closeCustomerFormModal() {
        document.getElementById('p2_customerFormModal').classList.add('hidden');
    }

    async function p2_saveCustomerForm() {
        if (document.getElementById('p2_editCustomerId')?.value) { if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return; }
        const editId = document.getElementById('p2_editCustomerId')?.value;
        const name = document.getElementById('p2_custNameInput')?.value.trim();
        const phone = document.getElementById('p2_custPhoneInput')?.value.trim() || '';
        const creditLimit = p2_parseSafeFloat(document.getElementById('p2_custCreditLimitInput')?.value, 0);
        const address = document.getElementById('p2_custAddressInput')?.value.trim() || '';
        const notes = document.getElementById('p2_custNotesInput')?.value.trim() || '';

        if (!name) {
            p2_showToast('يرجى إدخال اسم الزبون', 'error');
            return;
        }
        if (window.isDuplicateName && window.isDuplicateName(p2_getCustomers(), name, editId || null)) {
            window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
            return;
        }

        if (editId) {
            const cust = p2_getCustomers().find(c => c.id === editId);
            if (!cust) return;
            cust.name = name;
            cust.phone = phone;
            cust.creditLimit = creditLimit;
            cust.address = address;
            cust.notes = notes;
            p2_showToast('تم حفظ تعديلات الزبون بنجاح');
        } else {
            const initBal = p2_parseSafeFloat(document.getElementById('p2_custInitialBalanceInput')?.value, 0);
            const now = new Date();
            const newCust = {
                id: 'party_' + Date.now(),
                name,
                type: 'customer',
                phone,
                address,
                notes,
                creditLimit,
                balance: initBal,
                initialBalance: initBal,
                payments: [],
                createdAt: now.getTime(),
                createdDate: p2_getWesternDateString(now)
            };
            p2_appData.parties.unshift(newCust);
            p2_activeCustomerId = newCust.id;
            p2_showToast(`تمت إضافة الزبون (${name}) بنجاح`);
        }

        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        p2_closeCustomerFormModal();
        p2_renderDashboardStats();
        p2_renderCustomersList();
        if (p2_activeCustomerId) p2_selectCustomer(p2_activeCustomerId);
    }

    function p2_promptDeleteCustomer() {
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        if (!cust) return;
        const hasBalance = Math.abs(parseFloat(cust.balance) || 0) > 0.0001;
        const hasPayments = (cust.payments || []).length > 0;
        const hasInvoices = (p2_appData.invoices || []).some(inv => inv.partyId === cust.id);
        if (hasBalance || hasPayments || hasInvoices) {
            window.appAlert('لا يمكن الحذف لوجود ديون أو قيود مالية أو حركات مرتبطة بهذا السجل', 'error');
            return;
        }

        document.getElementById('p2_confirmTitle').textContent = 'تأكيد حذف الزبون';
        document.getElementById('p2_confirmMessage').textContent = `هل أنت متأكد من حذف الزبون "${cust.name}"؟ الرصيد الحالي: ${p2_formatMoney(cust.balance || 0)}.`;
        document.getElementById('p2_confirmExecuteBtn').onclick = () => {
            p2_appData.parties = (p2_appData.parties || []).filter(p => p.id !== cust.id);
            p2_appData.hasUnsavedChanges = true;
            p2_saveData();
            p2_closeConfirmModal();
            p2_closeCustomerDetailModal();
            p2_activeCustomerId = null;
            p2_renderDashboardStats();
            p2_renderCustomersList();
            p2_showToast(`تم حذف الزبون (${cust.name})`);
        };
        document.getElementById('p2_confirmActionModal').classList.remove('hidden');
    }

    function p2_promptCancelReceipt(custId, payId) {
        const cust = p2_getCustomers().find(c => c.id === custId);
        if (!cust) return;
        const pay = (cust.payments || []).find(p => p.id === payId);
        if (!pay) return;

        document.getElementById('p2_confirmTitle').textContent = 'إلغاء حركة الزبون';
        document.getElementById('p2_confirmMessage').textContent = `سيتم حذف الحركة بقيمة ${p2_formatMoney(pay.amount)} وتعديل رصيد الزبون (${cust.name}).`;
        document.getElementById('p2_confirmExecuteBtn').onclick = () => {
            cust.payments = (cust.payments || []).filter(p => p.id !== payId);
            const defaultDelta = -window.getPartyPaymentDirection(cust, pay) * p2_parseSafeFloat(pay.amount, 0);
            const delta = p2_parseSafeFloat(pay.legacyBalanceDelta, defaultDelta);
            cust.balance = Math.round((p2_parseSafeFloat(cust.balance, 0) - delta) * 100) / 100;
            if (delta !== 0) cust.balanceUpdatedAt = Date.now();
            p2_appData.hasUnsavedChanges = true;
            p2_saveData();
            p2_closeConfirmModal();
            p2_renderDashboardStats();
            p2_selectCustomer(cust.id);
            p2_showToast('تم إلغاء الحركة وتحديث الرصيد');
        };
        document.getElementById('p2_confirmActionModal').classList.remove('hidden');
    }

    function p2_closeConfirmModal() {
        document.getElementById('p2_confirmActionModal').classList.add('hidden');
    }

    /* سجل جميع سندات القبض */
    function p2_openAllReceiptsModal() {
        const container = document.getElementById('p2_allReceiptsListContainer');
        const summary = document.getElementById('p2_allReceiptsModalSummary');
        const allReceipts = [];

        p2_getCustomers().forEach(c => {
            (c.payments || []).forEach(pay => {
                if (pay.type === 'receipt' || !pay.type) {
                    allReceipts.push({ customerName: c.name, customerId: c.id, ...pay });
                }
            });
        });

        allReceipts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        const total = allReceipts.reduce((s, r) => s + p2_parseSafeFloat(r.amount, 0), 0);
        summary.textContent = `الإجمالي الكلي للسندات (${p2_toEnglishDigits(allReceipts.length)}): ${p2_formatMoney(total)}`;

        if (allReceipts.length === 0) {
            container.innerHTML = '<div class="text-center py-8 text-slate-500 font-bold">لا توجد سندات قبض مسجلة بعد</div>';
        } else {
            container.innerHTML = allReceipts.map(r => {
                const modalMenuId = `p2_all_rcpt_menu_${r.id}`;
                return `
                <div class="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                    <div class="flex-1 min-w-0">
                        <span class="font-bold text-[#111827] block break-words">${window.escapeHtml(r.customerName)}</span>
                        <div class="flex flex-wrap items-center justify-between gap-x-2 text-sm text-slate-600 mt-0.5">
                            <span class="min-w-0 break-words">${window.escapeHtml(r.note || 'سند قبض')} • ${window.escapeHtml(p2_getPaymentMethodLabel(r.wallet))} • <span dir="ltr">${p2_formatDisplayDate(r.date)}</span></span>
                            <span class="font-bold text-emerald-700 shrink-0 mr-2">+${p2_formatMoney(r.amount)}</span>
                        </div>
                    </div>
                    <div class="shrink-0 relative">
                        <button type="button" onclick="p2_toggleStandaloneMenu(event, '${modalMenuId}')" class="p2_dots_btn" aria-label="خيارات السند"><svg class="p2_svg_icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg></button>
                        <div id="${modalMenuId}" class="p2_action_dropdown hidden absolute left-0 top-12 z-50 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 text-right">
                            <button type="button" onclick="p2_closeAllActionMenus(); p2_printSingleReceipt('${r.customerId}', '${r.id}');" class="p2_touch_target w-full px-3.5 py-2 font-bold text-[#111827] hover:bg-slate-50 flex items-center gap-2">
                                <svg class="p2_svg_icon text-[#007AFF]" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>
                                <span>طباعة السند</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
            }).join('');
        }
        document.getElementById('p2_allReceiptsModal').classList.remove('hidden');
    }

    function p2_closeAllReceiptsModal() {
        document.getElementById('p2_allReceiptsModal').classList.add('hidden');
    }

    /* الطباعة: سند قبض مفرد أو كشف حساب كامل */
    function p2_printSingleReceipt(custId, payId) {
        const cust = p2_getCustomers().find(c => c.id === custId);
        const pay = cust?.payments?.find(p => p.id === payId);
        if (!cust || !pay) return;

        const printArea = document.getElementById('unifiedPrintableArea');
        printArea.innerHTML = `
            <div style="font-family: 'Al-Jazeera-Arabic', sans-serif; direction: rtl; text-align: right; color: #111827; border: 2px solid #007AFF; border-radius: 12px; padding: 16px;">
                <div style="text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 10px; margin-bottom: 12px;">
                    <h2 style="margin: 0; font-size: 20px; color: #007AFF; font-weight: 800;">${window.escapeHtml(p2_appData.businessName || zainaAppName)}</h2>
                    <p style="margin: 4px 0 0; font-size: 16px; font-weight: 700;">سند قبض مالي (إيصال استلام دفعة)</p>
                    <p style="margin: 2px 0 0; font-size: 14px; color: #475569;">رقم السند: ${window.escapeHtml(p2_toEnglishDigits(pay.id))} | التاريخ: ${window.escapeHtml(p2_formatDisplayDate(pay.date))} ${window.escapeHtml(p2_toEnglishDigits(pay.time || ''))}</p>
                </div>
                <p style="font-size: 16px; margin: 6px 0;">استلمنا من السيد/ة: <strong>${window.escapeHtml(cust.name)}</strong></p>
                <p style="font-size: 16px; margin: 6px 0;">مبلغاً وقدره: <strong style="color: #059669; font-size: 18px;">${p2_formatMoney(pay.amount)}</strong></p>
                <p style="font-size: 16px; margin: 6px 0;">طريقة القبض: <strong>${window.escapeHtml(p2_getPaymentMethodLabel(pay.wallet))}</strong></p>
                <p style="font-size: 16px; margin: 6px 0;">وذلك عن: <strong>${window.escapeHtml(pay.note || 'دفعة من الحساب')}</strong></p>
                <div style="margin-top: 12px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 16px;">
                    <span>الرصيد الحالي:</span>
                    <strong style="color: ${(cust.balance || 0) > 0 ? '#e11d48' : '#059669'};">${p2_getCustomerBalanceText(p2_parseSafeFloat(cust.balance, 0))}</strong>
                </div>
            </div>
        `;
        printArea.classList.remove('hidden');
        setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
    }

    function p2_printCustomerStatement() {
        const cust = p2_getCustomers().find(c => c.id === p2_activeCustomerId);
        if (!cust) {
            p2_showToast('اختر زبوناً أولاً للطباعة', 'error');
            return;
        }
        const printArea = document.getElementById('unifiedPrintableArea');
        if (!printArea) return;
        const safeText = value => window.escapeHtml(p2_toEnglishDigits(value));
        const balance = p2_parseSafeFloat(cust.balance, 0);
        const creditLimit = p2_parseSafeFloat(cust.creditLimit, 0);
        const actions = p2_getCustomerHistory(cust);
        const fields = [
            ['الاسم', cust.name || '—'],
            ['الهاتف', cust.phone || '—', 'ltr'],
            ['العنوان', cust.address || '—'],
            ['تاريخ التسجيل', cust.createdDate ? p2_formatDisplayDate(cust.createdDate) : '—', 'ltr'],
            ['الرصيد الحالي', p2_getCustomerBalanceText(balance)],
            ['سقف الدين', creditLimit > 0 ? p2_formatMoney(creditLimit) : 'غير محدد'],
            ['ملاحظات', (cust.notes || '').trim() || 'لا توجد ملاحظات']
        ].map(([label, value, direction = 'auto']) => `
            <div style="min-width: 0;${label === 'ملاحظات' ? ' grid-column: 1 / -1;' : ''}">
                <dt style="font-size: 12px; color: #475569;">${label}</dt>
                <dd style="margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 700;"><bdi dir="${direction}">${safeText(value)}</bdi></dd>
            </div>
        `).join('');
        const rows = actions.map(action => {
            const invoice = action.kind === 'invoice';
            const receipt = action.kind === 'receipt';
            const change = invoice ? Math.round((action.total - action.paid) * 100) / 100 : (receipt ? -action.amount : action.amount);
            return `<tr style="break-inside: avoid; page-break-inside: avoid;">
                <td style="overflow-wrap: anywhere;">
                    ${safeText(action.title)}
                    ${action.id ? `<small style="display:block; color:#475569;">المرجع <bdi dir="ltr">${safeText(action.id)}</bdi></small>` : ''}
                    ${action.note ? `<small style="display:block; color:#475569; white-space:pre-wrap;">${safeText(action.note)}</small>` : ''}
                </td>
                <td style="vertical-align: top;"><bdi dir="ltr">${safeText(p2_formatDisplayDate(action.date))}</bdi>${action.time ? `<br><bdi dir="ltr">${safeText(action.time)}</bdi>` : ''}</td>
                <td><bdi dir="ltr">${invoice ? p2_formatMoney(action.total) : '—'}</bdi></td>
                <td><bdi dir="ltr">${invoice || receipt ? p2_formatMoney(invoice ? action.paid : action.amount) : '—'}</bdi></td>
                <td><bdi dir="ltr">${change > 0 ? '+' : ''}${p2_formatMoney(change)}</bdi></td>
            </tr>`;
        }).join('');

        printArea.innerHTML = `
            <article dir="rtl" style="font-family: Cairo, Tajawal, sans-serif; text-align: right; color: #111827;">
                <header style="border-bottom: 2px solid #0284c7; padding-bottom: 8px; margin-bottom: 12px;">
                    <h2 style="margin: 0; font-size: 20px; color: #075985;">كشف حساب زبون</h2>
                    <p style="margin: 2px 0 0;">${safeText(p2_appData.businessName || zainaAppName)} · <bdi dir="ltr">${p2_getWesternDateString()}</bdi></p>
                </header>
                <dl style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; padding: 10px; margin: 0 0 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px;">
                    ${fields}
                </dl>
                <h3 style="margin: 0 0 6px; font-size: 16px; break-after: avoid;">سجل كشف الحساب <small>(${p2_toEnglishDigits(actions.length)} حركة)</small></h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <thead style="display: table-header-group;">
                        <tr>${['الحركة', 'التاريخ والوقت', 'الإجمالي', 'المدفوع / المقبوض', 'أثرها على الرصيد']
                            .map(label => `<th scope="col" style="background:#e0f2fe; color:#075985;">${label}</th>`).join('')}</tr>
                    </thead>
                    <tbody>${rows || '<tr><td colspan="5" style="text-align:center;">لا توجد حركات مسجلة</td></tr>'}</tbody>
                </table>
            </article>
        `;
        printArea.classList.remove('hidden');
        setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
    }

    /* فرض الأرقام الإنجليزية الفورية عند الكتابة في جميع الحقول الرقمية والهواتف */
    document.addEventListener('input', (e) => {
        const el = e.target;
        if (!el || el.tagName !== 'INPUT') return;
        if (el.type === 'number' || el.type === 'tel' || el.inputMode === 'decimal') {
            const converted = p2_toEnglishDigits(el.value).replace(/[،٫]/g, '.');
            if (el.value !== converted) {
                el.value = converted;
            }
        }
    }, true);

    /* التهيئة عند التشغيل */
    async function p2_initModule() {
        /* clock managed by p1 */

        p2_appData = window.storeData;
        p2_initializeFirebaseCloud();

        const rDate = document.getElementById('p2_receiptDateInput');
        if (rDate) rDate.value = p2_getWesternDateString();

        p2_populateReceiptWallets();
        p2_renderDashboardStats();
        p2_renderCustomersList();

        document.addEventListener('click', () => p2_closeAllActionMenus());
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                p2_closeCustomerDetailModal();
                p2_closeSupplierDetailModal();
            }
        });
        window.addEventListener('resize', () => {
            p2_manualViewOverride = 'auto';
            p2_supplierViewOverride = 'auto';
            p2_applyHybridViewClasses();
        });
    }

    /* =========================================================================
       قسم الموردين وسندات الصرف المستقل (#p2_suppliersPanel)
       ========================================================================= */
    let p2_activeSupplierId = null;

    function p2_getSuppliers() {
        return (p2_appData.parties || []).filter(p => p.type === 'supplier' && p.id !== 'supp_walkin');
    }

    function p2_populateSupplierWallets() {
        const sel = document.getElementById('p2_supPayWallet');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '';
        (p2_appData.paymentMethods || []).filter(pm => !p2_isDebtPaymentMethod(pm)).forEach(pm => {
            const opt = document.createElement('option');
            opt.value = pm.id;
            opt.textContent = pm.name;
            sel.appendChild(opt);
        });
        if (prev && Array.from(sel.options).some(o => o.value === prev)) sel.value = prev;
    }

    function p2_renderSuppliersStats() {
        const sups = p2_getSuppliers();
        let owed = 0, owedCount = 0, credit = 0;
        sups.forEach(s => {
            const b = p2_parseSafeFloat(s.balance, 0);
            if (b > 0) { owed += b; owedCount++; }
            else if (b < 0) { credit += Math.abs(b); }
        });
        const oEl = document.getElementById('p2_supStatOwed');
        const ocEl = document.getElementById('p2_supStatOwedCount');
        const cEl = document.getElementById('p2_supStatCredit');
        const tcEl = document.getElementById('p2_supStatTotalCount');
        if (oEl) oEl.textContent = `${p2_formatMoney(owed)}`;
        if (ocEl) ocEl.textContent = `${p2_toEnglishDigits(owedCount)} مورد له مستحقات`;
        if (cEl) cEl.textContent = `${p2_formatMoney(credit)}`;
        if (tcEl) tcEl.textContent = `${p2_toEnglishDigits(sups.length)} مورد مسجل`;
    }

    function p2_openCustomerDetailModal(custId) {
        p2_selectCustomer(custId);
        const modal = document.getElementById('p2_customerDetailModal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.scrollTop = 0;
        }
    }

    function p2_closeCustomerDetailModal() {
        document.getElementById('p2_customerDetailModal')?.classList.add('hidden');
    }

    function p2_openSupplierDetailModal(supId) {
        p2_selectSupplier(supId);
        const modal = document.getElementById('p2_supplierDetailModal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.scrollTop = 0;
        }
    }

    function p2_closeSupplierDetailModal() {
        document.getElementById('p2_supplierDetailModal')?.classList.add('hidden');
    }

    async function p2_deleteSupplierById(supId) {
        const sup = p2_getSuppliers().find(s => s.id === supId);
        if (!sup) return p2_showToast('اختر مورداً أولاً للحذف', 'error');
        const hasBalance = Math.abs(parseFloat(sup.balance) || 0) > 0.0001;
        const hasPayments = (sup.payments || []).length > 0;
        const hasInvoices = (p2_appData.invoices || []).some(inv => inv.partyId === sup.id);
        if (hasBalance || hasPayments || hasInvoices) {
            window.appAlert('لا يمكن الحذف لوجود ديون أو قيود مالية أو حركات مرتبطة بهذا السجل', 'error');
            return;
        }
        if (!(await window.appConfirm(`هل أنت متأكد من الحذف؟ سيتم حذف المورد "${sup.name}" نهائياً.`))) return;
        p2_appData.parties = (p2_appData.parties || []).filter(p => p.id !== sup.id);
        if (p2_activeSupplierId === sup.id) {
            p2_activeSupplierId = null;
            p2_closeSupplierDetailModal();
        }
        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        p2_initSuppliers();
        p2_showToast('تم حذف المورد بنجاح');
    }

    function p2_renderSuppliersList() {
        const cont = document.getElementById('p2_suppliersListContainer');
        if (!cont) return;
        p2_applyHybridViewClasses();
        const q = (document.getElementById('p2_supSearchInput')?.value || '').trim().toLowerCase();
        const list = p2_getSuppliers().filter(s =>
            !q || (s.name || '').toLowerCase().includes(q) || (s.phone || '').includes(q)
        );
        if (list.length === 0) {
            cont.innerHTML = '<div class="text-center py-8 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 font-bold">لا يوجد موردون مسجلون</div>';
            p2_updateSupplierHeaderActions();
            return;
        }
        const rowsHtml = list.map(s => {
            const b = p2_parseSafeFloat(s.balance, 0);
            const phoneDisplay = p2_toEnglishDigits(s.phone || 'بدون هاتف');
            const vouchersCount = p2_toEnglishDigits((s.payments || []).length);
            const balHtml = b > 0
                ? `<span class="font-extrabold text-rose-600 font-mono" lang="en">+${p2_formatMoney(b)} (علينا)</span>`
                : (b < 0 ? `<span class="font-extrabold text-emerald-700 font-mono" lang="en">${p2_formatMoney(Math.abs(b))} (لنا)</span>`
                : `<span class="font-bold text-slate-500 font-mono" lang="en">0</span>`);
            return `
                <tr data-record-id="${window.escapeHtml(s.id)}" tabindex="0" onclick="p2_selectSupplierRow(this.dataset.recordId)" ondblclick="p2_openSupplierDetailModal(this.dataset.recordId)" onkeydown="if(event.key==='Enter') this.click()" class="cursor-pointer transition-colors">
                    <td class="p2_card_main_col">
                        <div class="flex items-center justify-between gap-2">
                            <span class="font-bold text-[#0F172A] hover:text-sky-600 truncate transition">${window.escapeHtml(s.name)}</span>
                            <div class="p2_mobile_only_meta text-left shrink-0 text-xs">${balHtml}</div>
                        </div>
                        <div class="p2_mobile_only_meta flex items-center justify-between text-xs text-slate-500 mt-1">
                            <span dir="ltr">${window.escapeHtml(phoneDisplay)}</span>
                            <span>${vouchersCount} سند صرف</span>
                        </div>
                    </td>
                    <td class="p2_desktop_only_cell text-[#111827] whitespace-nowrap font-mono" dir="ltr">${window.escapeHtml(phoneDisplay)}</td>
                    <td class="p2_desktop_only_cell whitespace-nowrap text-xs">${balHtml}</td>
                    <td class="p2_desktop_only_cell text-[#111827] whitespace-nowrap">${vouchersCount} سند</td>
                </tr>
            `;
        }).join('');

        cont.innerHTML = `
            <div class="p2_table_wrapper">
                <table class="p2_hybrid_table">
                    <thead>
                        <tr>
                            <th class="min-w-[160px]">اسم المورد</th>
                            <th>رقم الهاتف</th>
                            <th>الرصيد</th>
                            <th>سندات الصرف</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;
        p2_updateSupplierHeaderActions();
    }

    function p2_updateSupplierHeaderActions() {
        const hasSel = p2_syncDirectorySelection('p2_suppliersListContainer', p2_activeSupplierId);
        ['p2_supActOpen', 'p2_supActEdit', 'p2_supActDelete'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.disabled = !hasSel;
        });
    }

    function p2_selectSupplierRow(supId) {
        p2_activeSupplierId = supId;
        p2_updateSupplierHeaderActions();
        p2_openSupplierQuickModal(supId);
    }

    function p2_openSupplierQuickModal(supId) {
        const sup = p2_getSuppliers().find(s => s.id === supId);
        const modal = document.getElementById('p2_supplierQuickModal');
        const body = document.getElementById('p2_supQuickBody');
        const titleEl = document.getElementById('p2_supQuickModalTitle');
        if (!sup || !modal || !body) return;

        p2_activeSupplierId = sup.id;
        if (titleEl) titleEl.textContent = sup.name || 'تفاصيل المورد';

        const bal = p2_parseSafeFloat(sup.balance, 0);
        const balText = bal > 0
            ? `+${p2_formatMoney(bal)} (علينا)`
            : (bal < 0 ? `${p2_formatMoney(Math.abs(bal))} (لنا)` : '0 (متوازن)');
        const balCls = bal > 0 ? 'text-rose-600' : (bal < 0 ? 'text-emerald-700' : 'text-slate-700');

        body.innerHTML = `
            <div class="grid grid-cols-2 gap-2.5 text-sm">
                <div class="p2_quick_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الاسم</div>
                    <div class="text-slate-900 font-semibold">${window.escapeHtml(sup.name || '')}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الهاتف</div>
                    <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(p2_toEnglishDigits(sup.phone || '—'))}</div>
                </div>
                <div class="p2_quick_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">الرصيد</div>
                    <div class="font-mono ${balCls}" lang="en">${window.escapeHtml(balText)}</div>
                </div>
                <div class="p2_quick_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">تاريخ التسجيل</div>
                    <div class="font-mono text-slate-800" dir="ltr">${window.escapeHtml(p2_toEnglishDigits(sup.createdDate || '—'))}</div>
                </div>
                <div class="p2_quick_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                    <div class="text-xs text-slate-500 mb-0.5">ملاحظات</div>
                    <div class="text-slate-700">${window.escapeHtml((sup.notes || '').trim() || 'لا توجد ملاحظات')}</div>
                </div>
            </div>
        `;
        modal.classList.remove('hidden');
    }

    function p2_closeSupplierQuickModal() {
        document.getElementById('p2_supplierQuickModal')?.classList.add('hidden');
    }

    function p2_openSelectedSupplierDetail() {
        if (p2_activeSupplierId) p2_openSupplierDetailModal(p2_activeSupplierId);
    }

    function p2_editSelectedSupplier() {
        if (p2_activeSupplierId && typeof window.pur_openNewSupplierModal === 'function') {
            window.pur_openNewSupplierModal(p2_activeSupplierId);
        }
    }

    function p2_deleteSelectedSupplier() {
        if (p2_activeSupplierId) p2_deleteSupplierById(p2_activeSupplierId);
    }

    function p2_selectSupplier(supId) {
        const sup = p2_getSuppliers().find(s => s.id === supId);
        if (!sup) return;
        p2_activeSupplierId = sup.id;
        const nEl = document.getElementById('p2_activeSupplierName');
        const pEl = document.getElementById('p2_activeSupplierPhone');
        const bEl = document.getElementById('p2_activeSupplierBalance');
        if (nEl) nEl.textContent = sup.name;
        if (pEl) pEl.textContent = p2_toEnglishDigits(sup.phone || 'بدون هاتف');
        const bal = p2_parseSafeFloat(sup.balance, 0);
        if (bEl) {
            bEl.textContent = bal > 0 ? `+${p2_formatMoney(bal)} (علينا)` : (bal < 0 ? `${p2_formatMoney(Math.abs(bal))} (لنا)` : '0');
            bEl.className = `font-extrabold font-mono text-base ${bal > 0 ? 'text-rose-600' : (bal < 0 ? 'text-emerald-700' : 'text-slate-600')}`;
        }
        p2_renderSuppliersList();
        p2_renderSupplierStatement();
    }

    function p2_renderSupplierStatement() {
        const listEl = document.getElementById('p2_supStatementList');
        const countEl = document.getElementById('p2_supMovementsCount');
        if (!listEl) return;
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) {
            listEl.innerHTML = '<div class="text-center py-6 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">اختر مورداً لعرض كشف الحساب</div>';
            if (countEl) countEl.textContent = '0 حركة';
            return;
        }
        const dFrom = document.getElementById('p2_supDateFrom')?.value || '';
        const dTo = document.getElementById('p2_supDateTo')?.value || '';
        const inRange = (dt) => (!dFrom || !dt || dt >= dFrom) && (!dTo || !dt || dt <= dTo);

        const movements = [];
        if (p2_parseSafeFloat(sup.initialBalance, 0) > 0) {
            movements.push({
                kind: 'initial',
                date: sup.createdDate || '2026-11-29',
                timestamp: sup.createdAt || 0,
                title: 'رصيد افتتاحي مستحق للمورد',
                amount: p2_parseSafeFloat(sup.initialBalance, 0)
            });
        }
        (p2_appData.invoices || []).filter(i => i.type === 'purchase' && i.partyId === sup.id && inRange(i.date)).forEach(inv => {
            movements.push({
                kind: 'purchase',
                date: inv.date,
                time: inv.time || '',
                timestamp: inv.timestamp || 0,
                title: `فاتورة شراء #${p2_toEnglishDigits(inv.id)}`,
                total: p2_parseSafeFloat(inv.totalAmount ?? inv.total, 0),
                paid: p2_parseSafeFloat(inv.paidAmount ?? inv.paid, 0)
            });
        });
        (sup.payments || []).filter(pay => inRange(pay.date)).forEach(pay => {
            movements.push({
                kind: 'payment',
                id: pay.id,
                date: pay.date,
                time: pay.time || '',
                timestamp: pay.timestamp || 0,
                title: `${pay.note || 'سند صرف'} (${p2_getPaymentMethodLabel(pay.wallet)})`,
                amount: p2_parseSafeFloat(pay.amount, 0)
            });
        });
        movements.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        if (countEl) countEl.textContent = `${p2_toEnglishDigits(movements.length)} حركة`;
        if (movements.length === 0) {
            listEl.innerHTML = '<div class="text-center py-6 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">لا توجد حركات مسجلة</div>';
            return;
        }
        listEl.innerHTML = movements.map(m => {
            if (m.kind === 'initial') {
                return `<div class="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                    <div class="min-w-0"><span class="font-bold text-amber-800 block break-words text-xs">${window.escapeHtml(m.title)}</span><span class="text-xs text-slate-500" dir="ltr">${p2_formatDisplayDate(m.date)}</span></div>
                    <span class="font-bold text-rose-600 font-mono text-xs">+${p2_formatMoney(m.amount)}</span>
                </div>`;
            }
            if (m.kind === 'purchase') {
                const rem = Math.max(0, Math.round((m.total - m.paid) * 100) / 100);
                return `<div class="p-2.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                    <div class="min-w-0"><span class="font-bold text-[#0F172A] block break-words text-xs">${window.escapeHtml(m.title)}</span><span class="text-xs text-slate-500" dir="ltr">${p2_formatDisplayDate(m.date)}</span></div>
                    <div class="text-left text-xs"><span class="font-bold block">${p2_formatMoney(m.total)}</span><span class="${rem > 0 ? 'text-rose-600' : 'text-emerald-700'} font-bold">${rem > 0 ? 'متبقي: +' + p2_formatMoney(rem) + '' : 'مدفوع'}</span></div>
                </div>`;
            }
            return `<div class="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <span class="font-bold text-emerald-800 block break-words text-xs">${window.escapeHtml(m.title)}</span>
                    <div class="flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-500 mt-0.5">
                        <span dir="ltr">${p2_formatDisplayDate(m.date)}</span>
                        <span class="font-bold text-emerald-700 font-mono">-${p2_formatMoney(m.amount)}</span>
                    </div>
                </div>
                <div class="shrink-0 flex items-center gap-1.5">
                    <button type="button" onclick="p2_printSingleSupplierVoucher('${sup.id}', '${m.id}')" class="w-9 h-9 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs inline-flex items-center justify-center transition" title="طباعة السند" aria-label="طباعة السند"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg></button>
                    <button type="button" onclick="p2_cancelSupplierVoucher('${sup.id}', '${m.id}')" class="w-9 h-9 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 shadow-xs inline-flex items-center justify-center transition" title="إلغاء السند" aria-label="إلغاء السند"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>
                </div>
            </div>`;
        }).join('');
    }

    function p2_recordSupplierPayment() {
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) return p2_showToast('اختر مورداً أولاً', 'error');
        const amount = p2_parseSafeFloat(document.getElementById('p2_supPayAmount')?.value, 0);
        const wallet = document.getElementById('p2_supPayWallet')?.value || 'cash';
        const date = document.getElementById('p2_supPayDate')?.value || p2_getWesternDateString();
        const note = (document.getElementById('p2_supPayNote')?.value || '').trim() || 'سند صرف سداد مورد';
        if (amount <= 0) return p2_showToast('يرجى إدخال مبلغ صحيح', 'error');

        const currentSupDebt = p2_parseSafeFloat(sup.balance, 0);
        if (currentSupDebt <= 0) {
            if (typeof window.appAlert === 'function') {
                window.appAlert('لا يوجد دين مستحق لهذا المورد لتسجيل سند صرف.', 'error');
            } else {
                p2_showToast('لا يوجد دين مستحق لهذا المورد', 'error');
            }
            return;
        }
        if (amount > currentSupDebt + 0.0001) {
            if (typeof window.appAlert === 'function') {
                window.appAlert(`المبلغ المدخل (${p2_formatMoney(amount)}) أكبر من الدين المستحق للمورد (${p2_formatMoney(currentSupDebt)}).`, 'error');
            } else {
                p2_showToast('المبلغ المدخل أكبر من الدين المستحق', 'error');
            }
            return;
        }

        if (wallet !== 'cash' && typeof window.getWalletCurrentBalance === 'function') {
            const avail = window.getWalletCurrentBalance(wallet, p2_appData);
            if (amount > avail + 0.0001) {
                return p2_showToast(`رصيد المحفظة غير كافٍ (المتاح: ${p2_formatMoney(avail)})`, 'error');
            }
        }
        if (!Array.isArray(sup.payments)) sup.payments = [];
        sup.payments.unshift({
            id: 'SPAY_' + Date.now(),
            amount: Math.round(amount * 100) / 100,
            wallet,
            date,
            time: p2_getWesternTimeString(),
            timestamp: Date.now(),
            note,
            type: 'payment'
        });
        sup.balance = Math.round(((p2_parseSafeFloat(sup.balance, 0)) - amount) * 100) / 100;
        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
        document.getElementById('p2_supPayAmount').value = '';
        document.getElementById('p2_supPayNote').value = '';
        p2_renderSuppliersStats();
        p2_selectSupplier(sup.id);
        p2_showToast('تم تسجيل سند الصرف وتحديث رصيد المورد');
    }

    function p2_printSupplierStatement() {
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) return p2_showToast('اختر مورداً أولاً للطباعة', 'error');
        const printArea = document.getElementById('unifiedPrintableArea');
        if (!printArea) return;
        const rows = (sup.payments || []).map(p => `
            <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px;">${window.escapeHtml(p.note || 'سند صرف')} (${window.escapeHtml(p2_getPaymentMethodLabel(p.wallet))})</td>
                <td style="padding: 8px;" dir="ltr">${window.escapeHtml(p2_formatDisplayDate(p.date))}</td>
                <td style="padding: 8px; text-align: left; color: #059669; font-weight: 700;">-${p2_formatMoney(p.amount)}</td>
            </tr>
        `).join('');
        printArea.innerHTML = `
            <div style="font-family: 'Cairo','Tajawal',sans-serif; direction: rtl; text-align: right; color: #0f172a;">
                <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 10px; margin-bottom: 12px;">
                    <h2 style="margin: 0; font-size: 20px; color: #0284c7; font-weight: 800;">${window.escapeHtml(p2_appData.businessName || 'مقهى زينة')}</h2>
                    <p style="margin: 4px 0 0; font-size: 16px; font-weight: 700;">كشف حساب مورد: ${window.escapeHtml(sup.name)} (${window.escapeHtml(p2_toEnglishDigits(sup.phone || 'بدون هاتف'))})</p>
                </div>
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 12px; display: flex; justify-content: space-between; font-size: 16px;">
                    <span>الرصيد المستحق للمورد:</span>
                    <strong style="color: ${(sup.balance || 0) > 0 ? '#e11d48' : '#059669'};">${p2_formatMoney(sup.balance || 0)}</strong>
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <thead><tr style="background: #f1f5f9;"><th style="padding: 8px; text-align: right;">البيان</th><th style="padding: 8px; text-align: right;">التاريخ</th><th style="padding: 8px; text-align: left;">المبلغ المصروف</th></tr></thead>
                    <tbody>${rows || '<tr><td colspan="3" style="padding:10px; text-align:center;">لا توجد سندات صرف مسجلة</td></tr>'}</tbody>
                </table>
            </div>
        `;
        printArea.classList.remove('hidden');
        setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
    }

    function p2_initSuppliers() {
        if (typeof window.syncModuleFromLocalStore === 'function') {
            p2_appData = window.syncModuleFromLocalStore(p2_appData);
        }
        const dInp = document.getElementById('p2_supPayDate');
        if (dInp && !dInp.value) dInp.value = p2_getWesternDateString();
        p2_populateSupplierWallets();
        p2_renderSuppliersStats();
        p2_renderSuppliersList();
        const sups = p2_getSuppliers();
        if (p2_activeSupplierId && sups.some(s => s.id === p2_activeSupplierId)) {
            p2_selectSupplier(p2_activeSupplierId);
        } else {
            p2_renderSupplierStatement();
        }
    }

    function p2_fillFullSupplierDebt() {
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) return p2_showToast('اختر مورداً أولاً', 'error');
        const owed = Math.max(0, p2_parseSafeFloat(sup.balance, 0));
        if (owed <= 0) return p2_showToast('لا يوجد دين مستحق لهذا المورد', 'error');
        const inp = document.getElementById('p2_supPayAmount');
        if (inp) inp.value = owed;
    }

    function p2_openEditSupplierModal() {
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) return p2_showToast('اختر مورداً أولاً للتعديل', 'error');
        if (typeof window.pur_openNewSupplierModal === 'function') {
            window.pur_openNewSupplierModal(sup.id);
        }
    }

    async function p2_deleteActiveSupplier() {
        const sup = p2_getSuppliers().find(s => s.id === p2_activeSupplierId);
        if (!sup) return p2_showToast('اختر مورداً أولاً للحذف', 'error');
        const hasBalance = Math.abs(parseFloat(sup.balance) || 0) > 0.0001;
        const hasPayments = (sup.payments || []).length > 0;
        const hasInvoices = (p2_appData.invoices || []).some(inv => inv.partyId === sup.id);
        if (hasBalance || hasPayments || hasInvoices) {
            window.appAlert('لا يمكن الحذف لوجود ديون أو قيود مالية أو حركات مرتبطة بهذا السجل', 'error');
            return;
        }
        if (!(await window.appConfirm(`هل أنت متأكد من الحذف؟ سيتم حذف المورد "${sup.name}" نهائياً.`))) return;
        p2_appData.parties = (p2_appData.parties || []).filter(p => p.id !== sup.id);
        p2_activeSupplierId = null;
        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        p2_initSuppliers();
        p2_showToast('تم حذف المورد بنجاح');
    }

    function p2_printSingleSupplierVoucher(supId, payId) {
        const sup = p2_getSuppliers().find(s => s.id === supId);
        const pay = (sup?.payments || []).find(p => p.id === payId);
        if (!sup || !pay) return;
        const printArea = document.getElementById('unifiedPrintableArea');
        if (!printArea) return;
        printArea.innerHTML = `
            <div style="font-family: 'Cairo','Tajawal',sans-serif; direction: rtl; text-align: right; color: #0f172a; border: 2px solid #0284c7; border-radius: 12px; padding: 16px;">
                <div style="text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 10px; margin-bottom: 12px;">
                    <h2 style="margin: 0; font-size: 20px; color: #0284c7; font-weight: 800;">${window.escapeHtml(p2_appData.businessName || 'مقهى زينة')}</h2>
                    <p style="margin: 4px 0 0; font-size: 16px; font-weight: 700;">سند صرف مالي لمورد</p>
                    <p style="margin: 2px 0 0; font-size: 13px; color: #475569;">رقم السند: ${window.escapeHtml(p2_toEnglishDigits(pay.id))} | التاريخ: ${window.escapeHtml(p2_formatDisplayDate(pay.date))} ${window.escapeHtml(p2_toEnglishDigits(pay.time || ''))}</p>
                </div>
                <p style="font-size: 15px; margin: 6px 0;">صرفنا إلى المورد: <strong>${window.escapeHtml(sup.name)}</strong></p>
                <p style="font-size: 15px; margin: 6px 0;">مبلغاً وقدره: <strong style="color: #059669; font-size: 17px;">${p2_formatMoney(pay.amount)}</strong></p>
                <p style="font-size: 15px; margin: 6px 0;">من محفظة / صندوق: <strong>${window.escapeHtml(p2_getPaymentMethodLabel(pay.wallet))}</strong></p>
                <p style="font-size: 15px; margin: 6px 0;">البيان: <strong>${window.escapeHtml(pay.note || 'سند صرف')}</strong></p>
                <div style="margin-top: 12px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 15px;">
                    <span>الرصيد المتبقي للمورد:</span>
                    <strong style="color: ${(sup.balance || 0) > 0 ? '#e11d48' : '#059669'};">${p2_formatMoney(sup.balance || 0)}</strong>
                </div>
            </div>
        `;
        printArea.classList.remove('hidden');
        setTimeout(() => { window.print(); printArea.classList.add('hidden'); }, 100);
    }

    async function p2_cancelSupplierVoucher(supId, payId) {
        const sup = p2_getSuppliers().find(s => s.id === supId);
        const pay = (sup?.payments || []).find(p => p.id === payId);
        if (!sup || !pay) return;
        if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ سيتم إلغاء حركة المورد وإعادة احتساب أثرها على الرصيد والمحفظة.'))) return;
        sup.payments = (sup.payments || []).filter(p => p.id !== payId);
        const reverseEffect = ['receipt_in', 'debt_increase'].includes(pay.type) ? -1 : 1;
        sup.balance = Math.round((p2_parseSafeFloat(sup.balance, 0) + reverseEffect * p2_parseSafeFloat(pay.amount, 0)) * 100) / 100;
        p2_appData.hasUnsavedChanges = true;
        p2_saveData();
        if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
        p2_renderSuppliersStats();
        p2_selectSupplier(sup.id);
        p2_showToast('تم إلغاء حركة المورد وتحديث الرصيد');
    }

    window.p2_initSuppliers = p2_initSuppliers;
    window.p2_renderSuppliersList = p2_renderSuppliersList;
    window.p2_selectSupplier = p2_selectSupplier;
    window.p2_renderSupplierStatement = p2_renderSupplierStatement;
    window.p2_recordSupplierPayment = p2_recordSupplierPayment;
    window.p2_printSupplierStatement = p2_printSupplierStatement;
    window.p2_fillFullSupplierDebt = p2_fillFullSupplierDebt;
    window.p2_openEditSupplierModal = p2_openEditSupplierModal;
    window.p2_deleteActiveSupplier = p2_deleteActiveSupplier;
    window.p2_printSingleSupplierVoucher = p2_printSingleSupplierVoucher;
    window.p2_cancelSupplierVoucher = p2_cancelSupplierVoucher;
    window.p2_openCustomerDetailModal = p2_openCustomerDetailModal;
    window.p2_closeCustomerDetailModal = p2_closeCustomerDetailModal;
    window.p2_openSupplierDetailModal = p2_openSupplierDetailModal;
    window.p2_closeSupplierDetailModal = p2_closeSupplierDetailModal;
    window.p2_deleteSupplierById = p2_deleteSupplierById;
    window.p2_selectCustomerRow = p2_selectCustomerRow;
    window.p2_openCustomerQuickModal = p2_openCustomerQuickModal;
    window.p2_closeCustomerQuickModal = p2_closeCustomerQuickModal;
    window.p2_toggleCustomerFavoriteFromQuickModal = p2_toggleCustomerFavoriteFromQuickModal;
    window.p2_openSelectedCustomerDetail = p2_openSelectedCustomerDetail;
    window.p2_editSelectedCustomer = p2_editSelectedCustomer;
    window.p2_deleteSelectedCustomer = p2_deleteSelectedCustomer;
    window.p2_selectSupplierRow = p2_selectSupplierRow;
    window.p2_openSupplierQuickModal = p2_openSupplierQuickModal;
    window.p2_closeSupplierQuickModal = p2_closeSupplierQuickModal;
    window.p2_openSelectedSupplierDetail = p2_openSelectedSupplierDetail;
    window.p2_editSelectedSupplier = p2_editSelectedSupplier;
    window.p2_deleteSelectedSupplier = p2_deleteSelectedSupplier;

