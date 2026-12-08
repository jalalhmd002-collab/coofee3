// === p4 JS ===

        /* =====================================================================
           Quarter 4 (p4_) — Core Storage, Firebase, Reports, Partners & Settings
           ===================================================================== */

        const p4_IDB_NAME = 'ABU_HAZEM_COMMERCIAL_IDB';
        const p4_IDB_STORE = 'commercial_store_data';
        const p4_CLOUD_OWNER_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1';
        const p4_CLOUD_CHUNK_BYTES = 700 * 1024;

        const p4_FIREBASE_CONFIG = null;

        const p4_defaultData = {
            businessName: zainaAppName,
            welcomeCard: {
                title: zainaAppName,
                subtitle: 'قائمة الدخل وتوزيع أرباح الشركاء وإعدادات النسخ الاحتياطي',
                note: 'أهلاً بكم في مقهى زينة'
            },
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
                { id: 'cust_walkin', name: 'زبون عابر', type: 'customer', phone: '', notes: '', balance: 0, payments: [], createdAt: Date.now(), createdDate: '2026-11-29' },
                { id: 'supp_walkin', name: 'مورد عابر / نقدي', type: 'supplier', phone: '', notes: '', balance: 0, payments: [], createdAt: Date.now(), createdDate: '2026-11-29' }
            ],
            products: [],
            invoices: [],
            expenses: [],
            deposits: [],
            stockAdjustments: [],
            damaged: [],
            salaries: [],
            partners: [],
            processedMobileCloudBatches: [],
            hasUnsavedChanges: false,
            importedBackupFileName: ''
        };

        let p4_appData = window.storeData;
        let p4_idbDatabase = null;
        let p4_isSessionAuthenticated = false;
        let p4_isResettingData = false;
        let p4_activeTab = 'reports';
        let p4_hybridMode = 'auto'; // 'auto' | 'table' | 'cards'

        let p4_firebaseAuth = null;
        let p4_firestoreDb = null;
        let p4_firebaseAuthFunctions = null;
        let p4_firestoreFunctions = null;
        let p4_cloudUser = null;
        let p4_cloudHydrationComplete = false;
        let p4_cloudStartupComplete = false;
        let p4_cloudInitialAuthResolved = false;
        let p4_cloudAuthChangePromise = Promise.resolve();
        let p4_cloudSaveTimer = null;
        let p4_cloudLastSavedSignature = null;
        let p4_cloudPendingSignature = null;
        let p4_cloudLastError = '';

        /* Western Numerals (0-9) & Number Helpers */
        function p4_toEnglishDigits(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
                .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
        }

        function p4_parseSafeFloat(val, defaultVal = 0) {
            if (val === null || val === undefined) return defaultVal;
            const cleaned = p4_toEnglishDigits(String(val)).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
            const parsed = parseFloat(cleaned);
            return Number.isNaN(parsed) ? defaultVal : parsed;
        }

        function p4_formatMoney(val) {
            const num = Math.round(p4_parseSafeFloat(val, 0) * 100) / 100;
            return new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
        }

        function p4_escapeHtml(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function p4_getWesternDateString(date) {
            const d = new Date(date);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return p4_toEnglishDigits(`${year}-${month}-${day}`);
        }

        function p4_getWesternTimeString(date) {
            const d = new Date(date);
            let hours = d.getHours();
            const minutes = String(d.getMinutes()).padStart(2, '0');
            const isPm = hours >= 12;
            hours = hours % 12 || 12;
            return p4_toEnglishDigits(`${String(hours).padStart(2, '0')}:${minutes}`) + ' ' + (isPm ? 'PM' : 'AM');
        }

        function p4_formatDisplayDate(dateStr) {
            return window.formatStoreDisplayDate(dateStr);
        }

        function p4_showToast(msg, type = null) {
            const toast = document.getElementById('unifiedCustomToast');
            if (!toast) return;
            const text = document.getElementById('unifiedCustomToastText');
            const icon = document.getElementById('unifiedCustomToastIcon');
            const lower = String(msg || '');
            const isError = type === 'error' || (!type && (
                lower.includes('خطأ') || lower.includes('تعذر') || lower.includes('فشل') ||
                lower.includes('غير صحيح') || lower.includes('غير صالح') || lower.includes('يرجى') ||
                lower.includes('لا يكفي') || lower.includes('لا يمكن')
            ));
            toast.className = isError
                ? 'fixed bottom-20 md:bottom-6 inset-x-4 z-[3000] max-w-md mx-auto px-4 py-3 rounded-xl shadow-xl text-center text-base font-bold bg-rose-600 text-white border border-rose-700'
                : 'fixed bottom-20 md:bottom-6 inset-x-4 z-[3000] max-w-md mx-auto px-4 py-3 rounded-xl shadow-xl text-center text-base font-bold bg-emerald-600 text-white border border-emerald-700';
            if (text) text.textContent = p4_toEnglishDigits(msg);
            icon?.replaceChildren();
            toast.classList.remove('hidden');
            if (window.p4_toastTimer) clearTimeout(window.p4_toastTimer);
            window.p4_toastTimer = setTimeout(() => toast.classList.add('hidden'), 1000);
        }

        /* =====================================================================
           Hybrid Responsive Mode & Three-Dots Row Menu (p4_)
           ===================================================================== */
        function p4_initHybridDisplayMode() {
            p4_hybridMode = 'auto';
            p4_applyHybridDisplayMode();
        }

        function p4_toggleHybridDisplayMode() {
            const isCurrentlyCard = p4_isCardViewActive();
            p4_hybridMode = isCurrentlyCard ? 'table' : 'cards';
            p4_applyHybridDisplayMode();
        }

        function p4_isCardViewActive() {
            if (p4_hybridMode === 'cards') return true;
            if (p4_hybridMode === 'table') return false;
            return window.innerWidth <= 768;
        }

        function p4_applyHybridDisplayMode() {
            const cardActive = p4_isCardViewActive();
            document.querySelectorAll('.p4_hybrid_scroll').forEach(box => {
                box.classList.toggle('p4_force_cards', p4_hybridMode === 'cards');
                box.classList.toggle('p4_force_table', p4_hybridMode === 'table');
            });
            const labelText = cardActive ? 'بطاقات' : 'جدول';
            const headerLabel = document.getElementById('p4_headerViewToggleLabel');
            if (headerLabel) headerLabel.textContent = `عرض: ${labelText}`;
            document.querySelectorAll('.p4_mode_btn_text').forEach(el => {
                el.textContent = labelText;
            });
        }

        function p4_openRowMenu(anchorBtn, items) {
            const menu = document.getElementById('p4_rowActionMenu');
            if (!menu) return;
            if (menu.parentElement !== document.body) {
                document.body.appendChild(menu);
            }
            menu.innerHTML = '';
            items.forEach(item => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = `p4_row_menu_item${item.danger ? ' is-danger' : ''}`;
                b.textContent = item.label;
                b.onclick = (e) => {
                    e.stopPropagation();
                    p4_closeAllRowMenus();
                    if (typeof item.onClick === 'function') item.onClick();
                };
                menu.appendChild(b);
            });
            menu.classList.remove('hidden');
            const rect = anchorBtn.getBoundingClientRect();
            const menuWidth = 190;
            const leftPos = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.left));
            const topPos = Math.min(window.innerHeight - 160, rect.bottom + 6);
            menu.style.left = `${leftPos}px`;
            menu.style.top = `${Math.max(12, topPos)}px`;
        }

        function p4_closeAllRowMenus() {
            const menu = document.getElementById('p4_rowActionMenu');
            if (menu) menu.classList.add('hidden');
        }

        function p4_enableRowSelection(row, select) {
            row.tabIndex = 0;
            row.setAttribute('aria-selected', 'false');
            row.onclick = select;
            row.onkeydown = (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    row.click();
                }
            };
        }

        window.p4_openSelectedTopProductMenu = function(anchorBtn) {
            const st = window._p4_lastSelTopProd;
            if (!st || !anchorBtn) return;
            p4_openRowMenu(anchorBtn, [
                {
                    label: 'تحليل حركة الصنف',
                    onClick: () => p4_openProductSalesAnalysisModal(st.name, st.productId)
                }
            ]);
        };

        window.p4_openSelectedInvoiceMenu = function(anchorBtn) {
            const invId = window._p4_lastSelInvId;
            if (!invId || !anchorBtn) return;
            p4_openRowMenu(anchorBtn, [
                {
                    label: 'طباعة الفاتورة',
                    onClick: () => p4_printSavedInvoice(invId)
                },
                {
                    label: 'إلغاء وحذف الفاتورة',
                    danger: true,
                    onClick: () => p4_cancelAndDeleteInvoice(invId)
                }
            ]);
        };

        /* =====================================================================
           Navigation & Header Clock
           ===================================================================== */
        function p4_switchTab(tabId) {
            p4_activeTab = tabId;
            p4_closeAllRowMenus();
            ['reports', 'partners', 'settings'].forEach(t => {
                const sec = document.getElementById(`p4_tab-${t}`);
                if (sec) sec.classList.toggle('hidden', t !== tabId);

                const navBtn = document.getElementById(`p4_nav-${t}`);
                if (navBtn) navBtn.classList.toggle('is-active', t === tabId);

                const mobBtn = document.getElementById(`p4_mobNav_${t}`);
                if (mobBtn) mobBtn.classList.toggle('is-active', t === tabId);
            });

            if (tabId === 'reports') p4_updateReportData();
            if (tabId === 'partners') p4_renderPartnersSection();
            if (tabId === 'settings') {
                p4_syncSecuritySettingsUI();
                p4_updateWelcomeCardUI();
                p4_renderTablesSettingsList();
                p4_renderSecureRestorePointsList();
                p4_updateImportedBackupFileNameUI();
            }
            p4_updateSidebarCashBalance();
            p4_applyHybridDisplayMode();
        }

        function p4_startHeaderClock() {
            const tick = () => {
                const now = new Date();
                const dEl = null /* unifiedDate managed by p1 */;
                const cEl = null /* unifiedClock managed by p1 */;
                if (dEl) dEl.textContent = p4_getWesternDateString(now);
                if (cEl) cEl.textContent = p4_getWesternTimeString(now);
            };
            tick();
            setInterval(tick, 1000);
        }

        /* =====================================================================
           Financial & Wallet Calculations
           ===================================================================== */
        function p4_isDebtPaymentMethod(pmOrId) {
            if (!pmOrId) return false;
            const pm = typeof pmOrId === 'object'
                ? pmOrId
                : (p4_appData.paymentMethods || []).find(p => p.id === pmOrId);
            if (pm) {
                const name = String(pm.name || '').trim().toLowerCase();
                return pm.id === 'debt' || name.includes('دين') || name.includes('آجل') || name.includes('اجل') || name.includes('على الحساب');
            }
            return pmOrId === 'debt';
        }

        function p4_isCashWallet(walletId, data = p4_appData) {
            if (walletId === 'cash') return true;
            const pm = (data.paymentMethods || []).find(p => p.id === walletId);
            if (!pm) return false;
            const name = String(pm.name || '').toLowerCase();
            return name.includes('كاش') || name.includes('نقدي') || name.includes('cash');
        }

        function p4_getPaymentMethodLabel(key) {
            const normKey = typeof window.normalizePaymentMethodId === 'function' ? window.normalizePaymentMethodId(key) : key;
            const found = (p4_appData.paymentMethods || []).find(p => p.id === normKey);
            if (found) return found.name;
            if (normKey === 'cash') return 'دفع كاش';
            if (normKey === 'bank_palestine') return 'بنك فلسطين';
            if (normKey === 'jawwal_pay') return 'جوال باي';
            if (normKey === 'debt') return 'على الحساب';
            return normKey || 'دفع كاش';
        }

        function p4_getPrimaryCashWalletId(data = p4_appData) {
            const found = (data.paymentMethods || []).find(pm => !p4_isDebtPaymentMethod(pm) && p4_isCashWallet(pm.id, data));
            return found ? found.id : 'cash';
        }

        function p4_getWalletCurrentBalance(walletId) {
            return window.getWalletCurrentBalance(walletId, p4_appData);
        }

        function p4_updateSidebarCashBalance() {
            const el = document.getElementById('p4_sidebarCashBalanceDisplay');
            if (!el) return;
            const bal = p4_getWalletCurrentBalance(p4_getPrimaryCashWalletId());
            el.textContent = `${p4_formatMoney(bal)}`;
            el.className = bal >= 0 ? 'p4_kpi_value text-emerald-700' : 'p4_kpi_value text-rose-600';
        }

        function p4_getInvoiceItemUnitCost(item) {
            const saved = Number(item?.costPrice ?? item?.cost);
            if (Number.isFinite(saved) && saved >= 0) return saved;
            const prod = (p4_appData.products || []).find(p => p.id === item?.productId);
            return Math.max(0, p4_parseSafeFloat(prod?.costPrice, 0));
        }

        function p4_getInvoiceItemCost(item) {
            return p4_parseSafeFloat(item?.quantity, 0) * p4_getInvoiceItemUnitCost(item);
        }

        function p4_getInvoiceNetItemRevenues(invoice) {
            const items = invoice?.items || [];
            const grossList = items.map(it => {
                const lineTotal = p4_parseSafeFloat(it.total, NaN);
                const quantity = p4_parseSafeFloat(it.quantity ?? it.qty, 0);
                const price = p4_parseSafeFloat(it.unitPrice ?? it.price, 0);
                return Math.max(0, Number.isFinite(lineTotal) ? lineTotal : quantity * price);
            });
            const grossTotal = grossList.reduce((a, b) => a + b, 0);
            const stInv = p4_parseSafeFloat(invoice?.totalAmount ?? invoice?.total ?? invoice?.totalCost, NaN);
            const invTotal = Number.isFinite(stInv)
                ? Math.max(0, stInv)
                : Math.max(0, grossTotal - Math.max(0, p4_parseSafeFloat(invoice?.discount, 0)));
            const lastPricedLine = grossList.findLastIndex(gross => gross > 0);
            let acc = 0;
            return grossList.map((g, idx) => {
                if (g === 0) return 0;
                const rev = idx === lastPricedLine
                    ? Math.round((invTotal - acc) * 100) / 100
                    : Math.floor((invTotal * g / grossTotal) * 100 + 1e-8) / 100;
                acc += rev;
                return Math.max(0, rev);
            });
        }

        function p4_getInvoiceItemDebtCents(invoice, netRevenues) {
            const weights = netRevenues.map(revenue => Math.round(revenue * 100));
            const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
            const invoiceTotal = p4_parseSafeFloat(invoice.totalAmount ?? invoice.total ?? invoice.totalCost, totalWeight / 100);
            const paid = p4_parseSafeFloat(invoice.paidAmount ?? invoice.paid, 0);
            const debtCents = Math.max(0, Math.round((invoiceTotal - paid) * 100));
            let cumulativeWeight = 0;
            let allocated = 0;
            return weights.map(weight => {
                if (weight === 0) return 0;
                cumulativeWeight += weight;
                // Round the running share so the item debts reconcile to the invoice cent total.
                const cumulativeDebt = Math.round(debtCents * cumulativeWeight / totalWeight);
                const itemDebt = cumulativeDebt - allocated;
                allocated = cumulativeDebt;
                return itemDebt;
            });
        }

        function p4_computeNetProfitForRange(startDate, endDate) {
            const normType = (t) => (t === 'بيع' || t === 'sale' || !t) ? 'sale' : ((t === 'شراء' || t === 'purchase') ? 'purchase' : t);
            const normDate = (d) => p4_toEnglishDigits(String(d || '')).slice(0, 10);
            const saleInvoices = (p4_appData.invoices || []).filter(i => normType(i.type) === 'sale' && normDate(i.date) >= startDate && normDate(i.date) <= endDate);
            const periodExpenses = (p4_appData.expenses || []).filter(ex => ex.date >= startDate && ex.date <= endDate);
            const periodDamaged = (p4_appData.damaged || []).filter(dm => dm.date >= startDate && dm.date <= endDate);
            const periodSalaries = (p4_appData.salaries || []).filter(sl => (sl.type === 'salary' || sl.type === 'advance' || sl.type === 'bonus') && sl.date >= startDate && sl.date <= endDate);

            let totalSales = 0;
            let totalCOGS = 0;
            let periodDebt = 0;

            saleInvoices.forEach(inv => {
                const saleTotal = p4_parseSafeFloat(inv.totalAmount ?? inv.total ?? inv.totalCost, 0);
                const paid = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
                totalSales += saleTotal;
                if (saleTotal - paid > 0) periodDebt += (saleTotal - paid);
                (inv.items || []).forEach(it => {
                    totalCOGS += p4_getInvoiceItemCost(it);
                });
            });

            const grossProfit = Math.round((totalSales - totalCOGS) * 100) / 100;
            const totalExpenses = periodExpenses.reduce((s, ex) => s + p4_parseSafeFloat(ex.amount, 0), 0);
            const totalDamagedLoss = periodDamaged.reduce((s, dm) => s + p4_parseSafeFloat(dm.costTotal ?? (p4_parseSafeFloat(dm.quantity, 0) * p4_parseSafeFloat(dm.costPrice, 0)), 0), 0);
            const totalSalaries = periodSalaries.reduce((s, sl) => s + p4_parseSafeFloat(sl.amount, 0), 0);
            const netIncome = Math.round((grossProfit - totalExpenses - totalDamagedLoss - totalSalaries) * 100) / 100;

            return {
                saleInvoices,
                totalSales: Math.round(totalSales * 100) / 100,
                totalCOGS: Math.round(totalCOGS * 100) / 100,
                grossProfit,
                totalExpenses: Math.round(totalExpenses * 100) / 100,
                totalDamagedLoss: Math.round(totalDamagedLoss * 100) / 100,
                totalSalaries: Math.round(totalSalaries * 100) / 100,
                netIncome,
                periodDebt: Math.round(periodDebt * 100) / 100
            };
        }

        /* =====================================================================
           Reports & Income Statement (p4_)
           ===================================================================== */
        let p4_reportPeriodMode = 'today';
        let p4_activeReportTab = 'summary';
        let p4_activeWalletModalId = null;
        let p4_walletModalFilterMode = 'today';
        let p4_activeProductAnalysisName = null;
        let p4_activeProductAnalysisId = null;
        let p4_prodAnalysisFilterMode = 'period';
        let p4_currentFinCenterMode = 'cust_debt';
        let p4_currentReportKpiMode = null;

        function p4_setReportPeriod(mode) {
            p4_reportPeriodMode = mode;
            const bToday = document.getElementById('p4_repBtnToday');
            const bCustom = document.getElementById('p4_repBtnCustom');
            const box = document.getElementById('p4_reportCustomRangeContainer');
            const todayStr = p4_getWesternDateString(new Date());
            const sInp = document.getElementById('p4_repStartDate');
            const eInp = document.getElementById('p4_repEndDate');

            const bAll = document.getElementById('p4_repBtnAll');
            if (mode === 'today') {
                if (bToday) bToday.className = 'p4_btn_primary px-4';
                if (bCustom) bCustom.className = 'p4_btn_secondary px-4';
                if (bAll) bAll.className = 'p4_btn_secondary px-4';
                if (box) box.classList.add('hidden');
                if (sInp) sInp.value = todayStr;
                if (eInp) eInp.value = todayStr;
            } else if (mode === 'all') {
                if (bAll) bAll.className = 'p4_btn_primary px-4';
                if (bToday) bToday.className = 'p4_btn_secondary px-4';
                if (bCustom) bCustom.className = 'p4_btn_secondary px-4';
                if (box) box.classList.add('hidden');
            } else {
                if (bCustom) bCustom.className = 'p4_btn_primary px-4';
                if (bToday) bToday.className = 'p4_btn_secondary px-4';
                if (bAll) bAll.className = 'p4_btn_secondary px-4';
                if (box) box.classList.remove('hidden');
            }
            p4_updateReportData();
        }

        function p4_getReportDateRange() {
            const todayStr = p4_getWesternDateString(new Date());
            if (p4_reportPeriodMode === 'today') return { start: todayStr, end: todayStr, todayStr };
            let s = document.getElementById('p4_repStartDate')?.value || todayStr;
            let e = document.getElementById('p4_repEndDate')?.value || todayStr;
            if (p4_reportPeriodMode === 'all') return { start: '1970-01-01', end: '2099-12-31', todayStr };
            if (s > e) { const tmp = s; s = e; e = tmp; }
            return { start: s, end: e, todayStr };
        }

        function p4_initReportTabs() {
            const tabs = Array.from(document.querySelectorAll('#p4_tab-reports [data-p4-report-tab]'));
            if (!tabs.length) return;
            const rtl = getComputedStyle(tabs[0]).direction === 'rtl';
            function select(tab) {
                p4_activeReportTab = tab.dataset.p4ReportTab;
                tabs.forEach(button => {
                    const active = button === tab;
                    button.setAttribute('aria-selected', String(active));
                    button.tabIndex = active ? 0 : -1;
                    document.getElementById(button.getAttribute('aria-controls'))?.classList.toggle('hidden', !active);
                });
                p4_updateReportData();
            }
            tabs.forEach((tab, index) => {
                tab.addEventListener('click', () => select(tab));
                tab.addEventListener('keydown', event => {
                    let next;
                    if (event.key === 'Home') next = 0;
                    else if (event.key === 'End') next = tabs.length - 1;
                    else if (event.key === 'ArrowRight') next = index + (rtl ? -1 : 1);
                    else if (event.key === 'ArrowLeft') next = index + (rtl ? 1 : -1);
                    else return;
                    event.preventDefault();
                    const target = tabs[(next + tabs.length) % tabs.length];
                    select(target);
                    target.focus();
                });
            });
        }

        function p4_reportText(value) {
            return p4_escapeHtml(p4_toEnglishDigits(value));
        }

        function p4_reportAmountRows(rows) {
            return rows.map(([label, amount]) => `<div class="p4_report_amount flex items-center justify-between gap-3 border-b border-slate-200 py-2 last:border-b-0">
                <dt>${p4_reportText(label)}</dt><dd class="font-extrabold" dir="ltr">${p4_formatMoney(amount)}</dd>
            </div>`).join('');
        }

        function p4_renderCashReport(range) {
            const report = document.getElementById('p4_cashReport');
            if (!report) return;
            const dateOf = record => window.normalizeStoreDateStr(record.date);
            const inCashPeriod = (record, method = record.wallet) => {
                const date = dateOf(record);
                const wallet = window.normalizePaymentMethodId(method);
                return date >= range.start && date <= range.end && p4_isCashWallet(wallet) && !p4_isDebtPaymentMethod(wallet);
            };
            const cents = value => Math.round(p4_parseSafeFloat(value) * 100);
            const cash = p4_getPrimaryCashWalletId();
            const paid = inv => cents(window.getInvoiceWalletAmount(inv, cash));
            const sum = (records, amount = record => cents(record.amount)) => records.reduce((total, record) => total + amount(record), 0);
            const cashInvoices = (p4_appData.invoices || []).filter(inv => inCashPeriod(inv, cash) && paid(inv) > 0);
            const sales = cashInvoices.filter(inv => !inv.type || inv.type === 'sale' || inv.type === 'بيع');
            const purchases = cashInvoices.filter(inv => inv.type === 'purchase' || inv.type === 'شراء');
            const staff = (p4_appData.salaries || []).filter(record => inCashPeriod(record) && window.getPayrollWalletDirection(record) > 0 && cents(record.amount) > 0);
            const partners = (p4_appData.partners || []).flatMap(partner => (partner.withdrawals || [])
                .filter(record => inCashPeriod(record) && cents(record.amount) > 0)
                .map(record => ({ ...record, partnerName: partner.name })));
            const receipts = sum(sales, paid);
            const purchased = sum(purchases, paid);
            const payroll = sum(staff);
            const withdrawn = sum(partners);
            const expenses = sum((p4_appData.expenses || []).filter(record => inCashPeriod(record)));
            const deposits = sum((p4_appData.deposits || []).filter(record => inCashPeriod(record)));

            function detailList(title, total, records, describe, amount = record => cents(record.amount)) {
                const rows = records.slice().sort((a, b) => dateOf(b).localeCompare(dateOf(a))).map(record => `
                    <li class="flex items-start justify-between gap-3 border-b border-slate-200 py-2 last:border-b-0">
                        <div class="min-w-0 break-words">${describe(record)}<bdi class="block text-sm text-slate-600">${p4_reportText(dateOf(record))}</bdi></div>
                        <strong dir="ltr" class="shrink-0">${p4_formatMoney(amount(record) / 100)}</strong>
                    </li>`);
                return `<details class="p4_surface_card p4_report_disclosure min-w-0">
                    <summary class="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5">
                        <span class="min-w-0 flex-1 font-extrabold">${title}</span>
                        <span class="shrink-0 text-sm font-bold text-sky-800">الإجمالي <bdi dir="ltr">${p4_formatMoney(total / 100)}</bdi></span>
                        <svg class="p4_report_disclosure_chevron h-4 w-4 shrink-0 text-sky-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </summary>
                    <div class="border-t border-slate-200 px-3 py-2">
                        ${rows.length ? `<ul>${rows.join('')}</ul>` : '<p class="text-sm text-slate-600">لا توجد حركات نقدية في هذه الفترة</p>'}
                    </div>
                </details>`;
            }

            report.innerHTML = `<section class="p4_surface_card space-y-2">
                <h3>ملخص النقد</h3>
                <p class="text-sm text-slate-600">يشمل المدفوع نقداً من الفواتير. يستثني الأرصدة الآجلة وتسديدات الديون والمحافظ غير النقدية.</p>
                <dl>${p4_reportAmountRows([
                    ['مقبوضات المبيعات', receipts / 100], ['مدفوعات المشتريات', purchased / 100],
                    ['المصروفات', expenses / 100], ['ما قبضه الموظفون', payroll / 100],
                    ['مسحوبات الشركاء', withdrawn / 100], ['الإيداعات', deposits / 100],
                    ['صافي النقد للفترة', (receipts - purchased - expenses - payroll - withdrawn + deposits) / 100]
                ])}</dl>
            </section>
            <div class="grid grid-cols-1 gap-4 xl:grid-cols-3">
                ${detailList('الأصناف المشتراة', purchased, purchases, inv => {
                    const items = (inv.items || []).map(item => `<li>${p4_reportText(item.name || 'صنف')} <bdi>× ${p4_formatMoney(item.quantity ?? item.qty)}</bdi></li>`);
                    return `<strong>${p4_reportText(inv.partyName || inv.customerName || 'فاتورة شراء')}</strong>
                        ${items.length ? `<ul class="text-sm">${items.join('')}</ul>` : `<p class="text-sm">${p4_reportText(inv.servicesText || 'لا توجد تفاصيل أصناف')}</p>`}`;
                }, paid)}
                ${detailList('ما قبضه الموظفون', payroll, staff, record => `<strong>${p4_reportText(record.employeeName || 'موظف')}</strong><p class="text-sm">${p4_reportText(record.note || record.typeLabel)}</p>`)}
                ${detailList('مسحوبات الشركاء', withdrawn, partners, record => `<strong>${p4_reportText(record.partnerName || 'شريك')}</strong><p class="text-sm">${p4_reportText(record.note)}</p>`)}
            </div>`;
        }

        function p4_getPeriodMovements(walletIds, start, end, includeNonCash = false) {
            const rows = [];
            const wallets = new Set(walletIds.map(window.normalizePaymentMethodId));
            const inPeriod = date => date >= start && date <= end;
            const describe = (...parts) => parts.filter(Boolean).join(' — ');

            // Cash movements are signed and rounded once, before either report totals them.
            function add(record, date, category, group, label, party, amount, walletId = null) {
                const value = p4_parseSafeFloat(amount);
                const cents = Math.sign(value) * Math.round(Math.abs(value) * 100);
                const wallet = walletId === null ? null : window.normalizePaymentMethodId(walletId);
                if (!Number.isFinite(cents) || !inPeriod(date)) return;
                if (wallet === null ? !includeNonCash : (!cents || !wallets.has(wallet))) return;
                rows.push({ record, date, category, group, label, party, cents, wallet });
            }

            const dateOf = record => window.formatStoreDisplayDate(record.date);
            const addWallet = (record, category, group, label, party, direction = 1) =>
                add(record, dateOf(record), category, group, label, party,
                    direction * p4_parseSafeFloat(record.amount), record.wallet ?? 'cash');

            (p4_appData.invoices || []).forEach(inv => {
                const date = dateOf(inv);
                if (!inPeriod(date)) return;
                const purchase = inv.type === 'purchase' || inv.type === 'شراء';
                const party = describe(inv.partyName || inv.customerName || (purchase ? 'مورد' : 'زبون'), inv.id);
                const total = p4_parseSafeFloat(inv.totalAmount ?? inv.total ?? inv.totalCost);
                const paid = p4_parseSafeFloat(inv.paidAmount ?? inv.paid);
                const remaining = Math.max(0, Math.round((total - paid) * 100)) / 100;
                for (const wallet of wallets) {
                    const amount = window.getInvoiceWalletAmount(inv, wallet);
                    const label = purchase ? 'فاتورة شراء' : amount < 0 ? 'مرتجع مبيعات' : 'فاتورة بيع';
                    add(inv, date, purchase ? 'purchases' : 'receipts', purchase ? 'suppliers' : amount < 0 ? 'refunds' : 'sales',
                        remaining ? label + ' · مدفوع' : label, party, purchase ? -amount : amount, wallet);
                }
                if (remaining > 0) {
                    add(inv, date, null, purchase ? 'purchaseDebt' : 'saleDebt',
                        purchase ? 'فاتورة شراء · آجل' : 'فاتورة بيع · آجل', party, remaining);
                }
            });

            (p4_appData.parties || []).forEach(party => {
                (party.payments || []).forEach(pay => {
                    const direction = window.getPartyPaymentDirection(party, pay);
                    const details = describe(party.name, pay.note);
                    if (party.type === 'customer') {
                        const advance = pay.receiptPurpose === 'future_credit'
                            || (!pay.receiptPurpose && pay.note === 'سند قبض - رصيد مستقبلي');
                        const payout = direction < 0;
                        addWallet(pay, 'receipts', payout ? 'refunds' : advance ? 'advance' : 'debt',
                            payout ? 'رد مبلغ لزبون' : advance ? 'عربون / رصيد مستقبلي' : 'سند قبض · سداد دين',
                            details, direction);
                    } else if (party.type === 'supplier' && direction) {
                        addWallet(pay, 'purchases', 'suppliers',
                            direction > 0 ? 'سند صرف لمورد' : 'سند قبض من مورد', details, -direction);
                    } else if (party.type === 'supplier') {
                        add(pay, dateOf(pay), null, 'supplierAdjustment',
                            pay.type === 'credit_note' ? 'إشعار دائن' : 'زيادة دين مورد', details, pay.amount);
                    }
                });
            });
            (p4_appData.expenses || []).forEach(exp =>
                addWallet(exp, 'expenses', 'expenses', 'مصروف تشغيلي', describe(exp.title, exp.notes), -1));
            (p4_appData.salaries || []).forEach(pay => {
                const direction = window.getPayrollWalletDirection(pay);
                const details = describe(pay.employeeName, pay.note || pay.typeLabel);
                if (direction) {
                    addWallet(pay, 'payroll', 'payroll',
                        direction < 0 ? 'مقبوضات من عامل' : pay.type === 'advance' ? 'سلفة عامل' : 'دفعة أجور', details, -direction);
                } else {
                    add(pay, dateOf(pay), null, 'staffDeduction', 'خصم عامل', details, pay.amount);
                }
            });
            (p4_appData.deposits || []).forEach(dep =>
                addWallet(dep, 'financing', 'deposits', 'إيداع', dep.note || dep.type));
            (p4_appData.partners || []).forEach(partner => {
                (partner.withdrawals || []).forEach(record => {
                    if (record.isPartnerDeposit || record.type === 'deposit') return;
                    addWallet(record, 'financing', 'partners', 'مسحوبات شريك', describe(partner.name, record.note), -1);
                });
            });
            (p4_appData.legacyMetadata?.cashTransfers || []).forEach(transfer => {
                const date = window.formatStoreDisplayDate(transfer.date || transfer.createdAt);
                const from = window.normalizePaymentMethodId(transfer.fromMethod);
                const to = window.normalizePaymentMethodId(transfer.toMethod);
                if (from === to) return;
                const amount = p4_parseSafeFloat(transfer.amount);
                add(transfer, date, 'financing', 'transfer', 'تحويل صادر', 'إلى ' + p4_getPaymentMethodLabel(to), -amount, from);
                add(transfer, date, 'financing', 'transfer', 'تحويل وارد', 'من ' + p4_getPaymentMethodLabel(from), amount, to);
            });
            if (includeNonCash) {
                (p4_appData.damaged || []).forEach(record => {
                    const cost = record.costTotal ?? (p4_parseSafeFloat(record.quantity) * p4_parseSafeFloat(record.costPrice));
                    add(record, dateOf(record), null, 'damage', 'بضاعة تالفة',
                        describe(record.productName, record.reason), cost);
                });
            }
            return rows;
        }

        function p4_getPeriodWalletMovements(wallets, start, end) {
            const totals = { receipts: 0, purchases: 0, expenses: 0, payroll: 0, financing: 0 };
            const byWallet = new Map(wallets.map(pm => [window.normalizePaymentMethodId(pm.id), { ...totals }]));
            for (const row of p4_getPeriodMovements([...byWallet.keys()], start, end)) {
                const cents = ['purchases', 'expenses', 'payroll'].includes(row.category) ? -row.cents : row.cents;
                byWallet.get(row.wallet)[row.category] += cents;
                totals[row.category] += cents;
            }
            return { byWallet, totals };
        }

        function p4_getOperatingCashNet({ receipts, purchases, expenses, payroll }) {
            return receipts - purchases - expenses - payroll;
        }

        function p4_getClosingWalletIds() {
            return [...new Set([
                'cash', 'bank_palestine', 'jawwal_pay',
                ...(p4_appData.paymentMethods || []).filter(pm => !p4_isDebtPaymentMethod(pm)).map(pm => pm.id)
            ].map(window.normalizePaymentMethodId))];
        }

        function p4_getCashExplanation({ start, end }) {
            const groups = {
                sales: [],
                oldCustomerDebt: [],
                oldSupplierDebt: [],
                unpaidPurchases: [],
                advances: []
            };
            const wallets = new Set(p4_getClosingWalletIds());
            const cents = value => Math.round(p4_parseSafeFloat(value) * 100);
            const dateOf = record => p2_getTransactionDate(record);
            const inPeriod = date => date >= start && date <= end;
            const add = (group, name, date, amount) => {
                if (amount > 0 && inPeriod(date)) groups[group].push({ name, date, amount });
            };
            const accounts = new Map();
            const byId = new Map();
            const byName = new Map();
            for (const party of p4_appData.parties || []) {
                if (party.type !== 'customer' && party.type !== 'supplier') continue;
                accounts.set(party, []);
                byId.set(String(party.id), party);
                const key = party.type + ':' + String(party.name || '').trim();
                byName.set(key, byName.has(key) ? null : party);
            }

            for (const invoice of p4_appData.invoices || []) {
                const purchase = invoice.type === 'purchase' || invoice.type === 'شراء';
                if (!purchase && invoice.type && invoice.type !== 'sale' && invoice.type !== 'بيع') continue;
                const date = dateOf(invoice);
                const type = purchase ? 'supplier' : 'customer';
                const id = invoice.partyId || (purchase ? invoice.supplierId : invoice.customerId);
                const invoiceName = String(invoice.partyName || invoice.customerName || '').trim();
                const party = id ? byId.get(String(id)) : byName.get(type + ':' + invoiceName);
                const name = party?.name || invoiceName || (purchase ? 'مورد عابر' : 'زبون عابر');
                if (!purchase && inPeriod(date)) {
                    const paid = [...wallets].reduce((total, wallet) => total + cents(window.getInvoiceWalletAmount(invoice, wallet)), 0);
                    add('sales', name, date, paid);
                }
                if (!date) continue;
                const remainder = p4_parseSafeFloat(invoice.remaining,
                    p4_parseSafeFloat(invoice.totalAmount ?? invoice.total ?? invoice.totalCost)
                    - p4_parseSafeFloat(invoice.paidAmount ?? invoice.paid));
                const delta = cents(remainder);
                if (party?.type === type) {
                    accounts.get(party).push({ record: invoice, date, delta, purchase });
                } else if (purchase) {
                    add('unpaidPurchases', name, date, delta);
                }
            }

            for (const [party, movements] of accounts) {
                const isCustomer = party.type === 'customer';
                const oldDebtGroup = isCustomer ? 'oldCustomerDebt' : 'oldSupplierDebt';
                const name = party.name || (isCustomer ? 'زبون' : 'مورد');
                for (const payment of party.payments || []) {
                    const date = dateOf(payment);
                    if (!date) continue;
                    const amount = cents(payment.amount);
                    const direction = window.getPartyPaymentDirection(party, payment);
                    const delta = isCustomer
                        ? cents(p4_parseSafeFloat(payment.legacyBalanceDelta, -direction * amount / 100))
                        : payment.type === 'debt_increase' ? amount
                            : payment.type === 'credit_note' ? -amount : -direction * amount;
                    const settled = direction > 0 && wallets.has(window.normalizePaymentMethodId(payment.wallet)) ? amount : 0;
                    const advance = isCustomer && (payment.receiptPurpose === 'future_credit'
                        || (!payment.receiptPurpose && payment.note === 'سند قبض - رصيد مستقبلي'));
                    const legacyExtra = isCustomer && !payment.receiptPurpose && payment.invoiceId
                        && payment.note?.startsWith('فرق المقبوض من الفاتورة ');
                    movements.push({ record: payment, date, delta, settled, advance, legacyExtra });
                }
                if (!movements.length) continue;
                for (const movement of movements) {
                    movement.timestamp = p2_getActivityTimestamp(movement.record.timestamp);
                    movement.postedAt = p2_getPostedTime(movement.record, movement.timestamp);
                }
                const currentBalance = p4_parseSafeFloat(party.balance, null);
                const opening = p4_parseSafeFloat(party.initialBalance, null);
                const openingCents = opening === null
                    ? (currentBalance === null ? 0 : cents(currentBalance) - movements.reduce((sum, entry) => sum + entry.delta, 0))
                    : cents(opening);
                const openingDate = dateOf({ date: party.createdDate, timestamp: party.createdAt });
                if (openingCents) movements.push({ date: openingDate, delta: openingCents, postedAt: 0, timestamp: 0 });
                movements.sort((a, b) => a.date.localeCompare(b.date)
                    || a.postedAt - b.postedAt || a.timestamp - b.timestamp);
                const debts = [];
                let head = 0;
                let credit = 0;

                // Vouchers are posted to the account, so settlements consume its oldest outstanding charges first.
                for (const entry of movements) {
                    if (entry.date > end) break;
                    if (entry.delta > 0) {
                        const usedCredit = Math.min(credit, entry.delta);
                        credit -= usedCredit;
                        if (entry.delta > usedCredit) debts.push({ ...entry, amount: entry.delta - usedCredit });
                        continue;
                    }
                    let payment = -entry.delta;
                    let oldPaid = 0;
                    while (payment > 0 && head < debts.length) {
                        const debt = debts[head];
                        const applied = Math.min(payment, debt.amount);
                        debt.amount -= applied;
                        payment -= applied;
                        if (debt.date < start) oldPaid += applied;
                        if (!debt.amount) head++;
                    }
                    credit += payment;
                    if (entry.advance) {
                        add('advances', name, entry.date, entry.settled);
                    } else {
                        add(oldDebtGroup, name, entry.date, Math.min(entry.settled || 0, oldPaid));
                        if (entry.legacyExtra) add('advances', name, entry.date, Math.min(entry.settled, payment));
                    }
                }
                for (const debt of debts.slice(head)) {
                    if (debt.purchase) add('unpaidPurchases', name, debt.date, debt.amount);
                }
            }
            return groups;
        }

        function p4_renderCashExplanation(range, print = false) {
            const groups = p4_getCashExplanation(range);
            const labels = [
                ['sales', 'قبضنا من شغل اليوم', 'المدفوع فعلياً من فواتير الفترة فقط.'],
                ['oldCustomerDebt', 'تحصيل ديون قديمة', 'دفعات لحسابات قبل بداية الفلتر.'],
                ['oldSupplierDebt', 'دفعنا لديون موردين قديمة', 'سداد حسابات سابقة، لا بضاعة جديدة.'],
                ['unpaidPurchases', 'بضاعة أخذناها بالدين', 'دخلت المحل ولم يُدفع ثمنها بعد.'],
                ['advances', 'عربون', 'أمانة لطلب لم يُسلَّم بعد، وليست ربحاً.']
            ];
            const amount = value => `<bdi class="p4_cash_explanation_amount" dir="ltr">${p4_formatMoney(value / 100)} ₪</bdi>`;
            const items = labels.map(([key, label, explanation]) => {
                const entries = groups[key];
                const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
                if (print && !total) return '';
                const line = `<span><strong>${label}</strong><span class="p4_cash_explanation_note">${explanation}</span></span>${amount(total)}`;
                if (print) return `<div class="p4_cash_explanation_line">${line}</div>`;
                const list = entries.slice().sort((a, b) => b.date.localeCompare(a.date)).map(entry =>
                    `<li><span>${p4_reportText(entry.name)} <bdi class="p4_cash_explanation_note" dir="ltr">${p4_reportText(entry.date)}</bdi></span>${amount(entry.amount)}</li>`).join('');
                return `<details class="p4_report_disclosure">
                    <summary class="p4_cash_explanation_line">${line}</summary>
                    ${list ? `<ul class="p4_cash_explanation_details">${list}</ul>`
                        : '<p class="p4_cash_explanation_note p4_cash_explanation_details">لا توجد حركات في هذه الفترة.</p>'}
                </details>`;
            }).join('');
            if (!items) return '';
            const heading = print ? 'h2' : 'h4';
            return `<section class="p4_cash_explanation">
                <${heading}>توضيح سريع (للفهم فقط — لا يُجمع)</${heading}>
                <div class="p4_cash_explanation_items">${items}</div>
            </section>`;
        }

        function p4_getClosingMovementTime(record) {
            const stored = p4_toEnglishDigits(record.time || String(record.createdAt || '').split(/[T ]/)[1]).trim();
            const match = stored.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|ص|م)?/i);
            if (match) {
                const [, hours, minutes, seconds = '00', period] = match;
                const hour = period ? Number(hours) % 12 + (/^(pm|م)$/i.test(period) ? 12 : 0) : Number(hours);
                return `${String(hour).padStart(2, '0')}:${minutes}:${seconds}`;
            }
            const timestamp = Number(record.timestamp);
            if (!timestamp || !Number.isFinite(timestamp)) return '';
            return new Date(timestamp).toTimeString().slice(0, 8);
        }

        function p4_renderPeriodClosing(range, now) {
            const bank = 'bank_palestine';
            const jawwal = 'jawwal_pay';
            const walletIds = p4_getClosingWalletIds();
            const rows = p4_getPeriodMovements(walletIds, range.start, range.end, true)
                .map(row => ({ ...row, time: p4_getClosingMovementTime(row.record) }))
                .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)
                    || (Number(b.record.timestamp) || 0) - (Number(a.record.timestamp) || 0));

            const inflow = [
                ['sales:cash', 'مبيعات نقدية جديدة (كاش)'],
                ['debt:cash', 'تحصيل ديون قديمة (سندات قبض كاش)'],
                ['sales:bank_palestine', 'بنك فلسطين — مبيعات'],
                ['debt:bank_palestine', 'بنك فلسطين — سداد ديون'],
                ['sales:jawwal_pay', 'جوال باي — مبيعات'],
                ['debt:jawwal_pay', 'جوال باي — سداد ديون'],
                ['advance', 'عربون / رصيد مستقبلي'],
                ['deposits', 'إيداعات رأس مال / شركاء وتغذية الصندوق']
            ];
            const outflow = [
                ['suppliers', 'مشتريات بضاعة وسداد موردين'],
                ['expenses', 'مصاريف تشغيلية يومية'],
                ['payroll', 'رواتب وسلف عمال'],
                ['partners', 'مسحوبات شركاء'],
                ['refunds', 'مرتجعات ومبالغ مردودة للزبائن']
            ];
            const walletTotals = { cash: { in: 0, out: 0 }, [bank]: { in: 0, out: 0 }, [jawwal]: { in: 0, out: 0 } };
            const inGroups = new Map(inflow.map(([key]) => [key, 0]));
            const outGroups = new Map(outflow.map(([key]) => [key, 0]));
            const totals = { in: 0, out: 0, saleDebt: 0, damage: 0 };
            for (const row of rows) {
                if (row.wallet === null) {
                    if (row.group === 'saleDebt' || row.group === 'damage') totals[row.group] += row.cents;
                    continue;
                }
                const wallet = (row.wallet === bank || row.wallet === jawwal) ? row.wallet
                    : p4_isCashWallet(row.wallet) ? 'cash' : 'other';
                const incoming = row.cents > 0;
                const side = incoming ? 'in' : 'out';
                const amount = Math.abs(row.cents);
                const groups = incoming ? inGroups : outGroups;
                let group = row.group;
                if (incoming && (group === 'sales' || group === 'debt')) group += ':' + wallet;
                totals[side] += amount;
                if (walletTotals[wallet]) walletTotals[wallet][side] += amount;
                groups.set(group, (groups.get(group) || 0) + amount);
            }

            const amount = cents => `<bdi class="p4_closing_amount" dir="ltr">${p4_formatMoney(cents / 100)} ₪</bdi>`;
            const date = value => `<bdi dir="ltr">${p4_reportText(value)}</bdi>`;
            const periodDates = (start, end) => `من ${date(start)} إلى ${date(end)}`;
            let period = periodDates(range.start, range.end);
            if (p4_reportPeriodMode === 'today') period = `اليوم ${date(range.todayStr)}`;
            if (p4_reportPeriodMode === 'all') {
                period = rows.length ? `جميع الفترات · ${periodDates(rows.at(-1).date, rows[0].date)}` : 'جميع الفترات';
            }
            const flowRow = (label, cents, className = '') =>
                `<div class="${className}"><dt>${label}</dt><dd>${amount(cents)}</dd></div>`;
            const groupRows = (groups, required, optional) => [
                ...required.map(([key, label]) => flowRow(label, groups.get(key))),
                ...optional.filter(([key]) => groups.get(key)).map(([key, label]) => flowRow(label, groups.get(key)))
            ].join('');
            const otherTotal = (groups, defined) => [...groups].reduce((sum, [key, cents]) =>
                defined.some(([known]) => key === known) ? sum : sum + cents, 0);
            const extraIn = [
                ['sales:other', 'مبيعات بطرق دفع أخرى'], ['debt:other', 'سداد ديون بطرق دفع أخرى'],
                ['suppliers', 'مبالغ مستردة من موردين'], ['payroll', 'مقبوضات من عمال'], ['transfer', 'تحويلات واردة بين الصناديق']
            ];
            const extraOut = [['transfer', 'تحويلات صادرة بين الصناديق']];
            const renderFlow = (title, totalLabel, total, groups, required, optional, nonCashLabel, nonCash) => {
                const adjustments = otherTotal(groups, [...required, ...optional]);
                return `<section><h2>${title}</h2><dl>
                    ${groupRows(groups, required, optional)}
                    ${adjustments ? flowRow('تسويات أخرى', adjustments) : ''}
                    ${flowRow(totalLabel, total, 'p4_closing_total')}
                    ${flowRow(nonCashLabel, nonCash, 'p4_closing_non_cash')}
                </dl></section>`;
            };
            const card = (wallet, title, detail) => {
                const flow = walletTotals[wallet];
                return `<section><h2>${title}</h2><strong>${amount(flow.in - flow.out)}</strong><p>${detail}</p></section>`;
            };
            const cash = walletTotals.cash;
            const ledger = rows.map(row => {
                const nonCash = row.wallet === null;
                const kind = nonCash ? 'noncash' : row.cents > 0 ? 'in' : 'out';
                const method = nonCash
                    ? (row.group === 'saleDebt' || row.group === 'purchaseDebt' ? 'على الحساب' : 'غير نقدي')
                    : p4_getPaymentMethodLabel(row.wallet);
                return `<tr>
                    <td>${date(row.date)}${row.time ? `<br>${date(row.time)}` : ''}</td>
                    <td><span class="p4_closing_badge" data-direction="${kind}">${row.label}</span></td>
                    <td>${p4_reportText(row.party || '—')}</td>
                    <td>${p4_reportText(method)}</td>
                    <td>${amount(row.cents)}</td>
                </tr>`;
            }).join('');
            const saleDebtLabel = p4_reportPeriodMode === 'today' ? 'مبيعات آجلة اليوم' : 'مبيعات آجلة للفترة';
            return `<article class="p4_closing_report" lang="ar" dir="rtl">
                <header class="p4_closing_header">
                    <h1>مقهى زينة — ملخص تسكير الوردية وجرد الفترة</h1>
                    <p>${period} · وقت التوليد ${date(p4_getWesternDateString(now))} ${date(p4_getWesternTimeString(now))}</p>
                </header>
                <div class="p4_closing_cards">
                    ${card('cash', 'صافي الكاش المطلوب تسليمه (الدرج)', `مقبوض ${amount(cash.in)} · مدفوع ${amount(cash.out)}`)}
                    ${card(bank, 'صافي حركة بنك فلسطين', `الرصيد الدائم الكلي ${amount(Math.round(p4_getWalletCurrentBalance(bank) * 100))}`)}
                    ${card(jawwal, 'صافي حركة جوال باي', `الرصيد الدائم الكلي ${amount(Math.round(p4_getWalletCurrentBalance(jawwal) * 100))}`)}
                </div>
                <div class="p4_closing_flows">
                    ${renderFlow('المقبوضات والتدفقات الداخلة', 'إجمالي الداخل الفعلي', totals.in, inGroups, inflow, extraIn,
                        saleDebtLabel + ' (دين جديد - لا يدخل الدرج)', totals.saleDebt)}
                    ${renderFlow('المدفوعات والمصاريف الخارجة', 'إجمالي الخارج الفعلي', totals.out, outGroups, outflow, extraOut,
                        'خسائر بضاعة تالفة (غير نقدي)', totals.damage)}
                </div>
                ${p4_renderCashExplanation(range, true)}
                <section class="p4_closing_ledger">
                    <h2>السجل الموحد لكافة حركات الفترة (فواتير + سندات قبض + مصاريف)</h2>
                    <table>
                        <thead><tr><th scope="col">الوقت</th><th scope="col">نوع الحركة</th><th scope="col">الطرف / البيان</th><th scope="col">طريقة الدفع</th><th scope="col">المبلغ</th></tr></thead>
                        <tbody>${ledger || '<tr><td colspan="5">لا توجد حركات في الفترة المحددة</td></tr>'}</tbody>
                    </table>
                </section>
                <footer class="p4_closing_signatures">
                    <div>توقيع الكاشير المسلّم</div><div>توقيع المدير المستلم</div>
                </footer>
            </article>`;
        }

        function p4_printPeriodClosing() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area || area.classList.contains('p4_closing_print_area')) return;
            area.innerHTML = p4_renderPeriodClosing(p4_getReportDateRange(), new Date());
            area.classList.add('p4_closing_print_area');
            window.addEventListener('afterprint', () => {
                area.classList.remove('p4_closing_print_area');
                area.replaceChildren();
            }, { once: true });
            window.print();
        }

        function p4_updateReportData() {
            const range = p4_getReportDateRange();
            const { start: s, end: e, todayStr } = range;
            const label = document.getElementById('p4_reportFilterLabel');
            if (label) {
                label.textContent = p4_reportPeriodMode === 'all' ? 'جميع الفترات (الكل)' : (s === e ? (s === todayStr ? 'حركة اليوم' : `تاريخ: ${p4_formatDisplayDate(s)}`) : `الفترة: ${p4_formatDisplayDate(s)} إلى ${p4_formatDisplayDate(e)}`);
            }
            if (p4_activeReportTab === 'cash') {
                p4_renderCashReport(range);
                return;
            }
            const colLabel = document.getElementById('p4_colPeriodLabel');
            if (colLabel) {
                colLabel.textContent = s === e ? (s === todayStr ? 'اليوم' : p4_formatDisplayDate(s)) : `${p4_formatDisplayDate(s)} - ${p4_formatDisplayDate(e)}`;
            }

            const metrics = p4_computeNetProfitForRange(s, e);
            const totalCustDebt = (p4_appData.parties || []).filter(p => p.type === 'customer' && p4_parseSafeFloat(p.balance, 0) > 0).reduce((sum, p) => sum + p4_parseSafeFloat(p.balance, 0), 0);
            const totalSuppDebt = (p4_appData.parties || []).filter(p => p.type === 'supplier' && p4_parseSafeFloat(p.balance, 0) > 0).reduce((sum, p) => sum + p4_parseSafeFloat(p.balance, 0), 0);

            const allProds = p4_appData.products || [];
            const stockCostVal = allProds.reduce((sum, p) => sum + (p.isComposite ? 0 : p4_parseSafeFloat(p.stockQuantity, 0) * p4_parseSafeFloat(p.costPrice, 0)), 0);
            const stockRetailVal = allProds.reduce((sum, p) => sum + (p.isComposite ? 0 : p4_parseSafeFloat(p.stockQuantity, 0) * p4_parseSafeFloat(p.salePrice, 0)), 0);

            const setText = (id, txt) => { const el = document.getElementById(id) || document.getElementById('p4_' + id); if (el) el.textContent = p4_toEnglishDigits(txt); };
            setText('repTotalSales', `${p4_formatMoney(metrics.totalSales)}`);
            setText('repTotalCOGS', `${p4_formatMoney(metrics.totalCOGS)}`);
            setText('repGrossProfit', `${metrics.grossProfit >= 0 ? '+' : ''}${p4_formatMoney(metrics.grossProfit)}`);
            setText('repTotalExpenses', `${p4_formatMoney(metrics.totalExpenses)}`);
            setText('repTotalDamagedLoss', `${p4_formatMoney(metrics.totalDamagedLoss)}`);
            setText('repTotalSalaries', `${p4_formatMoney(metrics.totalSalaries)}`);
            setText('repNetIncome', `${metrics.netIncome >= 0 ? '+' : ''}${p4_formatMoney(metrics.netIncome)}`);
            setText('repPeriodDebt', `${p4_formatMoney(metrics.periodDebt)}`);
            const periodInvoicesCount = (p4_appData.invoices || []).filter(inv => {
                const dt = p4_toEnglishDigits(String(inv.date || '')).slice(0, 10);
                return dt >= s && dt <= e;
            }).length;
            setText('repInvoicesCount', periodInvoicesCount);
            setText('repTotalCustomerDebt', `${p4_formatMoney(totalCustDebt)}`);
            setText('repTotalSupplierDebt', `${p4_formatMoney(totalSuppDebt)}`);
            setText('repTotalStockCostVal', `${p4_formatMoney(stockCostVal)}`);
            setText('repTotalStockRetailVal', `${p4_formatMoney(stockRetailVal)}`);

            /* Wallets Comparison */
            const validWallets = (p4_appData.paymentMethods || []).filter(pm => !p4_isDebtPaymentMethod(pm));
            const { byWallet, totals } = p4_getPeriodWalletMovements(validWallets, s, e);
            const operatingNet = p4_getOperatingCashNet(totals);
            const formatCents = cents => p4_formatMoney(cents / 100);
            const formatSignedCents = cents => (cents > 0 ? '+' : '') + formatCents(cents);
            setText('cashMovementReceipts', formatCents(totals.receipts));
            setText('cashMovementPurchases', formatCents(totals.purchases));
            setText('cashMovementExpenses', formatCents(totals.expenses));
            setText('cashMovementPayroll', formatCents(totals.payroll));
            setText('cashMovementOperatingNet', formatSignedCents(operatingNet));
            setText('cashMovementFinancing', formatSignedCents(totals.financing));
            setText('cashMovementTotalNet', formatSignedCents(operatingNet + totals.financing));
            const explanation = document.getElementById('p4_cashExplanation');
            if (explanation) explanation.innerHTML = p4_renderCashExplanation(range);

            const periodCol = document.getElementById('p4_reportPeriodWalletsCol');
            const allTimeCol = document.getElementById('p4_reportAllTimeWalletsCol');
            if (periodCol) {
                periodCol.innerHTML = '';
                validWallets.forEach(pm => {
                    const movements = byWallet.get(window.normalizePaymentMethodId(pm.id));
                    const netPeriod = p4_getOperatingCashNet(movements) + movements.financing;

                    const row = document.createElement('div');
                    row.className = 'p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between cursor-pointer hover:border-sky-400';
                    row.onclick = () => p4_openWalletStatementModal(pm.id, 'custom');
                    row.innerHTML = `<span class="font-bold">${p4_escapeHtml(pm.name)}</span><strong class="${netPeriod >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatCents(netPeriod)}</strong>`;
                    periodCol.appendChild(row);
                });
            }

            if (allTimeCol) {
                allTimeCol.innerHTML = '';
                validWallets.forEach(pm => {
                    const bal = p4_getWalletCurrentBalance(pm.id);
                    const row = document.createElement('div');
                    row.className = 'p-3 rounded-xl bg-sky-50/70 border border-sky-200 flex items-center justify-between cursor-pointer hover:border-sky-500';
                    row.onclick = () => p4_openWalletStatementModal(pm.id, 'custom');
                    row.innerHTML = `<span class="font-bold text-sky-950">${p4_escapeHtml(pm.name)}</span><strong class="${bal >= 0 ? 'text-sky-800' : 'text-rose-600'}">${p4_formatMoney(bal)}</strong>`;
                    allTimeCol.appendChild(row);
                });
            }

            /* Top Selling Products Hybrid Table/Cards */
            const salesMap = new Map();
            let totalSoldQty = 0;
            metrics.saleInvoices.forEach(inv => {
                const netRevs = p4_getInvoiceNetItemRevenues(inv);
                (inv.items || []).forEach((it, idx) => {
                    let master = null;
                    if (it.productId) master = (p4_appData.products || []).find(p => p.id === it.productId);
                    if (!master && it.name) {
                        master = (p4_appData.products || []).find(p => p.name.trim().toLowerCase() === it.name.trim().toLowerCase());
                    }
                    const key = master ? master.id : (it.productId || (it.name || '').trim().toLowerCase() || `item_${idx}`);
                    const name = master ? master.name : (it.name || 'صنف');
                    const qty = p4_parseSafeFloat(it.quantity, 0);
                    totalSoldQty += qty;
                    const entry = salesMap.get(key) || { productId: key, name, qty: 0, revenue: 0 };
                    entry.qty += qty;
                    entry.revenue += p4_parseSafeFloat(netRevs[idx], 0);
                    salesMap.set(key, entry);
                });
            });

            const rows = Array.from(salesMap.values()).sort((a, b) => b.qty - a.qty);
            
            function p4_selectTopProductRow(st) {
                const sel = st ? { name: st.name, productId: st.productId } : null;
                window._p4_lastSelTopProd = sel;
                document.querySelectorAll('#p4_reportProductsSalesTableBody tr').forEach(r => {
                    const match = !!sel && r.dataset.prodKey === `${sel.productId || ''}::${sel.name}`;
                    r.classList.toggle('p2_row_active', match);
                    r.setAttribute('aria-selected', String(match));
                });
                const btn = document.getElementById('p4_topProdActMenuBtn');
                if (btn) btn.disabled = !sel;
            }

            function p4_selectInvoiceRow(invId) {
                window._p4_lastSelInvId = invId || null;
                document.querySelectorAll('#p4_todayInvoicesLogBody tr').forEach(r => {
                    const match = !!window._p4_lastSelInvId && r.dataset.recordId === String(window._p4_lastSelInvId);
                    r.classList.toggle('p2_row_active', match);
                    r.setAttribute('aria-selected', String(match));
                });
                const btn = document.getElementById('p4_invLogActMenuBtn');
                if (btn) btn.disabled = !window._p4_lastSelInvId;
            }

            const logBody = document.getElementById('p4_todayInvoicesLogBody');
            const logBadge = document.getElementById('p4_todayInvoicesCountBadge');
            if (logBody) {
                const normType = (t) => (t === 'بيع' || t === 'sale' || !t) ? 'sale' : ((t === 'شراء' || t === 'purchase') ? 'purchase' : t);
                const normDate = (d) => p4_toEnglishDigits(String(d || '')).slice(0, 10);
                const periodAll = (p4_appData.invoices || []).filter(i => normDate(i.date) >= s && normDate(i.date) <= e);
                if (logBadge) logBadge.textContent = `${periodAll.length} فاتورة`;
                p4_closeAllRowMenus();
                window._p4_lastSelInvId = null;
                const invBtn = document.getElementById('p4_invLogActMenuBtn');
                if (invBtn) invBtn.disabled = true;
                if (periodAll.length === 0) {
                    logBody.innerHTML = '<tr><td colspan="8" class="p-4 text-center text-slate-500 font-semibold">لا توجد فواتير محفوظة في هذه الفترة</td></tr>';
                } else {
                    logBody.innerHTML = '';
                    periodAll.forEach(inv => {
                        const t = normType(inv.type);
                        const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
                        const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
                        const rem = Math.max(0, Math.round((tot - pd) * 100) / 100);
                        const pmLbl = p4_getPaymentMethodLabel(inv.paymentMethod || inv.wallet || 'cash');
                        const tr = document.createElement('tr');
                        tr.className = 'border-b border-slate-100 cursor-pointer';
                        tr.dataset.recordId = String(inv.id);
                        p4_enableRowSelection(tr, () => p4_selectInvoiceRow(inv.id));
                        tr.innerHTML = `
                            <td data-label="التاريخ" class="p-2 font-mono text-xs">${p4_escapeHtml(p4_formatDisplayDate(inv.date))}</td>
                            <td data-label="النوع" class="p-2"><span class="px-2 py-0.5 rounded-md text-xs font-bold ${t === 'sale' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${t === 'sale' ? 'بيع' : 'شراء'}</span></td>
                            <td data-label="الطرف" class="p-2 font-bold">${p4_escapeHtml(inv.customerName || inv.partyName || 'زبون عابر')}</td>
                            <td data-label="الأصناف" class="p-2 text-xs text-slate-600">${p4_escapeHtml(inv.servicesText || (inv.items || []).map(x => x.name).join(' + '))}</td>
                            <td data-label="الإجمالي" class="p-2 font-mono font-bold">${p4_formatMoney(tot)}</td>
                            <td data-label="المدفوع" class="p-2 font-mono text-emerald-700 font-bold">${p4_formatMoney(pd)}</td>
                            <td data-label="المتبقي" class="p-2 font-mono text-rose-600 font-bold">${p4_formatMoney(rem)}</td>
                            <td data-label="الدفع" class="p-2 text-xs font-bold">${p4_escapeHtml(pmLbl)}</td>
                        `;
                        logBody.appendChild(tr);
                    });
                }
            }
            const tbody = document.getElementById('p4_reportProductsSalesTableBody');
            if (tbody) {
                tbody.innerHTML = '';
                window._p4_lastSelTopProd = null;
                const topBtn = document.getElementById('p4_topProdActMenuBtn');
                if (topBtn) topBtn.disabled = true;
                if (rows.length === 0) {
                    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-slate-500">لا توجد مبيعات منتجات مسجلة في هذه الفترة</td></tr>`;
                } else {
                    rows.slice(0, 10).forEach((st, idx) => {
                        const pct = totalSoldQty > 0 ? Math.round((st.qty / totalSoldQty) * 1000) / 10 : 0;
                        const tr = document.createElement('tr');
                        tr.className = 'cursor-pointer';
                        tr.dataset.prodKey = `${st.productId || ''}::${st.name}`;
                        p4_enableRowSelection(tr, () => p4_selectTopProductRow(st));
                        tr.innerHTML = `
                            <td data-label="الترتيب">${p4_toEnglishDigits(idx + 1)}</td>
                            <td data-label="اسم الصنف" class="font-extrabold">${p4_escapeHtml(st.name)}</td>
                            <td data-label="الكمية">${p4_formatMoney(st.qty)}</td>
                            <td data-label="الإيراد" class="text-emerald-700 font-extrabold">${p4_formatMoney(st.revenue)}</td>
                            <td data-label="النسبة"><span class="px-2.5 py-0.5 rounded-lg p4_badge_sky text-sm">${p4_formatMoney(pct)}%</span></td>
                        `;
                        tbody.appendChild(tr);
                    });
                }
            }
            p4_applyHybridDisplayMode();
        }

        function p4_openReportKpiModal(type) {
            p4_currentReportKpiMode = type;
            const modal = document.getElementById('p4_reportKpiModal');
            const titleEl = document.getElementById('p4_kpiModalTitle');
            const subEl = document.getElementById('p4_kpiModalSubtitle');
            const lblEl = document.getElementById('p4_kpiModalTotalLabel');
            const dispEl = document.getElementById('p4_kpiModalTotalDisplay');
            const cont = document.getElementById('p4_kpiModalTableContainer');
            if (!modal || !cont) return;

            const { start: s, end: e } = p4_getReportDateRange();
            const metrics = p4_computeNetProfitForRange(s, e);
            subEl.textContent = `الفترة: ${p4_formatDisplayDate(s)} إلى ${p4_formatDisplayDate(e)}`;

            if (type === 'sales') {
                titleEl.textContent = 'فواتير المبيعات بالفترة';
                lblEl.textContent = 'إجمالي المبيعات:';
                dispEl.textContent = `${p4_formatMoney(metrics.totalSales)}`;
                cont.innerHTML = `
                    <div class="p4_hybrid_scroll app-modal-table"><table class="p4_data_table">
                        <thead><tr><th>الفاتورة</th><th>التاريخ</th><th>الزبون</th><th>الإجمالي</th><th>المقبوض</th><th>المتبقي</th></tr></thead>
                        <tbody>${metrics.saleInvoices.map(inv => {
                            const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.totalCost, 0);
                            const paid = p4_parseSafeFloat(inv.paidAmount, 0);
                            const rem = Math.max(0, tot - paid);
                            return `<tr>
                                <td data-label="الفاتورة">${p4_escapeHtml(inv.id || '')}</td>
                                <td data-label="التاريخ">${p4_formatDisplayDate(inv.date)}</td>
                                <td data-label="الزبون">${p4_escapeHtml(inv.partyName || inv.customerName || 'زبون عابر')}</td>
                                <td data-label="الإجمالي">${p4_formatMoney(tot)}</td>
                                <td data-label="المقبوض">${p4_formatMoney(paid)}</td>
                                <td data-label="المتبقي">${rem > 0 ? p4_formatMoney(rem) + '' : 'خالص'}</td>
                            </tr>`;
                        }).join('') || '<tr><td colspan="6" class="text-center">لا توجد فواتير</td></tr>'}</tbody>
                    </table></div>`;
            } else if (type === 'cogs') {
                titleEl.textContent = 'تكلفة البضاعة المباعة (COGS)';
                lblEl.textContent = 'إجمالي التكلفة:';
                dispEl.textContent = `${p4_formatMoney(metrics.totalCOGS)}`;
                const items = [];
                metrics.saleInvoices.forEach(inv => (inv.items || []).forEach(it => items.push({ name: it.name, qty: it.quantity, cost: p4_getInvoiceItemCost(it) })));
                cont.innerHTML = `
                    <div class="p4_hybrid_scroll app-modal-table"><table class="p4_data_table">
                        <thead><tr><th>الصنف</th><th>الكمية</th><th>تكلفة الشراء</th></tr></thead>
                        <tbody>${items.map(it => `<tr>
                            <td data-label="الصنف">${p4_escapeHtml(it.name || '')}</td>
                            <td data-label="الكمية">${p4_formatMoney(it.qty)}</td>
                            <td data-label="تكلفة الشراء">${p4_formatMoney(it.cost)}</td>
                        </tr>`).join('') || '<tr><td colspan="3" class="text-center">لا توجد أصناف مباعة</td></tr>'}</tbody>
                    </table></div>`;
            } else if (type === 'gross_profit') {
                titleEl.textContent = 'مجمل الربح التجاري';
                lblEl.textContent = 'مجمل الربح:';
                dispEl.textContent = `${metrics.grossProfit >= 0 ? '+' : ''}${p4_formatMoney(metrics.grossProfit)}`;
                cont.innerHTML = `<div class="space-y-2">
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between"><span>إجمالي المبيعات</span><strong>${p4_formatMoney(metrics.totalSales)}</strong></div>
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between"><span>(-) تكلفة المباع</span><strong>${p4_formatMoney(metrics.totalCOGS)}</strong></div>
                    <div class="p-3 rounded-xl bg-sky-50 border border-sky-200 flex justify-between"><span>(=) مجمل الربح</span><strong class="text-sky-800">${p4_formatMoney(metrics.grossProfit)}</strong></div>
                </div>`;
            } else if (type === 'net_profit') {
                titleEl.textContent = 'قائمة الدخل وصافي الربح الحقيقي';
                lblEl.textContent = 'صافي الربح:';
                dispEl.textContent = `${metrics.netIncome >= 0 ? '+' : ''}${p4_formatMoney(metrics.netIncome)}`;
                cont.innerHTML = `<div class="space-y-2">
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between"><span>مجمل الربح التجاري</span><strong>${p4_formatMoney(metrics.grossProfit)}</strong></div>
                    <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 flex justify-between"><span>(-) المصروفات التشغيلية</span><strong class="text-rose-600">${p4_formatMoney(metrics.totalExpenses)}</strong></div>
                    <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 flex justify-between"><span>(-) خسائر التالف</span><strong class="text-amber-700">${p4_formatMoney(metrics.totalDamagedLoss)}</strong></div>
                    <div class="p-3 rounded-xl bg-sky-50 border border-sky-200 flex justify-between"><span>(-) الرواتب والأجور</span><strong class="text-sky-800">${p4_formatMoney(metrics.totalSalaries)}</strong></div>
                    <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between"><span>(=) صافي الربح الحقيقي</span><strong class="text-emerald-700">${p4_formatMoney(metrics.netIncome)}</strong></div>
                </div>`;
            } else {
                titleEl.textContent = 'ديون الفترة الآجلة';
                lblEl.textContent = 'إجمالي الديون:';
                dispEl.textContent = `${p4_formatMoney(metrics.periodDebt)}`;
                const debtors = metrics.saleInvoices.filter(inv => p4_parseSafeFloat(inv.totalAmount ?? inv.totalCost, 0) - p4_parseSafeFloat(inv.paidAmount, 0) > 0);
                cont.innerHTML = `
                    <div class="p4_hybrid_scroll app-modal-table"><table class="p4_data_table">
                        <thead><tr><th>الزبون</th><th>التاريخ</th><th>الإجمالي</th><th>المقبوض</th><th>الدين</th></tr></thead>
                        <tbody>${debtors.map(inv => {
                            const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.totalCost, 0);
                            const paid = p4_parseSafeFloat(inv.paidAmount, 0);
                            return `<tr>
                                <td data-label="الزبون">${p4_escapeHtml(inv.partyName || inv.customerName || 'زبون')}</td>
                                <td data-label="التاريخ">${p4_formatDisplayDate(inv.date)}</td>
                                <td data-label="الإجمالي">${p4_formatMoney(tot)}</td>
                                <td data-label="المقبوض">${p4_formatMoney(paid)}</td>
                                <td data-label="الدين" class="text-rose-600 font-extrabold">${p4_formatMoney(tot - paid)}</td>
                            </tr>`;
                        }).join('') || '<tr><td colspan="5" class="text-center">لا توجد ديون في هذه الفترة</td></tr>'}</tbody>
                    </table></div>`;
            }

            modal.classList.remove('hidden');
        }

        function p4_closeReportKpiModal() {
            const m = document.getElementById('p4_reportKpiModal');
            if (m) m.classList.add('hidden');
        }

        function p4_printReportKpiReport() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            area.innerHTML = `<div style="direction:rtl;text-align:right;">
                <h2>${p4_escapeHtml(document.getElementById('p4_kpiModalTitle')?.textContent || 'تقرير مالي')}</h2>
                <p>${p4_escapeHtml(document.getElementById('p4_kpiModalSubtitle')?.textContent || '')}</p>
                <p><strong>${p4_escapeHtml(document.getElementById('p4_kpiModalTotalLabel')?.textContent || '')} ${p4_escapeHtml(document.getElementById('p4_kpiModalTotalDisplay')?.textContent || '')}</strong></p>
                <div>${document.getElementById('p4_kpiModalTableContainer')?.innerHTML || ''}</div>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        function p4_openFinancialCenterModal(mode) {
            p4_currentFinCenterMode = mode;
            const modal = document.getElementById('p4_financialCenterModal');
            const titleEl = document.getElementById('p4_finModalTitle');
            const totalLbl = document.getElementById('p4_finModalTotalLabel');
            const totalDisp = document.getElementById('p4_finModalTotalDisplay');
            const cont = document.getElementById('p4_finModalTableContainer');
            if (!modal || !cont) return;

            if (mode === 'cust_debt' || mode === 'supp_debt') {
                const isCust = mode === 'cust_debt';
                titleEl.textContent = isCust ? 'جدول ديون الزبائن (لنا)' : 'جدول ديون الموردين (علينا)';
                totalLbl.textContent = 'الإجمالي:';
                const list = (p4_appData.parties || []).filter(p => p.type === (isCust ? 'customer' : 'supplier') && p4_parseSafeFloat(p.balance, 0) > 0);
                const sum = list.reduce((a, b) => a + p4_parseSafeFloat(b.balance, 0), 0);
                totalDisp.textContent = `${p4_formatMoney(sum)}`;
                cont.innerHTML = `<div class="p4_hybrid_scroll app-modal-table"><table class="p4_data_table">
                    <thead><tr><th>الاسم</th><th>الهاتف</th><th>الرصيد</th></tr></thead>
                    <tbody>${list.map(p => `<tr>
                        <td data-label="الاسم">${p4_escapeHtml(p.name)}</td>
                        <td data-label="الهاتف">${p4_escapeHtml(p.phone || '--')}</td>
                        <td data-label="الرصيد">${p4_formatMoney(p.balance)}</td>
                    </tr>`).join('') || '<tr><td colspan="3" class="text-center">لا توجد أرصدة مدينة</td></tr>'}</tbody>
                </table></div>`;
            } else {
                const isRetail = mode === 'stock_retail';
                titleEl.textContent = isRetail ? 'قيمة بضاعة المخزن بسعر البيع' : 'قيمة بضاعة المخزن بسعر التكلفة';
                totalLbl.textContent = 'الإجمالي:';
                const prods = (p4_appData.products || []).filter(p => !p.isComposite);
                const sum = prods.reduce((a, p) => a + p4_parseSafeFloat(p.stockQuantity, 0) * p4_parseSafeFloat(isRetail ? p.salePrice : p.costPrice, 0), 0);
                totalDisp.textContent = `${p4_formatMoney(sum)}`;
                cont.innerHTML = `<div class="p4_hybrid_scroll app-modal-table"><table class="p4_data_table">
                    <thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
                    <tbody>${prods.map(p => {
                        const unitPrice = p4_parseSafeFloat(isRetail ? p.salePrice : p.costPrice, 0);
                        const qty = p4_parseSafeFloat(p.stockQuantity, 0);
                        return `<tr>
                            <td data-label="الصنف">${p4_escapeHtml(p.name)}</td>
                            <td data-label="الكمية">${p4_formatMoney(qty)}</td>
                            <td data-label="سعر الوحدة">${p4_formatMoney(unitPrice)}</td>
                            <td data-label="الإجمالي">${p4_formatMoney(qty * unitPrice)}</td>
                        </tr>`;
                    }).join('') || '<tr><td colspan="4" class="text-center">لا توجد أصناف</td></tr>'}</tbody>
                </table></div>`;
            }
            modal.classList.remove('hidden');
        }

        function p4_closeFinancialCenterModal() {
            const m = document.getElementById('p4_financialCenterModal');
            if (m) m.classList.add('hidden');
        }

        function p4_printFinancialCenterReport() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            area.innerHTML = `<div style="direction:rtl;text-align:right;">
                <h2>${p4_escapeHtml(document.getElementById('p4_finModalTitle')?.textContent || 'المركز المالي')}</h2>
                <p><strong>${p4_escapeHtml(document.getElementById('p4_finModalTotalDisplay')?.textContent || '')}</strong></p>
                <div>${document.getElementById('p4_finModalTableContainer')?.innerHTML || ''}</div>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        function p4_openWalletStatementModal(walletId, mode = 'today') {
            p4_activeWalletModalId = walletId;
            const pm = (p4_appData.paymentMethods || []).find(p => p.id === walletId) || { id: walletId, name: p4_getPaymentMethodLabel(walletId) };
            const nameEl = document.getElementById('p4_modalWalletName');
            if (nameEl) {
                nameEl.textContent = `كشف حساب: ${pm.name}`;
                nameEl.title = nameEl.textContent;
            }

            const { start: rStart, end: rEnd, todayStr } = p4_getReportDateRange();
            const sInp = document.getElementById('p4_walletModalStartDate');
            const eInp = document.getElementById('p4_walletModalEndDate');
            if (mode === 'custom' && p4_reportPeriodMode === 'custom') {
                if (sInp) sInp.value = rStart;
                if (eInp) eInp.value = rEnd;
                p4_setWalletModalFilter('custom');
            } else {
                if (sInp) sInp.value = todayStr;
                if (eInp) eInp.value = todayStr;
                p4_setWalletModalFilter('today');
            }
            document.getElementById('p4_walletStatementModal').classList.remove('hidden');
        }

        function p4_closeWalletStatementModal() {
            const m = document.getElementById('p4_walletStatementModal');
            if (m) m.classList.add('hidden');
            p4_activeWalletModalId = null;
        }

        function p4_setWalletModalFilter(mode) {
            p4_walletModalFilterMode = mode;
            const bToday = document.getElementById('p4_btnWalletFilterToday');
            const bCustom = document.getElementById('p4_btnWalletFilterCustom');
            const rangeBox = document.getElementById('p4_walletModalCustomRange');
            if (bToday) bToday.className = mode === 'today' ? 'p4_btn_primary px-3.5 text-sm' : 'p4_btn_secondary px-3.5 text-sm';
            if (bCustom) bCustom.className = mode === 'custom' ? 'p4_btn_primary px-3.5 text-sm' : 'p4_btn_secondary px-3.5 text-sm';
            if (rangeBox) rangeBox.classList.toggle('hidden', mode !== 'custom');
            p4_renderWalletModalTransactions();
        }

        function p4_renderWalletModalTransactions() {
            if (!p4_activeWalletModalId) return;
            const todayStr = p4_getWesternDateString(new Date());
            let s = todayStr;
            let e = todayStr;
            if (p4_walletModalFilterMode === 'custom') {
                s = document.getElementById('p4_walletModalStartDate')?.value || todayStr;
                e = document.getElementById('p4_walletModalEndDate')?.value || todayStr;
                if (s > e) { const tmp = s; s = e; e = tmp; }
            }
            const sub = document.getElementById('p4_modalWalletPeriodSubtitle');
            if (sub) {
                const formatDate = date => '\u2066' + p4_formatDisplayDate(date) + '\u2069';
                sub.textContent = s === e ? `تاريخ: ${formatDate(s)}` : `الفترة: ${formatDate(s)} إلى ${formatDate(e)}`;
            }

            const entries = [];
            (p4_appData.invoices || []).forEach(inv => {
                const paid = p4_parseSafeFloat(inv.paidAmount, 0);
                if (inv.paymentMethod === p4_activeWalletModalId && paid > 0 && inv.date >= s && inv.date <= e) {
                    const isSale = inv.type === 'sale';
                    entries.push({ title: `${isSale ? 'مبيعات' : 'مشتريات'}: ${inv.partyName || inv.customerName || ''}`, date: inv.date, amt: paid, isPositive: isSale, kind: isSale ? 'sale' : 'purchase' });
                }
            });
            (p4_appData.deposits || []).forEach(dep => {
                if (dep.wallet === p4_activeWalletModalId && dep.date >= s && dep.date <= e) {
                    entries.push({ title: `إيداع: ${dep.note || ''}`, date: dep.date, amt: p4_parseSafeFloat(dep.amount, 0), isPositive: true, kind: 'deposit' });
                }
            });
            (p4_appData.expenses || []).forEach(exp => {
                if (exp.wallet === p4_activeWalletModalId && exp.date >= s && exp.date <= e) {
                    entries.push({ title: `مصروف: ${exp.note || ''}`, date: exp.date, amt: p4_parseSafeFloat(exp.amount, 0), isPositive: false, kind: 'expense' });
                }
            });

            const sumSales = entries.filter(x => x.kind === 'sale').reduce((a, b) => a + b.amt, 0);
            const sumPur = entries.filter(x => x.kind === 'purchase').reduce((a, b) => a + b.amt, 0);
            const sumDep = entries.filter(x => x.kind === 'deposit').reduce((a, b) => a + b.amt, 0);
            const sumExp = entries.filter(x => x.kind === 'expense').reduce((a, b) => a + b.amt, 0);
            const net = Math.round(((sumSales + sumDep) - (sumPur + sumExp)) * 100) / 100;

            document.getElementById('p4_statWalletInvoices').textContent = `${p4_formatMoney(sumSales)}`;
            document.getElementById('p4_statWalletPurchases').textContent = `${p4_formatMoney(sumPur)}`;
            document.getElementById('p4_statWalletDeposits').textContent = `${p4_formatMoney(sumDep)}`;
            document.getElementById('p4_statWalletExpenses').textContent = `${p4_formatMoney(sumExp)}`;
            document.getElementById('p4_modalWalletPeriodNet').textContent = `${net >= 0 ? '+' : ''}${p4_formatMoney(net)}`;

            const listEl = document.getElementById('p4_modalWalletTransactionsList');
            if (!listEl) return;
            listEl.innerHTML = entries.length === 0
                ? `<div class="p-4 text-center text-slate-500 bg-slate-50 rounded-xl">لا توجد حركات في هذه الفترة</div>`
                : entries.map(en => {
                    const title = p4_escapeHtml(en.title);
                    return `<div class="p4_wallet_transaction p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                        <div class="p4_wallet_transaction_details"><strong class="p4_wallet_transaction_title block" title="${title}">${title}</strong><span class="text-sm text-slate-600">${p4_formatDisplayDate(en.date)}</span></div>
                        <strong dir="ltr" class="p4_wallet_transaction_amount ${en.isPositive ? 'text-emerald-700' : 'text-rose-600'}">${en.isPositive ? '+' : '-'}${p4_formatMoney(en.amt)}</strong>
                    </div>`;
                }).join('');
        }

        function p4_printWalletStatementCard() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            area.innerHTML = `<div style="direction:rtl;text-align:right;">
                <h2>${p4_escapeHtml(document.getElementById('p4_modalWalletName')?.textContent || 'كشف محفظة')}</h2>
                <p>${p4_escapeHtml(document.getElementById('p4_modalWalletPeriodSubtitle')?.textContent || '')}</p>
                <p><strong>${p4_escapeHtml(document.getElementById('p4_modalWalletPeriodNet')?.textContent || '0')}</strong></p>
                <div>${document.getElementById('p4_modalWalletTransactionsList')?.innerHTML || ''}</div>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        function p4_openProductSalesAnalysisModal(prodName, prodId) {
            p4_activeProductAnalysisName = prodName;
            p4_activeProductAnalysisId = prodId;
            const todayStr = p4_getWesternDateString(new Date());
            const sInp = document.getElementById('p4_prodAnalysisStartDate');
            const eInp = document.getElementById('p4_prodAnalysisEndDate');
            if (sInp) sInp.value = todayStr;
            if (eInp) eInp.value = todayStr;
            p4_setProductAnalysisFilter('period');
            document.getElementById('p4_productSalesAnalysisModal').classList.remove('hidden');
        }

        function p4_closeProductSalesAnalysisModal() {
            const m = document.getElementById('p4_productSalesAnalysisModal');
            if (m) m.classList.add('hidden');
        }

        function p4_setProductAnalysisFilter(mode) {
            p4_prodAnalysisFilterMode = mode;
            ['period', 'all', 'custom'].forEach(k => {
                const btn = document.getElementById(`p4_btnProdAnalysis${k === 'period' ? 'Period' : (k === 'all' ? 'AllTime' : 'Custom')}`);
                if (btn) btn.className = mode === k ? 'p4_btn_primary px-3 text-sm' : 'p4_btn_secondary px-3 text-sm';
            });
            const row = document.getElementById('p4_prodAnalysisCustomDateRow');
            if (row) row.classList.toggle('hidden', mode !== 'custom');
            p4_renderProductAnalysisData();
        }

        function p4_renderProductAnalysisData() {
            if (!p4_activeProductAnalysisName) return;
            const todayStr = p4_getWesternDateString(new Date());
            let s = '2000-01-01';
            let e = '2099-12-31';
            if (p4_prodAnalysisFilterMode === 'period') {
                const r = p4_getReportDateRange();
                s = r.start;
                e = r.end;
            } else if (p4_prodAnalysisFilterMode === 'custom') {
                s = document.getElementById('p4_prodAnalysisStartDate')?.value || todayStr;
                e = document.getElementById('p4_prodAnalysisEndDate')?.value || todayStr;
                if (s > e) { const tmp = s; s = e; e = tmp; }
            }

            document.getElementById('p4_prodAnalysisTitle').textContent = p4_activeProductAnalysisName;
            document.getElementById('p4_prodAnalysisSubtitle').textContent = p4_prodAnalysisFilterMode === 'all' ? 'كافة الأوقات' : `من ${p4_formatDisplayDate(s)} إلى ${p4_formatDisplayDate(e)}`;

            const targetName = p4_activeProductAnalysisName.trim().toLowerCase();
            const invoices = (p4_appData.invoices || []).filter(i => i.type === 'sale' && i.date >= s && i.date <= e);
            const overallSales = invoices.reduce((sum, i) => sum + p4_parseSafeFloat(i.totalAmount ?? i.total ?? i.totalCost, 0), 0);

            let count = 0;
            let income = 0;
            let debtCents = 0;
            const listHtml = [];

            invoices.forEach(inv => {
                const revs = p4_getInvoiceNetItemRevenues(inv);
                const matches = (inv.items || []).map((it, idx) => ({ it, idx })).filter(({ it }) =>
                    (p4_activeProductAnalysisId && it.productId === p4_activeProductAnalysisId) ||
                    (it.name && it.name.trim().toLowerCase() === targetName)
                );
                if (matches.length > 0) {
                    count += 1;
                    const lineRev = matches.reduce((sum, m) => sum + p4_parseSafeFloat(revs[m.idx], 0), 0);
                    income += lineRev;
                    const itemDebts = p4_getInvoiceItemDebtCents(inv, revs);
                    debtCents += matches.reduce((sum, match) => sum + itemDebts[match.idx], 0);
                    listHtml.push(`<div class="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                        <div><strong>${p4_escapeHtml(inv.partyName || inv.customerName || 'زبون عابر')}</strong><span class="block text-sm text-slate-600">${p4_formatDisplayDate(inv.date)}</span></div>
                        <strong class="text-emerald-700">${p4_formatMoney(lineRev)}</strong>
                    </div>`);
                }
            });

            const pct = overallSales > 0 ? Math.round((income / overallSales) * 1000) / 10 : 0;
            document.getElementById('p4_prodAnalysisTotalIncome').textContent = p4_formatMoney(income);
            document.getElementById('p4_prodAnalysisCountStat').textContent = p4_toEnglishDigits(count);
            document.getElementById('p4_prodAnalysisIncomeStat').textContent = p4_formatMoney(income);
            document.getElementById('p4_prodAnalysisDebtStat').textContent = p4_formatMoney(debtCents / 100);
            document.getElementById('p4_prodAnalysisPctStat').textContent = `${p4_formatMoney(pct)}%`;
            document.getElementById('p4_prodAnalysisTransactionsList').innerHTML = listHtml.join('') || `<div class="p-4 text-center text-slate-500 bg-slate-50 rounded-xl">لا توجد عمليات مسجلة</div>`;
        }

        function p4_printProductAnalysisReport() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            area.innerHTML = `<div style="direction:rtl;text-align:right;">
                <h2>${p4_escapeHtml(document.getElementById('p4_prodAnalysisTitle')?.textContent || 'تحليل صنف')}</h2>
                <p><strong>إجمالي الدخل: ${p4_escapeHtml(document.getElementById('p4_prodAnalysisTotalIncome')?.textContent || '0')}</strong></p>
                <div>${document.getElementById('p4_prodAnalysisTransactionsList')?.innerHTML || ''}</div>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        function p4_printFullCommercialReportView() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            const now = new Date();
            area.innerHTML = `<div style="direction:rtl;text-align:right;padding:12px;">
                <h2>${p4_escapeHtml(p4_appData.businessName || 'مقهى زينة')}</h2>
                <p>${p4_escapeHtml(document.getElementById('p4_reportFilterLabel')?.textContent || '')} — ${p4_getWesternDateString(now)}</p>
                <p>إجمالي المبيعات: <strong>${p4_escapeHtml(document.getElementById('p4_repTotalSales')?.textContent || '0')}</strong></p>
                <p>تكلفة المباع (COGS): <strong>${p4_escapeHtml(document.getElementById('p4_repTotalCOGS')?.textContent || '0')}</strong></p>
                <p>مجمل الربح التجاري: <strong>${p4_escapeHtml(document.getElementById('p4_repGrossProfit')?.textContent || '0')}</strong></p>
                <p>المصروفات التشغيلية: <strong>${p4_escapeHtml(document.getElementById('p4_repTotalExpenses')?.textContent || '0')}</strong></p>
                <p>خسائر التالف: <strong>${p4_escapeHtml(document.getElementById('p4_repTotalDamagedLoss')?.textContent || '0')}</strong></p>
                <p>الرواتب والأجور: <strong>${p4_escapeHtml(document.getElementById('p4_repTotalSalaries')?.textContent || '0')}</strong></p>
                <p>صافي الربح الحقيقي: <strong>${p4_escapeHtml(document.getElementById('p4_repNetIncome')?.textContent || '0')}</strong></p>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        /* =====================================================================
           Partners & Profit Distribution (p4_)
           ===================================================================== */
        function p4_getPartnerDrawnTotal(partner) {
            return Math.round(((partner?.withdrawals || []).reduce((s, w) => s + p4_parseSafeFloat(w.amount, 0), 0)) * 100) / 100;
        }

        function p4_migratePartnerWorkerLink(pt) {
            if (!pt || typeof pt !== 'object') return '';
            const rawNotes = String(pt.notes || '');
            const match = rawNotes.match(/مرتبط بالعامل:\s*(worker-profile-[^\s|،,\n]+|[^\s|،,\n]+)/);
            let workerId = String(pt.workerId || '').trim();
            if (match) {
                if (!workerId) workerId = match[1].trim();
                pt.notes = rawNotes
                    .replace(/\s*[|—-]?\s*مرتبط بالعامل:\s*(worker-profile-[^\s|،,\n]+|[^\s|،,\n]+)\s*[|—-]?\s*/g, ' ')
                    .replace(/\s{2,}/g, ' ')
                    .trim();
                pt.workerId = workerId;
            }
            return workerId;
        }

        function p4_getLinkedWorkerName(workerId) {
            const id = String(workerId || '').trim();
            if (!id) return '';
            const parties = Array.isArray(window.storeData?.parties) ? window.storeData.parties : (p4_appData.parties || []);
            const emp = parties.find(p =>
                p && p.type === 'employee' && (
                    p.id === id ||
                    `worker-profile-${p.id}` === id ||
                    (p.workerProfileId && p.workerProfileId === id) ||
                    (p.id && id.endsWith(p.id))
                )
            );
            return emp?.name || id.replace(/^worker-profile-/, '');
        }

        function p4_renderPartnerWorkerLinkBadge(workerId) {
            const box = document.getElementById('p4_partnerWorkerLinkBox');
            const badge = document.getElementById('p4_partnerWorkerLinkBadge');
            const capCol = document.getElementById('p4_partnerCapitalCol');
            const idInput = document.getElementById('p4_partnerWorkerIdInput');
            const cleanId = String(workerId || '').trim();
            if (idInput) idInput.value = cleanId;
            if (!box || !badge) return;
            if (!cleanId) {
                box.classList.add('hidden');
                badge.textContent = '';
                if (capCol) capCol.classList.add('sm:col-span-2');
                return;
            }
            const workerName = p4_getLinkedWorkerName(cleanId);
            badge.textContent = `مرتبط بملف العامل: ${workerName}`;
            box.classList.remove('hidden');
            if (capCol) capCol.classList.remove('sm:col-span-2');
        }

        function p4_computePartnerMetrics() {
            const partners = p4_appData.partners || [];
            partners.forEach(p4_migratePartnerWorkerLink);
            const allTimeProfit = p4_computeNetProfitForRange('2000-01-01', '2099-12-31').netIncome;
            const sharesTotal = Math.round(partners.reduce((s, p) => s + p4_parseSafeFloat(p.sharePercent, 0), 0) * 100) / 100;
            const totalDrawn = Math.round(partners.reduce((s, p) => s + p4_getPartnerDrawnTotal(p), 0) * 100) / 100;

            const enriched = partners.map(p => {
                const pct = p4_parseSafeFloat(p.sharePercent, 0);
                const shareProfit = Math.round(((allTimeProfit * pct) / 100) * 100) / 100;
                const drawn = p4_getPartnerDrawnTotal(p);
                const remaining = Math.round((shareProfit - drawn) * 100) / 100;
                return { ...p, shareProfit, drawn, remaining };
            });

            const totalRemaining = Math.round(enriched.reduce((s, p) => s + p.remaining, 0) * 100) / 100;
            return { allTimeProfit, sharesTotal, totalDrawn, totalRemaining, enriched };
        }

        function p4_renderPartnersSection() {
            if (!Array.isArray(p4_appData.partners)) p4_appData.partners = [];
            const summary = p4_computePartnerMetrics();

            document.getElementById('p4_statPartnersCount').textContent = p4_toEnglishDigits(p4_appData.partners.length);
            document.getElementById('p4_statSharesTotal').textContent = `${p4_formatMoney(summary.sharesTotal)}%`;
            document.getElementById('p4_statDistributableProfit').textContent = `${p4_formatMoney(summary.allTimeProfit)}`;
            document.getElementById('p4_statPartnersDrawn').textContent = `${p4_formatMoney(summary.totalDrawn)}`;
            const remLabelEl = document.getElementById('p4_statPartnersRemainingLabel');
            const remValEl = document.getElementById('p4_statPartnersRemaining');
            const remIsPos = summary.totalRemaining >= 0;
            if (remLabelEl) remLabelEl.textContent = remIsPos ? 'أرباح متبقية للشركاء' : 'سحب زائد على الشركاء';
            if (remValEl) {
                remValEl.textContent = p4_formatMoney(Math.abs(summary.totalRemaining));
                remValEl.className = remIsPos ? 'p4_partner_rem_pos' : 'p4_partner_rem_neg';
            }
            document.getElementById('p4_partnersListCount').textContent = `${p4_toEnglishDigits(p4_appData.partners.length)} شريك`;

            const tbody = document.getElementById('p4_partnersTableBody');
            if (!tbody) return;
            tbody.innerHTML = '';

            if (summary.enriched.length === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center text-slate-500">لا يوجد شركاء مسجلون بعد — أضف شريكاً من النموذج المجاور</td></tr>`;
                p4_updatePartnerHeaderActions();
                p4_applyHybridDisplayMode();
                return;
            }

            summary.enriched.forEach(pt => {
                const tr = document.createElement('tr');
                const isSel = pt.id === window.p4_selectedPartnerId;
                tr.className = `cursor-pointer transition-colors ${isSel ? 'bg-sky-50' : ''}`;
                tr.dataset.recordId = pt.id;
                tr.tabIndex = 0;
                tr.setAttribute('aria-selected', String(isSel));
                tr.onclick = () => p4_selectPartnerRow(pt.id);
                tr.onkeydown = event => { if (event.key === 'Enter') tr.click(); };
                tr.innerHTML = `
                    <td data-label="اسم الشريك" class="font-extrabold">${p4_escapeHtml(pt.name)}</td>
                    <td data-label="رقم الهاتف">${p4_escapeHtml(pt.phone || '--')}</td>
                    <td data-label="النسبة"><span class="inline-flex items-center px-2.5 py-0.5 rounded-lg p4_badge_sky text-sm whitespace-nowrap" dir="ltr" lang="en">${p4_formatMoney(pt.sharePercent)}%</span></td>
                    <td data-label="نصيب الربح" class="text-sky-800 font-extrabold whitespace-nowrap">${p4_formatMoney(pt.shareProfit)}</td>
                    <td data-label="المسحوب" class="text-amber-700 font-bold whitespace-nowrap">${p4_formatMoney(pt.drawn)}</td>
                    <td data-label="المتبقي"><span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg whitespace-nowrap ${pt.remaining >= 0 ? 'p4_badge_success' : 'p4_badge_danger'} text-sm"><span dir="ltr" lang="en">${p4_formatMoney(Math.abs(pt.remaining))}</span><span class="text-xs font-bold">${pt.remaining >= 0 ? 'له أرباح' : 'سحب زائد'}</span></span></td>
                `;
                tbody.appendChild(tr);
            });

            p4_updatePartnerHeaderActions();
            p4_applyHybridDisplayMode();
        }

        window.p4_selectedPartnerId = null;

        function p4_updatePartnerHeaderActions() {
            const hasSel = !!window.p4_selectedPartnerId && (p4_appData.partners || []).some(p => p.id === window.p4_selectedPartnerId);
            ['p4_ptActWithdraw', 'p4_ptActEdit', 'p4_ptActHistory', 'p4_ptActDelete'].forEach(id => {
                const btn = document.getElementById(id);
                if (btn) btn.disabled = !hasSel;
            });
        }

        function p4_selectPartnerRow(id) {
            window.p4_selectedPartnerId = id;
            document.querySelectorAll('#p4_partnersTableBody tr[data-record-id]').forEach(row => {
                const selected = row.dataset.recordId === id;
                row.classList.toggle('bg-sky-50', selected);
                row.setAttribute('aria-selected', String(selected));
            });
            p4_updatePartnerHeaderActions();
            p4_openPartnerDetailsModal(id);
        }

        function p4_openPartnerDetailsModal(id) {
            const summary = p4_computePartnerMetrics();
            const pt = summary.enriched.find(p => p.id === id);
            const modal = document.getElementById('p4_partnerDetailsModal');
            const body = document.getElementById('p4_ptDetailsBody');
            const titleEl = document.getElementById('p4_ptDetailsModalTitle');
            if (!pt || !modal || !body) return;

            const workerId = p4_migratePartnerWorkerLink(pt);
            const workerName = workerId ? p4_getLinkedWorkerName(workerId) : '';
            window.p4_selectedPartnerId = pt.id;
            if (titleEl) titleEl.textContent = pt.name || 'تفاصيل الشريك';

            body.innerHTML = `
                <div class="grid grid-cols-2 gap-2.5 text-sm">
                    <div class="p4_pt_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">اسم الشريك</div>
                        <div class="text-slate-900 font-semibold">${p4_escapeHtml(pt.name || '')}</div>
                    </div>
                    ${workerName ? `
                    <div class="p4_pt_detail_box col-span-2 rounded-xl bg-sky-50 border border-sky-200 px-3 py-2.5">
                        <div class="text-xs text-sky-700 mb-0.5">الربط الوظيفي</div>
                        <div class="text-sky-900 font-bold">مرتبط بملف العامل: ${p4_escapeHtml(workerName)}</div>
                    </div>` : ''}
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">رقم الهاتف</div>
                        <div class="font-mono text-slate-800" dir="ltr">${p4_escapeHtml(pt.phone || '--')}</div>
                    </div>
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">نسبة الحصة</div>
                        <div class="font-mono text-[#0284C7]" lang="en">${p4_formatMoney(pt.sharePercent)}%</div>
                    </div>
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">رأس المال</div>
                        <div class="font-mono text-slate-800" lang="en">${p4_formatMoney(pt.capital || 0)}</div>
                    </div>
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">نصيب الربح</div>
                        <div class="font-mono text-sky-800" lang="en">${p4_formatMoney(pt.shareProfit)}</div>
                    </div>
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">المسحوب</div>
                        <div class="font-mono text-amber-700" lang="en">${p4_formatMoney(pt.drawn)}</div>
                    </div>
                    <div class="p4_pt_detail_box rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">${pt.remaining >= 0 ? 'له أرباح' : 'سحب زائد'}</div>
                        <div class="font-mono ${pt.remaining >= 0 ? 'text-emerald-700' : 'text-rose-600'}" lang="en">${p4_formatMoney(Math.abs(pt.remaining))}</div>
                    </div>
                    <div class="p4_pt_detail_box col-span-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                        <div class="text-xs text-slate-500 mb-0.5">ملاحظات</div>
                        <div class="text-slate-700">${p4_escapeHtml((pt.notes || '').trim() || 'لا توجد ملاحظات')}</div>
                    </div>
                </div>
            `;
            modal.classList.remove('hidden');
        }

        function p4_closePartnerDetailsModal() {
            document.getElementById('p4_partnerDetailsModal')?.classList.add('hidden');
        }

        function p4_openNewPartnerModal() {
            p4_resetPartnerForm();
            document.getElementById('p4_partnerFormModal')?.classList.remove('hidden');
        }

        function p4_closePartnerFormModal() {
            document.getElementById('p4_partnerFormModal')?.classList.add('hidden');
        }

        function p4_withdrawSelectedPartner() {
            if (window.p4_selectedPartnerId) p4_openPartnerWithdrawModal(window.p4_selectedPartnerId);
        }

        function p4_editSelectedPartner() {
            if (!window.p4_selectedPartnerId) return;
            p4_editPartner(window.p4_selectedPartnerId);
            document.getElementById('p4_partnerFormModal')?.classList.remove('hidden');
        }

        function p4_historySelectedPartner() {
            if (window.p4_selectedPartnerId) p4_openPartnerHistoryModal(window.p4_selectedPartnerId);
        }

        function p4_deleteSelectedPartner() {
            if (window.p4_selectedPartnerId) p4_deletePartner(window.p4_selectedPartnerId);
        }

        function p4_resetPartnerForm() {
            document.getElementById('p4_editPartnerId').value = '';
            document.getElementById('p4_partnerNameInput').value = '';
            document.getElementById('p4_partnerPhoneInput').value = '';
            document.getElementById('p4_partnerShareInput').value = '';
            document.getElementById('p4_partnerCapitalInput').value = '';
            document.getElementById('p4_partnerNotesInput').value = '';
            p4_renderPartnerWorkerLinkBadge('');
            document.getElementById('p4_partnerFormTitle').textContent = 'إضافة شريك جديد';
            document.getElementById('p4_savePartnerBtnText').textContent = 'حفظ بيانات الشريك';
        }

        async function p4_savePartner() {
            if (document.getElementById('p4_editPartnerId')?.value.trim()) { if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return; }
            const editId = document.getElementById('p4_editPartnerId')?.value.trim();
            const name = document.getElementById('p4_partnerNameInput')?.value.trim();
            const phone = p4_toEnglishDigits(document.getElementById('p4_partnerPhoneInput')?.value.trim() || '');
            const sharePercent = p4_parseSafeFloat(document.getElementById('p4_partnerShareInput')?.value, NaN);
            const capital = p4_parseSafeFloat(document.getElementById('p4_partnerCapitalInput')?.value, 0);
            const notes = document.getElementById('p4_partnerNotesInput')?.value.trim() || '';
            const workerId = document.getElementById('p4_partnerWorkerIdInput')?.value.trim() || '';

            if (!name) {
                p4_showToast('يرجى إدخال اسم الشريك', 'error');
                return;
            }
            if (window.isDuplicateName && window.isDuplicateName(p4_appData.partners || [], name, editId || null)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            if (!Number.isFinite(sharePercent) || sharePercent < 0 || sharePercent > 100) {
                p4_showToast('يرجى إدخال نسبة حصة صحيحة بين 0 و 100', 'error');
                return;
            }

            if (!Array.isArray(p4_appData.partners)) p4_appData.partners = [];
            const otherShares = p4_appData.partners
                .filter(p => p.id !== editId)
                .reduce((s, p) => s + p4_parseSafeFloat(p.sharePercent, 0), 0);

            if (otherShares + sharePercent > 100.0001) {
                p4_showToast(`مجموع حصص الشركاء سيتجاوز 100% (المتاح حالياً: ${p4_formatMoney(Math.max(0, 100 - otherShares))}%)`, 'error');
                return;
            }

            if (editId) {
                const pt = p4_appData.partners.find(p => p.id === editId);
                if (!pt) return;
                pt.name = name;
                pt.phone = phone;
                pt.sharePercent = sharePercent;
                pt.capital = capital;
                pt.notes = notes;
                if (workerId) pt.workerId = workerId;
                p4_showToast('تم تحديث بيانات الشريك بنجاح');
            } else {
                const now = new Date();
                p4_appData.partners.push({
                    id: `PT_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                    name,
                    phone,
                    sharePercent,
                    capital,
                    notes,
                    createdDate: p4_getWesternDateString(now),
                    withdrawals: []
                });
                p4_showToast('تمت إضافة الشريك بنجاح');
            }

            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_resetPartnerForm();
            p4_closePartnerFormModal();
            p4_renderPartnersSection();
        }

        function p4_editPartner(id) {
            const pt = (p4_appData.partners || []).find(p => p.id === id);
            if (!pt) return;
            const workerId = p4_migratePartnerWorkerLink(pt);
            document.getElementById('p4_editPartnerId').value = pt.id;
            document.getElementById('p4_partnerNameInput').value = pt.name || '';
            const phEl = document.getElementById('p4_partnerPhoneInput');
            const shEl = document.getElementById('p4_partnerShareInput');
            const cpEl = document.getElementById('p4_partnerCapitalInput');
            if (phEl) { phEl.setAttribute('dir', 'ltr'); phEl.value = window.toEnDigits(pt.phone || ''); }
            if (shEl) { shEl.setAttribute('dir', 'ltr'); shEl.value = window.toEnDigits(pt.sharePercent ?? 0); }
            if (cpEl) { cpEl.setAttribute('dir', 'ltr'); cpEl.value = window.toEnDigits(pt.capital ?? 0); }
            document.getElementById('p4_partnerNotesInput').value = pt.notes || '';
            p4_renderPartnerWorkerLinkBadge(workerId);
            document.getElementById('p4_partnerFormTitle').textContent = 'تعديل بيانات الشريك';
            document.getElementById('p4_savePartnerBtnText').textContent = 'حفظ التعديلات';
            p4_switchTab('partners');
        }

        async function p4_deletePartner(id) {
            if (!Array.isArray(p4_appData.partners)) return;
            const pt = p4_appData.partners.find(p => p.id === id);
            const info = p4_computePartnerMetrics().enriched.find(p => p.id === id);
            const hasRemaining = info && info.remaining > 0.0001;
            const hasWithdrawals = pt && Array.isArray(pt.withdrawals) && pt.withdrawals.length > 0;
            if (hasRemaining || hasWithdrawals) {
                window.appAlert('لا يمكن الحذف لوجود ديون أو قيود مالية أو حركات مرتبطة بهذا السجل', 'error');
                return;
            }
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
            p4_appData.partners = p4_appData.partners.filter(p => p.id !== id);
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_renderPartnersSection();
            p4_showToast('تم حذف الشريك من السجل');
        }

        function p4_openPartnerWithdrawModal(id) {
            const info = p4_computePartnerMetrics().enriched.find(p => p.id === id);
            if (!info) return;

            document.getElementById('p4_withdrawPartnerId').value = info.id;
            document.getElementById('p4_withdrawPartnerName').textContent = info.name;
            document.getElementById('p4_withdrawPartnerRemaining').textContent = `${p4_formatMoney(info.remaining)}`;
            document.getElementById('p4_withdrawAmountInput').value = '';
            document.getElementById('p4_withdrawNoteInput').value = '';

            const sel = document.getElementById('p4_withdrawWalletSelect');
            if (sel) {
                sel.innerHTML = '';
                (p4_appData.paymentMethods || []).filter(pm => !p4_isDebtPaymentMethod(pm)).forEach(pm => {
                    const opt = document.createElement('option');
                    opt.value = pm.id;
                    opt.textContent = `${pm.name} (${p4_formatMoney(p4_getWalletCurrentBalance(pm.id))})`;
                    sel.appendChild(opt);
                });
            }

            document.getElementById('p4_partnerWithdrawModal').classList.remove('hidden');
        }

        function p4_closePartnerWithdrawModal() {
            const m = document.getElementById('p4_partnerWithdrawModal');
            if (m) m.classList.add('hidden');
        }

        function p4_confirmPartnerWithdrawal() {
            const id = document.getElementById('p4_withdrawPartnerId')?.value;
            const amount = p4_parseSafeFloat(document.getElementById('p4_withdrawAmountInput')?.value, 0);
            const wallet = document.getElementById('p4_withdrawWalletSelect')?.value || p4_getPrimaryCashWalletId();
            const note = document.getElementById('p4_withdrawNoteInput')?.value.trim() || 'صرف سحوبات أرباح';

            if (amount <= 0) {
                p4_showToast('يرجى إدخال مبلغ صرف صحيح أكبر من صفر', 'error');
                return;
            }

            const pt = (p4_appData.partners || []).find(p => p.id === id);
            if (!pt) return;

            const info = p4_computePartnerMetrics().enriched.find(p => p.id === id);
            const remaining = info ? info.remaining : 0;
            if (remaining <= 0 || amount > remaining + 0.000001) {
                window.appAlert(`لا يمكن صرف مبلغ يتجاوز رصيد الأرباح المتبقي للشريك (${p4_formatMoney(Math.max(0, remaining))})`, 'error');
                return;
            }

            const availableWallet = p4_getWalletCurrentBalance(wallet);
            if (amount > availableWallet + 0.000001) {
                p4_showToast(`رصيد المحفظة (${p4_getPaymentMethodLabel(wallet)}) غير كافٍ. المتاح: ${p4_formatMoney(availableWallet)}`, 'error');
                return;
            }

            const now = new Date();
            if (!Array.isArray(pt.withdrawals)) pt.withdrawals = [];
            pt.withdrawals.unshift({
                id: `WD_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                amount,
                wallet,
                note,
                date: p4_getWesternDateString(now),
                time: p4_getWesternTimeString(now)
            });

            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_closePartnerWithdrawModal();
            p4_renderPartnersSection();
            p4_updateSidebarCashBalance();
            p4_showToast('تم تسجيل صرف أرباح الشريك وتحديث رصيد الصندوق بنجاح');
        }

        function p4_openPartnerHistoryModal(id) {
            const pt = (p4_appData.partners || []).find(p => p.id === id);
            if (!pt) return;
            document.getElementById('p4_historyModalTitle').textContent = `سجل مسحوبات: ${pt.name}`;
            document.getElementById('p4_historyModalSubtitle').textContent = `نسبة الحصة: ${p4_formatMoney(pt.sharePercent)}%`;

            const summary = p4_computePartnerMetrics();
            const enriched = summary.enriched.find(p => p.id === id) || { shareProfit: 0, drawn: p4_getPartnerDrawnTotal(pt), remaining: 0 };
            const profitEl = document.getElementById('p4_historyProfitShare');
            const drawnEl = document.getElementById('p4_historyTotalDrawn');
            const remEl = document.getElementById('p4_historyRemaining');
            if (profitEl) profitEl.textContent = p4_formatMoney(enriched.shareProfit);
            if (drawnEl) drawnEl.textContent = p4_formatMoney(enriched.drawn);
            if (remEl) {
                remEl.textContent = p4_formatMoney(enriched.remaining);
                remEl.className = enriched.remaining >= 0 ? 'text-emerald-700' : 'text-rose-600';
            }

            const listEl = document.getElementById('p4_partnerHistoryList');
            const wList = pt.withdrawals || [];
            if (listEl) {
                listEl.innerHTML = wList.length === 0
                    ? `<div class="p-4 text-center text-slate-500 bg-slate-50 rounded-xl">لا توجد مسحوبات مسجلة لهذا الشريك</div>`
                    : wList.map(w => `<div class="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2">
                        <div>
                            <strong class="block">${p4_escapeHtml(w.note || 'سحب أرباح')}</strong>
                            <span class="text-sm text-slate-600">${p4_formatDisplayDate(w.date)} — ${p4_escapeHtml(p4_getPaymentMethodLabel(w.wallet))}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <strong class="${w.isPartnerDeposit || w.type === 'deposit' || p4_parseSafeFloat(w.amount, 0) < 0 ? 'text-emerald-700' : 'text-amber-700'}" dir="ltr">${p4_parseSafeFloat(w.amount, 0) < 0 ? '+' : ''}${p4_formatMoney(Math.abs(p4_parseSafeFloat(w.amount, 0)))}</strong>
                            <button type="button" onclick="p4_deletePartnerWithdrawal('${pt.id}','${w.id}')" class="w-9 h-9 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 inline-flex items-center justify-center shadow-xs transition" title="حذف السحب" aria-label="حذف السحب"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>
                        </div>
                    </div>`).join('');
            }
            document.getElementById('p4_partnerHistoryModal').classList.remove('hidden');
        }

        function p4_closePartnerHistoryModal() {
            const m = document.getElementById('p4_partnerHistoryModal');
            if (m) m.classList.add('hidden');
        }

        async function p4_deletePartnerWithdrawal(partnerId, withdrawalId) {
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
            const pt = (p4_appData.partners || []).find(p => p.id === partnerId);
            if (!pt || !Array.isArray(pt.withdrawals)) return;
            pt.withdrawals = pt.withdrawals.filter(w => w.id !== withdrawalId);
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_openPartnerHistoryModal(partnerId);
            p4_renderPartnersSection();
            p4_updateSidebarCashBalance();
            p4_showToast('تم حذف القيد واستعادة رصيد المحفظة');
        }

        function p4_printPartnersReport() {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            const summary = p4_computePartnerMetrics();
            const now = new Date();
            area.innerHTML = `<div style="direction:rtl;text-align:right;padding:12px;">
                <h2>${p4_escapeHtml(p4_appData.businessName || 'مقهى زينة')} — تقرير الشركاء وتوزيع الأرباح</h2>
                <p>التاريخ: ${p4_getWesternDateString(now)} | صافي الربح التراكمي: <strong>${p4_formatMoney(summary.allTimeProfit)}</strong></p>
                <table style="width:100%;border-collapse:collapse;margin-top:12px;">
                    <thead><tr>
                        <th style="border:1px solid #cbd5e1;padding:8px;">الشريك</th>
                        <th style="border:1px solid #cbd5e1;padding:8px;">الهاتف</th>
                        <th style="border:1px solid #cbd5e1;padding:8px;">النسبة</th>
                        <th style="border:1px solid #cbd5e1;padding:8px;">نصيب الربح</th>
                        <th style="border:1px solid #cbd5e1;padding:8px;">المسحوب</th>
                        <th style="border:1px solid #cbd5e1;padding:8px;">المتبقي</th>
                    </tr></thead>
                    <tbody>${summary.enriched.map(pt => `<tr>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_escapeHtml(pt.name)}</td>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_escapeHtml(pt.phone || '--')}</td>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_formatMoney(pt.sharePercent)}%</td>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_formatMoney(pt.shareProfit)}</td>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_formatMoney(pt.drawn)}</td>
                        <td style="border:1px solid #cbd5e1;padding:8px;">${p4_formatMoney(pt.remaining)}</td>
                    </tr>`).join('')}</tbody>
                </table>
            </div>`;
            area.classList.remove('hidden');
            setTimeout(() => { window.print(); area.classList.add('hidden'); }, 80);
        }

        function p4_exportPartnersExcel() {
            const summary = p4_computePartnerMetrics();
            const dateStr = p4_getWesternDateString(new Date());
            const business = p4_appData.businessName || 'مقهى زينة';
            let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" dir="rtl"><head><meta charset="utf-8"><style>
                table{border-collapse:collapse;width:100%;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;} th{background:#0284C7;color:#fff;}
            </style></head><body><h2>تقرير الشركاء والأرباح — ${p4_escapeHtml(business)}</h2><table>
                <tr><th>الشريك</th><th>الهاتف</th><th>النسبة (%)</th><th>نصيب الربح</th><th>المسحوب</th><th>المتبقي</th></tr>`;
            summary.enriched.forEach(pt => {
                html += `<tr>
                    <td>${p4_escapeHtml(pt.name)}</td>
                    <td>${p4_escapeHtml(pt.phone || '--')}</td>
                    <td>${p4_formatMoney(pt.sharePercent)}%</td>
                    <td>${p4_formatMoney(pt.shareProfit)}</td>
                    <td>${p4_formatMoney(pt.drawn)}</td>
                    <td>${p4_formatMoney(pt.remaining)}</td>
                </tr>`;
            });
            html += '</table></body></html>';
            const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
            p4_downloadBlob(blob, `الشركاء_والأرباح_${dateStr}.xls`);
            p4_showToast('تم تصدير تقرير الشركاء إلى Excel بنجاح');
        }

        /* =====================================================================
           Settings, Welcome Card, Security, Backups & Firebase Cloud
           ===================================================================== */
        function p4_updateBusinessNameUI() {
            const name = (p4_appData.businessName || zainaAppName).trim();
            const inp = document.getElementById('p4_settingBusinessName');
            if (inp) inp.value = name;
        }

        function p4_saveBusinessNameSetting() {
            const val = document.getElementById('p4_settingBusinessName')?.value.trim();
            if (!val) {
                p4_showToast('يرجى إدخال اسم النشاط التجاري', 'error');
                return;
            }
            p4_appData.businessName = val;
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_updateBusinessNameUI();
            p4_showToast('تم حفظ اسم النشاط التجاري');
        }

        function p4_updateWelcomeCardUI() {
            const wc = p4_appData.welcomeCard || {};
            const t = wc.title || p4_appData.businessName || zainaAppName;
            const s = wc.subtitle || 'قائمة الدخل وتوزيع أرباح الشركاء وإعدادات النسخ الاحتياطي';
            const n = wc.note || 'أهلاً بكم في مقهى زينة';

            if (document.getElementById('p4_splashCardTitle')) document.getElementById('p4_splashCardTitle').textContent = t;
            if (document.getElementById('p4_splashCardSubtitle')) document.getElementById('p4_splashCardSubtitle').textContent = s;
            if (document.getElementById('p4_splashCardNote')) document.getElementById('p4_splashCardNote').textContent = p4_toEnglishDigits(n);

            if (document.getElementById('p4_settingWelcomeTitle')) document.getElementById('p4_settingWelcomeTitle').value = wc.title || '';
            if (document.getElementById('p4_settingWelcomeSubtitle')) document.getElementById('p4_settingWelcomeSubtitle').value = wc.subtitle || '';
            if (document.getElementById('p4_settingWelcomeNote')) document.getElementById('p4_settingWelcomeNote').value = wc.note || '';
        }

        function p4_saveWelcomeCardSettings() {
            p4_appData.welcomeCard = {
                title: document.getElementById('p4_settingWelcomeTitle')?.value.trim() || '',
                subtitle: document.getElementById('p4_settingWelcomeSubtitle')?.value.trim() || '',
                note: document.getElementById('p4_settingWelcomeNote')?.value.trim() || ''
            };
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_updateWelcomeCardUI();
            p4_showToast('تم حفظ إعدادات بطاقة الترحيب');
        }

        function p4_showWelcomeSplashPreview() {
            p4_updateWelcomeCardUI();
            const m = document.getElementById('p4_appWelcomeSplashModal');
            if (m) m.classList.remove('hidden');
        }

        let p4_lockFailedAttempts = 0;
        let p4_lockoutUntil = 0;
        let p4_lockoutInterval = null;
        try {
            p4_lockFailedAttempts = parseInt(sessionStorage.getItem('p4_lockFailedAttempts') || '0', 10) || 0;
            p4_lockoutUntil = parseInt(sessionStorage.getItem('p4_lockoutUntil') || '0', 10) || 0;
        } catch (e) {}

        async function p4_hashSecret(plainText) {
            const text = String(plainText ?? '');
            if (!text) return '';
            const bytes = new TextEncoder().encode(text);
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(digest))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        }

        function p4_persistLockRateLimit() {
            try {
                sessionStorage.setItem('p4_lockFailedAttempts', String(p4_lockFailedAttempts));
                sessionStorage.setItem('p4_lockoutUntil', String(p4_lockoutUntil));
            } catch (e) {}
        }

        function p4_clearLockRateLimit() {
            p4_lockFailedAttempts = 0;
            p4_lockoutUntil = 0;
            if (p4_lockoutInterval) {
                clearInterval(p4_lockoutInterval);
                p4_lockoutInterval = null;
            }
            p4_persistLockRateLimit();
        }

        function p4_renderLockoutCountdown() {
            const errEl = document.getElementById('p4_splashErrorMsg');
            const remainingMs = p4_lockoutUntil - Date.now();
            if (remainingMs <= 0) {
                p4_clearLockRateLimit();
                if (errEl) {
                    errEl.textContent = 'كلمة المرور غير صحيحة';
                    errEl.classList.add('hidden');
                }
                return false;
            }
            const remainingSec = Math.ceil(remainingMs / 1000);
            if (errEl) {
                errEl.textContent = `تم قفل المحاولات مؤقتاً. انتظر ${remainingSec} ثانية`;
                errEl.classList.remove('hidden');
            }
            return true;
        }

        function p4_startLockoutCountdown() {
            if (p4_lockoutInterval) {
                clearInterval(p4_lockoutInterval);
                p4_lockoutInterval = null;
            }
            if (!p4_renderLockoutCountdown()) return;
            p4_lockoutInterval = setInterval(() => {
                p4_renderLockoutCountdown();
            }, 1000);
        }

        async function p4_migrateLegacySecurityIfNeeded() {
            if (!p4_appData.security || typeof p4_appData.security !== 'object') return false;
            const sec = p4_appData.security;
            const legacyPass = p4_toEnglishDigits(sec.password || '').trim();
            const legacyRec = p4_toEnglishDigits(sec.recoveryCode || '').trim();
            let migrated = false;
            if (legacyPass) {
                sec.passwordHash = await p4_hashSecret(legacyPass);
                delete sec.password;
                migrated = true;
            } else if (Object.hasOwn(sec, 'password')) {
                delete sec.password;
            }
            if (legacyRec) {
                sec.recoveryHash = await p4_hashSecret(legacyRec);
                delete sec.recoveryCode;
                migrated = true;
            } else if (Object.hasOwn(sec, 'recoveryCode')) {
                delete sec.recoveryCode;
            }
            if (migrated) {
                p4_saveData();
            }
            return migrated;
        }

        function p4_isAppLockActive() {
            const sec = p4_appData.security;
            return Boolean(sec?.isLockEnabled && (sec?.passwordHash || (sec?.password && String(sec.password).trim() !== '')));
        }

        async function p4_checkWelcomeSplashState() {
            p4_updateWelcomeCardUI();
            await p4_migrateLegacySecurityIfNeeded();
            const isLock = p4_isAppLockActive();
            const hint = document.getElementById('p4_splashLockStatusHint');
            const emBtn = document.getElementById('p4_btnEmergencySplashUnlock');
            const btnText = document.getElementById('p4_btnEnterAppText');
            const userInp = document.getElementById('p4_splashLoginUser');
            if (userInp) userInp.value = p4_appData.security?.username || 'المدير العام';

            if (isLock && !p4_isSessionAuthenticated) {
                if (hint) {
                    hint.classList.replace('p4_badge_success', 'p4_badge_warning');
                    hint.textContent = 'حماية القفل مفعلة — أدخل كلمة المرور للدخول';
                }
                if (emBtn) emBtn.classList.remove('hidden');
                if (btnText) btnText.textContent = 'تسجيل الدخول';
                document.getElementById('p4_appWelcomeSplashModal')?.classList.remove('hidden');
                if (Date.now() < p4_lockoutUntil) {
                    p4_startLockoutCountdown();
                }
            } else {
                if (hint) {
                    hint.classList.replace('p4_badge_warning', 'p4_badge_success');
                    hint.textContent = 'حماية القفل غير مفعلة — يمكنك الدخول مباشرة';
                }
                if (emBtn) emBtn.classList.add('hidden');
                if (btnText) btnText.textContent = 'دخول النظام';
                document.getElementById('p4_appWelcomeSplashModal')?.classList.add('hidden');
            }
        }

        async function p4_handleEnterAppClick() {
            await p4_migrateLegacySecurityIfNeeded();
            const isLock = p4_isAppLockActive();
            if (!isLock) {
                p4_isSessionAuthenticated = true;
                document.getElementById('p4_appWelcomeSplashModal')?.classList.add('hidden');
                return;
            }
            if (Date.now() < p4_lockoutUntil) {
                p4_startLockoutCountdown();
                return;
            }
            const passInput = document.getElementById('p4_splashLoginPass');
            const entered = p4_toEnglishDigits(passInput?.value || '').trim();
            const errEl = document.getElementById('p4_splashErrorMsg');
            const enteredHash = entered ? await p4_hashSecret(entered) : '';
            const passwordHash = String(p4_appData.security?.passwordHash || '').toLowerCase();
            const recoveryHash = String(p4_appData.security?.recoveryHash || '').toLowerCase();
            const isMatch = Boolean(enteredHash && ((passwordHash && enteredHash === passwordHash) || (recoveryHash && enteredHash === recoveryHash)));
            if (isMatch) {
                p4_clearLockRateLimit();
                p4_isSessionAuthenticated = true;
                if (passInput) passInput.value = '';
                if (errEl) {
                    errEl.textContent = 'كلمة المرور غير صحيحة';
                    errEl.classList.add('hidden');
                }
                document.getElementById('p4_appWelcomeSplashModal')?.classList.add('hidden');
                p4_showToast('تم تسجيل الدخول بنجاح');
            } else {
                p4_lockFailedAttempts += 1;
                if (p4_lockFailedAttempts >= 5) {
                    p4_lockoutUntil = Date.now() + 60000;
                    p4_persistLockRateLimit();
                    p4_startLockoutCountdown();
                } else {
                    p4_persistLockRateLimit();
                    if (errEl) {
                        errEl.textContent = 'كلمة المرور غير صحيحة';
                        errEl.classList.remove('hidden');
                    }
                }
            }
        }

        async function p4_emergencyUnlockApp() {
            await p4_migrateLegacySecurityIfNeeded();
            const errEl = document.getElementById('p4_splashErrorMsg');
            const recoveryHash = String(p4_appData.security?.recoveryHash || '').toLowerCase();
            if (!recoveryHash) {
                if (errEl) {
                    errEl.textContent = 'لم يتم تعيين رمز استرداد للطوارئ';
                    errEl.classList.remove('hidden');
                }
                p4_showToast('لم يتم تعيين رمز استرداد للطوارئ', 'error');
                return;
            }
            if (Date.now() < p4_lockoutUntil) {
                p4_startLockoutCountdown();
                return;
            }
            const passInput = document.getElementById('p4_splashLoginPass');
            const entered = p4_toEnglishDigits(passInput?.value || '').trim();
            if (!entered) {
                if (errEl) {
                    errEl.textContent = 'أدخل رمز الاسترداد في خانة كلمة المرور';
                    errEl.classList.remove('hidden');
                }
                return;
            }
            const enteredHash = await p4_hashSecret(entered);
            if (enteredHash !== recoveryHash) {
                p4_lockFailedAttempts += 1;
                if (p4_lockFailedAttempts >= 5) {
                    p4_lockoutUntil = Date.now() + 60000;
                    p4_persistLockRateLimit();
                    p4_startLockoutCountdown();
                } else {
                    p4_persistLockRateLimit();
                    if (errEl) {
                        errEl.textContent = 'رمز الاسترداد غير صحيح';
                        errEl.classList.remove('hidden');
                    }
                }
                return;
            }
            p4_clearLockRateLimit();
            p4_appData.security = { ...(p4_appData.security || {}), isLockEnabled: false, passwordHash: '', recoveryHash: '' };
            delete p4_appData.security.password;
            delete p4_appData.security.recoveryCode;
            p4_isSessionAuthenticated = true;
            p4_saveData();
            p4_syncSecuritySettingsUI();
            if (passInput) passInput.value = '';
            if (errEl) {
                errEl.textContent = 'كلمة المرور غير صحيحة';
                errEl.classList.add('hidden');
            }
            document.getElementById('p4_appWelcomeSplashModal')?.classList.add('hidden');
            p4_showToast('تم إلغاء القفل بنجاح');
        }

        function p4_toggleLockState(checked) {
            p4_appData.security = { ...(p4_appData.security || {}), isLockEnabled: Boolean(checked) };
            p4_saveData();
        }

        async function p4_saveSecuritySettings() {
            await p4_migrateLegacySecurityIfNeeded();
            const username = document.getElementById('p4_settingUsername')?.value.trim() || '';
            const rawPassword = p4_toEnglishDigits(document.getElementById('p4_settingPassword')?.value || '').trim();
            const rawRecovery = p4_toEnglishDigits(document.getElementById('p4_settingRecoveryCode')?.value || '').trim();
            const isLockEnabled = Boolean(document.getElementById('p4_appLockEnabledCheckbox')?.checked);
            const existingPasswordHash = p4_appData.security?.passwordHash || '';
            const existingRecoveryHash = p4_appData.security?.recoveryHash || '';
            if (isLockEnabled && !rawPassword && !existingPasswordHash) {
                p4_showToast('يرجى إدخال كلمة مرور لتفعيل القفل', 'error');
                return;
            }
            const passwordHash = rawPassword ? await p4_hashSecret(rawPassword) : existingPasswordHash;
            const recoveryHash = rawRecovery ? await p4_hashSecret(rawRecovery) : existingRecoveryHash;
            p4_appData.security = { isLockEnabled, username, passwordHash, recoveryHash };
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            p4_syncSecuritySettingsUI();
            p4_showToast('تم حفظ إعدادات الأمان');
        }

        function p4_syncSecuritySettingsUI() {
            const chk = document.getElementById('p4_appLockEnabledCheckbox');
            const u = document.getElementById('p4_settingUsername');
            const p = document.getElementById('p4_settingPassword');
            const r = document.getElementById('p4_settingRecoveryCode');
            if (chk) chk.checked = Boolean(p4_appData.security?.isLockEnabled);
            if (u) u.value = p4_appData.security?.username || '';
            if (p) {
                p.value = '';
                p.placeholder = p4_appData.security?.passwordHash ? '••••••••' : 'كلمة المرور';
            }
            if (r) {
                r.value = '';
                r.placeholder = p4_appData.security?.recoveryHash ? '••••••••' : 'رمز استرداد مخصص يحدده صاحب المحل';
            }
        }

        function p4_updateHeaderBackupState() {
            const warn = document.getElementById('unifiedBackupWarning');
            if (warn) warn.classList.toggle('hidden', !p4_appData.hasUnsavedChanges);
        }

        function p4_updateImportedBackupFileNameUI() {
            const inp = document.getElementById('p4_importedBackupFileName');
            const name = p4_appData.importedBackupFileName || localStorage.getItem('LAST_IMPORTED_BACKUP_NAME') || '';
            if (inp && name) inp.value = name;
        }

        function p4_downloadBlob(blob, fileName) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 500);
        }

        function p4_triggerJsonBackup() {
            const now = new Date();
            const fileName = `نسخة_المحل_${p4_getWesternDateString(now)}.json`;
            const blob = new Blob([JSON.stringify(p4_appData, null, 2)], { type: 'application/json;charset=utf-8' });
            p4_downloadBlob(blob, fileName);
            p4_appData.hasUnsavedChanges = false;
            p4_saveData();
            p4_updateHeaderBackupState();
            p4_showToast('تم تصدير نسخة JSON بنجاح');
        }

        function p4_exportSecureBakBackup() {
            const now = new Date();
            const raw = JSON.stringify(p4_appData);
            const encoded = btoa(unescape(encodeURIComponent(raw)));
            const envelope = {
                format: 'POS_SECURE_BACKUP',
                version: '4.0',
                createdDate: p4_getWesternDateString(now),
                businessName: p4_appData.businessName || '',
                payload: encoded
            };
            const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/octet-stream;charset=utf-8' });
            p4_downloadBlob(blob, `نسخة_أمان_${p4_getWesternDateString(now)}.bak`);
            p4_createManualSecureRestorePoint(false);
            p4_showToast('تم تصدير النسخة المشفرة (.bak) بنجاح');
        }

        function p4_exportDataToCsvArchive() {
            const dateStr = p4_getWesternDateString(new Date());
            const metrics = p4_computeNetProfitForRange('2000-01-01', '2099-12-31');
            let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" dir="rtl"><head><meta charset="utf-8"><style>
                table{border-collapse:collapse;width:100%;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;} th{background:#0284C7;color:#fff;}
            </style></head><body><h2>تقرير مالي شامل — ${p4_escapeHtml(p4_appData.businessName || '')}</h2><table>
                <tr><th>البند</th><th>القيمة</th></tr>
                <tr><td>إجمالي المبيعات</td><td>${p4_formatMoney(metrics.totalSales)}</td></tr>
                <tr><td>تكلفة المباع (COGS)</td><td>${p4_formatMoney(metrics.totalCOGS)}</td></tr>
                <tr><td>مجمل الربح التجاري</td><td>${p4_formatMoney(metrics.grossProfit)}</td></tr>
                <tr><td>المصروفات التشغيلية</td><td>${p4_formatMoney(metrics.totalExpenses)}</td></tr>
                <tr><td>خسائر التالف</td><td>${p4_formatMoney(metrics.totalDamagedLoss)}</td></tr>
                <tr><td>الرواتب والأجور</td><td>${p4_formatMoney(metrics.totalSalaries)}</td></tr>
                <tr><td>صافي الربح الحقيقي</td><td>${p4_formatMoney(metrics.netIncome)}</td></tr>
            </table></body></html>`;
            const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
            p4_downloadBlob(blob, `تقرير_مالي_${dateStr}.xls`);
            p4_showToast('تم تصدير تقرير Excel بنجاح');
        }

        function p4_importFromJson(e) {
            return p4_runFileImport(e, async (file, report) => {
                let parsed = JSON.parse(await file.text());
                if (parsed?.format === 'POS_SECURE_BACKUP' && parsed.payload) {
                    parsed = JSON.parse(decodeURIComponent(escape(atob(parsed.payload))));
                }
                if (!Array.isArray(parsed?.products) && !Array.isArray(parsed?.parties) &&
                    (parsed?.workspacesBundle || ['menu', 'customers', 'purchases', 'workers'].some(key => Array.isArray(parsed?.[key])))) {
                    report.error = 'هذه نسخة احتياطية عادية من البرنامج القديم. افتح البرنامج القديم واضغط Export New DB Format ثم اختر ملف JSON الناتج هنا.';
                    return;
                }
                const note = parsed?.legacyMetadata?.sourceBackupNote;
                const migrating = typeof note === 'string' && note.startsWith('cafe-pos/legacy-state-v1\n');
                const { prepared, groups } = p4_prepareBackupImport(parsed, report);
                if (!groups.size || (report.rows.length && ![...groups.values()].some(entries => entries.length))) {
                    report.error = 'لا تحتوي النسخة على بيانات صالحة للاستعادة.';
                    return;
                }
                if (migrating && report.rows.some(row => row.status === 'rejected' || row.status === 'ignored')) {
                    p4_markImportFailure(report, 'توقّف النقل لأن النسخة تحتوي على سجلات تالفة أو مكررة. لم تُستبدل بيانات البرنامج الجديد.');
                    return;
                }
                const normalized = window.normalizeImportedStoreData(prepared);
                if (migrating && !window.hasMeaningfulStoreData(normalized)) {
                    report.error = 'ملف العمل القديم فارغ.';
                    return;
                }
                if (migrating && window.hasMeaningfulStoreData(window.storeData)) {
                    const confirmed = await p4_confirmRestoreModal({
                        label: file.name,
                        date: p4_toEnglishDigits(parsed?.date || p4_getWesternDateString(new Date())),
                        invoiceCount: Array.isArray(normalized?.invoices) ? normalized.invoices.length : 0
                    });
                    if (!confirmed) {
                        p4_markImportFailure(report, 'أُلغي النقل.');
                        return;
                    }
                    const now = new Date();
                    try {
                        window.addManualStoreRestorePoint({
                            id: 'SNAP_IMPORT_' + now.getTime(), reason: 'قبل نقل بيانات البرنامج القديم',
                            date: p4_getWesternDateString(now), time: p4_getWesternTimeString(now)
                        });
                    } catch (error) {
                        p4_markImportFailure(report, 'تعذر حفظ نقطة استعادة لبيانات البرنامج الجديد، فتوقّف النقل.');
                        return;
                    }
                } else {
                    const confirmed = await p4_confirmRestoreModal({
                        label: file.name,
                        date: p4_toEnglishDigits(parsed?.date || p4_getWesternDateString(new Date())),
                        invoiceCount: Array.isArray(normalized?.invoices) ? normalized.invoices.length : 0
                    });
                    if (!confirmed) {
                        p4_markImportFailure(report, 'أُلغي الاستيراد.');
                        return;
                    }
                }
                const previous = JSON.parse(JSON.stringify(window.storeData));
                window.applyStoreDataInPlace({
                    ...JSON.parse(JSON.stringify(p4_defaultData)), ...normalized,
                    security: migrating ? previous.security : normalized.security || p4_defaultData.security,
                    importedBackupFileName: file.name, hasUnsavedChanges: false
                });
                try {
                    window.__allowExplicitReset = true;
                    let saved;
                    try {
                        saved = window.unifiedSaveData({ syncCloud: false });
                    } finally {
                        window.__allowExplicitReset = false;
                    }
                    if (!(await saved)) throw new Error('Store backup could not be persisted.');
                } catch (error) {
                    window.applyStoreDataInPlace(previous);
                    console.error('Restore write failed:', error);
                    p4_markImportFailure(report, 'تعذر تأكيد حفظ النسخة على الجهاز. تحقق من البيانات قبل إعادة الاستيراد.');
                    return;
                }
                p4_captureBackupImportTotals(groups);
                report.saved = true;
                window.unifiedScheduleCloudSave(serializeStoreData(window.storeData));
                window.hydrateAllModulesFromStore(window.storeData);
                p4_updateBusinessNameUI();
                p4_updateWelcomeCardUI();
                p4_syncSecuritySettingsUI();
                p4_updateImportedBackupFileNameUI();
                p4_setReportPeriod('all');
                p4_renderPartnersSection();
                p4_updateSidebarCashBalance();
            });
        }

        function p4_exportMobilePackage() {
            const now = new Date();
            const pkg = {
                format: 'STORE_MOBILE_PACKAGE_V1',
                exportedAt: now.getTime(),
                exportDate: p4_getWesternDateString(now),
                businessName: p4_appData.businessName || zainaAppName,
                products: p4_appData.products || [],
                parties: p4_appData.parties || [],
                paymentMethods: p4_appData.paymentMethods || []
            };
            const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
            p4_downloadBlob(blob, `حزمة_الجوال_${p4_getWesternDateString(now)}.json`);
            p4_showToast('تم تصدير حزمة الجوال بنجاح');
        }

        function p4_mergeMobileBatchData(batch, report) {
            if (!batch || typeof batch !== 'object') return 0;
            let count = 0;
            for (const collection of ['invoices', 'expenses', 'deposits']) {
                if (!Array.isArray(batch[collection])) continue;
                const target = p4_appData[collection];
                const existing = new Set(target.map(record => record.id));
                batch[collection].forEach((record, index) => {
                    const row = report ? p4_addJsonImportRow(report, collection, index + 1, record) : null;
                    if (row?.status === 'rejected') return;
                    if (!record?.id) {
                        if (row) Object.assign(row, { status: 'rejected', reason: 'معرّف الحركة مفقود' });
                        return;
                    }
                    if (existing.has(record.id)) {
                        if (row) Object.assign(row, { status: 'ignored', reason: 'الحركة موجودة مسبقاً أو مكررة في الملف' });
                        return;
                    }
                    target.unshift(record);
                    existing.add(record.id);
                    if (row) Object.assign(row, { status: 'added', applied: row.source });
                    count++;
                });
            }
            return count;
        }

        function p4_importMobileBatch(e) {
            return p4_runFileImport(e, async (file, report) => {
                const batch = JSON.parse(await file.text());
                if (!['invoices', 'expenses', 'deposits'].some(key => Array.isArray(batch?.[key]))) {
                    report.error = 'الملف لا يحتوي على مجموعات حركات الجوال المعروفة.';
                    return;
                }
                if (!p4_mergeMobileBatchData(batch, report)) return;
                p4_appData.hasUnsavedChanges = true;
                if (!(await p4_saveData())) {
                    p4_markImportFailure(report, 'تعذر تأكيد حفظ الحركات على الجهاز. تحقق من البيانات قبل إعادة الاستيراد.');
                    return;
                }
                report.saved = true;
                p4_updateReportData();
                p4_renderPartnersSection();
                p4_updateSidebarCashBalance();
            });
        }

        async function p4_syncMobileCloudBatches() {
            if (!navigator.onLine) {
                p4_showToast('لا يوجد اتصال بالإنترنت حالياً', 'error');
                return;
            }
            try {
                if (!p4_firestoreDb || !p4_firestoreFunctions) {
                    const [appSdk, fsSdk] = await Promise.all([
                        import('https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js'),
                        import('https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js')
                    ]);
                    let app = appSdk.getApps().find(a => a.name === '[DEFAULT]');
                    if (!app) {
                        const firebaseConfig = typeof window.getUnifiedFirebaseConfig === 'function'
                            ? await window.getUnifiedFirebaseConfig()
                            : null;
                        if (!firebaseConfig) {
                            p4_showToast('المزامنة السحابية غير مهيأة حالياً', 'error');
                            return;
                        }
                        app = appSdk.initializeApp(firebaseConfig);
                    }
                    p4_firestoreDb = fsSdk.getFirestore(app);
                    p4_firestoreFunctions = fsSdk;
                }
                const snap = await p4_firestoreFunctions.getDocs(p4_firestoreFunctions.collection(p4_firestoreDb, 'mobile_sync_batches'));
                let total = 0;
                const processed = new Set(Array.isArray(p4_appData.processedMobileCloudBatches) ? p4_appData.processedMobileCloudBatches : []);
                const previouslyProcessed = processed.size;
                snap.forEach(docSnap => {
                    if (!processed.has(docSnap.id)) {
                        total += p4_mergeMobileBatchData(docSnap.data());
                        processed.add(docSnap.id);
                    }
                });
                if (processed.size !== previouslyProcessed) {
                    p4_appData.processedMobileCloudBatches = [...processed];
                    p4_appData.hasUnsavedChanges = true;
                    if (!(await p4_saveData())) return;
                }
                if (total > 0) {
                    p4_updateReportData();
                    p4_renderPartnersSection();
                    p4_updateSidebarCashBalance();
                    p4_showToast(`تمت مزامنة ${p4_toEnglishDigits(total)} حركة سحابية بنجاح`);
                } else {
                    p4_showToast('لا توجد حركات جديدة على السحابة');
                }
            } catch (err) {
                p4_showToast('تعذرت مزامنة حركات الجوال السحابية', 'error');
            }
        }

        /* Restore Points */
        function p4_getStoredRestorePoints() {
            return window.getStoreRestorePoints();
        }

        function p4_createManualSecureRestorePoint(withToast = true) {
            try {
                const now = new Date();
                window.addManualStoreRestorePoint({
                    id: `SNAP_${Date.now()}`,
                    reason: withToast ? 'نقطة استعادة يدوية' : 'قبل تصدير نسخة مشفرة',
                    date: p4_getWesternDateString(now),
                    time: p4_getWesternTimeString(now)
                });
                p4_renderSecureRestorePointsList();
                if (withToast) p4_showToast('تم حفظ نقطة استعادة آمنة');
            } catch (e) {
                p4_showToast('تعذر حفظ نقطة الاستعادة', 'error');
            }
        }

        function p4_getRestorePointSummary(point) {
            try {
                const data = JSON.parse(point.data ?? point.payload);
                if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
                return {
                    invoiceCount: Array.isArray(data.invoices) ? data.invoices.length : 0,
                    cashBalance: window.getWalletCurrentBalance(p4_getPrimaryCashWalletId(data), data)
                };
            } catch (e) {
                return null;
            }
        }

        function p4_renderSecureRestorePointsList() {
            const listEl = document.getElementById('p4_restorePointsList');
            const badge = document.getElementById('p4_restorePointsCountBadge');
            const pts = p4_getStoredRestorePoints();
            if (badge) badge.textContent = `${p4_toEnglishDigits(pts.length)} نسخة`;
            if (!listEl) return;
            listEl.innerHTML = pts.length === 0
                ? `<div class="p-3 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">لا توجد نقاط استعادة محفوظة</div>`
                : pts.map(pt => {
                    const summary = p4_getRestorePointSummary(pt);
                    const label = pt.reason || (pt.isAutoDaily ? 'نقطة استعادة تلقائية' : pt.label);
                    const savedTime = pt.time || (Number.isFinite(pt.timestamp) ? p4_getWesternTimeString(pt.timestamp) : '');
                    const time = p4_toEnglishDigits(savedTime).replace(/[\u061c\u200e\u200f]/g, '')
                        .replace(/\s*([مص])(?=\s|[0-9]|$)/g, (_, marker) => marker === 'م' ? ' PM' : ' AM').trim();
                    return `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <strong class="block text-sm">${p4_escapeHtml(label)}</strong>
                            <span class="text-xs text-slate-600"><bdi dir="ltr">${p4_formatDisplayDate(pt.date)}</bdi>${time ? ` — <bdi dir="ltr">${p4_escapeHtml(time)}</bdi>` : ''}</span>
                            <div class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                                <span>الفواتير: <bdi dir="ltr">${summary ? p4_toEnglishDigits(summary.invoiceCount) : '--'}</bdi></span>
                                <span>رصيد الكاش: <bdi dir="ltr">${summary ? p4_formatMoney(summary.cashBalance) : '--'}</bdi></span>
                            </div>
                        </div>
                        <button type="button" onclick="p4_restoreFromSnapshot('${pt.id}')" class="p4_btn_sky_soft px-3 text-sm">استعادة</button>
                    </div>`;
                }).join('');
        }

        let p4_restoreModalResolver = null;

        function p4_confirmRestoreModal({ label = 'نسخة احتياطية', date = '--', invoiceCount = 0 } = {}) {
            const modal = document.getElementById('p4_restoreConfirmModal');
            if (!modal) return Promise.resolve(true);
            const lblEl = document.getElementById('p4_restoreModalLabel');
            const dateEl = document.getElementById('p4_restoreModalDate');
            const cntEl = document.getElementById('p4_restoreModalInvCount');
            if (lblEl) lblEl.textContent = label || 'نسخة احتياطية';
            if (dateEl) dateEl.textContent = p4_toEnglishDigits(date || '--');
            if (cntEl) cntEl.textContent = p4_toEnglishDigits(invoiceCount ?? 0);
            modal.classList.remove('hidden');
            return new Promise(resolve => {
                p4_restoreModalResolver = resolve;
            });
        }

        function p4_resolveRestoreModal(confirmed) {
            const modal = document.getElementById('p4_restoreConfirmModal');
            if (modal) modal.classList.add('hidden');
            if (typeof p4_restoreModalResolver === 'function') {
                const resolve = p4_restoreModalResolver;
                p4_restoreModalResolver = null;
                resolve(Boolean(confirmed));
            }
        }

        window.p4_resolveRestoreModal = p4_resolveRestoreModal;

        async function p4_restoreFromSnapshot(snapId) {
            const pt = p4_getStoredRestorePoints().find(x => x.id === snapId);
            const payload = pt?.data ?? pt?.payload;
            if (!payload) return;
            const summary = p4_getRestorePointSummary(pt);
            const label = pt.reason || (pt.isAutoDaily ? 'نقطة استعادة تلقائية' : (pt.label || 'نقطة استعادة داخلية'));
            const confirmed = await p4_confirmRestoreModal({
                label,
                date: pt.date || '--',
                invoiceCount: summary ? summary.invoiceCount : 0
            });
            if (!confirmed) return;
            try {
                const data = JSON.parse(payload);
                window.applyStoreDataInPlace({ ...data, hasUnsavedChanges: false });
                window.__allowExplicitReset = true;
                let saved;
                try {
                    saved = window.unifiedSaveData();
                } finally {
                    window.__allowExplicitReset = false;
                }
                if (!(await saved)) return;
                window.hydrateAllModulesFromStore(window.storeData);
                p4_updateBusinessNameUI();
                p4_updateWelcomeCardUI();
                p4_syncSecuritySettingsUI();
                p4_updateReportData();
                p4_renderPartnersSection();
                p4_renderSecureRestorePointsList();
                p4_updateSidebarCashBalance();
                p4_showToast('تمت الاستعادة من نقطة الأمان بنجاح');
            } catch (e) {
                p4_showToast('تعذر استعادة نقطة الأمان', 'error');
            }
        }

        function p4_openResetConfirmModal() {
            if (p4_isResettingData) return;
            const input = document.getElementById('p4_wipeConfirmInput');
            input.value = '';
            p4_updateWipeConfirmation();
            document.getElementById('p4_wipeConfirmModal').classList.remove('hidden');
            input.focus();
        }

        function p4_closeResetConfirmModal() {
            const modal = document.getElementById('p4_wipeConfirmModal');
            if (modal.classList.contains('hidden')) return;
            modal.classList.add('hidden');
            document.getElementById('p4_wipeConfirmInput').value = '';
            p4_updateWipeConfirmation();
            document.getElementById('p4_openWipeConfirmButton').focus();
        }

        function p4_updateWipeConfirmation() {
            const confirmed = document.getElementById('p4_wipeConfirmInput').value.trim() === 'تصفير';
            document.getElementById('p4_wipeConfirmButton').disabled = !confirmed;
            return confirmed;
        }

        async function p4_confirmWipeAllData() {
            const modal = document.getElementById('p4_wipeConfirmModal');
            if (p4_isResettingData || modal.classList.contains('hidden') || !p4_updateWipeConfirmation()) return;
            if (!(await window.appConfirm('تأكيد نهائي: سيتم حذف جميع الفواتير والزبائن والمخزون والحسابات نهائياً. هل أنت متأكد 100% من المتابعة؟'))) return;
            p4_isResettingData = true;
            window.cancelScheduledCloudSave();
            p4_closeResetConfirmModal();
            const fresh = JSON.parse(JSON.stringify(p4_defaultData));
            fresh._lastUpdated = Date.now();
            try {
                if (p4_cloudUser && p4_cloudHydrationComplete && p4_firestoreDb && p4_firestoreFunctions) {
                    try {
                        await window.unifiedWriteCloudChunks(p4_cloudUser.uid, JSON.stringify(fresh));
                    } catch (err) {
                        p4_reportCloudError('تعذر تصفير البيانات السحابية', err);
                        return;
                    }
                }
                window.__allowExplicitReset = true;
                window.applyStoreDataInPlace(fresh);
                if (!(await window.unifiedSaveData({ syncCloud: false, autoSnapshot: false }))) return;
            } finally {
                window.__allowExplicitReset = false;
                p4_isResettingData = false;
            }
            p4_updateBusinessNameUI();
            p4_updateWelcomeCardUI();
            p4_syncSecuritySettingsUI();
            p4_updateReportData();
            p4_renderPartnersSection();
            p4_updateSidebarCashBalance();
            p4_showToast('تم تصفير كافة البيانات بنجاح');
        }

        /* =====================================================================
           Unified Storage Wrapper (delegated to storage.js)
           ===================================================================== */
        function p4_saveData() {
            if (p4_isResettingData) return;
            return window.unifiedSaveData();
        }

        function p4_formatFirebaseError(err) {
            const code = err?.code || '';
            const map = {
                'auth/operation-not-allowed': 'فعّل Email/Password في Firebase Authentication.',
                'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة.',
                'auth/weak-password': 'كلمة المرور ضعيفة (6 أحرف فأكثر).',
                'auth/email-already-in-use': 'البريد الإلكتروني مستخدم مسبقاً.',
                'auth/invalid-credential': 'بيانات الدخول غير صحيحة.',
                'auth/network-request-failed': 'تعذر الاتصال بخدمات Firebase؛ تحقق من الإنترنت أو استخدم خادماً محلياً.',
                'permission-denied': 'تم رفض الوصول بواسطة قواعد Firestore.'
            };
            return map[code] || err?.message || 'خطأ في خدمة Firebase';
        }

        function p4_setCloudStatus(text, tone = 'idle') {
            const el = document.getElementById('p4_cloudSyncStatus');
            const dotCls = tone === 'success' ? 'status-dot-green' : (tone === 'error' ? 'status-dot-red' : 'status-dot-amber');
            const headerDot = document.getElementById('unifiedStatusDot');
            if (headerDot) headerDot.className = dotCls;
            if (!el) return;
            const cls = {
                idle: 'p4_badge_warning',
                working: 'p4_badge_warning',
                success: 'p4_badge_success',
                error: 'p4_badge_danger'
            };
            el.className = `px-3 py-1 rounded-lg text-sm inline-flex items-center gap-2 ${cls[tone] || cls.idle}`;
            const safeTxt = String(text || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            el.innerHTML = `<span class="${dotCls}"></span><span>${safeTxt}</span>`;
        }

        function p4_updateCloudAccountStatus() {
            if (!p4_firebaseAuth) {
                p4_setCloudStatus(p4_cloudLastError ? 'تعذر الاتصال بـ Firebase' : 'الوضع المحلي نشط', p4_cloudLastError ? 'error' : 'idle');
                return;
            }
            if (!p4_cloudUser) {
                p4_setCloudStatus('غير متصل — محلي فقط', 'idle');
                return;
            }
            if (p4_cloudLastError) {
                p4_setCloudStatus('خطأ مزامنة', 'error');
                return;
            }
            p4_setCloudStatus(p4_cloudHydrationComplete ? `متزامن مع zainacafe: ${p4_cloudUser.email || 'Firebase'}` : 'جاري التحميل...', p4_cloudHydrationComplete ? 'success' : 'working');
        }

        function p4_reportCloudError(context, err) {
            p4_cloudLastError = p4_formatFirebaseError(err);
            const box = document.getElementById('p4_cloudErrorMessage');
            if (box) {
                box.textContent = `${context}: ${p4_cloudLastError}`;
                box.classList.remove('hidden');
            }
            p4_updateCloudAccountStatus();
            p4_showToast(`${context}: ${p4_cloudLastError}`, 'error');
        }

        function p4_clearCloudError() {
            p4_cloudLastError = '';
            const box = document.getElementById('p4_cloudErrorMessage');
            if (box) {
                box.textContent = '';
                box.classList.add('hidden');
            }
        }

        function p4_cloudDataSignature(jsonStr) {
            const obj = JSON.parse(jsonStr);
            delete obj._lastUpdated;
            return JSON.stringify(obj);
        }

        function p4_scheduleCloudSave(jsonStr) {
            if (!p4_cloudHydrationComplete || p4_isResettingData) return;
            if (typeof window.unifiedScheduleCloudSave === 'function') {
                window.unifiedScheduleCloudSave(jsonStr);
            }
        }

        async function p4_initializeFirebaseCloud() {
            try {
                const uf = await waitForUnifiedFirebaseCloud();
                p4_firebaseAuth = uf.auth;
                p4_firestoreDb = uf.db;
                p4_firebaseAuthFunctions = uf.authSdk;
                p4_firestoreFunctions = uf.fsSdk;
                p4_cloudUser = uf.user;
                p4_updateCloudAccountStatus();
                p4_cloudInitialAuthResolved = true;

                if (typeof window.onUnifiedFirebaseAuth === 'function') {
                    window.onUnifiedFirebaseAuth((user, prevUid) => {
                        p4_cloudUser = user;
                        p4_updateCloudAccountStatus();
                        if (p4_cloudStartupComplete && prevUid !== (user?.uid || null)) {
                            p4_cloudAuthChangePromise = p4_handleCloudAuthStateChange(user);
                        }
                    });
                }
            } catch (err) {
                p4_cloudLastError = p4_formatFirebaseError(err);
                p4_updateCloudAccountStatus();
            }
        }

        async function p4_signInToCloud() {
            if (!p4_firebaseAuthFunctions || !p4_firebaseAuth) return p4_showToast('Firebase غير مهيأ حالياً', 'error');
            const email = document.getElementById('p4_cloudEmail')?.value.trim();
            const password = document.getElementById('p4_cloudPassword')?.value || '';
            if (!email || !password) return p4_showToast('أدخل البريد الإلكتروني وكلمة المرور', 'error');
            try {
                p4_clearCloudError();
                await p4_firebaseAuthFunctions.signInWithEmailAndPassword(p4_firebaseAuth, email, password);
                await p4_cloudAuthChangePromise;
                document.getElementById('p4_cloudPassword').value = '';
            } catch (err) {
                p4_reportCloudError('فشل تسجيل الدخول', err);
            }
        }

        async function p4_createCloudAccount() {
            if (!p4_firebaseAuthFunctions || !p4_firebaseAuth) return p4_showToast('Firebase غير مهيأ حالياً', 'error');
            const email = document.getElementById('p4_cloudEmail')?.value.trim();
            const password = document.getElementById('p4_cloudPassword')?.value || '';
            if (!email || !password) return p4_showToast('أدخل البريد الإلكتروني وكلمة المرور', 'error');
            try {
                p4_clearCloudError();
                await p4_firebaseAuthFunctions.createUserWithEmailAndPassword(p4_firebaseAuth, email, password);
                await p4_cloudAuthChangePromise;
                document.getElementById('p4_cloudPassword').value = '';
            } catch (err) {
                p4_reportCloudError('فشل إنشاء الحساب', err);
            }
        }

        async function p4_signOutFromCloud() {
            if (!p4_firebaseAuthFunctions || !p4_firebaseAuth) return;
            try {
                await p4_firebaseAuthFunctions.signOut(p4_firebaseAuth);
                p4_cloudHydrationComplete = false;
                p4_cloudLastSavedSignature = null;
                p4_updateCloudAccountStatus();
                p4_showToast('تم تسجيل الخروج؛ الحفظ المحلي مستمر');
            } catch (err) {
                p4_reportCloudError('فشل تسجيل الخروج', err);
            }
        }

        async function p4_syncCloudNow() {
            if (!p4_cloudUser) return p4_showToast('سجّل الدخول إلى حساب Firebase أولاً', 'error');
            try {
                await window.__unifiedFirebase.writeChain;
                const remote = await window.unifiedReadCloudChunks(p4_cloudUser.uid);
                const remoteMeaningful = Boolean(remote && window.hasMeaningfulStoreData(remote));
                const localMeaningful = window.hasMeaningfulStoreData(p4_appData);
                if (remote && (
                    (remoteMeaningful && !localMeaningful) ||
                    ((remote._lastUpdated || 0) > (p4_appData._lastUpdated || 0) && (remoteMeaningful || !localMeaningful))
                )) {
                    window.applyStoreDataInPlace(remote);
                    await window.unifiedSaveData({ syncCloud: false, touch: false });
                }
                window.__unifiedFirebase.hydratedUid = p4_cloudUser.uid;
                p4_cloudHydrationComplete = true;
                const raw = JSON.stringify(window.storeData);
                await window.unifiedWriteCloudChunks(p4_cloudUser.uid, raw);
                p4_cloudLastSavedSignature = p4_cloudDataSignature(raw);
                try { localStorage.setItem(p4_CLOUD_OWNER_STORAGE_KEY, p4_cloudUser.uid); } catch (e) {}
                p4_clearCloudError();
                p4_setCloudStatus('متزامن مع Firebase', 'success');
                p4_updateReportData();
                p4_renderPartnersSection();
                p4_updateSidebarCashBalance();
                p4_showToast('تمت المزامنة السحابية بنجاح');
            } catch (err) {
                p4_reportCloudError('تعذرت المزامنة السحابية', err);
            }
        }

        async function p4_handleCloudAuthStateChange(user) {
            p4_cloudHydrationComplete = false;
            p4_cloudLastSavedSignature = null;
            if (!user) return p4_updateCloudAccountStatus();
            await window.unifiedLoadData(true);
            p4_cloudHydrationComplete = window.__unifiedFirebase?.hydratedUid === user.uid;
            if (typeof window.hydrateAllModulesFromStore === 'function') {
                window.hydrateAllModulesFromStore(window.storeData);
            }
            p4_updateBusinessNameUI();
            p4_updateWelcomeCardUI();
            p4_syncSecuritySettingsUI();
            p4_updateReportData();
            p4_renderPartnersSection();
            p4_updateSidebarCashBalance();
            p4_updateCloudAccountStatus();
        }

        async function p4_loadData() {
            p4_appData = await window.unifiedLoadData();
            return p4_appData;
        }

        /* =====================================================================
           Initialization & Event Listeners
           ===================================================================== */
        document.addEventListener('click', (e) => {
            const menu = document.getElementById('p4_rowActionMenu');
            if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && !e.target.closest('.p4_action_dots_btn')) {
                p4_closeAllRowMenus();
            }
        });

        window.addEventListener('resize', () => {
            p4_closeAllRowMenus();
            p4_initHybridDisplayMode();
        });

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                p4_closeAllRowMenus();
                p4_closeResetConfirmModal();
                ['p4_partnerWithdrawModal', 'p4_partnerHistoryModal', 'p4_reportKpiModal', 'p4_financialCenterModal', 'p4_walletStatementModal', 'p4_productSalesAnalysisModal'].forEach(id => {
                    document.getElementById(id)?.classList.add('hidden');
                });
            }
                                            });

        async function p4_initModule() {
            p4_appData = window.storeData;
            p4_initializeFirebaseCloud().then(() => {
                p4_cloudStartupComplete = true;
                p4_updateCloudAccountStatus();
            });

            const todayStr = p4_getWesternDateString(new Date());
            ['p4_repStartDate', 'p4_repEndDate', 'p4_walletModalStartDate', 'p4_walletModalEndDate', 'p4_prodAnalysisStartDate', 'p4_prodAnalysisEndDate'].forEach(id => {
                const el = document.getElementById(id);
                if (el && !el.value) el.value = todayStr;
            });

            p4_startHeaderClock();
            p4_updateBusinessNameUI();
            p4_updateWelcomeCardUI();
            p4_syncSecuritySettingsUI();
            p4_updateImportedBackupFileNameUI();
            p4_updateHeaderBackupState();
            p4_updateSidebarCashBalance();
            p4_initHybridDisplayMode();
            p4_renderSecureRestorePointsList();

            p4_updateReportData();
            p4_renderPartnersSection();
        }
    

        // === EXPLICIT WINDOW EXPORTS FOR ALL INLINE HANDLERS ===
        window.p1_addItemToCurrentInvoice = p1_addItemToCurrentInvoice;
        window.p1_adjustItemQtyInput = p1_adjustItemQtyInput;
        window.p1_closeDeleteTableConfirmModal = p1_closeDeleteTableConfirmModal;
        window.p1_closeInvoicePaymentMenu = p1_closeInvoicePaymentMenu;
        window.p1_closeNewPartyModal = p1_closeNewPartyModal;
        window.p1_closeQuickSampleItemModal = p1_closeQuickSampleItemModal;
        window.p1_closeTableModal = p1_closeTableModal;
        window.p1_executeDeleteTable = p1_executeDeleteTable;
        window.p1_formatDisplayDate = p1_formatDisplayDate;
        window.p1_formatMoney = p1_formatMoney;
        window.p1_getPaymentMethodLabel = p1_getPaymentMethodLabel;
        window.p1_getPrimaryCashWalletId = p1_getPrimaryCashWalletId;
        window.p1_getWalletCurrentBalance = p1_getWalletCurrentBalance;
        window.p1_getWesternDateString = p1_getWesternDateString;
        window.p1_getWesternTimeString = p1_getWesternTimeString;
        window.p1_handlePartyInputBlur = p1_handlePartyInputBlur;
        window.p1_handlePartyInputFocus = p1_handlePartyInputFocus;
        window.p1_handlePartySearch = p1_handlePartySearch;
        window.p1_handlePartySearchKeyDown = p1_handlePartySearchKeyDown;
        window.p1_handlePaymentMethodChange = p1_handlePaymentMethodChange;
        window.p1_handleProductInputBlur = p1_handleProductInputBlur;
        window.p1_handleProductInputFocus = p1_handleProductInputFocus;
        window.p1_handleProductSearch = p1_handleProductSearch;
        window.p1_handleProductSearchKeyDown = p1_handleProductSearchKeyDown;
        window.p1_highlightSearchText = p1_highlightSearchText;
        window.p1_holdCurrentOrderToTable = p1_holdCurrentOrderToTable;
        window.p1_initModule = p1_initModule;
        window.p1_initializeFirebaseCloud = p1_initializeFirebaseCloud;
        window.p1_isCashWallet = p1_isCashWallet;
        window.p1_isCompactCardActive = p1_isCompactCardActive;
        window.p1_isDebtPaymentMethod = p1_isDebtPaymentMethod;
        window.p1_loadData = p1_loadData;
        window.p1_openCommercialIDB = p1_openCommercialIDB;
        window.p1_openNewPartyModalFromInvoice = p1_openNewPartyModalFromInvoice;
        window.p1_openQuickSampleItemModal = p1_openQuickSampleItemModal;
        window.p1_openTableModal = p1_openTableModal;
        window.p1_parseFloat = p1_parseFloat;
        window.p1_printReceipt = p1_printReceipt;
        window.p1_promptDeleteTable = p1_promptDeleteTable;
        window.p1_quickAddProduct = p1_quickAddProduct;
        window.p1_quickCloudSync = p1_quickCloudSync;
        window.p1_removeItemFromCurrentInvoice = p1_removeItemFromCurrentInvoice;
        window.p1_renderInvoiceItemsList = p1_renderInvoiceItemsList;
        window.p1_renderPaymentMethodsDropdown = p1_renderPaymentMethodsDropdown;
        window.p1_renderQuickItemsGrid = p1_renderQuickItemsGrid;
        window.p1_renderTablesBar = p1_renderTablesBar;
        window.p1_resetInvoiceForm = p1_resetInvoiceForm;
        window.p1_restoreFromIndexedDB = p1_restoreFromIndexedDB;
        window.p1_saveCurrentInvoice = p1_saveCurrentInvoice;
        window.p1_saveData = p1_saveData;
        window.p1_saveNewPartyFromModal = p1_saveNewPartyFromModal;
        window.p1_saveQuickSampleItem = p1_saveQuickSampleItem;
        window.p1_saveTableModal = p1_saveTableModal;
        window.p1_scheduleCloudSave = p1_scheduleCloudSave;
        window.p1_scrollToSection = p1_scrollToSection;
        window.p1_selectInvoicePaymentMethod = p1_selectInvoicePaymentMethod;
        window.p1_selectProductFromSearch = p1_selectProductFromSearch;
        window.p1_selectRegisteredParty = p1_selectRegisteredParty;
        window.p1_selectTable = p1_selectTable;
        window.p1_selectWalkInParty = p1_selectWalkInParty;
        window.p1_setHybridViewMode = p1_setHybridViewMode;
        window.p1_showToast = p1_showToast;
        window.p1_startHeaderClock = p1_startHeaderClock;
        window.p1_stepItemQuantity = p1_stepItemQuantity;
        window.p1_svgIcon = p1_svgIcon;
        window.p1_syncToIndexedDB = p1_syncToIndexedDB;
        window.p1_toWesternDigits = p1_toWesternDigits;
        window.p1_toggleInvoicePaymentMenu = p1_toggleInvoicePaymentMenu;
        window.p1_triggerJsonBackup = p1_triggerJsonBackup;
        window.p1_updateCalculation = p1_updateCalculation;
        window.p1_updateCloudBadge = p1_updateCloudBadge;
        window.p1_updateHeaderState = p1_updateHeaderState;
        window.p1_updateInvoicePaymentCustomLabel = p1_updateInvoicePaymentCustomLabel;
        window.p1_updateLineItemSubtotal = p1_updateLineItemSubtotal;
        window.p1_updatePartyBadge = p1_updatePartyBadge;
        window.p2_applyHybridViewClasses = p2_applyHybridViewClasses;
        window.p2_closeAllActionMenus = p2_closeAllActionMenus;
        window.p2_closeAllReceiptsModal = p2_closeAllReceiptsModal;
        window.p2_closeConfirmModal = p2_closeConfirmModal;
        window.p2_closeCustomerFormModal = p2_closeCustomerFormModal;
        window.p2_fillFullDebtReceipt = p2_fillFullDebtReceipt;
        window.p2_focusPartiesWorkspace = p2_focusPartiesWorkspace;
        window.p2_formatDisplayDate = p2_formatDisplayDate;
        window.p2_formatMoney = p2_formatMoney;
        window.p2_getCustomers = p2_getCustomers;
        window.p2_getEffectiveViewMode = p2_getEffectiveViewMode;
        window.p2_getPaymentMethodLabel = p2_getPaymentMethodLabel;
        window.p2_getWesternDateString = p2_getWesternDateString;
        window.p2_getWesternTimeString = p2_getWesternTimeString;
        window.p2_initModule = p2_initModule;
        window.p2_initializeFirebaseCloud = p2_initializeFirebaseCloud;
        window.p2_isDebtPaymentMethod = p2_isDebtPaymentMethod;
        window.p2_loadData = p2_loadData;
        window.p2_openAllReceiptsModal = p2_openAllReceiptsModal;
        window.p2_openEditCustomerModal = p2_openEditCustomerModal;
        window.p2_openNewCustomerModal = p2_openNewCustomerModal;
        window.p2_parseSafeFloat = p2_parseSafeFloat;
        window.p2_populateReceiptWallets = p2_populateReceiptWallets;
        window.p2_printCustomerStatement = p2_printCustomerStatement;
        window.p2_printSingleReceipt = p2_printSingleReceipt;
        window.p2_promptCancelReceipt = p2_promptCancelReceipt;
        window.p2_promptDeleteCustomer = p2_promptDeleteCustomer;
        window.p2_recordReceiptVoucher = p2_recordReceiptVoucher;
        window.p2_renderCustomerHistory = p2_renderCustomerHistory;
        window.p2_renderCustomersList = p2_renderCustomersList;
        window.p2_renderDashboardStats = p2_renderDashboardStats;
        window.p2_saveCustomerForm = p2_saveCustomerForm;
        window.p2_saveData = p2_saveData;
        window.p2_scheduleCloudSave = p2_scheduleCloudSave;
        window.p2_selectCustomer = p2_selectCustomer;
        window.p2_setDebtFilter = p2_setDebtFilter;
        window.p2_setSortMode = p2_setSortMode;
        window.p2_showToast = p2_showToast;
        window.p2_switchQuarterNotice = p2_switchQuarterNotice;
        window.p2_toEnglishDigits = p2_toEnglishDigits;
        window.p2_toggleManualViewMode = p2_toggleManualViewMode;
        window.p2_toggleStandaloneMenu = p2_toggleStandaloneMenu;
        window.p3_addComponentToRecipe = p3_addComponentToRecipe;
        window.p3_closeActionMenu = p3_closeActionMenu;
        window.p3_closeAppUniversalPickerModal = p3_closeAppUniversalPickerModal;
        window.p3_closeCompositeProductModal = p3_closeCompositeProductModal;
        window.p3_closeDeleteProductConfirmModal = p3_closeDeleteProductConfirmModal;
        window.p3_closeDeleteSalaryConfirmModal = p3_closeDeleteSalaryConfirmModal;
        window.p3_closeEditSalaryModal = p3_closeEditSalaryModal;
        window.p3_closeProductStatementModal = p3_closeProductStatementModal;
        window.p3_closeStockAdjustModal = p3_closeStockAdjustModal;
        window.p3_closeViewComponentsModal = p3_closeViewComponentsModal;
        window.p3_cloudDataSignature = p3_cloudDataSignature;
        window.p3_deleteEmployee = p3_deleteEmployee;
        window.p3_enforceWesternNumeralInputs = p3_enforceWesternNumeralInputs;
        window.p3_executeDeleteProduct = p3_executeDeleteProduct;
        window.p3_executeDeleteSalary = p3_executeDeleteSalary;
        window.p3_formatCount = p3_formatCount;
        window.p3_formatDisplayDate = p3_formatDisplayDate;
        window.p3_formatMoney = p3_formatMoney;
        window.p3_getHistSalariesDateRange = p3_getHistSalariesDateRange;
        window.p3_getMenuIconSvg = p3_getMenuIconSvg;
        window.p3_getPaymentMethodLabel = p3_getPaymentMethodLabel;
        window.p3_getWalletCurrentBalance = p3_getWalletCurrentBalance;
        window.p3_getWesternDateString = p3_getWesternDateString;
        window.p3_getWesternTimeString = p3_getWesternTimeString;
        window.p3_handleSalaryEmployeeChange = p3_handleSalaryEmployeeChange;
        window.p3_handleUniversalPickerSearch = p3_handleUniversalPickerSearch;
        window.p3_highlightSearchText = p3_highlightSearchText;
        window.p3_initModule = p3_initModule;
        window.p3_initializeFirebaseCloud = p3_initializeFirebaseCloud;
        window.p3_isCashWallet = p3_isCashWallet;
        window.p3_isDebtPaymentMethod = p3_isDebtPaymentMethod;
        window.p3_loadData = p3_loadData;
        window.p3_loadEmployeeIntoForm = p3_loadEmployeeIntoForm;
        window.p3_loadProductIntoEmbeddedForm = p3_loadProductIntoEmbeddedForm;
        window.p3_openActionMenu = p3_openActionMenu;
        window.p3_openAddCompositeProductModal = p3_openAddCompositeProductModal;
        window.p3_openAppPickerForSelect = p3_openAppPickerForSelect;
        window.p3_openEditCompositeProductModal = p3_openEditCompositeProductModal;
        window.p3_openEditSalaryModal = p3_openEditSalaryModal;
        window.p3_openEmployeeActionMenu = p3_openEmployeeActionMenu;
        window.p3_openProductActionMenu = p3_openProductActionMenu;
        window.p3_openProductStatementModal = p3_openProductStatementModal;
        window.p3_openSalaryActionMenu = p3_openSalaryActionMenu;
        window.p3_openStockAdjustModal = p3_openStockAdjustModal;
        window.p3_openViewComponentsModal = p3_openViewComponentsModal;
        window.p3_parseSafeFloat = p3_parseSafeFloat;
        window.p3_populateCompItemSelect = p3_populateCompItemSelect;
        window.p3_populateSalariesEmployeeSelect = p3_populateSalariesEmployeeSelect;
        window.p3_populateSalariesWallets = p3_populateSalariesWallets;
        window.p3_printHistorySalariesModal = p3_printHistorySalariesModal;
        window.p3_printInventoryGeneralReport = p3_printInventoryGeneralReport;
        window.p3_printProductStatementCard = p3_printProductStatementCard;
        window.p3_promptDeleteProduct = p3_promptDeleteProduct;
        window.p3_promptDeleteSalary = p3_promptDeleteSalary;
        window.p3_refreshSalariesScreen = p3_refreshSalariesScreen;
        window.p3_removeComponentFromRecipe = p3_removeComponentFromRecipe;
        window.p3_renderAppPickerOptions = p3_renderAppPickerOptions;
        window.p3_renderEmployeesList = p3_renderEmployeesList;
        window.p3_renderHistorySalariesModalList = p3_renderHistorySalariesModalList;
        window.p3_renderInventoryList = p3_renderInventoryList;
        window.p3_renderRecipeItems = p3_renderRecipeItems;
        window.p3_resetEmployeeForm = p3_resetEmployeeForm;
        window.p3_resetProductForm = p3_resetProductForm;
        window.p3_resetProductFormToNew = p3_resetProductFormToNew;
        window.p3_saveCompositeProduct = p3_saveCompositeProduct;
        window.p3_saveData = p3_saveData;
        window.p3_saveEditedSalary = p3_saveEditedSalary;
        window.p3_saveEmployeeRecord = p3_saveEmployeeRecord;
        window.p3_saveNewSalaryRecord = p3_saveNewSalaryRecord;
        window.p3_saveProductAction = p3_saveProductAction;
        window.p3_saveStockAdjustment = p3_saveStockAdjustment;
        window.p3_scheduleCloudSave = p3_scheduleCloudSave;
        window.p3_selectEmployeeForPayroll = p3_selectEmployeeForPayroll;
        window.p3_setHistSalariesFilter = p3_setHistSalariesFilter;
        window.p3_setHybridViewMode = p3_setHybridViewMode;
        window.p3_setInventoryFilter = p3_setInventoryFilter;
        window.p3_showToast = p3_showToast;
        window.p3_startHeaderClock = p3_startHeaderClock;
        window.p3_switchTab = p3_switchTab;
        window.p3_syncHybridToggleButtons = p3_syncHybridToggleButtons;
        window.p3_syncPickerDisplay = p3_syncPickerDisplay;
        window.p3_toEnglishDigits = p3_toEnglishDigits;
        window.p3_updateHeaderBackupState = p3_updateHeaderBackupState;
        window.p3_updateStatusDot = p3_updateStatusDot;
        window.p4_applyHybridDisplayMode = p4_applyHybridDisplayMode;
        window.p4_checkWelcomeSplashState = p4_checkWelcomeSplashState;
        window.p4_clearCloudError = p4_clearCloudError;
        window.p4_closeAllRowMenus = p4_closeAllRowMenus;
        window.p4_closeFinancialCenterModal = p4_closeFinancialCenterModal;
        window.p4_closePartnerHistoryModal = p4_closePartnerHistoryModal;
        window.p4_closePartnerWithdrawModal = p4_closePartnerWithdrawModal;
        window.p4_closeProductSalesAnalysisModal = p4_closeProductSalesAnalysisModal;
        window.p4_closeReportKpiModal = p4_closeReportKpiModal;
        window.p4_closeResetConfirmModal = p4_closeResetConfirmModal;
        window.p4_closeWalletStatementModal = p4_closeWalletStatementModal;
        window.p4_cloudDataSignature = p4_cloudDataSignature;
        window.p4_computeNetProfitForRange = p4_computeNetProfitForRange;
        window.p4_computePartnerMetrics = p4_computePartnerMetrics;
        window.p4_confirmPartnerWithdrawal = p4_confirmPartnerWithdrawal;
        window.p4_createCloudAccount = p4_createCloudAccount;
        window.p4_createManualSecureRestorePoint = p4_createManualSecureRestorePoint;
        window.p4_deletePartner = p4_deletePartner;
        window.p4_deletePartnerWithdrawal = p4_deletePartnerWithdrawal;
        window.p4_downloadBlob = p4_downloadBlob;
        window.p4_editPartner = p4_editPartner;
        window.p4_emergencyUnlockApp = p4_emergencyUnlockApp;
        window.p4_escapeHtml = p4_escapeHtml;
        window.p4_confirmWipeAllData = p4_confirmWipeAllData;
        window.p4_updateWipeConfirmation = p4_updateWipeConfirmation;
        window.p4_exportDataToCsvArchive = p4_exportDataToCsvArchive;
        window.p4_exportMobilePackage = p4_exportMobilePackage;
        window.p4_exportPartnersExcel = p4_exportPartnersExcel;
        window.p4_exportSecureBakBackup = p4_exportSecureBakBackup;
        window.p4_formatDisplayDate = p4_formatDisplayDate;
        window.p4_formatFirebaseError = p4_formatFirebaseError;
        window.p4_formatMoney = p4_formatMoney;
        window.p4_getInvoiceItemCost = p4_getInvoiceItemCost;
        window.p4_getInvoiceItemUnitCost = p4_getInvoiceItemUnitCost;
        window.p4_getInvoiceNetItemRevenues = p4_getInvoiceNetItemRevenues;
        window.p4_getPartnerDrawnTotal = p4_getPartnerDrawnTotal;
        window.p4_getPaymentMethodLabel = p4_getPaymentMethodLabel;
        window.p4_getPrimaryCashWalletId = p4_getPrimaryCashWalletId;
        window.p4_getReportDateRange = p4_getReportDateRange;
        window.p4_getStoredRestorePoints = p4_getStoredRestorePoints;
        window.p4_getWalletCurrentBalance = p4_getWalletCurrentBalance;
        window.p4_getWesternDateString = p4_getWesternDateString;
        window.p4_getWesternTimeString = p4_getWesternTimeString;
        window.p4_handleCloudAuthStateChange = p4_handleCloudAuthStateChange;
        window.p4_handleEnterAppClick = p4_handleEnterAppClick;
        window.p4_hashSecret = p4_hashSecret;
        window.p4_importFromJson = p4_importFromJson;
        window.p4_importMobileBatch = p4_importMobileBatch;
        window.p4_initHybridDisplayMode = p4_initHybridDisplayMode;
        window.p4_initModule = p4_initModule;
        window.p4_initializeFirebaseCloud = p4_initializeFirebaseCloud;
        window.p4_isCardViewActive = p4_isCardViewActive;
        window.p4_isCashWallet = p4_isCashWallet;
        window.p4_isDebtPaymentMethod = p4_isDebtPaymentMethod;
        window.p4_loadData = p4_loadData;
        window.p4_mergeMobileBatchData = p4_mergeMobileBatchData;
        window.p4_openFinancialCenterModal = p4_openFinancialCenterModal;
        window.p4_openPartnerHistoryModal = p4_openPartnerHistoryModal;
        window.p4_openPartnerWithdrawModal = p4_openPartnerWithdrawModal;
        window.p4_openProductSalesAnalysisModal = p4_openProductSalesAnalysisModal;
        window.p4_openReportKpiModal = p4_openReportKpiModal;
        window.p4_openResetConfirmModal = p4_openResetConfirmModal;
        window.p4_openRowMenu = p4_openRowMenu;
        window.p4_openWalletStatementModal = p4_openWalletStatementModal;
        window.p4_parseSafeFloat = p4_parseSafeFloat;
        window.p4_printFinancialCenterReport = p4_printFinancialCenterReport;
        window.p4_printFullCommercialReportView = p4_printFullCommercialReportView;
        window.p4_printPeriodClosing = p4_printPeriodClosing;
        window.p4_printPartnersReport = p4_printPartnersReport;
        window.p4_printProductAnalysisReport = p4_printProductAnalysisReport;
        window.p4_printReportKpiReport = p4_printReportKpiReport;
        window.p4_printWalletStatementCard = p4_printWalletStatementCard;
        window.p4_renderPartnersSection = p4_renderPartnersSection;
        window.p4_openPartnerDetailsModal = p4_openPartnerDetailsModal;
        window.p4_closePartnerDetailsModal = p4_closePartnerDetailsModal;
        window.p4_openNewPartnerModal = p4_openNewPartnerModal;
        window.p4_closePartnerFormModal = p4_closePartnerFormModal;
        window.p4_selectPartnerRow = p4_selectPartnerRow;
        window.p4_withdrawSelectedPartner = p4_withdrawSelectedPartner;
        window.p4_editSelectedPartner = p4_editSelectedPartner;
        window.p4_historySelectedPartner = p4_historySelectedPartner;
        window.p4_deleteSelectedPartner = p4_deleteSelectedPartner;
        window.p4_renderProductAnalysisData = p4_renderProductAnalysisData;
        window.p4_renderSecureRestorePointsList = p4_renderSecureRestorePointsList;
        window.p4_renderWalletModalTransactions = p4_renderWalletModalTransactions;
        window.p4_reportCloudError = p4_reportCloudError;
        window.p4_resetPartnerForm = p4_resetPartnerForm;
        window.p4_restoreFromSnapshot = p4_restoreFromSnapshot;
        window.p4_saveBusinessNameSetting = p4_saveBusinessNameSetting;
        window.p4_saveData = p4_saveData;
        window.p4_savePartner = p4_savePartner;
        window.p4_saveSecuritySettings = p4_saveSecuritySettings;
        window.p4_saveWelcomeCardSettings = p4_saveWelcomeCardSettings;
        window.p4_scheduleCloudSave = p4_scheduleCloudSave;
        window.p4_setCloudStatus = p4_setCloudStatus;
        window.p4_setProductAnalysisFilter = p4_setProductAnalysisFilter;
        window.p4_setReportPeriod = p4_setReportPeriod;
        window.p4_setWalletModalFilter = p4_setWalletModalFilter;
        window.p4_showToast = p4_showToast;
        window.p4_showWelcomeSplashPreview = p4_showWelcomeSplashPreview;
        window.p4_signInToCloud = p4_signInToCloud;
        window.p4_signOutFromCloud = p4_signOutFromCloud;
        window.p4_startHeaderClock = p4_startHeaderClock;
        window.p4_switchTab = p4_switchTab;
        window.p4_syncCloudNow = p4_syncCloudNow;
        window.p4_syncMobileCloudBatches = p4_syncMobileCloudBatches;
        window.p4_syncSecuritySettingsUI = p4_syncSecuritySettingsUI;
        window.p4_toEnglishDigits = p4_toEnglishDigits;
        window.p4_toggleHybridDisplayMode = p4_toggleHybridDisplayMode;
        window.p4_toggleLockState = p4_toggleLockState;
        window.p4_triggerJsonBackup = p4_triggerJsonBackup;
        window.p4_updateBusinessNameUI = p4_updateBusinessNameUI;
        window.p4_updateCloudAccountStatus = p4_updateCloudAccountStatus;
        window.p4_updateHeaderBackupState = p4_updateHeaderBackupState;
        window.p4_updateImportedBackupFileNameUI = p4_updateImportedBackupFileNameUI;
        window.p4_updateReportData = p4_updateReportData;
        window.p4_updateSidebarCashBalance = p4_updateSidebarCashBalance;
        window.p4_updateWelcomeCardUI = p4_updateWelcomeCardUI;


        // === UNIFIED NAVIGATION & DATA SYNC COORDINATOR ===
        window.activeMainTab = 'p1';

        window.toggleGlobalMenu = function(e) {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const menu = document.getElementById('coffeeDropdownMenu');
            if (!menu) return;
            const isHidden = menu.classList.contains('hidden') || menu.style.display === 'none';
            if (isHidden) {
                menu.classList.remove('hidden');
                menu.style.display = 'block';
            } else {
                menu.classList.add('hidden');
                menu.style.display = 'none';
            }
        };

        window.closeGlobalMenu = function() {
            const menu = document.getElementById('coffeeDropdownMenu');
            if (menu) {
                menu.classList.add('hidden');
                menu.style.display = 'none';
            }
        };

        function zainaInitInstallMenu() {
            const option = document.getElementById('zainaInstallOption');
            const button = document.getElementById('zainaInstallButton');
            const help = document.getElementById('zainaInstallHelp');
            const manifest = document.querySelector('link[rel="manifest"]');
            if (!option || !button || !help || !manifest) return;

            const standaloneMode = window.matchMedia('(display-mode: standalone)');
            const installedKey = 'ZAINA_PWA_INSTALLED:' + new URL(manifest.href).pathname;
            let installed = false;
            let deferredPrompt = null;
            try { installed = localStorage.getItem(installedKey) === '1'; } catch (e) {}

            function showInstallHelp(show) {
                help.hidden = !show;
                button.setAttribute('aria-expanded', String(show));
            }

            function updateInstallOption() {
                option.hidden = installed || standaloneMode.matches || navigator.standalone === true;
                if (option.hidden) {
                    deferredPrompt = null;
                    showInstallHelp(false);
                }
            }

            function rememberInstalled(value) {
                installed = value;
                try {
                    if (value) localStorage.setItem(installedKey, '1');
                    else localStorage.removeItem(installedKey);
                } catch (e) {}
                updateInstallOption();
            }

            window.addEventListener('beforeinstallprompt', event => {
                event.preventDefault();
                if (standaloneMode.matches || navigator.standalone === true) return;
                // A fresh prompt means the browser is offering installation again.
                rememberInstalled(false);
                deferredPrompt = event;
                showInstallHelp(false);
            });

            button.addEventListener('click', async () => {
                if (option.hidden) return;
                if (!deferredPrompt) {
                    showInstallHelp(help.hidden);
                    return;
                }
                const prompt = deferredPrompt;
                deferredPrompt = null;
                try {
                    await prompt.prompt();
                } catch (error) {
                    if (!option.hidden) showInstallHelp(true);
                    console.warn('App installation prompt could not be opened.', error);
                }
            });

            window.addEventListener('appinstalled', () => rememberInstalled(true));
            window.addEventListener('storage', event => {
                if (event.key !== installedKey) return;
                installed = event.newValue === '1';
                updateInstallOption();
            });

            standaloneMode.addEventListener('change', () => {
                if (standaloneMode.matches) rememberInstalled(true);
                else updateInstallOption();
            });
            if (standaloneMode.matches || navigator.standalone === true) rememberInstalled(true);
            else updateInstallOption();

            if (!option.hidden && typeof navigator.getInstalledRelatedApps === 'function') {
                navigator.getInstalledRelatedApps().then(apps => {
                    if (!deferredPrompt && apps.some(app => app.platform === 'webapp' && app.url === manifest.href)) {
                        rememberInstalled(true);
                    }
                }).catch(() => {});
            }
        }

        function zainaInitDarkMode() {
            const toggle = document.getElementById('zainaDarkModeToggle');
            if (!toggle) return;
            const root = document.documentElement;
            const themeColor = document.querySelector('meta[name="theme-color"]');
            const storageKey = 'ZAINA_DARK_MODE';

            function applyTheme(dark) {
                root.classList.toggle('dark', dark);
                toggle.setAttribute('aria-pressed', String(dark));
                if (themeColor) themeColor.content = dark ? '#1e2229' : '#0284C7';
            }

            applyTheme(root.classList.contains('dark'));
            toggle.addEventListener('click', () => {
                const dark = !root.classList.contains('dark');
                applyTheme(dark);
                try { localStorage.setItem(storageKey, dark ? '1' : '0'); } catch (e) {}
            });
            window.addEventListener('storage', event => {
                if (event.key === storageKey) applyTheme(event.newValue === '1');
            });
        }

        zainaInitInstallMenu();
        zainaInitDarkMode();


        function p4_printSavedInvoice(invId) {
            const inv = (p4_appData.invoices || []).find(i => i.id === invId);
            if (!inv) return p4_showToast('لم يتم العثور على الفاتورة', 'error');
            const normalized = {
                ...inv,
                partyName: inv.partyName || inv.customerName || 'زبون عابر',
                totalAmount: p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0),
                paidAmount: p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0),
                items: (inv.items || []).map(it => ({
                    ...it,
                    name: it.name || 'صنف',
                    quantity: p4_parseSafeFloat(it.quantity ?? it.qty, 1),
                    total: p4_parseSafeFloat(it.total, p4_parseSafeFloat(it.price ?? it.unitPrice, 0) * p4_parseSafeFloat(it.quantity ?? it.qty, 1))
                }))
            };
            if (typeof window.p1_printReceipt === 'function') {
                window.p1_printReceipt(normalized);
            }
        }

        async function p4_cancelAndDeleteInvoice(invId) {
            if (!(p4_appData.invoices || []).some(i => i.id === invId)) return;
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ سيتم إلغاء الفاتورة وإرجاع الكميات للمخزون وتعديل رصيد الطرف.'))) return;
            const inv = (p4_appData.invoices || []).find(i => i.id === invId);
            if (!inv) return;

            const tRaw = String(inv.type || '').trim().toLowerCase();
            const isPurchase = (tRaw === 'purchase' || tRaw === 'شراء');
            const products = p4_appData.products || [];

            // 1. Rollback stock quantities
            (inv.items || []).forEach(it => {
                const qty = isPurchase ? p1_getPurchaseStockQty(it) : p4_parseSafeFloat(it.quantity ?? it.qty, 0);
                if (qty <= 0) return;
                const pid = it.productId || it.id;
                const prod = products.find(p => (pid && p.id === pid) || (it.name && p.name === it.name));
                if (!prod) return;
                if (isPurchase) {
                    const remaining = Math.round((p4_parseSafeFloat(prod.stockQuantity, 0) - qty) * 100) / 100;
                    prod.stockQuantity = it.stockQty != null || it.stockPerUnit != null ? remaining : Math.max(0, remaining);
                } else {
                    if (prod.isComposite && Array.isArray(prod.components)) {
                        prod.components.forEach(cmp => {
                            const sub = products.find(sp => sp.id === cmp.productId);
                            if (sub) {
                                sub.stockQuantity = Math.round((p4_parseSafeFloat(sub.stockQuantity, 0) + (qty * p4_parseSafeFloat(cmp.quantity, 0))) * 100) / 100;
                            }
                        });
                    } else {
                        prod.stockQuantity = Math.round((p4_parseSafeFloat(prod.stockQuantity, 0) + qty) * 100) / 100;
                    }
                }
            });

            // 2. Rollback customer / supplier balance
            const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
            const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
            const balanceDelta = !isPurchase && inv.remaining != null ? p4_parseSafeFloat(inv.remaining, tot - pd) : tot - pd;
            const diff = Math.round(balanceDelta * 100) / 100;
            if (inv.partyId && inv.partyId !== 'cust_walkin' && inv.partyId !== 'supp_walkin') {
                const party = (p4_appData.parties || []).find(p => p.id === inv.partyId);
                if (party && diff !== 0) {
                    party.balance = Math.round((p4_parseSafeFloat(party.balance, 0) - diff) * 100) / 100;
                    if (party.type === 'customer') party.balanceUpdatedAt = Date.now();
                }
            }

            // 3. Remove invoice & save
            p4_appData.invoices = (p4_appData.invoices || []).filter(i => i.id !== invId);
            p4_appData.hasUnsavedChanges = true;
            p4_saveData();
            if (typeof p1_loadData === 'function') await p1_loadData();
            if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
            p4_updateReportData();
            p4_showToast('تم إلغاء الفاتورة واستعادة المخزون والأرصدة بنجاح');
        }

        function p4_handleDepositTypeChange() {
            const tSel = document.getElementById('p4_depTypeSelect');
            const pBox = document.getElementById('p4_depPartnerContainer');
            if (!tSel || !pBox) return;
            pBox.classList.toggle('hidden', tSel.value !== 'إيداع من شريك');
        }

        function p4_openDepositModal() {
            const sel = document.getElementById('p4_depWalletSelect');
            if (sel) {
                sel.innerHTML = '';
                (p4_appData.paymentMethods || []).filter(pm => !p4_isDebtPaymentMethod(pm)).forEach(pm => {
                    const opt = document.createElement('option');
                    opt.value = pm.id;
                    opt.textContent = pm.name;
                    sel.appendChild(opt);
                });
            }
            const pSel = document.getElementById('p4_depPartnerSelect');
            if (pSel) {
                pSel.innerHTML = '';
                const partners = Array.isArray(window.storeData?.partners) ? window.storeData.partners : (p4_appData.partners || []);
                if (partners.length === 0) {
                    const opt = document.createElement('option');
                    opt.value = '';
                    opt.textContent = 'لا يوجد شركاء مسجلون';
                    pSel.appendChild(opt);
                } else {
                    const defOpt = document.createElement('option');
                    defOpt.value = '';
                    defOpt.textContent = '-- اختر الشريك --';
                    pSel.appendChild(defOpt);
                    partners.forEach(pt => {
                        const opt = document.createElement('option');
                        opt.value = pt.id;
                        opt.textContent = pt.name;
                        pSel.appendChild(opt);
                    });
                }
            }
            const tSel = document.getElementById('p4_depTypeSelect');
            const aInp = document.getElementById('p4_depAmountInput');
            const dInp = document.getElementById('p4_depDateInput');
            const nInp = document.getElementById('p4_depNoteInput');
            if (tSel) tSel.value = 'تغذية صندوق / إيداع عام';
            p4_handleDepositTypeChange();
            if (aInp) aInp.value = '';
            if (dInp) dInp.value = p4_getWesternDateString();
            if (nInp) nInp.value = '';
            document.getElementById('p4_depositModal')?.classList.remove('hidden');
            setTimeout(() => aInp?.focus(), 50);
        }

        function p4_closeDepositModal() {
            document.getElementById('p4_depositModal')?.classList.add('hidden');
        }

        async function p4_saveDeposit() {
            const type = document.getElementById('p4_depTypeSelect')?.value || 'تغذية صندوق / إيداع عام';
            const amount = p4_parseSafeFloat(document.getElementById('p4_depAmountInput')?.value, 0);
            const wallet = document.getElementById('p4_depWalletSelect')?.value || 'cash';
            const date = window.toEnDigits(document.getElementById('p4_depDateInput')?.value || p4_getWesternDateString());
            const noteInput = (document.getElementById('p4_depNoteInput')?.value || '').trim();
            const isPartnerDep = type === 'إيداع من شريك';
            const partnerId = isPartnerDep ? (document.getElementById('p4_depPartnerSelect')?.value || '') : '';
            if (amount <= 0) {
                window.appAlert('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
                return;
            }
            let targetPartner = null;
            if (isPartnerDep) {
                const partnersList = Array.isArray(window.storeData?.partners) ? window.storeData.partners : (p4_appData.partners || []);
                targetPartner = partnersList.find(p => p.id === partnerId) || null;
                if (!targetPartner) {
                    window.appAlert('يرجى اختيار الشريك المسجل', 'error');
                    return;
                }
            }

            const roundedAmount = Math.round(amount * 100) / 100;
            const depositId = 'DEP_' + Date.now();
            const note = noteInput || (targetPartner ? `إيداع من الشريك: ${targetPartner.name}` : type);

            if (!Array.isArray(window.storeData.deposits)) window.storeData.deposits = [];
            p4_appData.deposits = window.storeData.deposits;
            window.storeData.deposits.unshift({
                id: depositId,
                type,
                amount: roundedAmount,
                wallet,
                date,
                note,
                partnerId: targetPartner ? targetPartner.id : undefined,
                timestamp: Date.now()
            });

            if (targetPartner) {
                if (!Array.isArray(targetPartner.withdrawals)) targetPartner.withdrawals = [];
                targetPartner.withdrawals.unshift({
                    id: `PDEP_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
                    type: 'deposit',
                    isPartnerDeposit: true,
                    depositId,
                    amount: -roundedAmount,
                    wallet,
                    note: noteInput || 'إيداع من شريك',
                    date,
                    time: p4_getWesternTimeString(new Date())
                });
            }

            p4_appData.hasUnsavedChanges = true;
            if (typeof window.unifiedSaveData === 'function') window.unifiedSaveData();
            else p4_saveData();
            if (typeof p1_loadData === 'function') await p1_loadData();
            if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
            p4_closeDepositModal();
            p4_renderPartnersSection();
            p4_updateSidebarCashBalance();
            p4_updateReportData();
            p4_showToast('تم تسجيل الإيداع وتحديث رصيد الصندوق بنجاح');
        }

        window.p4_printSavedInvoice = p4_printSavedInvoice;
        window.p4_cancelAndDeleteInvoice = p4_cancelAndDeleteInvoice;
        function p4_renderTablesSettingsList() {
            const listEl = document.getElementById('p4_settingsTablesList');
            const countEl = document.getElementById('p4_settingsTablesCount');
            const tables = Array.isArray(window.storeData?.p1_tables) ? window.storeData.p1_tables : (p4_appData.p1_tables || []);
            if (countEl) countEl.textContent = `${p4_toEnglishDigits(tables.length)} طاولة`;
            if (!listEl) return;
            if (tables.length === 0) {
                listEl.innerHTML = '<div class="col-span-full text-center py-4 text-slate-500 bg-slate-50 rounded-xl text-sm font-semibold">لا توجد طاولات مسجلة</div>';
                return;
            }
            listEl.innerHTML = tables.map(tbl => {
                const isOccupied = !!(tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0);
                return `
                    <div onclick="p4_openSettingsTableModal('${tbl.id}')" class="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer flex items-center justify-between gap-2 transition">
                        <div class="font-semibold text-sm text-[#0F172A] truncate">${p4_escapeHtml(p4_toEnglishDigits(tbl.name))}</div>
                        <span class="text-xs px-2 py-0.5 rounded-md font-semibold ${isOccupied ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'} shrink-0">${isOccupied ? 'مشغولة' : 'متاحة'}</span>
                    </div>
                `;
            }).join('');
        }

        function p4_openSettingsTableModal(tableId) {
            const tables = Array.isArray(window.storeData?.p1_tables) ? window.storeData.p1_tables : (p4_appData.p1_tables || []);
            const tbl = tables.find(t => t.id === tableId);
            const modal = document.getElementById('p4_settingsTableModal');
            if (!tbl || !modal) return;
            const isOccupied = !!(tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0);
            document.getElementById('p4_stTblEditId').value = tbl.id;
            document.getElementById('p4_stTblEditNameInput').value = p4_toEnglishDigits(tbl.name || '');
            const badge = document.getElementById('p4_stTblStatusBadge');
            if (badge) {
                badge.textContent = isOccupied ? 'مشغولة' : 'متاحة';
                badge.className = `px-2 py-0.5 rounded-md text-xs font-semibold ${isOccupied ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`;
            }
            modal.classList.remove('hidden');
        }

        function p4_closeSettingsTableModal() {
            document.getElementById('p4_settingsTableModal')?.classList.add('hidden');
        }

        function p4_saveSettingsTableRename() {
            const id = document.getElementById('p4_stTblEditId')?.value;
            const newName = p4_toEnglishDigits((document.getElementById('p4_stTblEditNameInput')?.value || '').trim());
            if (!newName) {
                window.appAlert('يرجى إدخال اسم الطاولة', 'error');
                return;
            }
            const tables = Array.isArray(window.storeData?.p1_tables) ? window.storeData.p1_tables : [];
            const tbl = tables.find(t => t.id === id);
            if (!tbl) return;
            tbl.name = newName;
            p4_appData.p1_tables = window.storeData.p1_tables;
            p4_appData.hasUnsavedChanges = true;
            if (typeof window.unifiedSaveData === 'function') window.unifiedSaveData();
            else p4_saveData();
            p4_closeSettingsTableModal();
            p4_renderTablesSettingsList();
            if (typeof window.p1_renderTablesBar === 'function') window.p1_renderTablesBar();
            p4_showToast(`تم تحديث اسم الطاولة إلى (${newName})`);
        }

        async function p4_deleteSettingsTableFromModal() {
            const id = document.getElementById('p4_stTblEditId')?.value;
            if (!id) return;
            await p4_deleteTable(id);
            const stillExists = (window.storeData?.p1_tables || []).some(t => t.id === id);
            if (!stillExists) p4_closeSettingsTableModal();
        }

        function p4_addTableSetting() {
            const inp = document.getElementById('p4_newTableNameInput');
            const name = p4_toEnglishDigits((inp?.value || '').trim());
            if (!name) {
                window.appAlert('يرجى إدخال اسم الطاولة أولاً', 'error');
                return;
            }
            if (!Array.isArray(window.storeData.p1_tables)) window.storeData.p1_tables = [];
            p4_appData.p1_tables = window.storeData.p1_tables;
            window.storeData.p1_tables.push({
                id: 'p1_tbl_' + Date.now(),
                name,
                order: null
            });
            p4_appData.hasUnsavedChanges = true;
            if (typeof window.unifiedSaveData === 'function') window.unifiedSaveData();
            else p4_saveData();
            if (inp) inp.value = '';
            p4_renderTablesSettingsList();
            if (typeof window.p1_renderTablesBar === 'function') window.p1_renderTablesBar();
            p4_showToast(`تمت إضافة (${name}) بنجاح`);
        }

        async function p4_deleteTable(tableId) {
            const tables = Array.isArray(window.storeData?.p1_tables) ? window.storeData.p1_tables : [];
            const tbl = tables.find(t => t.id === tableId);
            if (!tbl) return;
            if (tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0) {
                window.appAlert('لا يمكن حذف طاولة مشغولة عليها طلب معلق', 'error');
                return;
            }
            if (!(await window.appConfirm(`هل أنت متأكد من حذف الطاولة "${tbl.name}"؟`))) return;
            window.storeData.p1_tables = tables.filter(t => t.id !== tableId);
            p4_appData.p1_tables = window.storeData.p1_tables;
            p4_appData.hasUnsavedChanges = true;
            if (typeof window.unifiedSaveData === 'function') window.unifiedSaveData();
            else p4_saveData();
            p4_renderTablesSettingsList();
            if (typeof window.p1_renderTablesBar === 'function') window.p1_renderTablesBar();
            p4_showToast(`تم حذف الطاولة (${tbl.name}) بنجاح`);
        }

        window.p4_openDepositModal = p4_openDepositModal;
        window.p4_handleDepositTypeChange = p4_handleDepositTypeChange;
        window.p4_renderTablesSettingsList = p4_renderTablesSettingsList;
        window.p4_openSettingsTableModal = p4_openSettingsTableModal;
        window.p4_closeSettingsTableModal = p4_closeSettingsTableModal;
        window.p4_saveSettingsTableRename = p4_saveSettingsTableRename;
        window.p4_deleteSettingsTableFromModal = p4_deleteSettingsTableFromModal;
        window.p4_addTableSetting = p4_addTableSetting;
        window.p4_deleteTable = p4_deleteTable;
        window.p4_closeDepositModal = p4_closeDepositModal;
        window.p4_saveDeposit = p4_saveDeposit;

        const _zainaModuleInited = { p1: false, p2: false, p3: false, p4: false };
        const zainaScreenPanels = {
            home: 'home',
            p1: 'p1', p1_sale: 'p1', p1_purchase: 'p1',
            p2: 'p2', p2_suppliers: 'p2_suppliers',
            p3: 'p3', p3_inventory: 'p3', p3_salaries: 'p3', p3_expenses: 'p3_expenses',
            p4: 'p4', p4_reports: 'p4', p4_invoices: 'p4_invoices', p4_partners: 'p4', p4_settings: 'p4'
        };
        const zainaScreenTitles = {
            home: 'الرئيسية',
            p1: 'الكاشير',
            p1_sale: 'الكاشير',
            p1_purchase: 'المشتريات',
            p2: 'الزبائن والديون',
            p2_suppliers: 'الموردين',
            p3: 'المخزون',
            p3_inventory: 'المخزون',
            p3_salaries: 'العمال',
            p3_expenses: 'المصاريف',
            p4: 'التقارير',
            p4_reports: 'التقارير',
            p4_invoices: 'سجل الفواتير',
            p4_partners: 'الشركاء',
            p4_settings: 'الإعدادات',
            treasury: 'الخزينة'
        };
        let zainaActiveScreenTarget = 'home';
        const zainaHomeView = 'home';
        const zainaExitPosition = -1;
        let zainaHistoryEntry = null;
        let zainaExitTimer = null;
        let zainaRefreshActiveView = null;

        function zainaWriteHistoryEntry(entry, replace = false) {
            try {
                const state = { ...window.history.state, zainaNavigation: entry };
                if (replace) window.history.replaceState(state, '');
                else window.history.pushState(state, '');
                return true;
            } catch (e) {
                return false;
            }
        }

        function zainaInitHistory(savedView) {
            const entry = window.history.state?.zainaNavigation;
            if (entry && entry.position >= 0 && Object.hasOwn(zainaScreenPanels, entry.view)) {
                zainaHistoryEntry = entry;
                return entry.view;
            }

            // Leave one entry behind the POS so Back can show the exit message.
            const home = { position: 0, view: zainaHomeView };
            if (zainaWriteHistoryEntry({ ...home, position: zainaExitPosition }, true) && zainaWriteHistoryEntry(home)) {
                zainaHistoryEntry = home;
            }
            return savedView;
        }

        function zainaRearmHomeBack() {
            if (window.history.state?.zainaNavigation?.position !== zainaExitPosition || zainaHistoryEntry?.position !== 0) return;
            clearTimeout(zainaExitTimer);
            zainaExitTimer = null;
            zainaWriteHistoryEntry(zainaHistoryEntry);
        }

        function zainaTrackNavigation(view) {
            if (!zainaHistoryEntry) return;
            zainaRearmHomeBack();
            if (zainaHistoryEntry.view === view) return;
            const entry = { view, position: zainaHistoryEntry.position + 1 };
            if (zainaWriteHistoryEntry(entry)) zainaHistoryEntry = entry;
        }

        function zainaHandleBackOverlay() {
            const modal = document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2)
                .map(el => el.closest('.app-modal-layer:not(.hidden)')).find(Boolean);
            if (modal) {
                if (modal.id === 'p4_appWelcomeSplashModal' && !p4_isSessionAuthenticated &&
                    p4_isAppLockActive()) return true;

                if (modal.id === 'unifiedAppDialogModal') {
                    document.getElementById('unifiedAppDialogCloseBtn')?.click();
                } else if (modal.id === 'p3_actionSheetModal') {
                    p3_closeActionMenu();
                } else {
                    const close = Array.from(modal.querySelectorAll('button[onclick]')).find(button =>
                        /^(?:window\.)?(?:p[1-4]|pur)_close\w+\(\);?$/.test(button.getAttribute('onclick').trim()) &&
                        !button.disabled && button.getClientRects().length
                    );
                    if (close) close.click();
                    else modal.classList.add('hidden');
                }
                return true;
            }

            const sheets = Array.from(document.querySelectorAll('.p3_mobile_bottom_sheet.is-sheet-open')).reverse();
            const sheet = sheets.find(el => el.querySelector('.p3_sheet_toggle_btn')?.getClientRects().length);
            if (sheet) {
                p3_setBottomSheetOpen(sheet.id, false);
                return true;
            }

            const checkout = document.getElementById('p1_invoiceTotalsCard');
            if (checkout?.classList.contains('is-mobile-checkout-open') &&
                document.getElementById('p1_mobileCheckoutToggle')?.getClientRects().length) {
                p1_setMobileCheckoutOpen(false);
                return true;
            }

            if (document.getElementById('coffeeDropdownMenu')?.getClientRects().length) {
                window.closeGlobalMenu();
                return true;
            }
            return false;
        }

        window.addEventListener('popstate', event => {
            const entry = event.state?.zainaNavigation;
            if (!entry || !zainaHistoryEntry) return;

            clearTimeout(zainaExitTimer);
            zainaExitTimer = null;
            const steps = entry.position - zainaHistoryEntry.position;
            if (steps === 0) return;
            if (steps < 0 && zainaHandleBackOverlay()) {
                window.history.go(-steps);
                return;
            }

            if (entry.position === zainaExitPosition) {
                if (zainaHistoryEntry.position > 0) {
                    window.history.forward();
                    return;
                }
                p4_showToast('اضغط رجوع مرة أخرى للخروج', 'info');
                // Leave the next Back to the browser. Restore the POS guard if the prompt expires.
                zainaExitTimer = setTimeout(() => {
                    zainaExitTimer = null;
                    if (window.history.state?.zainaNavigation?.position === zainaExitPosition) window.history.forward();
                }, 2500);
                return;
            }

            zainaHistoryEntry = entry;
            window.navigateTo(entry.view);
        });

        document.addEventListener('click', event => {
            if (event.isTrusted) zainaRearmHomeBack();
        }, true);

        async function zainaEnsureModuleInited(tabKey) {
            if (tabKey === 'p1' && !_zainaModuleInited.p1) {
                _zainaModuleInited.p1 = true;
                if (typeof p1_initModule === 'function') await p1_initModule();
            } else if (tabKey === 'p2' && !_zainaModuleInited.p2) {
                _zainaModuleInited.p2 = true;
                if (typeof p2_initModule === 'function') await p2_initModule();
            } else if (tabKey === 'p3' && !_zainaModuleInited.p3) {
                _zainaModuleInited.p3 = true;
                if (typeof p3_initModule === 'function') await p3_initModule();
            } else if (tabKey === 'p4' && !_zainaModuleInited.p4) {
                _zainaModuleInited.p4 = true;
                if (typeof p4_initModule === 'function') await p4_initModule();
            }
        }

        window.navigateTo = function(target) {
            try { sessionStorage.setItem('ZAINA_ACTIVE_VIEW', target); } catch (e) {}
            const prePaint = document.getElementById('zainaPrePaintStyle');
            if (prePaint) prePaint.remove();
            document.querySelectorAll('.p3_mobile_bottom_sheet.is-sheet-open').forEach(s => {
                s.classList.remove('is-sheet-open');
                const b = s.querySelector('.p3_sheet_toggle_btn');
                if (b) b.setAttribute('aria-expanded', 'false');
            });
            window.closeGlobalMenu();
            const tabKey = zainaScreenPanels[target] || 'home';
            const initKey = (tabKey === 'home') ? null : ((tabKey === 'p2_suppliers') ? 'p2' : (tabKey === 'p3_expenses' ? 'p3' : (tabKey === 'p4_invoices' ? 'p4' : tabKey)));
            if (initKey) zainaEnsureModuleInited(initKey).catch(e => console.error(`${initKey} init:`, e));
            const showHomePanel = (tabKey === 'home');
            const showPurchaseSection = (target === 'p1_purchase');
            const showSuppliersPanel = (target === 'p2_suppliers');
            const showExpensesPanel = (target === 'p3_expenses');
            const showInvoicesPanel = (target === 'p4_invoices');
            window.activeMainTab = showHomePanel ? 'home' : (showPurchaseSection ? 'purchase' : tabKey);

            const activePanelId = showHomePanel
                ? 'view-home'
                : (showPurchaseSection
                    ? 'purchase_section'
                    : (showSuppliersPanel ? 'p2_suppliersPanel' : (showExpensesPanel ? 'p3_expensesPanel' : (showInvoicesPanel ? 'p4_invoicesPanel' : `${tabKey}_tabPanel`))));

            // 1. Instant synchronous DOM visibility switch (< 1ms)
            ['view-home', 'p1_tabPanel', 'purchase_section', 'p2_tabPanel', 'p2_suppliersPanel', 'p3_tabPanel', 'p3_expensesPanel', 'p4_invoicesPanel', 'p4_tabPanel'].forEach(pid => {
                const panel = document.getElementById(pid);
                const isAct = (pid === activePanelId);
                if (panel) {
                    panel.classList.toggle('hidden', !isAct);
                    panel.style.display = isAct ? 'flex' : 'none';
                }
            });
            ['p1', 'p2', 'p3', 'p4'].forEach(k => {
                const dBtn = document.getElementById(`deskTabBtn_${k}`);
                const mBtn = document.getElementById(`mobTabBtn_${k}`);
                const isAct = (k === tabKey);
                if (dBtn) dBtn.classList.toggle('is-active', isAct);
                if (mBtn) mBtn.classList.toggle('is-active', isAct);
            });
            const normalizedTarget = (target === 'p1') ? 'p1_sale' : (target === 'p3' ? 'p3_inventory' : (target === 'p4' ? 'p4_reports' : target));
            zainaActiveScreenTarget = Object.hasOwn(zainaScreenTitles, normalizedTarget) ? normalizedTarget : zainaHomeView;
            zainaTrackNavigation(Object.hasOwn(zainaScreenPanels, normalizedTarget) ? normalizedTarget : zainaHomeView);
            document.querySelectorAll('#coffeeDropdownMenu button').forEach(btn => {
                const oc = btn.getAttribute('onclick') || '';
                const isNavMatch = oc.includes(`'${normalizedTarget}'`) || oc.includes(`'${target}'`);
                btn.classList.toggle('is-active-nav', isNavMatch);
            });

            zainaRefreshActiveView = () => zainaRenderActiveView(target, tabKey);
            zainaRefreshActiveView();
            window.scrollTo(0, 0);
        };

        function zainaRenderActiveView(target, tabKey) {
            try {
                if (tabKey === 'home' || target === 'home') {
                    if (typeof window.home_renderDashboard === 'function') window.home_renderDashboard();
                } else if (target === 'p1_purchase') {
                    if (typeof window.pur_initAndRender === 'function') window.pur_initAndRender();
                } else if (tabKey === 'p2_suppliers') {
                    if (typeof window.p2_initSuppliers === 'function') window.p2_initSuppliers();
                } else if (tabKey === 'p3_expenses') {
                    if (typeof window.p3_initExpenses === 'function') window.p3_initExpenses();
                } else if (tabKey === 'p4_invoices') {
                    if (typeof window.p4_initInvoicesScreen === 'function') window.p4_initInvoicesScreen();
                } else if (tabKey === 'p1') {
                    if (typeof p1_appData !== 'undefined') p1_appData = window.syncModuleFromLocalStore(p1_appData);
                    if (typeof p1_renderPaymentMethodsDropdown === 'function') p1_renderPaymentMethodsDropdown();
                    if (typeof p1_renderTablesBar === 'function') p1_renderTablesBar();
                    if (typeof p1_renderQuickItemsGrid === 'function') p1_renderQuickItemsGrid();
                    if (typeof p1_updateCalculation === 'function') p1_updateCalculation();
                } else if (tabKey === 'p2') {
                    if (typeof p2_appData !== 'undefined') p2_appData = window.syncModuleFromLocalStore(p2_appData);
                    if (typeof p2_populateReceiptWallets === 'function') p2_populateReceiptWallets();
                    if (typeof p2_renderDashboardStats === 'function') p2_renderDashboardStats();
                    if (typeof p2_renderCustomersList === 'function') p2_renderCustomersList();
                    if (typeof p2_activeCustomerId !== 'undefined' && p2_activeCustomerId && typeof p2_selectCustomer === 'function') {
                        p2_selectCustomer(p2_activeCustomerId);
                    }
                } else if (tabKey === 'p3') {
                    if (typeof p3_appData !== 'undefined') p3_appData = window.syncModuleFromLocalStore(p3_appData);
                    const sub = (target === 'p3_salaries') ? 'salaries' : 'inventory';
                    ['inventory', 'salaries'].forEach(s => {
                        const sec = document.getElementById(`p3_tab-${s}`);
                        if (sec) {
                            sec.classList.toggle('hidden', s !== sub);
                            sec.style.display = (s === sub) ? 'block' : 'none';
                        }
                    });
                    if (typeof p3_switchTab === 'function') p3_switchTab(sub);
                    if (sub === 'inventory' && typeof p3_renderInventoryList === 'function') p3_renderInventoryList();
                    if (sub === 'salaries' && typeof p3_refreshSalariesScreen === 'function') p3_refreshSalariesScreen();
                } else if (tabKey === 'p4') {
                    if (typeof p4_appData !== 'undefined') p4_appData = window.syncModuleFromLocalStore(p4_appData);
                    const sub = (target === 'p4_partners') ? 'partners' : (target === 'p4_settings' ? 'settings' : 'reports');
                    ['reports', 'partners', 'settings'].forEach(s => {
                        const sec = document.getElementById(`p4_tab-${s}`);
                        if (sec) {
                            sec.classList.toggle('hidden', s !== sub);
                            sec.style.display = (s === sub) ? 'block' : 'none';
                        }
                    });
                    if (typeof p4_switchTab === 'function') p4_switchTab(sub);
                    if (sub === 'reports') {
                        if (typeof p4_setReportPeriod === 'function') p4_setReportPeriod(typeof p4_reportPeriodMode !== 'undefined' ? p4_reportPeriodMode : 'today');
                        if (typeof p4_updateReportData === 'function') p4_updateReportData();
                    } else if (sub === 'partners' && typeof p4_renderPartnersSection === 'function') {
                        p4_renderPartnersSection();
                    }
                }
            } catch (err) {
                console.error('Navigation error:', err);
            }
            if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
        }

        window.globalNavAction = window.navigateTo;
        window.switchMainTab = window.navigateTo;

        document.addEventListener('click', (e) => {
            const wrapper = document.getElementById('unifiedGlobalMenuWrapper');
            const menu = document.getElementById('coffeeDropdownMenu');
            if (menu && (!menu.classList.contains('hidden') || menu.style.display === 'block')) {
                if (!wrapper || !wrapper.contains(e.target)) {
                    window.closeGlobalMenu();
                }
            }
        });

        window.updateUnifiedScreenBadge = function(target = zainaActiveScreenTarget) {
            const titleEl = document.getElementById('unifiedScreenTitle');
            if (!titleEl) return;
            titleEl.textContent = zainaScreenTitles[target] || 'الرئيسية';
        };

        window.updateUnifiedHeader = function() {
            try {
                window.updateUnifiedScreenBadge(zainaActiveScreenTarget);
            } catch (e) {}
        };

        let p4_invDateMode = 'today';
        const p4_invPageSize = 8;
        let p4_invCurrentPage = 1;
        let p4_invTotalPages = 1;

        function p4_onInvFilterChange() {
            p4_invCurrentPage = 1;
            p4_renderInvoicesStandalone();
        }

        function p4_goToInvPage(page) {
            const target = Math.min(Math.max(1, parseInt(page, 10) || 1), p4_invTotalPages);
            if (target === p4_invCurrentPage) return;
            p4_invCurrentPage = target;
            p4_renderInvoicesStandalone();
        }

        function p4_renderInvPagination(totalItems) {
            const bar = document.getElementById('p4_invPaginationBar');
            if (!bar) return;
            if (totalItems === 0) {
                bar.classList.add('hidden');
                bar.innerHTML = '';
                return;
            }
            bar.classList.remove('hidden');
            const totalPages = Math.max(1, Math.ceil(totalItems / p4_invPageSize));
            p4_invTotalPages = totalPages;
            const cur = Math.min(Math.max(1, p4_invCurrentPage), totalPages);

            const optionsHtml = Array.from({ length: totalPages }, (_, idx) => {
                const p = idx + 1;
                return `<option value="${p}" ${p === cur ? 'selected' : ''}>صفحة ${p} من ${totalPages}</option>`;
            }).join('');

            bar.innerHTML = `
                <button type="button" onclick="p4_goToInvPage(${cur - 1})" class="p4_inv_page_btn" ${cur <= 1 ? 'disabled' : ''}>السابق</button>
                <select id="p4_invPageSelect" class="p4_inv_page_select" aria-label="اختر الصفحة" onchange="p4_goToInvPage(this.value)" lang="en">${optionsHtml}</select>
                <button type="button" onclick="p4_goToInvPage(${cur + 1})" class="p4_inv_page_btn" ${cur >= totalPages ? 'disabled' : ''}>التالي</button>
            `;
        }

        function p4_setInvDateMode(mode) {
            p4_invDateMode = mode;
            p4_invCurrentPage = 1;
            const bToday = document.getElementById('p4_invBtnToday');
            const bCustom = document.getElementById('p4_invBtnCustom');
            const bAll = document.getElementById('p4_invBtnAll');
            const box = document.getElementById('p4_invCustomRangeContainer');
            const todayStr = p4_getWesternDateString(new Date());
            const sInp = document.getElementById('p4_invStartDate');
            const eInp = document.getElementById('p4_invEndDate');
            if (mode === 'today') {
                if (bToday) bToday.className = 'p4_btn_primary px-3';
                if (bCustom) bCustom.className = 'p4_btn_secondary px-3';
                if (bAll) bAll.className = 'p4_btn_secondary px-3';
                if (box) box.classList.add('hidden');
                if (sInp) sInp.value = todayStr;
                if (eInp) eInp.value = todayStr;
            } else if (mode === 'all') {
                if (bAll) bAll.className = 'p4_btn_primary px-3';
                if (bToday) bToday.className = 'p4_btn_secondary px-3';
                if (bCustom) bCustom.className = 'p4_btn_secondary px-3';
                if (box) box.classList.add('hidden');
            } else {
                if (bCustom) bCustom.className = 'p4_btn_primary px-3';
                if (bToday) bToday.className = 'p4_btn_secondary px-3';
                if (bAll) bAll.className = 'p4_btn_secondary px-3';
                if (box) box.classList.remove('hidden');
                if (sInp && !sInp.value) sInp.value = todayStr;
                if (eInp && !eInp.value) eInp.value = todayStr;
            }
            p4_renderInvoicesStandalone();
        }

        function p4_renderInvoicesStandalone() {
            const logBody = document.getElementById('p4_todayInvoicesLogBody');
            const logBadge = document.getElementById('p4_todayInvoicesCountBadge');
            if (!logBody) return;
            try {
                if (typeof window.syncModuleFromLocalStore === 'function') {
                    p4_appData = window.syncModuleFromLocalStore(p4_appData);
                }
            } catch (e) {}

            const todayStr = p4_getWesternDateString(new Date());
            let s = todayStr, e = todayStr;
            if (p4_invDateMode === 'all') {
                s = '1970-01-01'; e = '2099-12-31';
            } else if (p4_invDateMode === 'custom') {
                s = document.getElementById('p4_invStartDate')?.value || todayStr;
                e = document.getElementById('p4_invEndDate')?.value || todayStr;
                if (s > e) { const tmp = s; s = e; e = tmp; }
            }

            const q = (document.getElementById('p4_invSearchInput')?.value || '').trim().toLowerCase();
            const typeFilter = document.getElementById('p4_invTypeFilter')?.value || 'all';
            const normType = (t) => (t === 'بيع' || t === 'sale' || !t) ? 'sale' : ((t === 'شراء' || t === 'purchase') ? 'purchase' : t);
            const normDate = (d) => p4_toEnglishDigits(String(d || '')).slice(0, 10);

            const filtered = (p4_appData.invoices || []).filter(inv => {
                const dt = normDate(inv.date);
                if (dt < s || dt > e) return false;
                const t = normType(inv.type);
                const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
                const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
                const rem = Math.max(0, Math.round((tot - pd) * 100) / 100);
                if (typeFilter === 'sale' && t !== 'sale') return false;
                if (typeFilter === 'purchase' && t !== 'purchase') return false;
                if (typeFilter === 'debt' && rem <= 0 && !p4_isDebtPaymentMethod(inv.paymentMethod)) return false;
                if (q) {
                    const party = (inv.customerName || inv.partyName || 'زبون عابر').toLowerCase();
                    const itemsText = (inv.servicesText || (inv.items || []).map(x => x.name).join(' + ')).toLowerCase();
                    if (!party.includes(q) && !itemsText.includes(q)) return false;
                }
                return true;
            });

            const totalSum = filtered.reduce((acc, inv) => acc + p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0), 0);
            const paidSum = filtered.reduce((acc, inv) => acc + Math.max(0, p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0)), 0);
            const remSum = filtered.reduce((acc, inv) => {
                const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
                const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
                return acc + Math.max(0, Math.round((tot - pd) * 100) / 100);
            }, 0);

            if (logBadge) logBadge.textContent = `${filtered.length} فاتورة`;
            const cEl = document.getElementById('p4_invStatCount');
            const tEl = document.getElementById('p4_invStatTotal');
            const pEl = document.getElementById('p4_invStatPaid');
            const rEl = document.getElementById('p4_invStatRemaining');
            if (cEl) cEl.textContent = p4_toEnglishDigits(filtered.length);
            if (tEl) tEl.textContent = p4_formatMoney(totalSum);
            if (pEl) pEl.textContent = p4_formatMoney(paidSum);
            if (rEl) rEl.textContent = p4_formatMoney(remSum);

            p4_closeAllRowMenus();
            window._p4_lastSelInvId = null;
            const invBtn = document.getElementById('p4_invLogActMenuBtn');
            if (invBtn) invBtn.disabled = true;

            if (filtered.length === 0) {
                logBody.innerHTML = '<tr><td colspan="8" class="p-4 text-center text-slate-500 font-semibold">لا توجد فواتير مطابقة للبحث أو الفترة</td></tr>';
                p4_renderInvPagination(0);
                p4_applyHybridDisplayMode();
                return;
            }

            p4_invTotalPages = Math.max(1, Math.ceil(filtered.length / p4_invPageSize));
            p4_invCurrentPage = Math.min(Math.max(1, p4_invCurrentPage), p4_invTotalPages);
            const startIdx = (p4_invCurrentPage - 1) * p4_invPageSize;
            const pageItems = filtered.slice(startIdx, startIdx + p4_invPageSize);

            logBody.innerHTML = '';
            pageItems.forEach(inv => {
                const t = normType(inv.type);
                const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
                const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
                const rem = Math.max(0, Math.round((tot - pd) * 100) / 100);
                const pmLbl = p4_getPaymentMethodLabel(inv.paymentMethod || inv.wallet || 'cash');
                const tr = document.createElement('tr');
                tr.className = 'border-b border-slate-100 cursor-pointer';
                tr.dataset.recordId = String(inv.id);
                p4_enableRowSelection(tr, () => {
                    document.querySelectorAll('#p4_todayInvoicesLogBody tr').forEach(r => {
                        const match = r === tr;
                        r.classList.toggle('p2_row_active', match);
                        r.setAttribute('aria-selected', String(match));
                    });
                    if (invBtn) invBtn.disabled = false;
                    window._p4_lastSelInvId = inv.id;
                    p4_openInvoiceDetailsModal(inv.id);
                });
                tr.innerHTML = `
                    <td data-label="التاريخ" class="p-2 font-mono text-xs">${p4_escapeHtml(p4_formatDisplayDate(inv.date))}</td>
                    <td data-label="النوع" class="p-2"><span class="px-2 py-0.5 rounded-md text-xs font-bold ${t === 'sale' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${t === 'sale' ? 'بيع' : 'شراء'}</span></td>
                    <td data-label="الطرف" class="p-2 font-bold">${p4_escapeHtml(inv.customerName || inv.partyName || 'زبون عابر')}</td>
                    <td data-label="الأصناف" class="p-2 text-xs text-slate-600">${p4_escapeHtml(inv.servicesText || (inv.items || []).map(x => x.name).join(' + '))}</td>
                    <td data-label="الإجمالي" class="p-2 font-mono font-bold">${p4_formatMoney(tot)}</td>
                    <td data-label="المدفوع" class="p-2 font-mono text-emerald-700 font-bold">${p4_formatMoney(pd)}</td>
                    <td data-label="المتبقي" class="p-2 font-mono text-rose-600 font-bold">${p4_formatMoney(rem)}</td>
                    <td data-label="الدفع" class="p-2 text-xs font-bold">${p4_escapeHtml(pmLbl)}</td>
                `;
                logBody.appendChild(tr);
            });
            p4_renderInvPagination(filtered.length);
            p4_applyHybridDisplayMode();
        }

        let p4_activeDetailsInvId = null;
        function p4_openInvoiceDetailsModal(invId) {
            const inv = (p4_appData.invoices || []).find(x => String(x.id) === String(invId));
            const modal = document.getElementById('p4_invoiceDetailsModal');
            const body = document.getElementById('p4_invDetailsBody');
            const badge = document.getElementById('p4_invDetailsTypeBadge');
            if (!inv || !modal || !body) return;
            p4_activeDetailsInvId = inv.id;

            const isSale = (inv.type === 'بيع' || inv.type === 'sale' || !inv.type);
            if (badge) {
                badge.textContent = isSale ? 'بيع' : 'شراء';
                badge.className = `px-2 py-0.5 rounded-md text-xs font-bold ${isSale ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`;
            }

            const tot = p4_parseSafeFloat(inv.totalAmount ?? inv.total, 0);
            const pd = p4_parseSafeFloat(inv.paidAmount ?? inv.paid, 0);
            const rem = Math.max(0, Math.round((tot - pd) * 100) / 100);
            const party = inv.customerName || inv.partyName || 'زبون عابر';
            const pmLbl = p4_getPaymentMethodLabel(inv.paymentMethod || inv.wallet || 'cash');
            const items = Array.isArray(inv.items) ? inv.items : [];

            const itemsHtml = items.length > 0
                ? `<div class="border border-slate-200 rounded-xl overflow-hidden">
                    <table class="w-full text-xs text-right">
                        <thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                            <tr>
                                <th class="p-2">الصنف</th>
                                <th class="p-2 text-center">الكمية</th>
                                <th class="p-2 text-center">السعر</th>
                                <th class="p-2 text-left">المجموع</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${items.map(it => {
                                const q = p4_parseSafeFloat(it.qty ?? it.quantity, 1);
                                const pr = p4_parseSafeFloat(it.price ?? it.unitPrice, 0);
                                const sub = Math.round(q * pr * 100) / 100;
                                return `<tr class="border-b border-slate-100 last:border-0">
                                    <td class="p-2 font-bold text-slate-800">${p4_escapeHtml(it.name || '')}</td>
                                    <td class="p-2 text-center font-mono">${p4_toEnglishDigits(q)}</td>
                                    <td class="p-2 text-center font-mono">${p4_formatMoney(pr)}</td>
                                    <td class="p-2 text-left font-mono font-bold">${p4_formatMoney(sub)}</td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>`
                : `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">${p4_escapeHtml(inv.servicesText || 'لا توجد تفاصيل أصناف')}</div>`;

            body.innerHTML = `
                <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <div><span class="text-slate-500 font-bold">الطرف:</span> <span class="font-extrabold text-slate-900">${p4_escapeHtml(party)}</span></div>
                    <div><span class="text-slate-500 font-bold">التاريخ:</span> <span class="font-mono font-bold text-slate-800" dir="ltr">${p4_escapeHtml(p4_formatDisplayDate(inv.date))}</span></div>
                    <div><span class="text-slate-500 font-bold">طريقة الدفع:</span> <span class="font-bold text-slate-800">${p4_escapeHtml(pmLbl)}</span></div>
                    ${inv.notes ? `<div class="col-span-2"><span class="text-slate-500 font-bold">ملاحظات:</span> <span class="font-semibold text-slate-700">${p4_escapeHtml(inv.notes)}</span></div>` : ''}
                </div>
                ${itemsHtml}
                <div class="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <div><div class="text-[11px] text-slate-500 font-bold">الإجمالي</div><div class="font-mono font-extrabold text-slate-900">${p4_formatMoney(tot)}</div></div>
                    <div><div class="text-[11px] text-slate-500 font-bold">المدفوع</div><div class="font-mono font-extrabold text-emerald-700">${p4_formatMoney(pd)}</div></div>
                    <div><div class="text-[11px] text-slate-500 font-bold">المتبقي</div><div class="font-mono font-extrabold text-rose-600">${p4_formatMoney(rem)}</div></div>
                </div>
            `;
            modal.classList.remove('hidden');
        }

        function p4_closeInvoiceDetailsModal() {
            document.getElementById('p4_invoiceDetailsModal')?.classList.add('hidden');
            p4_activeDetailsInvId = null;
        }

        function p4_printInvoiceFromModal() {
            if (!p4_activeDetailsInvId) return;
            p4_printSavedInvoice(p4_activeDetailsInvId);
        }

        async function p4_deleteInvoiceFromModal() {
            if (!p4_activeDetailsInvId) return;
            const targetId = p4_activeDetailsInvId;
            await p4_cancelAndDeleteInvoice(targetId);
            const stillExists = (p4_appData.invoices || []).some(x => String(x.id) === String(targetId));
            if (!stillExists) {
                p4_closeInvoiceDetailsModal();
                p4_renderInvoicesStandalone();
            }
        }

        window.p4_openInvoiceDetailsModal = p4_openInvoiceDetailsModal;
        window.p4_closeInvoiceDetailsModal = p4_closeInvoiceDetailsModal;
        window.p4_printInvoiceFromModal = p4_printInvoiceFromModal;
        window.p4_deleteInvoiceFromModal = p4_deleteInvoiceFromModal;

        window.p4_setInvDateMode = p4_setInvDateMode;
        window.p4_renderInvoicesStandalone = p4_renderInvoicesStandalone;
        window.p4_onInvFilterChange = p4_onInvFilterChange;
        window.p4_goToInvPage = p4_goToInvPage;
        window.p4_initInvoicesScreen = function() {
            p4_setInvDateMode(p4_invDateMode || 'today');
        };
        window.p4_printInvoicesLogList = function() {
            window.print();
        };

        window.addEventListener('unifiedDataHydrated', () => {
            if (typeof window.hydrateAllModulesFromStore === 'function') {
                window.hydrateAllModulesFromStore(window.storeData);
            }
            p4_checkWelcomeSplashState();
            if (zainaRefreshActiveView) zainaRefreshActiveView();
        });

        window.addEventListener('DOMContentLoaded', async () => {
            p4_initReportTabs();
            const startupSplash = document.getElementById('zainaStartupSplash');
            if (startupSplash) setTimeout(() => { startupSplash.hidden = true; }, 2000);

            const businessTitle = document.getElementById('unifiedBusinessTitle');
            if (businessTitle) businessTitle.textContent = zainaAppName;

            try { await window.unifiedLoadData(); } catch (e) { console.error('unifiedLoadData:', e); }
            let savedView = 'home';
            try { savedView = sessionStorage.getItem('ZAINA_ACTIVE_VIEW') || 'home'; } catch (e) {}
            p4_checkWelcomeSplashState();
            p1_startHeaderClock();
            if (typeof window.appInitCustomWalletSelects === 'function') window.appInitCustomWalletSelects();
            window.navigateTo(zainaInitHistory(savedView));
        });
