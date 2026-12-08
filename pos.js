        // === p1 JS ===
        let p1_activeTableId = null;
        let p1_pendingDeleteTableId = null;
        let p1_hybridViewMode = 'auto';
        const p1_outOfStockWarning = 'تنبيه: الكمية المتوفرة في المخزن غير كافية، سيتم تسجيل العجز بالسالب';
        const p1_notSellableMessage = 'هذا الصنف غير معروض للبيع في الكاشير';

        var p1_currentInvoiceState = {
            mode: 'sale',
            selectedParty: null,
            items: [],
            discount: 0,
            subtotal: 0,
            total: 0,
            paid: 0,
            paymentMethod: 'cash'
        };

        function p1_toWesternDigits(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
                .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
        }

        function p1_parseFloat(val, defaultVal = 0) {
            if (val === null || val === undefined) return defaultVal;
            const cleaned = p1_toWesternDigits(String(val)).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
            const parsed = parseFloat(cleaned);
            return Number.isFinite(parsed) ? parsed : defaultVal;
        }

        function p1_parseDecimalInput(value, emptyValue = NaN) {
            const text = p1_toWesternDigits(value).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
            return text ? Number(text) : emptyValue;
        }

        function p1_getProductStockPerUnit(product) {
            const value = p1_parseDecimalInput(product.stockPerUnit, 1);
            return Number.isFinite(value) && value > 0 ? value : 1;
        }

        function p1_renderStockQuantity(product) {
            const minimum = p1_parseDecimalInput(product.minAlertQty, 5);
            const alertQty = Number.isFinite(minimum) && minimum >= 0 ? minimum : 5;
            const stockQty = p1_parseFloat(product.stockQuantity);
            const lowStock = !product.isComposite && stockQty <= alertQty;
            return `<bdi${lowStock ? ' class="text-rose-700 font-bold"' : ''}>${p1_formatMoney(stockQty)}</bdi>`;
        }

        function p1_formatMoney(val) {
            const num = Math.round((p1_parseFloat(val, 0)) * 100) / 100;
            return new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);
        }

        function p1_getWesternDateString(date = new Date()) {
            const d = new Date(date);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return p1_toWesternDigits(`${year}-${month}-${day}`);
        }

        function p1_getWesternTimeString(date = new Date()) {
            const d = new Date(date);
            let hours = d.getHours();
            const minutes = String(d.getMinutes()).padStart(2, '0');
            const period = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12 || 12;
            return p1_toWesternDigits(`${String(hours).padStart(2, '0')}:${minutes} ${period}`);
        }

        function p1_formatDisplayDate(dateStr) {
            return window.formatStoreDisplayDate(dateStr);
        }

        function p1_svgIcon(name, extraClass = '') {
            const icons = {
                check: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`,
                alert: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
                table: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`,
                edit: `<svg class="p1_svg_icon ${extraClass}" style="width:14px !important;height:14px !important;min-width:14px !important;min-height:14px !important;" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
                close: `<svg class="p1_svg_icon ${extraClass}" style="width:14px !important;height:14px !important;min-width:14px !important;min-height:14px !important;" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
                dots: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/></svg>`,
                trash: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
                cash: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>`,
                debt: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
                wallet: `<svg class="p1_svg_icon ${extraClass}" viewBox="0 0 24 24"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>`
            };
            return icons[name] || '';
        }

        function p1_showToast(msg, type = null) {
            const toast = document.getElementById('unifiedCustomToast');
            const toastText = document.getElementById('unifiedCustomToastText');
            const toastIcon = document.getElementById('unifiedCustomToastIcon');
            if (!toast) return;

            const isError = type === 'error' || (!type && (
                msg.includes('عفواً') || msg.includes('لا يمكن') || msg.includes('خطأ') ||
                msg.includes('يرجى') || msg.includes('غير صالح') || msg.includes('تتجاوز')
            ));

            const isStockNotice = type === 'stock';
            toast.className = isStockNotice
                ? 'fixed bottom-20 inset-x-4 z-[100001] max-w-lg mx-auto px-4 py-3 rounded-2xl shadow-xl text-right border flex items-center gap-2 font-bold whitespace-pre-line bg-sky-50 border-sky-200 text-[#0284C7]'
                : isError
                ? 'fixed bottom-20 inset-x-4 z-[100001] max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-2xl text-center border flex items-center justify-center gap-2 font-bold bg-rose-600 border-rose-700 text-white'
                : 'fixed bottom-20 inset-x-4 z-[100001] max-w-sm mx-auto px-4 py-3 rounded-2xl shadow-2xl text-center border flex items-center justify-center gap-2 font-bold bg-emerald-600 border-emerald-700 text-white';

            if (toastIcon) toastIcon.innerHTML = isStockNotice
                ? p1_svgIcon('alert', 'text-[#0284C7] shrink-0')
                : p1_svgIcon(isError ? 'alert' : 'check', 'text-white');
            if (toastText) toastText.textContent = p1_toWesternDigits(msg);

            toast.classList.remove('hidden');
            clearTimeout(window.p1_toastTimer);
            clearTimeout(window.p2_toastTimer);
            clearTimeout(window.p3_toastTimeout);
            clearTimeout(window.p4_toastTimer);
            window.p1_toastTimer = setTimeout(() => {
                toast.classList.add('hidden');
            }, 1000);
        }

        function p1_getCartStockRequirements() {
            const products = new Map((p1_appData.products || []).map(product => [product.id, product]));
            const required = new Map();
            const addRequirement = (productId, quantity) => {
                if (productId && quantity > 0) {
                    const product = products.get(productId);
                    required.set(product, (required.get(product) || 0) + quantity);
                }
            };
            for (const item of p1_currentInvoiceState.items) {
                if (!item.productId) continue;
                const product = products.get(item.productId);
                const quantity = p1_parseFloat(item.quantity ?? item.qty, 0);
                if (product?.isComposite && Array.isArray(product.components)) {
                    for (const component of product.components) {
                        addRequirement(component.productId, quantity * p1_parseFloat(component.quantity, 0));
                    }
                } else {
                    // A linked sale consumes one stock unit per item sold. Purchase multipliers apply only on receipt.
                    addRequirement(item.productId, quantity);
                }
            }
            return required;
        }

        function p1_hasStockShortage(requirements) {
            for (const [product, quantity] of requirements) {
                const available = p1_parseFloat(product?.stockQuantity, 0);
                if (quantity - available > 1e-9) return true;
            }
            return false;
        }

        function p1_warnIfOutOfStock() {
            if (p1_currentInvoiceState.type !== 'purchase' && p1_hasStockShortage(p1_getCartStockRequirements())) {
                p1_showToast(p1_outOfStockWarning, 'stock');
            }
        }

        function p1_updateCloudBadge(text, state = 'idle') {
            const el = document.getElementById('p1_cloudStatusText');
            if (el) el.textContent = p1_toWesternDigits(text);
            const btn = document.getElementById('p1_btnQuickCloudSync');
            if (!btn) return;
            if (state === 'success') {
                btn.className = 'px-3 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-950 font-bold flex items-center gap-1.5 border border-emerald-300 transition-all';
            } else if (state === 'error') {
                btn.className = 'px-3 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold flex items-center gap-1.5 border border-rose-300 transition-all';
            } else {
                btn.className = 'px-3 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0F172A] font-bold flex items-center gap-1.5 border border-sky-300 transition-all';
            }
        }

        function p1_triggerJsonBackup() {
            const now = new Date();
            const fileName = `pos_p1_backup_${p1_getWesternDateString(now)}.json`;
            const blob = new Blob([JSON.stringify(p1_appData, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            p1_appData.hasUnsavedChanges = false;
            p1_saveData();
            p1_showToast('تم تصدير النسخة الاحتياطية بنجاح');
        }

        function p1_isDebtPaymentMethod(pmOrId) {
            if (!pmOrId) return false;
            const pm = typeof pmOrId === 'object'
                ? pmOrId
                : (p1_appData.paymentMethods || []).find(p => p.id === pmOrId);
            if (pm) {
                const n = (pm.name || '').trim().toLowerCase();
                return n.includes('دين') || n.includes('آجل') || n.includes('اجل') || n.includes('حساب') || pm.id === 'debt';
            }
            return pmOrId === 'debt';
        }

        function p1_isCashWallet(walletId) {
            if (walletId === 'cash') return true;
            const pm = (p1_appData.paymentMethods || []).find(p => p.id === walletId);
            if (!pm) return false;
            const n = (pm.name || '').toLowerCase();
            return n.includes('كاش') || n.includes('نقدي') || n.includes('cash');
        }

        function p1_canGiveChange() {
            return p1_currentInvoiceState.type !== 'purchase' && p1_isCashWallet(p1_currentInvoiceState.paymentMethod);
        }

        function p1_getPaymentMethodLabel(key) {
            const normKey = typeof window.normalizePaymentMethodId === 'function' ? window.normalizePaymentMethodId(key) : key;
            const found = (p1_appData.paymentMethods || []).find(p => p.id === normKey);
            if (found) return found.name;
            if (normKey === 'cash') return 'دفع كاش';
            if (normKey === 'bank_palestine') return 'بنك فلسطين';
            if (normKey === 'jawwal_pay') return 'جوال باي';
            if (normKey === 'debt') return 'على الحساب';
            return normKey;
        }

        function p1_getPrimaryCashWalletId() {
            const cashPm = (p1_appData.paymentMethods || []).find(p => !p1_isDebtPaymentMethod(p) && p1_isCashWallet(p.id));
            return cashPm ? cashPm.id : 'cash';
        }

        function p1_getWalletCurrentBalance(walletId) {
            return window.getWalletCurrentBalance(walletId, p1_appData);
        }

        function p1_updateHeaderState() {
            const warn = document.getElementById('unifiedBackupWarning');
            if (warn) warn.classList.toggle('hidden', !p1_appData.hasUnsavedChanges);
            const cashEl = document.getElementById('p1_headerCashDisplay');
            if (cashEl) cashEl.textContent = `${p1_formatMoney(p1_getWalletCurrentBalance(p1_getPrimaryCashWalletId()))}`;
        }

        function p1_startHeaderClock() {
            const tick = () => {
                const now = new Date();
                const clk = document.getElementById('unifiedClock');
                const dt = document.getElementById('unifiedDate');
                if (clk) clk.textContent = p1_getWesternTimeString(now);
                if (dt) dt.textContent = p1_getWesternDateString(now);
            };
            tick();
            setInterval(tick, 1000);
        }

        function p1_highlightSearchText(text, query) {
            if (!text) return '';
            const str = String(text);
            if (!query) return window.escapeHtml(str);
            const q = query.trim();
            const idx = str.toLowerCase().indexOf(q.toLowerCase());
            if (idx === -1) return window.escapeHtml(str);
            return window.escapeHtml(str.slice(0, idx))
                + `<span class="text-[#0284C7] font-extrabold underline">${window.escapeHtml(str.slice(idx, idx + q.length))}</span>`
                + window.escapeHtml(str.slice(idx + q.length));
        }

        function p1_setHybridViewMode(mode) {
            p1_hybridViewMode = mode;
            const btnTable = document.getElementById('p1_btnViewTable');
            const btnCards = document.getElementById('p1_btnViewCards');
            document.body.classList.remove('p1_force_table_view', 'p1_force_cards_view');

            const useCards = (mode === 'cards') || (mode === 'auto' && window.innerWidth <= 768);
            if (mode === 'table') {
                if (window.innerWidth <= 768) document.body.classList.add('p1_force_table_view');
            } else if (mode === 'cards') {
                document.body.classList.add('p1_force_cards_view');
            }
            btnTable?.classList.toggle('is-active', !useCards);
            btnCards?.classList.toggle('is-active', useCards);
            btnTable?.setAttribute('aria-pressed', String(!useCards));
            btnCards?.setAttribute('aria-pressed', String(useCards));
            p1_renderInvoiceItemsList();
        }
        window.p1_setCartViewMode = p1_setHybridViewMode;

        function p1_scrollToSection(id) {
            const el = document.getElementById(id);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        /* إدارة الطاولات (p1_tables) */
        function p1_renderTablesBar() {
            const container = document.getElementById('p1_tablesListContainer');
            if (!container) return;
            const tables = p1_appData.p1_tables || [];
            const previousScroll = container.scrollTop;
            const focusedId = container.contains(document.activeElement) ? document.activeElement.dataset.tableId : null;
            let focusTarget;
            container.innerHTML = '';

            tables.forEach(tbl => {
                const isActive = p1_activeTableId === tbl.id;
                const hasOrder = !!(tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0);
                const orderCount = hasOrder ? tbl.order.items.reduce((s, it) => s + p1_parseFloat(it.quantity, 0), 0) : 0;
                const orderTotal = hasOrder ? tbl.order.items.reduce((s, it) => s + p1_parseFloat(it.total, p1_parseFloat(it.quantity, 0) * p1_parseFloat(it.price, 0)), 0) : 0;
                const name = p1_toWesternDigits(tbl.name);
                const status = hasOrder ? 'مشغولة' : 'متاحة';
                const statusFull = hasOrder ? `${status} • ${p1_formatMoney(orderCount)} صنف • ${p1_formatMoney(orderTotal)}` : status;

                const pill = document.createElement('div');
                pill.className = `p1_table_pill shrink-0 ${isActive ? 'p1_is-active is-active' : ''} ${hasOrder ? 'p1_has-order has-order' : ''}`;

                const selectBtn = document.createElement('button');
                selectBtn.type = 'button';
                selectBtn.className = 'p1_table_select_btn';
                selectBtn.dataset.tableId = tbl.id;
                selectBtn.setAttribute('aria-pressed', String(isActive));
                selectBtn.setAttribute('aria-label', `${name}، ${statusFull}`);
                if (focusedId === selectBtn.dataset.tableId) focusTarget = selectBtn;
                let longPressTimer = null;
                let longPressFired = false;
                selectBtn.onclick = () => {
                    if (longPressFired) {
                        longPressFired = false;
                        return;
                    }
                    p1_selectTable(tbl.id);
                };
                if (hasOrder) {
                    const cancelLongPress = () => {
                        if (longPressTimer) {
                            clearTimeout(longPressTimer);
                            longPressTimer = null;
                        }
                    };
                    selectBtn.addEventListener('pointerdown', () => {
                        longPressFired = false;
                        cancelLongPress();
                        longPressTimer = setTimeout(() => {
                            longPressFired = true;
                            window.appConfirm('هل تريد إفراغ هذه الطاولة؟', () => {
                                tbl.order = null;
                                p1_appData.hasUnsavedChanges = true;
                                p1_saveData();
                                if (p1_activeTableId === tbl.id) {
                                    p1_resetInvoiceForm();
                                }
                                p1_renderTablesBar();
                                p1_showToast(`تم تفريغ (${tbl.name}) بنجاح`);
                            });
                        }, 600);
                    });
                    selectBtn.addEventListener('pointerup', cancelLongPress);
                    selectBtn.addEventListener('pointercancel', cancelLongPress);
                    selectBtn.addEventListener('pointerleave', cancelLongPress);
                }
                const statusStyle = isActive ? 'bg-white/20 text-white border border-white/40'
                    : hasOrder ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-emerald-50 text-emerald-800 border border-emerald-200';
                selectBtn.innerHTML = `
                    <span class="flex items-center gap-1.5 min-w-0">
                        ${p1_svgIcon('table', isActive ? 'text-white' : 'text-[#0284C7]')}
                        <span class="p1_table_name_text">${window.escapeHtml(name)}</span>
                    </span>
                    <span class="p1_table_status text-xs px-2 py-0.5 rounded-md ${statusStyle} ${hasOrder ? 'font-extrabold' : 'font-bold'}" aria-hidden="true">
                        <span class="p1_table_status_full">${statusFull}</span>
                        <span class="p1_table_status_compact">${status}</span>
                    </span>
                `;

                pill.appendChild(selectBtn);
                container.appendChild(pill);
            });

            container.scrollTop = previousScroll;
            focusTarget?.focus({ preventScroll: true });
            const activeTbl = p1_activeTableId ? tables.find(x => x.id === p1_activeTableId) : null;
            document.getElementById('p1_mobileClearTableBtn')?.classList.toggle('hidden', !activeTbl?.order?.items?.length);

            const indicator = document.getElementById('p1_activeTableIndicator');
            if (indicator) {
                if (p1_activeTableId === null) {
                    indicator.textContent = '';
                    indicator.className = 'hidden';
                } else {
                    indicator.textContent = activeTbl ? `نشط: ${activeTbl.name}` : 'طاولة';
                    indicator.className = 'text-sm bg-amber-100 text-amber-950 border border-amber-300 px-3 py-1.5 rounded-xl font-extrabold text-center block';
                }
            }

            const directBtn = document.getElementById('p1_btnDirectSale');
            directBtn?.setAttribute('aria-pressed', String(p1_activeTableId === null));
        }

        async function p1_openTableModal(mode, tableId = '') {
            const modal = document.getElementById('p1_tableModal');
            const title = document.getElementById('p1_tableModalTitle');
            const modeInp = document.getElementById('p1_tableModalMode');
            const idInp = document.getElementById('p1_tableTargetId');
            const nameInp = document.getElementById('p1_tableNameInput');
            if (!modal || !nameInp) return;

            modeInp.value = mode;
            idInp.value = tableId || '';

            if (mode === 'rename' && tableId) {
                if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return;
                const tbl = (p1_appData.p1_tables || []).find(t => t.id === tableId);
                if (!tbl) return;
                title.innerHTML = `${p1_svgIcon('edit', 'text-[#0284C7]')}<span>إعادة تسمية الطاولة</span>`;
                nameInp.value = tbl.name;
            } else {
                title.innerHTML = `${p1_svgIcon('table', 'text-[#0284C7]')}<span>إضافة طاولة جديدة</span>`;
                nameInp.value = '';
            }

            modal.classList.remove('hidden');
            setTimeout(() => nameInp.focus(), 100);
        }

        function p1_closeTableModal() {
            document.getElementById('p1_tableModal')?.classList.add('hidden');
        }

        async function p1_saveTableModal() {
            const mode = document.getElementById('p1_tableModalMode')?.value || 'add';
            const tableId = document.getElementById('p1_tableTargetId')?.value || '';
            const nameInp = document.getElementById('p1_tableNameInput');
            const name = p1_toWesternDigits((nameInp?.value || '').trim());

            if (!name) {
                p1_showToast('يرجى إدخال اسم الطاولة أو الجلسة أو العميل', 'error');
                return;
            }

            if (!Array.isArray(p1_appData.p1_tables)) p1_appData.p1_tables = [];

            if (mode === 'rename' && tableId) {
                if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على هذا السجل؟'))) return;
                const tbl = p1_appData.p1_tables.find(t => t.id === tableId);
                if (tbl) {
                    tbl.name = name;
                    p1_appData.hasUnsavedChanges = true;
                    p1_saveData();
                    p1_renderTablesBar();
                    p1_closeTableModal();
                    p1_showToast(`تمت إعادة تسمية الطاولة إلى (${name})`);
                }
                return;
            }

            const newTbl = {
                id: 'p1_tbl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                name,
                order: null
            };
            p1_appData.p1_tables.push(newTbl);
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_selectTable(newTbl.id);
            p1_closeTableModal();
            p1_showToast(`تمت إضافة (${name}) بنجاح`);
        }

        function p1_promptDeleteTable(tableId) {
            const tbl = (p1_appData.p1_tables || []).find(t => t.id === tableId);
            if (!tbl) return;
            if (tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0) {
                p1_showToast('لا يمكن حذف طاولة تحتوي على طلب معلق', 'error');
                return;
            }
            p1_pendingDeleteTableId = tableId;
            const det = document.getElementById('p1_deleteTableDetails');
            if (det) det.textContent = `هل أنت متأكد من حذف (${tbl.name})؟`;
            document.getElementById('p1_deleteTableConfirmModal')?.classList.remove('hidden');
        }

        function p1_closeDeleteTableConfirmModal() {
            p1_pendingDeleteTableId = null;
            document.getElementById('p1_deleteTableConfirmModal')?.classList.add('hidden');
        }

        async function p1_executeDeleteTable() {
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
            if (!p1_pendingDeleteTableId) return;
            const idx = (p1_appData.p1_tables || []).findIndex(t => t.id === p1_pendingDeleteTableId);
            if (idx !== -1) {
                const removedName = p1_appData.p1_tables[idx].name;
                p1_appData.p1_tables.splice(idx, 1);
                if (p1_activeTableId === p1_pendingDeleteTableId) {
                    p1_activeTableId = null;
                }
                p1_appData.hasUnsavedChanges = true;
                p1_saveData();
                p1_renderTablesBar();
                p1_showToast(`تم حذف (${removedName})`);
            }
            p1_closeDeleteTableConfirmModal();
        }

        function p1_selectTable(tableId) {
            const tbl = (p1_appData.p1_tables || []).find(t => t.id === tableId);
            if (!tbl) return;

            p1_activeTableId = tableId;
            document.getElementById('p1_invoicePaidAmount').value = '';
            if (tbl.order && Array.isArray(tbl.order.items) && tbl.order.items.length > 0) {
                p1_currentInvoiceState.items = JSON.parse(JSON.stringify(tbl.order.items));
                p1_currentInvoiceState.discount = p1_parseFloat(tbl.order.discount, 0);
                p1_currentInvoiceState.paymentMethod = tbl.order.paymentMethod || 'cash';
                const partyFound = tbl.order.partyId
                    ? (p1_appData.parties || []).find(p => p.id === tbl.order.partyId)
                    : null;
                p1_currentInvoiceState.selectedParty = partyFound || (p1_appData.parties || []).find(p => p.id === 'cust_walkin');
                document.getElementById('p1_partySearchInput').value = p1_currentInvoiceState.selectedParty?.name || 'زبون عابر';
                const pInpEl = document.getElementById('p1_partyPhoneInput');
                if (pInpEl) pInpEl.value = p1_currentInvoiceState.selectedParty?.phone || '';
                document.getElementById('p1_invoiceDiscountInput').value = p1_currentInvoiceState.discount > 0 ? p1_currentInvoiceState.discount : '';
                document.getElementById('p1_invoiceNotes').value = tbl.order.notes || '';
                p1_updatePartyBadge();
                p1_renderPaymentMethodsDropdown();
                p1_renderInvoiceItemsList();
                p1_updateCalculation();
                p1_warnIfOutOfStock();
            } else {
                p1_currentInvoiceState.items = [];
                p1_currentInvoiceState.discount = 0;
                document.getElementById('p1_invoiceDiscountInput').value = '';
                document.getElementById('p1_invoiceNotes').value = '';
                p1_selectWalkInParty();
                p1_renderInvoiceItemsList();
                p1_updateCalculation();
            }
            p1_renderTablesBar();
        }

        function p1_switchToDirectSale() {
            p1_activeTableId = null;
            p1_resetInvoiceForm();
            p1_renderTablesBar();
        }

        async function p1_clearActiveTableOrder() {
            if (p1_activeTableId === null) return;
            const tbl = (p1_appData.p1_tables || []).find(t => t.id === p1_activeTableId);
            if (!tbl) return;
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
            tbl.order = null;
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_resetInvoiceForm();
            p1_renderTablesBar();
            p1_showToast(`تم تفريغ طلب (${tbl.name}) بنجاح`);
        }

        function p1_syncActiveTableAutoSave() {
            if (p1_activeTableId === null) return;
            const tbl = (p1_appData.p1_tables || []).find(t => t.id === p1_activeTableId);
            if (!tbl) return;
            if (!p1_currentInvoiceState.items || p1_currentInvoiceState.items.length === 0) {
                tbl.order = null;
            } else {
                tbl.order = {
                    items: JSON.parse(JSON.stringify(p1_currentInvoiceState.items)),
                    discount: p1_currentInvoiceState.discount,
                    paymentMethod: p1_currentInvoiceState.paymentMethod,
                    partyId: p1_currentInvoiceState.selectedParty?.id || 'cust_walkin',
                    notes: document.getElementById('p1_invoiceNotes')?.value.trim() || '',
                    savedAt: Date.now()
                };
            }
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_renderTablesBar();
        }

        window.p1_switchToDirectSale = p1_switchToDirectSale;
        window.p1_clearActiveTableOrder = p1_clearActiveTableOrder;
        window.p1_syncActiveTableAutoSave = p1_syncActiveTableAutoSave;

        function p1_holdCurrentOrderToTable() {
            if (!p1_currentInvoiceState.items || p1_currentInvoiceState.items.length === 0) {
                p1_showToast('الفاتورة فارغة، لا يوجد طلب لتعليقه', 'error');
                return;
            }

            if (!Array.isArray(p1_appData.p1_tables)) p1_appData.p1_tables = [];
            let targetTable = p1_activeTableId ? p1_appData.p1_tables.find(t => t.id === p1_activeTableId) : null;
            if (!targetTable) {
                const partyName = p1_currentInvoiceState.selectedParty?.name;
                const label = (partyName && partyName !== 'زبون عابر') ? partyName : `#${p1_appData.p1_tables.length + 1}`;
                targetTable = {
                    id: 'p1_tbl_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                    name: `طلب معلق - ${label}`,
                    order: null
                };
                p1_appData.p1_tables.push(targetTable);
            }

            targetTable.order = {
                items: JSON.parse(JSON.stringify(p1_currentInvoiceState.items)),
                discount: p1_currentInvoiceState.discount,
                paymentMethod: p1_currentInvoiceState.paymentMethod,
                partyId: p1_currentInvoiceState.selectedParty?.id || 'cust_walkin',
                notes: document.getElementById('p1_invoiceNotes')?.value.trim() || '',
                savedAt: Date.now()
            };

            p1_activeTableId = null;
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_renderTablesBar();
            p1_resetInvoiceForm();
            p1_showToast(`تم تعليق الطلب على (${targetTable.name})`);
        }

        /* الأصناف السريعة والباركود */
        function p1_openQuickSampleItemModal(prefillName = '') {
            document.getElementById('p1_quickProdName').value = p1_toWesternDigits(String(prefillName || '').trim());
            document.getElementById('p1_quickProdPrice').value = '';
            document.getElementById('p1_quickProdStock').value = '50';
            document.getElementById('p1_quickProdStockPerUnit').value = '1';
            document.getElementById('p1_quickSampleModal')?.classList.remove('hidden');
            setTimeout(() => document.getElementById(prefillName ? 'p1_quickProdPrice' : 'p1_quickProdName')?.focus(), 100);
        }

        function p1_closeQuickSampleItemModal() {
            document.getElementById('p1_quickSampleModal')?.classList.add('hidden');
        }

        function p1_saveQuickSampleItem() {
            const name = p1_toWesternDigits((document.getElementById('p1_quickProdName')?.value || '').trim());
            const price = p1_parseFloat(document.getElementById('p1_quickProdPrice')?.value, NaN);
            const stock = p1_parseFloat(document.getElementById('p1_quickProdStock')?.value, 50);
            const stockPerUnit = p1_parseDecimalInput(document.getElementById('p1_quickProdStockPerUnit')?.value, 1);

            if (!name) {
                p1_showToast('يرجى كتابة اسم الصنف', 'error');
                return;
            }
            if (window.isDuplicateName && window.isDuplicateName(p1_appData.products || [], name)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            if (!Number.isFinite(price) || price < 0) {
                p1_showToast('يرجى إدخال سعر بيع صحيح', 'error');
                return;
            }
            if (!Number.isFinite(stockPerUnit) || stockPerUnit <= 0) {
                p1_showToast('يرجى إدخال عدد وحدات أكبر من صفر للعبوة', 'error');
                return;
            }

            const prod = {
                id: 'prod_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                code: 'POS-' + p1_toWesternDigits(String(Math.floor(100 + Math.random() * 900))),
                name,
                unit: 'قطعة',
                costPrice: Math.round(price * 0.7 * 100) / 100,
                salePrice: price,
                sellable: true,
                stockQuantity: Number.isFinite(stock) && stock >= 0 ? stock : 50,
                stockPerUnit,
                minAlertQty: 5,
                isComposite: false,
                components: []
            };
            p1_appData.products.push(prod);
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_renderQuickItemsGrid();
            const purSec = document.getElementById('purchase_section');
            if (purSec && !purSec.classList.contains('hidden')) {
                pur_selectProduct(prod);
            }
            p1_closeQuickSampleItemModal();
            p1_showToast(`تمت إضافة (${name}) للأصناف السريعة`);
        }

        function p1_isSellableProduct(product) {
            return !!product && product.sellable !== false && product.archived !== true;
        }

        function p1_renderQuickItemsGrid() {
            const grid = document.getElementById('p1_quickItemsGrid');
            if (!grid) return;
            const prods = (p1_appData.products || []).filter(p1_isSellableProduct);
            grid.innerHTML = '';

            if (prods.length === 0) {
                grid.innerHTML = `
                    <div class="col-span-full text-center py-4 text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 font-bold">
                        لا توجد أصناف سريعة بعد — اضغط (+ صنف) لإضافة صنف للتجربة
                    </div>
                `;
                return;
            }

            prods.forEach(p => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'p1_quick_item_card rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-[#0284C7] text-right flex flex-col justify-between gap-1 transition-all';
                btn.onclick = () => p1_quickAddProduct(p.id);
                const optsCount = Array.isArray(p.options) ? p.options.length : 0;
                btn.innerHTML = `
                    <div class="flex items-center justify-between gap-1 w-full">
                        <span class="font-extrabold text-[#0F172A] text-sm leading-snug">${window.escapeHtml(p.name)}</span>
                        ${optsCount > 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md bg-sky-100 text-[#0284C7] font-bold shrink-0">${optsCount} خيارات</span>` : ''}
                    </div>
                    <div class="flex items-center justify-between w-full text-xs pt-1 border-t border-slate-200/70">
                        <span class="p1_quick_item_price font-extrabold text-[#0284C7] font-mono">${p1_formatMoney(p.salePrice)} ₪</span>
                        <span class="text-slate-500 font-bold font-mono">${p1_renderStockQuantity(p)} ${window.escapeHtml(p.unit || '')}</span>
                    </div>
                `;
                grid.appendChild(btn);
            });
        }

        function p1_quickAddProduct(prodId) {
            const prod = (p1_appData.products || []).find(p => p?.id === prodId);
            if (!p1_isSellableProduct(prod)) return;
            if (Array.isArray(prod.options) && prod.options.length > 0) {
                p1_openProductOptionsModal(prod);
                return;
            }
            p1_selectProductFromSearch(prod);
            const qtyEl = document.getElementById('p1_itemQtyInput');
            if (qtyEl) qtyEl.value = 1;
            p1_updateLineItemSubtotal();
            p1_addItemToCurrentInvoice();
        }

        function p1_refreshProductAvailability() {
            p1_renderQuickItemsGrid();
            const suggestions = document.getElementById('p1_productSuggestions');
            if (suggestions && !suggestions.classList.contains('hidden')) {
                p1_handleProductSearch(document.getElementById('p1_invoiceProductSearchInput')?.value || '');
            }
        }

        function p1_openProductOptionsModal(prod) {
            const modal = document.getElementById('p1_productOptionsModal');
            const title = document.getElementById('p1_productOptionsTitle');
            const cont = document.getElementById('p1_productOptionsButtonsContainer');
            if (!modal || !cont) return;
            if (title) title.textContent = prod.name;
            cont.innerHTML = '';

            const addChoiceBtn = (labelText, priceVal, fullCartName) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'p-3 rounded-xl border border-slate-200 bg-white hover:bg-sky-50 hover:border-[#0284C7] flex items-center justify-between gap-2 text-right shadow-xs transition-all';
                b.innerHTML = `
                    <span class="font-extrabold text-[#0F172A] text-sm">${window.escapeHtml(labelText)}</span>
                    <span class="font-mono font-extrabold text-[#0284C7] text-sm shrink-0">${p1_formatMoney(priceVal)}</span>
                `;
                b.onclick = () => {
                    p1_closeProductOptionsModal();
                    p1_pushOrMergeCartItem(prod, fullCartName, p1_parseFloat(priceVal, 0), 1);
                };
                cont.appendChild(b);
            };

            addChoiceBtn(`${prod.name} (أساسي)`, p1_parseFloat(prod.salePrice, 0), prod.name);
            (prod.options || []).forEach(opt => {
                addChoiceBtn(opt.label, p1_parseFloat(opt.price, 0), `${prod.name} - ${opt.label}`);
            });

            modal.classList.remove('hidden');
        }

        function p1_closeProductOptionsModal() {
            document.getElementById('p1_productOptionsModal')?.classList.add('hidden');
        }

        function p1_addCartLine(linkedProd, displayName, price, qty) {
            const productId = linkedProd?.id ?? null;
            const nameKey = displayName.toLowerCase();
            const existing = p1_currentInvoiceState.items.find(it =>
                (it.productId || null) === productId &&
                it.name.toLowerCase() === nameKey &&
                p1_parseFloat(it.unitPrice ?? it.price, NaN) === price
            );
            if (existing) {
                const quantity = p1_parseFloat(existing.quantity ?? existing.qty, 0) + qty;
                existing.quantity = Math.round(quantity * 100) / 100;
                existing.total = Math.round(existing.quantity * price * 100) / 100;
            } else {
                p1_currentInvoiceState.items.push({
                    id: 'line_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    productId,
                    name: displayName,
                    code: linkedProd ? (linkedProd.code || '') : 'FREE',
                    unit: linkedProd?.unit || 'قطعة',
                    quantity: qty,
                    unitPrice: price,
                    costPrice: p1_parseFloat(linkedProd?.costPrice, 0),
                    total: Math.round(qty * price * 100) / 100
                });
            }
        }

        function p1_pushOrMergeCartItem(linkedProd, displayName, price, qty = 1) {
            const prod = (p1_appData.products || []).find(p => p?.id === linkedProd.id);
            if (!p1_isSellableProduct(prod)) return;
            p1_addCartLine(prod, displayName, price, qty);
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
            p1_syncActiveTableAutoSave();
            p1_warnIfOutOfStock();
        }

        /* اختيار العميل */
        const p1_partySuggestionBatchSize = 20;
        const p1_customerNameCollator = new Intl.Collator('ar');
        let p1_partySuggestionState;

        function p1_getRecentCustomers() {
            const latestById = new Map();
            const latestByName = new Map();
            const interactionTime = record => {
                const timestamp = p2_getActivityTimestamp(record.timestamp);
                const date = p1_formatDisplayDate(record.date);
                return timestamp && (date === '--' || date === p1_getWesternDateString(timestamp))
                    ? timestamp : p2_getPostedTime(record, timestamp);
            };

            for (const invoice of p1_appData.invoices || []) {
                if (invoice.type && !['sale', 'بيع'].includes(invoice.type)) continue;
                const id = p2_getInvoiceCustomerId(invoice);
                const index = id ? latestById : latestByName;
                const key = id ? String(id) : (invoice.partyName || invoice.customerName || '').trim();
                if (key) index.set(key, Math.max(index.get(key) || 0, interactionTime(invoice)));
            }

            return (p1_appData.parties || [])
                .filter(customer => customer.type === 'customer' && !['cust_walkin', 'supp_walkin'].includes(customer.id))
                .map(customer => {
                    let lastInteractionAt = Math.max(
                        latestById.get(String(customer.id)) || 0,
                        latestByName.get((customer.name || '').trim()) || 0
                    );
                    for (const payment of customer.payments || []) {
                        if (window.getPartyPaymentDirection(customer, payment) > 0) {
                            lastInteractionAt = Math.max(lastInteractionAt, interactionTime(payment));
                        }
                    }
                    lastInteractionAt ||= p2_getActivityTimestamp(customer.createdAt)
                        || p2_getPostedTime({ date: customer.createdDate });
                    return { customer, lastInteractionAt };
                }).sort((a, b) => b.lastInteractionAt - a.lastInteractionAt
                    || p1_customerNameCollator.compare(a.customer.name, b.customer.name));
        }

        function p1_selectWalkInParty() {
            const walkIn = (p1_appData.parties || []).find(p => p.id === 'cust_walkin') || p1_defaultData.parties[0];
            p1_currentInvoiceState.selectedParty = walkIn;
            const infoBtn = document.getElementById('p1_btnCustomerInfo');
            if (infoBtn) infoBtn.classList.add('hidden');
            const sInp = document.getElementById('p1_partySearchInput');
            const pInp = document.getElementById('p1_partyPhoneInput');
            if (sInp) sInp.value = walkIn.name;
            if (pInp) pInp.value = walkIn.phone || '';
            p1_closePartySuggestions();
            p1_updatePartyBadge();
        }

        function p1_handlePartyInputFocus() {
            const inp = document.getElementById('p1_partySearchInput');
            const box = document.getElementById('p1_partySuggestions');
            if (!inp || !box?.classList.contains('hidden')) return;
            if (inp.value.trim() === 'زبون عابر') inp.value = '';
            p1_renderPartySuggestions(p1_getRegisteredCheckoutCustomer() ? '' : inp.value);
        }

        function p1_handlePartyInputBlur() {
            setTimeout(() => {
                const inp = document.getElementById('p1_partySearchInput');
                if (document.activeElement === inp) return;
                p1_closePartySuggestions();
                if (inp && inp.value.trim() === '') p1_selectWalkInParty();
            }, 150);
        }

        function p1_handlePartySearch(val) {
            const customers = p1_partySuggestionState?.customers || p1_getRecentCustomers();
            const query = window.normalizeArabicName(val);
            const exact = customers.filter(({ customer }) => query && window.normalizeArabicName(customer.name) === query);
            const exactMatch = exact.find(({ customer }) => customer.id === p1_currentInvoiceState.selectedParty?.id)?.customer
                || (exact.length === 1 ? exact[0].customer : null);

            const infoBtn = document.getElementById('p1_btnCustomerInfo');
            if (exactMatch) {
                p1_currentInvoiceState.selectedParty = exactMatch;
                p1_currentInvoiceState.partyId = exactMatch.id;
                if (infoBtn) infoBtn.classList.remove('hidden');
            } else {
                p1_currentInvoiceState.selectedParty = (p1_appData.parties || []).find(p => p.id === 'cust_walkin') || { id: 'cust_walkin', name: 'زبون عابر', type: 'customer', balance: 0 };
                p1_currentInvoiceState.partyId = null;
                if (infoBtn) infoBtn.classList.add('hidden');
            }
            p1_updatePartyBadge();
            p1_renderPartySuggestions(val, customers);
        }

        function p1_closePartySuggestions() {
            document.getElementById('p1_partySuggestions')?.classList.add('hidden');
            const input = document.getElementById('p1_partySearchInput');
            input?.setAttribute('aria-expanded', 'false');
            input?.removeAttribute('aria-activedescendant');
            p1_partySuggestionState = undefined;
        }

        function p1_renderPartySuggestions(val, customers = p1_getRecentCustomers()) {
            const box = document.getElementById('p1_partySuggestions');
            const input = document.getElementById('p1_partySearchInput');
            if (!box || !input) return;
            const rawVal = (val || '').trim();
            const query = window.normalizeArabicName(rawVal);
            const phoneQuery = p1_toWesternDigits(rawVal).replace(/\s/g, '');
            const matches = customers.filter(({ customer }) => !query
                || window.normalizeArabicName(customer.name).includes(query)
                || p1_toWesternDigits(customer.phone).replace(/\s/g, '').includes(phoneQuery));
            const isExactExisting = query === window.normalizeArabicName('زبون عابر')
                || matches.some(({ customer }) => window.normalizeArabicName(customer.name) === query);

            box.replaceChildren();
            input.removeAttribute('aria-activedescendant');
            p1_partySuggestionState = { rawVal, customers, matches, rendered: 0, addRow: null };
            if (query && !isExactExisting) {
                const row = document.createElement('div');
                row.id = 'p1_addPartySuggestion';
                row.className = 'p1_party_sugg px-3.5 py-2.5 hover:bg-sky-50 text-[#0284C7] cursor-pointer text-xs font-bold';
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');
                row.textContent = `+ إضافة زبون: "${rawVal}"`;
                row.onmousedown = event => event.preventDefault();
                row.onclick = () => {
                    p1_closePartySuggestions();
                    p1_openNewPartyModalFromInvoice(rawVal);
                };
                p1_partySuggestionState.addRow = row;
                box.appendChild(row);
            }
            if (!matches.length && !box.childElementCount) {
                const message = document.createElement('div');
                message.className = 'px-3.5 py-2.5 text-xs text-slate-600';
                message.textContent = query ? 'لا توجد نتائج مطابقة' : 'لا يوجد زبائن مسجّلون';
                box.appendChild(message);
            }

            p1_appendPartySuggestions();
            box.scrollTop = 0;
            box.classList.remove('hidden');
            input.setAttribute('aria-expanded', 'true');
        }

        function p1_appendPartySuggestions() {
            const box = document.getElementById('p1_partySuggestions');
            const state = p1_partySuggestionState;
            if (!box || !state || state.rendered >= state.matches.length) return;
            const end = Math.min(state.rendered + p1_partySuggestionBatchSize, state.matches.length);
            const today = p1_getWesternDateString();
            const rows = document.createDocumentFragment();
            for (let index = state.rendered; index < end; index++) {
                const { customer, lastInteractionAt } = state.matches[index];
                const date = lastInteractionAt ? p1_getWesternDateString(lastInteractionAt) : '';
                const balance = p1_parseFloat(customer.balance);
                const row = document.createElement('div');
                row.id = `p1_partySuggestion_${index}`;
                row.className = 'p1_party_sugg px-3.5 py-2.5 border-b border-slate-100 hover:bg-sky-50 cursor-pointer flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs';
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');
                const name = document.createElement('span');
                name.className = 'font-extrabold text-[#0284C7] min-w-0 break-words';
                name.textContent = customer.name;
                row.appendChild(name);
                if (date || balance) {
                    const detail = document.createElement('span');
                    detail.className = 'p1_party_suggestion_detail flex flex-wrap items-center gap-x-1 text-slate-600';
                    if (date) {
                        const dateLabel = document.createElement('bdi');
                        dateLabel.textContent = date === today ? 'اليوم' : date;
                        detail.appendChild(dateLabel);
                    }
                    if (balance) {
                        const balanceLabel = document.createElement('span');
                        balanceLabel.textContent = `${date ? '· ' : ''}${balance > 0 ? 'عليه' : 'له'} ${p1_formatMoney(Math.abs(balance))} ₪`;
                        detail.appendChild(balanceLabel);
                    }
                    row.appendChild(detail);
                }
                row.onmousedown = event => event.preventDefault();
                row.onclick = () => p1_selectRegisteredParty(customer);
                rows.appendChild(row);
            }
            state.rendered = end;
            box.insertBefore(rows, state.addRow);
        }

        function p1_refreshPartySuggestions() {
            if (p1_partySuggestionState) p1_renderPartySuggestions(p1_partySuggestionState.rawVal);
        }

        function p1_handlePartySearchKeyDown(e) {
            const box = document.getElementById('p1_partySuggestions');
            if (!box) return;
            if (box.classList.contains('hidden')) {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                p1_handlePartyInputFocus();
            }
            const input = e.currentTarget;
            const active = document.getElementById(input.getAttribute('aria-activedescendant'));
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                p1_closePartySuggestions();
                return;
            }
            if (e.key === 'Enter') {
                const exact = !active && p1_getRegisteredCheckoutCustomer();
                if (exact) {
                    e.preventDefault();
                    p1_selectRegisteredParty(exact);
                    return;
                }
                const first = active || box.querySelector('.p1_party_sugg:not(#p1_addPartySuggestion)');
                if (first) {
                    e.preventDefault();
                    first.click();
                }
                return;
            }
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            if (active && e.key === 'ArrowDown' && (!active.nextElementSibling
                || active.nextElementSibling === p1_partySuggestionState?.addRow)) p1_appendPartySuggestions();
            const options = [...box.querySelectorAll('.p1_party_sugg')];
            if (!options.length) return;
            const index = active ? options.indexOf(active) + (e.key === 'ArrowDown' ? 1 : -1)
                : e.key === 'ArrowDown' ? 0 : options.length - 1;
            const next = options[Math.max(0, Math.min(index, options.length - 1))];
            active?.setAttribute('aria-selected', 'false');
            next.setAttribute('aria-selected', 'true');
            input.setAttribute('aria-activedescendant', next.id);
            next.scrollIntoView({ block: 'nearest' });
        }

        function p1_selectRegisteredParty(p) {
            p1_currentInvoiceState.selectedParty = p;
            document.getElementById('p1_partySearchInput').value = p.name;
            const pInpEl = document.getElementById('p1_partyPhoneInput');
            if (pInpEl) pInpEl.value = p.phone || '';
            const infoBtn = document.getElementById('p1_btnCustomerInfo');
            if (infoBtn) infoBtn.classList.toggle('hidden', !p || p.id === 'cust_walkin');
            p1_closePartySuggestions();
            p1_updatePartyBadge();
        }

        function p1_openNewPartyModalFromInvoice(prefillName = '') {
            const raw = prefillName || document.getElementById('p1_partySearchInput')?.value.trim() || '';
            const cleanName = raw === 'زبون عابر' ? '' : raw;
            document.getElementById('p1_newPartyModalName').value = cleanName;
            document.getElementById('p1_newPartyModalPhone').value = document.getElementById('p1_partyPhoneInput')?.value.trim() || '';
            document.getElementById('p1_newPartyModalNotes').value = '';
            document.getElementById('p1_newPartyModal')?.classList.remove('hidden');
            setTimeout(() => document.getElementById('p1_newPartyModalName')?.focus(), 100);
        }

        function p1_closeNewPartyModal() {
            document.getElementById('p1_newPartyModal')?.classList.add('hidden');
            const typed = (document.getElementById('p1_partySearchInput')?.value || '').trim();
            const customers = (p1_appData.parties || []).filter(p => p.type === 'customer' && p.id !== 'cust_walkin');
            const exact = typed ? customers.find(p => window.normalizeArabicName ? window.normalizeArabicName(p.name) === window.normalizeArabicName(typed) : p.name.trim().toLowerCase() === typed.toLowerCase()) : null;
            if (!exact) {
                p1_currentInvoiceState.selectedParty = (p1_appData.parties || []).find(p => p.id === 'cust_walkin') || { id: 'cust_walkin', name: 'زبون عابر', type: 'customer', balance: 0 };
                p1_currentInvoiceState.partyId = null;
                document.getElementById('p1_btnCustomerInfo')?.classList.add('hidden');
                p1_updatePartyBadge();
            }
        }

        function p1_saveNewPartyFromModal() {
            const name = p1_toWesternDigits((document.getElementById('p1_newPartyModalName')?.value || '').trim());
            const phone = p1_toWesternDigits((document.getElementById('p1_newPartyModalPhone')?.value || '').trim());
            const notes = (document.getElementById('p1_newPartyModalNotes')?.value || '').trim();
            if (!name) {
                p1_showToast('يرجى إدخال اسم الزبون', 'error');
                return;
            }
            if (window.isDuplicateName && window.isDuplicateName((p1_appData.parties || []).filter(p => p.type === 'customer'), name)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            const now = new Date();
            const newParty = {
                id: 'party_' + Date.now(),
                name,
                type: 'customer',
                phone,
                notes,
                balance: 0,
                payments: [],
                createdAt: now.getTime(),
                createdDate: p1_getWesternDateString(now)
            };
            p1_appData.parties.push(newParty);
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_closeNewPartyModal();
            p1_selectRegisteredParty(newParty);
            p1_showToast(`تمت إضافة الزبون (${name})`);
        }

        function p1_updatePartyBadge() {
            p1_renderCheckoutBalances();
            const badge = document.getElementById('p1_partyBalanceBadge');
            const text = document.getElementById('p1_partyBalanceText');
            const noteBadge = document.getElementById('p1_partyInvoiceNoteBadge');
            const noteText = document.getElementById('p1_partyInvoiceNoteText');
            const p = p1_getRegisteredCheckoutCustomer();

            if (noteBadge && noteText) {
                if (p && p.notes && p.id !== 'cust_walkin') {
                    noteText.textContent = p.notes.trim();
                    noteBadge.classList.remove('hidden');
                } else {
                    noteBadge.classList.add('hidden');
                }
            }

            if (!badge || !text) return;
            if (!p || p.id === 'cust_walkin' || !p.balance) {
                badge.classList.add('hidden');
                return;
            }

            badge.classList.remove('hidden');
            if (p.balance > 0) {
                badge.className = 'flex-1 px-3 py-1.5 rounded-xl border flex items-center justify-between bg-rose-50 text-rose-700 border-rose-200 font-extrabold';
                text.textContent = `دين قائم: +${p1_formatMoney(p.balance)}`;
            } else {
                badge.className = 'flex-1 px-3 py-1.5 rounded-xl border flex items-center justify-between bg-emerald-50 text-emerald-800 border-emerald-200 font-extrabold';
                text.textContent = `له رصيد: ${p1_formatMoney(Math.abs(p.balance))}`;
            }
        }

        /* البحث وإضافة الأصناف للفاتورة */
        function p1_handleProductInputFocus() {
            const inp = document.getElementById('p1_invoiceProductSearchInput');
            p1_handleProductSearch(inp ? inp.value : '');
        }

        function p1_handleProductInputBlur() {
            setTimeout(() => {
                document.getElementById('p1_productSuggestions')?.classList.add('hidden');
            }, 220);
        }

        function p1_getProductSearchKey(value) {
            return p1_toWesternDigits(value).trim().toLowerCase();
        }

        function p1_findExactProductSearchMatch(query) {
            if (!query) return null;
            let hiddenProduct = null;
            for (const product of p1_appData.products || []) {
                if (!product) continue;
                const matchesBarcode = p1_getProductSearchKey(product.code) === query;
                if (matchesBarcode && p1_isSellableProduct(product)) return product;
                if (!p1_isSellableProduct(product) && (matchesBarcode || p1_getProductSearchKey(product.name) === query)) {
                    hiddenProduct = product;
                }
            }
            return hiddenProduct;
        }

        function p1_handleProductSearch(val) {
            const query = p1_getProductSearchKey(val);
            const box = document.getElementById('p1_productSuggestions');
            if (!box) return;

            const products = p1_appData.products || [];
            const exactMatch = p1_findExactProductSearchMatch(query);
            const isHiddenProduct = exactMatch && !p1_isSellableProduct(exactMatch);
            const selectedId = document.getElementById('p1_selectedInvoiceProductId');
            if (selectedId?.value) {
                const selected = products.find(product => product?.id === selectedId.value);
                if (isHiddenProduct || !p1_isSellableProduct(selected) || p1_getProductSearchKey(selected.name) !== query) {
                    selectedId.value = '';
                }
            }
            box.innerHTML = '';
            if (isHiddenProduct) {
                box.classList.add('hidden');
                return;
            }

            const matches = products.filter(product =>
                p1_isSellableProduct(product) &&
                (!query || p1_getProductSearchKey(product.name).includes(query) || p1_getProductSearchKey(product.code).includes(query))
            );
            matches.forEach(p => {
                const row = document.createElement('div');
                row.className = 'p1_prod_sugg px-3.5 py-2.5 border-b border-slate-100 hover:bg-sky-50 cursor-pointer flex items-center justify-between text-xs';
                row.innerHTML = `
                    <div>
                        <span class="font-extrabold text-[#0F172A] block">${p1_highlightSearchText(p.name, query)}</span>
                        <span class="text-slate-500 font-mono">${window.escapeHtml(p.code || '')} • متوفر: ${p1_renderStockQuantity(p)} ${window.escapeHtml(p.unit || '')}</span>
                    </div>
                    <span class="font-extrabold text-[#0284C7] font-mono">${p1_formatMoney(p.salePrice)}</span>
                `;
                row.onclick = () => p1_selectProductFromSearch(p);
                box.appendChild(row);
            });

            if (query.length > 0 && matches.length === 0) {
                const addProdRow = document.createElement('div');
                addProdRow.className = 'px-3.5 py-2.5 hover:bg-sky-50 text-[#0284C7] cursor-pointer text-xs font-extrabold border-b border-slate-100';
                addProdRow.textContent = `+ إضافة منتج: "${val.trim()}"`;
                addProdRow.onmousedown = (e) => e.preventDefault();
                addProdRow.onclick = () => {
                    box.classList.add('hidden');
                    p1_openQuickSampleItemModal(val.trim());
                };
                box.appendChild(addProdRow);
            }

            if (query.length > 0) {
                const freeRow = document.createElement('div');
                freeRow.className = 'px-3.5 py-2.5 hover:bg-slate-50 text-slate-600 cursor-pointer text-xs font-bold';
                freeRow.textContent = `إضافة صنف حر: "${val.trim()}"`;
                freeRow.onmousedown = (e) => e.preventDefault();
                freeRow.onclick = () => {
                    document.getElementById('p1_selectedInvoiceProductId').value = '';
                    document.getElementById('p1_itemStockAlertText').textContent = 'صنف حر غير مقيد بالمخزن';
                    box.classList.add('hidden');
                    p1_updateLineItemSubtotal();
                };
                box.appendChild(freeRow);
            }

            box.classList.remove('hidden');
        }

        function p1_handleProductSearchKeyDown(e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const query = p1_getProductSearchKey(document.getElementById('p1_invoiceProductSearchInput')?.value);
            const exactMatch = p1_findExactProductSearchMatch(query);
            if (exactMatch) {
                if (p1_isSellableProduct(exactMatch)) p1_selectProductFromSearch(exactMatch);
                else p1_showToast(p1_notSellableMessage, 'error');
                return;
            }
            const first = document.querySelector('#p1_productSuggestions .p1_prod_sugg');
            if (first) first.click();
            else p1_addItemToCurrentInvoice();
        }

        function p1_selectProductFromSearch(product) {
            const prod = (p1_appData.products || []).find(p => p?.id === product?.id);
            if (!p1_isSellableProduct(prod)) return;
            if (Array.isArray(prod.options) && prod.options.length > 0) {
                document.getElementById('p1_productSuggestions')?.classList.add('hidden');
                p1_openProductOptionsModal(prod);
                return;
            }
            document.getElementById('p1_invoiceProductSearchInput').value = prod.name;
            document.getElementById('p1_selectedInvoiceProductId').value = prod.id;
            document.getElementById('p1_itemPriceInput').value = p1_parseFloat(prod.salePrice, 0);
            const qtyEl = document.getElementById('p1_itemQtyInput');
            if (qtyEl) qtyEl.value = 1;
            document.getElementById('p1_itemStockAlertText').textContent = `المتوفر بالمخزن: ${p1_formatMoney(prod.stockQuantity)} ${prod.unit || ''}`;
            document.getElementById('p1_productSuggestions')?.classList.add('hidden');
            p1_updateLineItemSubtotal();
        }

        function p1_adjustItemQtyInput(delta) {
            const inp = document.getElementById('p1_itemQtyInput');
            if (!inp) return;
            const next = Math.round((p1_parseFloat(inp.value, 1) + delta) * 100) / 100;
            inp.value = next > 0 ? next : 1;
            p1_updateLineItemSubtotal();
        }

        function p1_updateLineItemSubtotal() {
            const qtyEl = document.getElementById('p1_itemQtyInput');
            const qty = qtyEl ? p1_parseFloat(qtyEl.value, 1) : 1;
            const price = p1_parseFloat(document.getElementById('p1_itemPriceInput')?.value, 0);
            const sub = Math.round(qty * price * 100) / 100;
            const prev = document.getElementById('p1_lineSubtotalPreview');
            if (prev) prev.textContent = `${p1_formatMoney(sub)}`;
        }

        function p1_addItemToCurrentInvoice() {
            const nameInp = document.getElementById('p1_invoiceProductSearchInput');
            const idInp = document.getElementById('p1_selectedInvoiceProductId');
            const qtyInp = document.getElementById('p1_itemQtyInput');
            const priceInp = document.getElementById('p1_itemPriceInput');

            const prodId = idInp?.value || '';
            const name = p1_toWesternDigits((nameInp?.value || '').trim());
            const qty = qtyInp ? p1_parseFloat(qtyInp.value, 1) : 1;
            const price = p1_parseFloat(priceInp?.value, 0);

            if (!name) {
                p1_showToast('يرجى اختيار أو كتابة اسم الصنف', 'error');
                return;
            }
            if (qty <= 0) {
                p1_showToast('يرجى إدخال كمية أكبر من صفر', 'error');
                return;
            }
            if (price < 0) {
                p1_showToast('يرجى إدخال سعر صحيح', 'error');
                return;
            }

            const selected = prodId ? (p1_appData.products || []).find(p => p?.id === prodId) : null;
            const query = p1_getProductSearchKey(name);
            const linkedProd = selected && p1_getProductSearchKey(selected.name) === query ? selected : null;
            const matchedProduct = linkedProd || p1_findExactProductSearchMatch(query);
            if ((prodId && !p1_isSellableProduct(selected)) || (matchedProduct && !p1_isSellableProduct(matchedProduct))) {
                p1_showToast(p1_notSellableMessage, 'error');
                return;
            }
            p1_addCartLine(linkedProd, linkedProd?.name || name, price, qty);

            if (nameInp) nameInp.value = '';
            if (idInp) idInp.value = '';
            if (qtyInp) qtyInp.value = 1;
            if (priceInp) priceInp.value = '';
            document.getElementById('p1_itemStockAlertText').textContent = 'المتوفر بالمخزن: 0';
            p1_updateLineItemSubtotal();
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
            p1_syncActiveTableAutoSave();
            p1_warnIfOutOfStock();
        }

        function p1_stepItemQuantity(idx, delta) {
            const item = p1_currentInvoiceState.items[idx];
            if (!item) return;
            const nextQty = Math.round((p1_parseFloat(item.quantity ?? item.qty) + delta) * 100) / 100;
            if (nextQty <= 0) {
                p1_currentInvoiceState.items.splice(idx, 1);
                p1_renderInvoiceItemsList();
                p1_updateCalculation();
                p1_syncActiveTableAutoSave();
                return;
            }
            item.quantity = nextQty;
            item.total = Math.round(item.quantity * p1_parseFloat(item.unitPrice ?? item.price) * 100) / 100;
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
            p1_syncActiveTableAutoSave();
            p1_warnIfOutOfStock();
            if (delta > 0) document.querySelector(`#p1_invoiceItemsContainer [data-p1-increase="${idx}"]`)?.focus({ preventScroll: true });
        }

        function p1_openCustomQtyModal(idx) {
            const item = p1_currentInvoiceState.items[idx];
            if (!item) return;
            const modal = document.getElementById('p1_customQtyModal');
            const titleEl = document.getElementById('p1_customQtyTitle');
            const idxEl = document.getElementById('p1_customQtyIndex');
            const inpEl = document.getElementById('p1_customQtyInput');
            if (!modal || !idxEl || !inpEl) return;
            if (titleEl) titleEl.textContent = `كمية: ${item.name}`;
            idxEl.value = String(idx);
            inpEl.value = item.quantity;
            modal.classList.remove('hidden');
            setTimeout(() => { inpEl.focus(); inpEl.select(); }, 30);
        }

        function p1_closeCustomQtyModal() {
            document.getElementById('p1_customQtyModal')?.classList.add('hidden');
        }

        function p1_applyCustomQty() {
            const idx = parseInt(document.getElementById('p1_customQtyIndex')?.value, 10);
            const val = p1_parseFloat(document.getElementById('p1_customQtyInput')?.value, NaN);
            p1_closeCustomQtyModal();
            if (Number.isNaN(idx) || idx < 0 || idx >= p1_currentInvoiceState.items.length) return;
            if (Number.isNaN(val) || val <= 0) {
                p1_currentInvoiceState.items.splice(idx, 1);
            } else {
                const item = p1_currentInvoiceState.items[idx];
                item.quantity = Math.round(val * 100) / 100;
                item.total = Math.round(item.quantity * item.unitPrice * 100) / 100;
            }
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
            p1_syncActiveTableAutoSave();
            p1_warnIfOutOfStock();
        }

        function p1_removeItemFromCurrentInvoice(idx) {
            if (idx < 0 || idx >= p1_currentInvoiceState.items.length) return;
            p1_currentInvoiceState.items.splice(idx, 1);
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
            p1_syncActiveTableAutoSave();
        }

        function p1_isCompactCardActive() {
            if (p1_hybridViewMode === 'cards') return true;
            if (p1_hybridViewMode === 'table') return false;
            return window.innerWidth <= 768;
        }

        function p1_renderInvoiceItemsList() {
            const container = document.getElementById('p1_invoiceItemsContainer');
            const badge = document.getElementById('p1_invoiceItemsCountBadge');
            if (!container) return;

            const items = p1_currentInvoiceState.items;
            if (badge) badge.textContent = `${p1_toWesternDigits(items.length)} صنف`;

            if (items.length === 0) {
                container.innerHTML = `
                    <div class="text-center py-6 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 font-bold">
                        لم يتم إضافة أصناف للفاتورة بعد
                    </div>
                `;
                return;
            }

            const increaseButton = idx => `<button type="button" data-p1-increase="${idx}" onclick="p1_stepItemQuantity(${idx}, 1)" class="w-8 h-8 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 inline-flex items-center justify-center justify-self-end" title="زيادة الكمية" aria-label="زيادة الكمية">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>
            </button>`;
            const compactCards = p1_isCompactCardActive();

            if (compactCards) {
                container.innerHTML = '<div class="app-card-list grid gap-2">' + items.map((it, idx) => `
                    <div class="p1_cart_item_card p-3 rounded-xl border border-slate-200 bg-white shadow-2xs">
                        <div class="p1_cart_item_name font-extrabold text-[#0F172A] text-sm leading-snug min-w-0">${window.escapeHtml(it.name)}</div>
                        ${increaseButton(idx)}
                        <div class="text-xs text-slate-600 font-mono min-w-0"><span class="p1_cart_item_price">${p1_formatMoney(it.unitPrice)}</span> × ${p1_formatMoney(it.quantity)} = <span class="text-[#0284C7] font-extrabold">${p1_formatMoney(it.total)}</span></div>
                        <div class="inline-flex items-center gap-1 bg-slate-100 rounded-lg px-1.5 py-0.5 border border-slate-200 justify-self-end">
                            <button type="button" onclick="p1_openCustomQtyModal(${idx})" class="px-1.5 py-0.5 font-extrabold font-mono text-[#0F172A] hover:text-[#0284C7] cursor-pointer text-xs" title="تعديل الكمية يدوياً">${p1_formatMoney(it.quantity)}</button>
                            <button type="button" onclick="p1_stepItemQuantity(${idx}, -1)" class="w-6 h-6 rounded-md bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-600 font-extrabold border border-slate-200 flex items-center justify-center text-xs" title="إنقاص بمقدار 1">▼</button>
                        </div>
                    </div>
                `).join('') + '</div>';
                return;
            }

            let rowsHtml = '';
            items.forEach((it, idx) => {
                rowsHtml += `
                    <tr>
                        <td class="px-1.5 py-2 font-extrabold text-[#0F172A] whitespace-normal text-xs leading-snug">${window.escapeHtml(it.name)}</td>
                        <td class="px-1.5 py-2 font-mono font-bold text-slate-700 text-xs">${p1_formatMoney(it.unitPrice)}</td>
                        <td class="px-1.5 py-2">
                            <div class="inline-flex items-center gap-0.5 bg-slate-100 rounded-lg px-1 py-0.5 border border-slate-200">
                                <button type="button" onclick="p1_openCustomQtyModal(${idx})" class="px-1.5 py-0.5 font-extrabold font-mono text-[#0F172A] hover:text-[#0284C7] cursor-pointer text-xs" title="تعديل الكمية يدوياً">${p1_formatMoney(it.quantity)}</button>
                                <button type="button" onclick="p1_stepItemQuantity(${idx}, -1)" class="w-5 h-5 rounded bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-600 font-extrabold border border-slate-200 flex items-center justify-center text-[10px]" title="إنقاص بمقدار 1">▼</button>
                            </div>
                        </td>
                        <td class="px-1.5 py-2 font-extrabold font-mono text-[#0284C7] text-xs">${p1_formatMoney(it.total)}</td>
                        <td class="px-1.5 py-2 text-center">
                            ${increaseButton(idx)}
                        </td>
                    </tr>
                `;
            });

            container.innerHTML = `
                <div class="w-full">
                    <table class="app-data-table w-full text-right text-xs border-collapse">
                        <thead class="bg-slate-100 text-slate-700 font-bold">
                            <tr>
                                <th class="px-1.5 py-2 w-auto min-w-[130px]">الصنف</th>
                                <th class="px-1.5 py-2 w-14">السعر</th>
                                <th class="px-1.5 py-2 w-20">الكمية</th>
                                <th class="px-1.5 py-2 w-16">الإجمالي</th>
                                <th class="px-1.5 py-2 w-12 text-center">زيادة</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        }

        function p1_setMobileCheckoutOpen(open) {
            const toggle = document.getElementById('p1_mobileCheckoutToggle');
            const card = document.getElementById('p1_invoiceTotalsCard');
            const dialog = document.getElementById('p1_mobileCheckoutDialog');
            const details = document.getElementById('p1_mobileCheckoutDetails');
            const mount = document.getElementById('p1_mobileCheckoutMount');
            if (!toggle || !card || !dialog || !details || !mount) return;

            const wasOpen = dialog.open || card.classList.contains('is-mobile-checkout-open');
            const toast = document.getElementById('unifiedCustomToast');
            if (open) {
                if (wasOpen || !window.matchMedia('(max-width: 767px)').matches) return;
                mount.append(details);
                if (toast) dialog.append(toast);
                dialog.showModal();
            } else {
                p1_closeInvoicePaymentMenu();
                if (dialog.open) dialog.close();
                if (details.parentElement === mount) card.prepend(details);
                if (toast?.parentElement === dialog) document.body.append(toast);
            }

            card.classList.toggle('is-mobile-checkout-open', open);
            toggle.setAttribute('aria-expanded', String(open));
            if (!open && wasOpen) {
                mount.scrollTop = 0;
                const focusTarget = toggle.getClientRects().length ? toggle : document.getElementById('p1_btnSaveInvoice');
                if (focusTarget?.getClientRects().length) focusTarget.focus({ preventScroll: true });
            }
        }

        function p1_toggleMobileCheckout() {
            const toggle = document.getElementById('p1_mobileCheckoutToggle');
            p1_setMobileCheckoutOpen(toggle?.getAttribute('aria-expanded') !== 'true');
        }

        function p1_closeMobileCheckout() {
            p1_setMobileCheckoutOpen(false);
        }

        function p1_initMobileCheckout() {
            const dialog = document.getElementById('p1_mobileCheckoutDialog');
            if (!dialog) return;
            dialog.addEventListener('click', (event) => {
                if (event.target === dialog) p1_closeMobileCheckout();
            });
            dialog.addEventListener('cancel', (event) => {
                event.preventDefault();
                p1_closeMobileCheckout();
            });
            dialog.addEventListener('close', () => {
                if (!dialog.open) p1_closeMobileCheckout();
            });
            window.matchMedia('(max-width: 767px)').addEventListener('change', (event) => {
                if (!event.matches && dialog.open) p1_closeMobileCheckout();
            });
        }

        function p1_setPosUpperCollapsed(collapsed) {
            const tab = document.getElementById('p1_tab-invoice');
            const toggle = document.getElementById('p1_posUpperCollapseToggle');
            const label = document.getElementById('p1_posUpperCollapseLabel');
            if (!tab || !toggle) return;

            const isCollapsed = Boolean(collapsed);
            tab.classList.toggle('is-upper-collapsed', isCollapsed);
            toggle.setAttribute('aria-expanded', String(!isCollapsed));
            if (label) {
                label.textContent = isCollapsed
                    ? 'إظهار الطاولات والزبون والباركود'
                    : 'طي الطاولات والزبون والباركود';
            }
        }

        function p1_togglePosUpperSections() {
            const toggle = document.getElementById('p1_posUpperCollapseToggle');
            const isExpanded = toggle?.getAttribute('aria-expanded') === 'true';
            p1_setPosUpperCollapsed(isExpanded);
        }

        function p1_initPosUpperCollapse() {
            const mobileMq = window.matchMedia('(max-width: 767px)');
            p1_setPosUpperCollapsed(mobileMq.matches);
            mobileMq.addEventListener('change', (event) => {
                p1_setPosUpperCollapsed(event.matches);
            });
        }

        window.p1_togglePosUpperSections = p1_togglePosUpperSections;

        function p1_fillFullPaymentAmount() {
            const subtotal = p1_currentInvoiceState.items.reduce((s, it) => s + p1_parseFloat(it.total, 0), 0);
            const discount = Math.max(0, p1_parseFloat(document.getElementById('p1_invoiceDiscountInput')?.value, 0));
            const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
            const input = document.getElementById('p1_invoicePaidAmount');
            if (!input) return;
            input.value = String(total);
            p1_updateCalculation();
        }

        window.p1_fillFullPaymentAmount = p1_fillFullPaymentAmount;

        function p1_getRegisteredCheckoutCustomer(typedName = document.getElementById('p1_partySearchInput')?.value.trim()) {
            if (!typedName) return null;
            const id = p1_currentInvoiceState.selectedParty?.id;
            if (!id || id === 'cust_walkin' || id === 'supp_walkin') return null;
            const customer = (p1_appData.parties || []).find(p => p.id === id && p.type === 'customer');
            if (!customer) return null;
            const normalizeName = window.normalizeArabicName || (value => value.trim().toLowerCase());
            return normalizeName(typedName) === normalizeName(customer.name) ? customer : null;
        }

        function p1_getCheckoutPayment(total) {
            const input = document.getElementById('p1_invoicePaidAmount');
            const text = input?.value.trim() || '';
            const amount = p1_parseDecimalInput(text);
            const cents = Math.round(amount * 100);
            const valid = amount >= 0 && Number.isSafeInteger(cents);
            const received = valid ? cents / 100 : 0;
            const customer = p1_getRegisteredCheckoutCustomer();
            const excess = Math.max(0, Math.round((received - total) * 100) / 100);
            const receipt = customer && total > 0 && p1_currentInvoiceState.type !== 'purchase' ? excess : 0;
            const paid = receipt > 0 || p1_canGiveChange() ? Math.min(total, received) : received;
            return {
                input, text, valid, paid, customer, receipt,
                remaining: Math.round((total - paid) * 100) / 100,
                change: receipt > 0 ? 0 : Math.round((received - paid) * 100) / 100
            };
        }

        function p1_renderCheckoutBalances(payment = p1_getCheckoutPayment(p1_currentInvoiceState.total)) {
            const current = p1_parseFloat(payment.customer?.balance, 0);
            const after = Math.round((current + payment.remaining - payment.receipt) * 100) / 100;
            const balances = { p1_balanceCurrent: current, p1_balanceInvoice: payment.remaining, p1_balanceAfter: after };
            for (const [id, balance] of Object.entries(balances)) {
                const display = document.getElementById(id);
                if (!display) continue;
                const credit = balance < 0 && id !== 'p1_balanceInvoice';
                const formatted = credit ? 'له رصيد ' + p1_formatMoney(-balance) : p1_formatMoney(balance);
                display.classList.toggle('p1_checkout_credit', credit);
                display.dir = credit ? 'rtl' : 'ltr';
                if (display.textContent !== formatted) display.textContent = formatted;
            }
        }

        function p1_updateCalculation() {
            const subtotal = p1_currentInvoiceState.items.reduce((s, it) => s + p1_parseFloat(it.total, 0), 0);
            const discount = Math.max(0, p1_parseFloat(document.getElementById('p1_invoiceDiscountInput')?.value, 0));
            const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
            const payment = p1_getCheckoutPayment(total);

            p1_currentInvoiceState.subtotal = subtotal;
            p1_currentInvoiceState.discount = discount;
            p1_currentInvoiceState.total = total;
            p1_currentInvoiceState.paid = payment.paid;
            p1_renderCheckoutBalances(payment);

            document.getElementById('p1_invoiceSubtotalDisplay').textContent = `${p1_formatMoney(subtotal)}`;
            const formattedTotal = p1_formatMoney(total);
            document.getElementById('p1_invoiceTotalDisplay').textContent = formattedTotal;
            const mobileTotal = document.getElementById('p1_mobileCheckoutTotal');
            if (mobileTotal) mobileTotal.textContent = formattedTotal;

            const diffLabel = document.getElementById('p1_diffLabel');
            const diffValue = document.getElementById('p1_diffValue');
            if (!diffLabel || !diffValue) return payment;

            const diff = payment.remaining;
            if (total <= 0) {
                diffLabel.textContent = 'حالة الفاتورة:';
                diffValue.textContent = 'بانتظار إضافة الأصناف';
                diffValue.className = 'font-bold text-slate-500';
            } else if (!payment.text || !payment.valid) {
                diffLabel.textContent = 'حالة الفاتورة:';
                diffValue.textContent = payment.text ? 'المبلغ المقبوض غير صالح' : 'بانتظار إدخال المبلغ المقبوض';
                diffValue.className = 'font-bold text-slate-500';
            } else if (payment.receipt > 0) {
                diffLabel.textContent = 'دفعة لحساب الزبون:';
                diffValue.textContent = p1_formatMoney(payment.receipt);
                diffValue.className = 'font-extrabold text-emerald-700 font-mono';
            } else if (payment.change > 0) {
                diffLabel.textContent = 'الباقي للزبون:';
                diffValue.textContent = p1_formatMoney(payment.change);
                diffValue.className = 'font-extrabold text-emerald-700 font-mono';
            } else if (diff === 0) {
                diffLabel.textContent = 'حالة الفاتورة:';
                diffValue.textContent = 'مدفوعة بالكامل (خالص)';
                diffValue.className = 'font-extrabold text-emerald-700';
            } else if (diff > 0) {
                diffLabel.textContent = 'المتبقي كدين:';
                diffValue.textContent = `+${p1_formatMoney(diff)}`;
                diffValue.className = 'font-extrabold text-rose-600 font-mono';
            } else {
                diffLabel.textContent = 'حالة الفاتورة:';
                diffValue.textContent = 'المبلغ المدفوع أكبر من الإجمالي';
                diffValue.className = 'font-extrabold text-rose-600';
            }
            p1_syncActiveTableAutoSave();
            return payment;
        }

        function p1_renderPaymentMethodsDropdown() {
            const select = document.getElementById('p1_invoicePaymentSelect');
            const menu = document.getElementById('p1_invoicePaymentCustomMenu');
            if (select) select.innerHTML = '';
            if (menu) menu.innerHTML = '';

            const curMethod = p1_currentInvoiceState.paymentMethod || 'cash';
            (p1_appData.paymentMethods || []).forEach(pm => {
                if (select) {
                    const opt = document.createElement('option');
                    opt.value = pm.id;
                    opt.textContent = pm.name;
                    select.appendChild(opt);
                }
                if (menu) {
                    const icon = p1_isDebtPaymentMethod(pm)
                        ? p1_svgIcon('debt', 'text-rose-600')
                        : (p1_isCashWallet(pm.id) ? p1_svgIcon('cash', 'text-emerald-600') : p1_svgIcon('wallet', 'text-[#0284C7]'));
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `w-full px-3 py-2 text-right rounded-xl flex items-center justify-between ${pm.id === curMethod ? 'bg-sky-50 text-[#0369A1] font-extrabold' : 'hover:bg-slate-50 text-[#0F172A]'}`;
                    btn.onclick = (e) => {
                        e.stopPropagation();
                        p1_selectInvoicePaymentMethod(pm.id);
                    };
                    btn.innerHTML = `<span class="flex items-center gap-2 truncate">${icon}<span>${pm.name}</span></span>`;
                    menu.appendChild(btn);
                }
            });

            if (select) select.value = curMethod;
            p1_updateInvoicePaymentCustomLabel(curMethod);
        }

        function p1_toggleInvoicePaymentMenu(e) {
            if (e) e.stopPropagation();
            const menu = document.getElementById('p1_invoicePaymentCustomMenu');
            if (menu) menu.classList.toggle('hidden');
        }

        function p1_closeInvoicePaymentMenu() {
            document.getElementById('p1_invoicePaymentCustomMenu')?.classList.add('hidden');
        }

        function p1_selectInvoicePaymentMethod(pmId) {
            p1_currentInvoiceState.paymentMethod = pmId;
            const select = document.getElementById('p1_invoicePaymentSelect');
            if (select) select.value = pmId;
            p1_updateInvoicePaymentCustomLabel(pmId);
            p1_closeInvoicePaymentMenu();
            document.getElementById('p1_invoicePaidAmount').value = '';
            p1_updateCalculation();
            p1_renderPaymentMethodsDropdown();
        }

        function p1_handlePaymentMethodChange(val) {
            p1_currentInvoiceState.paymentMethod = val;
            p1_updateInvoicePaymentCustomLabel(val);
            p1_updateCalculation();
        }

        function p1_updateInvoicePaymentCustomLabel(pmId) {
            const lbl = document.getElementById('p1_invoicePaymentSelectedLabel');
            if (!lbl) return;
            const icon = p1_isDebtPaymentMethod(pmId)
                ? p1_svgIcon('debt', 'text-rose-600')
                : (p1_isCashWallet(pmId) ? p1_svgIcon('cash', 'text-emerald-600') : p1_svgIcon('wallet', 'text-[#0284C7]'));
            lbl.innerHTML = `${icon}<span class="truncate">${p1_getPaymentMethodLabel(pmId)}</span>`;
        }

        function appGetWalletIconHtml(pmId) {
            if (p1_isDebtPaymentMethod(pmId)) return p1_svgIcon('debt', 'text-rose-600');
            if (p1_isCashWallet(pmId)) return p1_svgIcon('cash', 'text-emerald-600');
            return p1_svgIcon('wallet', 'text-[#0284C7]');
        }

        window.appUpgradeWalletSelect = function(selectId) {
            const sel = document.getElementById(selectId);
            if (!sel) return;
            if (sel._syncCustomWallet) {
                sel._syncCustomWallet();
                return;
            }
            sel.classList.add('hidden');

            const wrap = document.createElement('div');
            wrap.className = 'app-custom-wallet-wrap relative w-full';
            wrap.dataset.forSelect = selectId;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'app-custom-wallet-btn w-full px-3 text-[#0F172A] flex items-center justify-between gap-2 font-bold';
            btn.innerHTML = `<span class="app-custom-wallet-label flex items-center gap-1.5 truncate"></span><svg class="p1_svg_icon text-slate-500 shrink-0" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>`;

            const menu = document.createElement('div');
            menu.className = 'app-custom-wallet-menu hidden absolute top-full right-0 left-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-[250] p-1.5 space-y-1';

            wrap.appendChild(btn);
            wrap.appendChild(menu);
            sel.insertAdjacentElement('afterend', wrap);

            const sync = () => {
                const opts = Array.from(sel.options || []);
                const curVal = sel.value || (opts[0] ? opts[0].value : 'cash');
                const curOpt = opts.find(o => o.value === curVal) || opts[0];
                const curLabel = curOpt ? curOpt.textContent : p1_getPaymentMethodLabel(curVal);
                const lblEl = btn.querySelector('.app-custom-wallet-label');
                if (lblEl) lblEl.innerHTML = `${appGetWalletIconHtml(curVal)}<span class="truncate">${curLabel}</span>`;

                menu.innerHTML = '';
                opts.forEach(opt => {
                    const itemBtn = document.createElement('button');
                    itemBtn.type = 'button';
                    itemBtn.className = `w-full px-3 py-2 text-right rounded-xl flex items-center justify-between ${opt.value === curVal ? 'bg-sky-50 text-[#0369A1] font-extrabold' : 'hover:bg-slate-50 text-[#0F172A] font-bold'}`;
                    itemBtn.innerHTML = `<span class="flex items-center gap-2 truncate">${appGetWalletIconHtml(opt.value)}<span class="truncate">${opt.textContent}</span></span>`;
                    itemBtn.onclick = (e) => {
                        e.stopPropagation();
                        sel.value = opt.value;
                        sel.dispatchEvent(new Event('change', { bubbles: true }));
                        menu.classList.add('hidden');
                        sync();
                    };
                    menu.appendChild(itemBtn);
                });
            };

            sel._syncCustomWallet = sync;
            btn.onclick = (e) => {
                e.stopPropagation();
                const wasHidden = menu.classList.contains('hidden');
                document.querySelectorAll('.app-custom-wallet-menu').forEach(m => m.classList.add('hidden'));
                if (wasHidden) {
                    sync();
                    menu.classList.remove('hidden');
                }
            };
            sel.addEventListener('change', sync);
            new MutationObserver(sync).observe(sel, { childList: true, subtree: true });
            sync();
        };

        window.appInitCustomWalletSelects = function() {
            [
                'pur_paymentMethodSelect',
                'p2_receiptWalletSelect',
                'p2_supPayWallet',
                'p3_expWalletSelect',
                'p3_salaryWalletSelect',
                'p3_editSalaryWalletSelect',
                'p4_depWalletSelect',
                'p4_withdrawWalletSelect'
            ].forEach(id => window.appUpgradeWalletSelect(id));
        };

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.app-custom-wallet-wrap')) {
                document.querySelectorAll('.app-custom-wallet-menu').forEach(m => m.classList.add('hidden'));
            }
        });

        function p1_saveCurrentInvoice(shouldPrint = false) {
            window.p1_currentInvoiceState = p1_currentInvoiceState;
            const payment = p1_updateCalculation();
            const items = p1_currentInvoiceState.items;
            const total = p1_currentInvoiceState.total;

            if (items.length === 0) {
                p1_showToast('يرجى إضافة صنف واحد على الأقل للفاتورة', 'error');
                return;
            }
            if (total <= 0) {
                p1_showToast('إجمالي الفاتورة يجب أن يكون أكبر من صفر', 'error');
                return;
            }
            if (!payment.text || !payment.valid || payment.remaining < 0) {
                p1_setMobileCheckoutOpen(true);
                payment.input?.focus();
                const message = !payment.text ? 'أدخل المبلغ المقبوض. أدخل 0 إذا لم تستلم أي مبلغ.'
                    : payment.valid ? 'المبلغ المقبوض أكبر من الإجمالي' : 'أدخل مبلغًا مقبوضًا صالحًا وغير سالب';
                p1_showToast(message, 'error');
                return;
            }
            const { paid, remaining: diff, change, customer, receipt } = payment;

            const typedPartyName = (document.getElementById('p1_partySearchInput')?.value || '').trim();
            const effectiveParty = customer || { id: 'cust_walkin', name: typedPartyName || 'زبون عابر', phone: '' };

            if (diff > 0 && !customer) {
                p1_closeMobileCheckout();
                window.appConfirm('الزبون غير مسجل في الدليل ولا يمكن تسجيل دين عليه. هل تريد فتح بطاقة تسجيل الزبون الآن؟', () => {
                    const prefill = (typedPartyName && typedPartyName !== 'زبون عابر') ? typedPartyName : '';
                    p1_openNewPartyModalFromInvoice(prefill);
                });
                return;
            }

            const invType = p1_currentInvoiceState.type || 'sale';
            const now = new Date();
            const chosenDate = document.getElementById('p1_invoiceDateInput')?.value || p1_getWesternDateString(now);
            const paymentMethod = (paid > 0 && p1_isDebtPaymentMethod(p1_currentInvoiceState.paymentMethod))
                ? p1_getPrimaryCashWalletId()
                : p1_currentInvoiceState.paymentMethod;

            // Wallet Overdraft Protection for Purchases:
            // Allow credit/debt (آجل) or negative balance ONLY when using Cash (كاش).
            // Block saving purchase invoices if paying via bank or e-wallet and balance is insufficient.
            if (invType === 'purchase' && paid > 0 && !p1_isDebtPaymentMethod(paymentMethod) && !p1_isCashWallet(paymentMethod)) {
                const walletBal = p1_getWalletCurrentBalance(paymentMethod);
                if (paid > walletBal + 0.0001) {
                    p1_showToast(`رصيد المحفظة / البنك غير كافٍ لإتمام الشراء (المتاح: ${p1_formatMoney(walletBal)})`, 'error');
                    return;
                }
            }

            const stockRequirements = p1_getCartStockRequirements();
            const hasStockShortage = invType === 'sale' && p1_hasStockShortage(stockRequirements);
            const stockDirection = invType === 'purchase' ? 1 : -1;
            for (const [product, quantity] of stockRequirements) {
                if (!product) continue;
                const stock = p1_parseFloat(product.stockQuantity, 0);
                product.stockQuantity = Math.round((stock + stockDirection * quantity) * 100) / 100;
            }

            const priorBalance = p1_parseFloat(customer?.balance, 0);
            if (customer) {
                customer.phone = document.getElementById('p1_partyPhoneInput')?.value.trim() || customer.phone || '';
                const balDelta = invType === 'purchase' ? -diff : diff;
                customer.balance = Math.round((priorBalance + balDelta) * 100) / 100;
                if (balDelta !== 0) customer.balanceUpdatedAt = now.getTime();
            }

            const normalizedItems = JSON.parse(JSON.stringify(items)).map(it => {
                const prod = it.productId ? (p1_appData.products || []).find(p => p.id === it.productId) : null;
                const q = p1_parseFloat(it.quantity ?? it.qty, 0);
                const pr = p1_parseFloat(it.unitPrice ?? it.price, 0);
                const c = p1_parseFloat(it.costPrice ?? it.cost, prod ? p1_parseFloat(prod.costPrice, 0) : 0);
                return {
                    ...it,
                    id: it.productId || it.id || '',
                    qty: q,
                    quantity: q,
                    price: pr,
                    cost: c,
                    costPrice: c,
                    total: Math.round((q * pr) * 100) / 100
                };
            });
            const normalizedDate = p1_toWesternDigits(String(chosenDate || '')).slice(0, 10);
            if (!Array.isArray(p1_appData.invoices)) p1_appData.invoices = [];
            const baseId = 'INV_' + now.getTime();
            let invoiceId = baseId;
            for (let suffix = 2; p1_appData.invoices.some(invoice => invoice.id === invoiceId); suffix++) {
                invoiceId = baseId + '_' + suffix;
            }
            const invoiceObj = {
                id: invoiceId,
                type: invType,
                partyId: effectiveParty.id,
                partyName: effectiveParty.name,
                customerName: effectiveParty.name,
                partyPhone: document.getElementById('p1_partyPhoneInput')?.value.trim() || effectiveParty.phone || '',
                date: normalizedDate,
                time: p1_getWesternTimeString(now),
                timestamp: now.getTime(),
                items: normalizedItems,
                servicesText: normalizedItems.map(it => `${it.name} (${p1_formatMoney(it.quantity)} ${it.unit || ''})`).join(' + '),
                subtotal: p1_currentInvoiceState.subtotal,
                discount: p1_currentInvoiceState.discount,
                totalAmount: total,
                total: total,
                paidAmount: paid,
                paid: paid,
                remaining: diff,
                paymentMethod,
                wallet: paymentMethod,
                notes: document.getElementById('p1_invoiceNotes')?.value.trim() || ''
            };

            p1_appData.invoices.unshift(invoiceObj);
            if (receipt > 0) {
                const excessCents = Math.round(receipt * 100);
                const settledCents = Math.min(excessCents, Math.max(0, Math.round(priorBalance * 100)));
                const entries = [
                    { suffix: 'DEBT', cents: settledCents, note: 'تسديد دين سابق' },
                    { suffix: 'CREDIT', cents: excessCents - settledCents, note: 'سند قبض - رصيد مستقبلي' }
                ];
                for (const { suffix, cents, note } of entries) {
                    if (cents === 0) continue;
                    recordCustomerReceipt(customer, {
                        id: 'PAY_' + invoiceObj.id + '_' + suffix,
                        invoiceId: invoiceObj.id,
                        amount: cents / 100,
                        wallet: paymentMethod,
                        type: 'receipt',
                        receiptPurpose: suffix === 'DEBT' ? 'debt_settlement' : 'future_credit',
                        note,
                        date: normalizedDate,
                        time: invoiceObj.time,
                        timestamp: invoiceObj.timestamp
                    });
                }
            }

            if (p1_activeTableId) {
                const tbl = (p1_appData.p1_tables || []).find(t => t.id === p1_activeTableId);
                if (tbl) tbl.order = null;
                p1_activeTableId = null;
            }

            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            p1_refreshPartySuggestions();
            p1_renderTablesBar();
            p1_renderQuickItemsGrid();
            p1_closeMobileCheckout();
            const paymentMessage = receipt > 0 ? ` • تم تسجيل دفعة لحساب الزبون بقيمة ${p1_formatMoney(receipt)}`
                : change > 0 ? ` • الباقي للزبون: ${p1_formatMoney(change)}` : '';
            const successMessage = `تم حفظ الفاتورة بنجاح #${invoiceObj.id}${paymentMessage}`;
            p1_showToast(hasStockShortage ? `${successMessage}\n${p1_outOfStockWarning}` : successMessage, hasStockShortage ? 'stock' : null);
            if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();

            if (shouldPrint) {
                p1_printReceipt(invoiceObj);
            }

            p1_resetInvoiceForm();
        }

        function p1_printReceipt(inv) {
            const area = document.getElementById('unifiedPrintableArea');
            if (!area) return;
            const diff = Math.max(0, Math.round((inv.totalAmount - inv.paidAmount) * 100) / 100);
            const rows = (inv.items || []).map(it => `
                <tr>
                    <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;">${window.escapeHtml(it.name)}</td>
                    <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:center;">${p1_formatMoney(it.quantity)}</td>
                    <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:left;">${p1_formatMoney(it.total)}</td>
                </tr>
            `).join('');

            area.innerHTML = `
                <div style="font-family:'Cairo','Tajawal',sans-serif;direction:rtl;text-align:right;color:#0f172a;">
                    <div style="text-align:center;border-bottom:2px solid #0284c7;padding-bottom:8px;margin-bottom:10px;">
                        <h3 style="margin:0;font-size:18px;font-weight:800;">${window.escapeHtml(p1_appData.businessName || zainaAppName)}</h3>
                        <p style="margin:2px 0 0;font-size:12px;color:#475569;">${window.escapeHtml(p1_toWesternDigits(inv.id))} | ${window.escapeHtml(p1_formatDisplayDate(inv.date))} ${window.escapeHtml(p1_toWesternDigits(inv.time || ''))}</p>
                    </div>
                    <p style="margin:0 0 8px;font-size:13px;font-weight:700;">الزبون: ${window.escapeHtml(inv.partyName)}</p>
                    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:10px;">
                        <thead>
                            <tr style="background:#f1f5f9;">
                                <th style="padding:6px 4px;text-align:right;">الصنف</th>
                                <th style="padding:6px 4px;text-align:center;">الكمية</th>
                                <th style="padding:6px 4px;text-align:left;">الإجمالي</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                    <div style="border-top:1px solid #cbd5e1;padding-top:8px;font-size:13px;">
                        <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>الإجمالي:</span><strong>${p1_formatMoney(inv.totalAmount)}</strong></div>
                        <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>المقبوض:</span><strong>${p1_formatMoney(inv.paidAmount)}</strong></div>
                        <div style="display:flex;justify-content:space-between;"><span>المتبقي:</span><strong>${p1_formatMoney(diff)}</strong></div>
                    </div>
                </div>
            `;
            area.classList.remove('hidden');
            setTimeout(() => {
                window.print();
                area.classList.add('hidden');
            }, 100);
        }

        function p1_resetInvoiceForm() {
            p1_currentInvoiceState.items = [];
            p1_currentInvoiceState.discount = 0;
            p1_currentInvoiceState.subtotal = 0;
            p1_currentInvoiceState.total = 0;
            p1_currentInvoiceState.paid = 0;

            document.getElementById('p1_invoiceDiscountInput').value = '';
            document.getElementById('p1_invoicePaidAmount').value = '';
            document.getElementById('p1_invoiceNotes').value = '';
            const dateResetEl = document.getElementById('p1_invoiceDateInput');
            if (dateResetEl) dateResetEl.value = p1_getWesternDateString(new Date());
            document.getElementById('p1_invoiceProductSearchInput').value = '';
            document.getElementById('p1_selectedInvoiceProductId').value = '';
            const qtyResetEl = document.getElementById('p1_itemQtyInput');
            if (qtyResetEl) qtyResetEl.value = 1;
            document.getElementById('p1_itemPriceInput').value = '';
            document.getElementById('p1_itemStockAlertText').textContent = 'المتوفر بالمخزن: 0';
            document.getElementById('p1_lineSubtotalPreview').textContent = '0';

            p1_selectWalkInParty();
            p1_renderInvoiceItemsList();
            p1_updateCalculation();
        }

        document.addEventListener('input', (e) => {
            const el = e.target;
            if (!el || el.tagName !== 'INPUT') return;
            if (el.type === 'number' || el.type === 'tel' || el.inputMode === 'decimal') {
                if (/[٠-٩۰-۹،٫]/.test(el.value)) {
                    el.value = p1_toWesternDigits(el.value).replace(/[،٫]/g, '.');
                }
            }
        }, true);

        function p1_openCustomerInfoModal() {
            const p = p1_currentInvoiceState.selectedParty;
            if (!p || p.id === 'cust_walkin') return;
            document.getElementById('p1_infoModalName').value = p.name || '';
            document.getElementById('p1_infoModalPhone').value = p1_toWesternDigits(p.phone || '');
            document.getElementById('p1_infoModalAddress').value = p.address || '';
            const bal = p1_parseFloat(p.balance, 0);
            const bEl = document.getElementById('p1_infoModalBalance');
            if (bEl) {
                bEl.textContent = bal > 0 ? `+${p1_formatMoney(bal)} (دين)` : (bal < 0 ? `له رصيد: ${p1_formatMoney(-bal)}` : '0');
                bEl.className = `font-extrabold font-mono ${bal > 0 ? 'text-rose-600' : (bal < 0 ? 'text-emerald-700' : 'text-slate-700')}`;
            }
            document.getElementById('p1_infoModalNotes').value = p.notes || '';
            document.getElementById('p1_customerInfoModal')?.classList.remove('hidden');
        }

        function p1_saveCustomerInfoEdits() {
            const p = p1_currentInvoiceState.selectedParty;
            if (!p || p.id === 'cust_walkin') return;
            const name = p1_toWesternDigits((document.getElementById('p1_infoModalName')?.value || '').trim());
            const phone = p1_toWesternDigits((document.getElementById('p1_infoModalPhone')?.value || '').trim());
            const address = (document.getElementById('p1_infoModalAddress')?.value || '').trim();
            const notes = (document.getElementById('p1_infoModalNotes')?.value || '').trim();
            if (!name) {
                p1_showToast('يرجى إدخال اسم الزبون', 'error');
                return;
            }
            if (window.isDuplicateName && window.isDuplicateName((p1_appData.parties || []).filter(x => x.type === 'customer'), name, p.id)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            p.name = name;
            p.phone = phone;
            p.address = address;
            p.notes = notes;
            p1_appData.hasUnsavedChanges = true;
            p1_saveData();
            const inp = document.getElementById('p1_partySearchInput');
            if (inp) inp.value = p.name;
            p1_updatePartyBadge();
            if (typeof window.p2_renderCustomersList === 'function') window.p2_renderCustomersList();
            p1_closeCustomerInfoModal();
            p1_showToast(`تم حفظ تعديلات (${p.name}) بنجاح`);
        }

        function p1_closeCustomerInfoModal() {
            document.getElementById('p1_customerInfoModal')?.classList.add('hidden');
        }

        window.p1_openCustomerInfoModal = p1_openCustomerInfoModal;
        window.p1_openCustomerReadOnlyModal = p1_openCustomerInfoModal;
        window.p1_saveCustomerInfoEdits = p1_saveCustomerInfoEdits;
        window.p1_closeCustomerInfoModal = p1_closeCustomerInfoModal;
        window.p1_openCustomQtyModal = p1_openCustomQtyModal;
        window.p1_closeCustomQtyModal = p1_closeCustomQtyModal;
        window.p1_applyCustomQty = p1_applyCustomQty;
        window.p1_closeProductOptionsModal = p1_closeProductOptionsModal;

        async function p1_initModule() {
            p1_appData = window.storeData;
            p1_renderTablesBar();
            p1_renderQuickItemsGrid();
            p1_initializeFirebaseCloud();

            const dateResetEl = document.getElementById('p1_invoiceDateInput');
            if (dateResetEl) dateResetEl.value = p1_getWesternDateString(new Date());
            p1_updateHeaderState();
            p1_renderPaymentMethodsDropdown();
            p1_selectWalkInParty();
            p1_setHybridViewMode('auto');
            p1_updateCalculation();
            p1_initMobileCheckout();
            p1_initPosUpperCollapse();

            window.addEventListener('resize', () => {
                p1_setHybridViewMode('auto');
                window.pur_setViewMode('auto');
            });

            window.addEventListener('keydown', (e) => {
                if (e.key === 'F10' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) {
                    e.preventDefault();
                    p1_saveCurrentInvoice(false);
                } else if (e.key === 'Escape') {
                    p1_closeTableModal();
                    p1_closeDeleteTableConfirmModal();
                    p1_closeQuickSampleItemModal();
                    p1_closeNewPartyModal();
                    p1_closeInvoicePaymentMenu();
                    p1_closeCustomerInfoModal();
                    p1_closeCustomQtyModal();
                    p1_closeProductOptionsModal();
                }
            });

            const partyInp = document.getElementById('p1_partySearchInput');
            if (partyInp) {
                let partyLpTimer = null;
                const cancelPartyLp = () => { if (partyLpTimer) { clearTimeout(partyLpTimer); partyLpTimer = null; } };
                partyInp.addEventListener('pointerdown', () => {
                    cancelPartyLp();
                    partyLpTimer = setTimeout(() => {
                        p1_openCustomerInfoModal();
                    }, 600);
                });
                partyInp.addEventListener('pointerup', cancelPartyLp);
                partyInp.addEventListener('pointercancel', cancelPartyLp);
                partyInp.addEventListener('pointerleave', cancelPartyLp);
            }

            document.addEventListener('click', (e) => {
                const payBox = document.getElementById('p1_invoicePaymentDropdownContainer');
                if (payBox && !payBox.contains(e.target)) p1_closeInvoicePaymentMenu();
            });
        }

        window.appClearSearchInput = function(inputId) {
            const inp = document.getElementById(inputId);
            if (!inp) return;
            inp.value = '';
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
            inp.focus();
        };

        // === DEDICATED PURCHASE SCREEN ENGINE (purchase_section) ===
        window.pur_items = [];
        window.pur_viewMode = 'auto';

        function p1_getPurchaseStockQty(item) {
            const saved = p1_parseFloat(item.stockQty, 0);
            if (saved > 0) return saved;
            const quantity = p1_parseFloat(item.quantity ?? item.qty, 0);
            const stockPerUnit = p1_parseFloat(item.stockPerUnit, 0);
            return stockPerUnit > 0 ? Math.round(quantity * stockPerUnit * 100) / 100 : quantity;
        }

        const pur_unitCostFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

        function pur_calculateLine(quantity, stockPerUnit, price) {
            const stockQty = Math.round(quantity * stockPerUnit * 100) / 100;
            const total = Math.round(quantity * price * 100) / 100;
            const unitCost = price / stockPerUnit;
            if (!(quantity > 0 && stockPerUnit > 0 && stockQty > 0 && price >= 0) ||
                !Number.isFinite(stockQty) || !Number.isFinite(total) || !Number.isFinite(unitCost)) return null;
            return { quantity, stockPerUnit, price, stockQty, total, unitCost };
        }

        function pur_readNumber(id, emptyValue = NaN) {
            return p1_parseDecimalInput(document.getElementById(id)?.value, emptyValue);
        }

        function pur_readLine() {
            return pur_calculateLine(pur_readNumber('pur_qtyInput'), pur_readNumber('pur_stockPerUnitInput'), pur_readNumber('pur_costInput', 0));
        }

        function pur_selectProduct(product) {
            const id = document.getElementById('pur_selectedProductId');
            const name = document.getElementById('pur_productSearchInput');
            const cost = document.getElementById('pur_costInput');
            const stockPerUnit = document.getElementById('pur_stockPerUnitInput');
            if (id) id.value = product.id;
            if (name) name.value = product.name;
            if (stockPerUnit) stockPerUnit.value = p1_getProductStockPerUnit(product);
            if (cost) cost.dataset.stockCost = p1_parseFloat(product.costPrice, 0);
            window.pur_updateItemPreview();
        }

        window.pur_updateItemPreview = function() {
            const cost = document.getElementById('pur_costInput');
            if (cost?.dataset.stockCost != null) {
                const multiplier = pur_readNumber('pur_stockPerUnitInput');
                const price = Number(cost.dataset.stockCost) * multiplier;
                if (Number.isFinite(price) && multiplier > 0) cost.value = String(Math.round(price * 1000000) / 1000000);
            }
            const line = pur_readLine();
            const stock = document.getElementById('pur_stockQtyPreview');
            const unitCost = document.getElementById('pur_unitCostPreview');
            if (stock) stock.textContent = line ? p1_formatMoney(line.stockQty) : '—';
            if (unitCost) unitCost.textContent = line ? pur_unitCostFormat.format(line.unitCost) : '—';
        };

        function pur_resetItemInputs() {
            for (const [id, value] of [
                ['pur_productSearchInput', ''], ['pur_selectedProductId', ''], ['pur_qtyInput', '1'],
                ['pur_stockPerUnitInput', '1'], ['pur_costInput', '']
            ]) {
                const input = document.getElementById(id);
                if (input) input.value = value;
            }
            const cost = document.getElementById('pur_costInput');
            if (cost) delete cost.dataset.stockCost;
            window.pur_updateItemPreview();
        }

        window.pur_getStore = function() {
            return window.storeData || (typeof p1_appData !== 'undefined' ? p1_appData : {});
        };

        window.pur_initAndRender = async function() {
            const data = window.pur_getStore();
            if (typeof window.pur_setViewMode === 'function') {
                window.pur_setViewMode(window.pur_viewMode);
            }
            const dateInp = document.getElementById('pur_dateInput');
            if (dateInp) {
                if (!dateInp.value && typeof p1_getWesternDateString === 'function') {
                    dateInp.value = p1_getWesternDateString(new Date());
                } else if (dateInp.value) {
                    dateInp.value = p1_toWesternDigits(dateInp.value);
                }
            }
            const supIdInp = document.getElementById('pur_selectedSupplierId');
            const supNameInp = document.getElementById('pur_supplierSearchInput');
            const supInfoBtn = document.getElementById('pur_btnSupplierInfo');
            if (supIdInp && supNameInp) {
                const curSup = (data.parties || []).find(p => p.id === supIdInp.value && p.type === 'supplier');
                if (curSup && curSup.id !== 'supp_walkin') {
                    supNameInp.value = curSup.name;
                    if (supInfoBtn) supInfoBtn.classList.remove('hidden');
                } else {
                    supIdInp.value = 'supp_walkin';
                    if (!supNameInp.value.trim()) supNameInp.value = '';
                    if (supInfoBtn) supInfoBtn.classList.add('hidden');
                }
            }
            const pmSel = document.getElementById('pur_paymentMethodSelect');
            if (pmSel) {
                pmSel.innerHTML = '';
                const methods = (data.paymentMethods && data.paymentMethods.length)
                    ? data.paymentMethods
                    : [{ id: 'cash', name: 'دفع كاش' }, { id: 'debt', name: 'على الحساب' }];
                methods.forEach(pm => {
                    const opt = document.createElement('option');
                    opt.value = pm.id;
                    opt.textContent = pm.name;
                    pmSel.appendChild(opt);
                });
            }
            window.pur_renderItems();
        };

        window.pur_handleSupplierSearch = function(val) {
            const rawVal = (val || '').trim();
            const query = rawVal.toLowerCase();
            const box = document.getElementById('pur_supplierDropdown');
            if (!box) return;

            const data = window.pur_getStore();
            const suppliers = (data.parties || []).filter(p => p.type === 'supplier' && p.id !== 'supp_walkin');
            const matches = suppliers.filter(s =>
                query.length === 0 || s.name.toLowerCase().includes(query)
            ).slice(0, 8);

            const idInp = document.getElementById('pur_selectedSupplierId');
            const infoBtn = document.getElementById('pur_btnSupplierInfo');
            const curSup = idInp ? suppliers.find(s => s.id === idInp.value) : null;
            const matchesCur = curSup && (window.normalizeArabicName ? window.normalizeArabicName(rawVal) === window.normalizeArabicName(curSup.name) : rawVal.toLowerCase() === curSup.name.trim().toLowerCase());
            if (infoBtn) infoBtn.classList.toggle('hidden', !matchesCur);
            if (!matchesCur && idInp && rawVal.length === 0) idInp.value = 'supp_walkin';

            box.innerHTML = '';
            matches.forEach(s => {
                const row = document.createElement('div');
                row.className = 'px-3.5 py-2.5 border-b border-slate-100 hover:bg-sky-50 cursor-pointer flex items-center text-xs';
                row.innerHTML = `<span class="font-extrabold text-[#0284C7] block truncate">${p1_highlightSearchText(s.name, query)}</span>`;
                row.onmousedown = (e) => e.preventDefault();
                row.onclick = () => {
                    if (idInp) idInp.value = s.id;
                    const inp = document.getElementById('pur_supplierSearchInput');
                    if (inp) inp.value = s.name;
                    if (infoBtn) infoBtn.classList.remove('hidden');
                    box.classList.add('hidden');
                };
                box.appendChild(row);
            });

            const isExisting = window.isDuplicateName
                ? (window.isDuplicateName(suppliers, rawVal) || window.normalizeArabicName(rawVal) === window.normalizeArabicName('مورد عام / نقدي'))
                : matches.some(s => s.name.trim().toLowerCase() === query);

            if (rawVal.length > 0 && !isExisting) {
                const addRow = document.createElement('div');
                addRow.className = 'px-3.5 py-2.5 hover:bg-sky-50 text-[#0284C7] cursor-pointer text-xs font-extrabold border-t border-slate-100';
                addRow.innerHTML = `+ إضافة مورد: "<strong>${window.escapeHtml(rawVal)}</strong>"`;
                addRow.onmousedown = (e) => e.preventDefault();
                addRow.onclick = () => {
                    box.classList.add('hidden');
                    window.pur_openNewSupplierModal('', rawVal);
                };
                box.appendChild(addRow);
            }

            box.classList.remove('hidden');
        };

        window.pur_openSupplierReadOnlyModal = function(supId = '') {
            const targetId = supId || document.getElementById('pur_selectedSupplierId')?.value;
            const data = window.pur_getStore();
            const sup = (data.parties || []).find(p => p.id === targetId && p.type === 'supplier');
            if (!sup || sup.id === 'supp_walkin') return;
            document.getElementById('pur_supInfoName').value = sup.name || '';
            document.getElementById('pur_supInfoPhone').value = p1_toWesternDigits(sup.phone || '');
            document.getElementById('pur_supInfoAddress').value = sup.address || '';
            document.getElementById('pur_supInfoBalance').textContent = p1_formatMoney(sup.balance || 0);
            document.getElementById('pur_supInfoNotes').value = sup.notes || '';
            document.getElementById('pur_supplierInfoModal')?.classList.remove('hidden');
        };

        window.pur_saveSupplierInfoEdits = function() {
            const targetId = document.getElementById('pur_selectedSupplierId')?.value;
            const data = window.pur_getStore();
            const sup = (data.parties || []).find(p => p.id === targetId && p.type === 'supplier');
            if (!sup || sup.id === 'supp_walkin') return;
            const name = p1_toWesternDigits((document.getElementById('pur_supInfoName')?.value || '').trim());
            const phone = p1_toWesternDigits((document.getElementById('pur_supInfoPhone')?.value || '').trim());
            const address = (document.getElementById('pur_supInfoAddress')?.value || '').trim();
            const notes = (document.getElementById('pur_supInfoNotes')?.value || '').trim();
            if (!name) {
                if (typeof p1_showToast === 'function') p1_showToast('يرجى إدخال اسم المورد', 'error');
                return;
            }
            if (window.isDuplicateName && window.isDuplicateName((data.parties || []).filter(p => p.type === 'supplier'), name, sup.id)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            sup.name = name;
            sup.phone = phone;
            sup.address = address;
            sup.notes = notes;
            data.hasUnsavedChanges = true;
            window.unifiedSaveData();
            const inp = document.getElementById('pur_supplierSearchInput');
            if (inp) inp.value = sup.name;
            if (typeof window.p2_initSuppliers === 'function') window.p2_initSuppliers();
            window.pur_closeSupplierReadOnlyModal();
            if (typeof p1_showToast === 'function') p1_showToast(`تم حفظ تعديلات المورد (${sup.name}) بنجاح`);
        };

        window.pur_closeSupplierReadOnlyModal = function() {
            document.getElementById('pur_supplierInfoModal')?.classList.add('hidden');
        };

        window.pur_handleProductSearch = function(val) {
            const rawVal = p1_toWesternDigits((val || '').trim());
            const query = rawVal.toLowerCase();
            const box = document.getElementById('pur_productDropdown');
            if (!box) return;

            const data = window.pur_getStore();
            const matches = (data.products || []).filter(p =>
                query.length === 0 || p.name.toLowerCase().includes(query) || (p.code && p.code.toLowerCase().includes(query))
            ).slice(0, 8);

            box.innerHTML = '';
            matches.forEach(p => {
                const row = document.createElement('div');
                row.className = 'px-3.5 py-2.5 border-b border-slate-100 hover:bg-sky-50 cursor-pointer flex items-center justify-between text-xs';
                row.innerHTML = `
                    <span class="font-extrabold text-[#0284C7] truncate">${p1_highlightSearchText(p.name, query)}</span>
                    <span class="text-slate-500 font-mono shrink-0" dir="ltr">متاح: ${p1_formatMoney(p.stockQuantity ?? 0)} | ${p1_formatMoney(p.costPrice ?? 0)}</span>
                `;
                row.onmousedown = (e) => e.preventDefault();
                row.onclick = () => {
                    pur_selectProduct(p);
                    box.classList.add('hidden');
                };
                box.appendChild(row);
            });

            if (rawVal.length > 0 && matches.length === 0) {
                const addRow = document.createElement('div');
                addRow.className = 'px-3.5 py-2.5 hover:bg-sky-50 text-[#0284C7] cursor-pointer text-xs font-extrabold';
                addRow.innerHTML = `+ إضافة منتج: "<strong>${window.escapeHtml(rawVal)}</strong>"`;
                addRow.onmousedown = (e) => e.preventDefault();
                addRow.onclick = () => {
                    box.classList.add('hidden');
                    p1_openQuickSampleItemModal(rawVal);
                };
                box.appendChild(addRow);
            }

            box.classList.remove('hidden');
        };

        window.pur_addItem = function() {
            const prodId = document.getElementById('pur_selectedProductId')?.value;
            if (!prodId) { if (typeof p1_showToast === 'function') p1_showToast('يرجى اختيار صنف من القائمة أولاً', 'error'); return; }
            const line = pur_readLine();
            if (!line) {
                p1_showToast('يرجى إدخال كمية ومعامل تحويل موجبَين وتكلفة صالحة', 'error');
                return;
            }
            const data = window.pur_getStore();
            const prod = (data.products || []).find(p => p.id === prodId);
            if (!prod) return;
            const existing = window.pur_items.find(it => it.productId === prodId && it.price === line.price && it.stockPerUnit === line.stockPerUnit);
            const merged = existing && pur_calculateLine(existing.quantity + line.quantity, line.stockPerUnit, line.price);
            if (merged) {
                Object.assign(existing, merged);
            } else {
                window.pur_items.push({
                    productId: prod.id,
                    name: prod.name,
                    unit: prod.unit || 'وحدة',
                    ...line
                });
            }
            pur_resetItemInputs();
            window.pur_renderItems();
        };

        window.pur_removeItem = async function(idx) {
            if (!(await window.appConfirm('هل أنت متأكد من الحذف؟ لا يمكن التراجع عن هذه العملية'))) return;
            window.pur_items.splice(idx, 1);
            window.pur_renderItems();
        };

        function pur_isCardViewActive() {
            return window.pur_viewMode === 'cards' || (window.pur_viewMode === 'auto' && window.innerWidth <= 768);
        }

        window.pur_toggleViewMode = function() {
            window.pur_setViewMode(pur_isCardViewActive() ? 'table' : 'cards');
        };

        window.pur_setViewMode = function(mode) {
            window.pur_viewMode = mode === 'auto' || mode === 'cards' ? mode : 'table';
            const useCards = pur_isCardViewActive();
            const toggleBtn = document.getElementById('pur_btnToggleViewMode');
            if (toggleBtn) {
                toggleBtn.textContent = useCards ? 'جدول' : 'بطاقات';
            }
            window.pur_renderItems(false);
        };

        window.pur_updateLineStockPerUnit = function(input, index) {
            const item = window.pur_items[index];
            if (!item) return;
            const line = pur_calculateLine(item.quantity, p1_parseDecimalInput(input.value), item.price);
            input.setAttribute('aria-invalid', String(!line));
            const details = input.closest('[data-pur-line-stock]');
            details.querySelector('[data-stock-qty]').textContent = line ? p1_formatMoney(line.stockQty) : '—';
            details.querySelector('[data-unit-cost]').textContent = line ? pur_unitCostFormat.format(line.unitCost) : '—';
            if (line) Object.assign(item, line);
        };

        window.pur_fillFullPaymentAmount = function() {
            const total = Math.round(window.pur_items.reduce((s, it) => s + (it.total || 0), 0) * 100) / 100;
            const paidInp = document.getElementById('pur_paidInput');
            if (!paidInp) return;
            paidInp.value = String(total);
            window.pur_updatePaymentStatusBar();
        };

        window.pur_updatePaymentStatusBar = function() {
            const bar = document.getElementById('pur_paymentStatusBar');
            const textEl = document.getElementById('pur_paymentStatusText');
            if (!bar || !textEl) return;
            const total = Math.round(window.pur_items.reduce((s, it) => s + (it.total || 0), 0) * 100) / 100;
            const paidText = (document.getElementById('pur_paidInput')?.value || '').trim();
            const parsed = p1_parseDecimalInput(paidText);
            if (total <= 0) {
                bar.className = 'pur_payment_status_bar is-neutral';
                textEl.textContent = 'بانتظار إضافة الأصناف';
                return;
            }
            if (!paidText || !Number.isFinite(parsed) || parsed < 0) {
                bar.className = 'pur_payment_status_bar is-neutral';
                textEl.textContent = 'بانتظار إدخال المبلغ المدفوع';
                return;
            }
            const paid = Math.round(parsed * 100) / 100;
            const diff = Math.round((total - paid) * 100) / 100;
            if (diff > 0) {
                bar.className = 'pur_payment_status_bar is-debt';
                textEl.innerHTML = `متبقي للمورد (دين علينا): <bdi dir="ltr" lang="en">${p1_formatMoney(diff)}</bdi>`;
            } else if (diff === 0) {
                bar.className = 'pur_payment_status_bar is-neutral';
                textEl.innerHTML = 'مسددة بالكامل: <bdi dir="ltr" lang="en">0</bdi>';
            } else {
                const overpay = Math.abs(diff);
                bar.className = 'pur_payment_status_bar is-credit';
                textEl.innerHTML = `رصيد لنا عند المورد (دفعة زائدة): <bdi dir="ltr" lang="en">${p1_formatMoney(overpay)}</bdi>`;
            }
        };

        window.pur_renderItems = function(updatePaid = true) {
            const cont = document.getElementById('pur_itemsContainer');
            const totEl = document.getElementById('pur_totalDisplay');
            const total = Math.round(window.pur_items.reduce((s, it) => s + (it.total || 0), 0) * 100) / 100;
            if (totEl) totEl.textContent = `${p1_formatMoney(total)}`;
            window.pur_updatePaymentStatusBar();
            if (!cont) return;
            if (window.pur_items.length === 0) {
                cont.innerHTML = '<div class="text-center text-slate-500 py-6 font-semibold">لا توجد أصناف في فاتورة المشتريات</div>';
                return;
            }
            const purTrashSvg = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';
            const stockDetails = (it, idx) => `<div data-pur-line-stock class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-800">
                <label>عدد الوحدات بالعبوة
                    <input type="text" inputmode="decimal" lang="en" dir="ltr" value="${it.stockPerUnit}" data-pur-line-factor oninput="pur_updateLineStockPerUnit(this, ${idx})" class="p1_western_num w-16 px-1 text-center aria-[invalid=true]:border-rose-500">
                </label>
                <span>للمخزون <bdi data-stock-qty>${p1_formatMoney(it.stockQty)}</bdi></span>
                <span>تكلفة الوحدة <bdi data-unit-cost>${pur_unitCostFormat.format(it.unitCost)}</bdi></span>
            </div>`;
            if (pur_isCardViewActive()) {
                cont.innerHTML = '<div class="app-card-list grid gap-2.5">' + window.pur_items.map((it, idx) => `
                    <div class="pur_item_card rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <div class="min-w-0 flex-1 font-extrabold text-[#0F172A] text-[15px] leading-snug truncate">${window.escapeHtml(it.name)}</div>
                            <div class="flex items-center gap-2 shrink-0">
                                <span class="font-mono font-extrabold text-[#0284C7] text-base" dir="ltr" lang="en">${p1_formatMoney(it.total)}</span>
                                <button type="button" onclick="window.pur_removeItem(${idx})" class="w-8 h-8 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 inline-flex items-center justify-center shadow-xs transition shrink-0" title="حذف الصنف" aria-label="حذف الصنف">${purTrashSvg}</button>
                            </div>
                        </div>
                        <div data-pur-line-stock class="pur_item_card_meta grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-center">
                            <div class="min-w-0 flex flex-col items-center gap-1">
                                <span class="text-[11px] font-bold text-slate-600 leading-tight">وحدات العبوة</span>
                                <bdi class="font-mono font-extrabold text-slate-800 text-xs leading-8" dir="ltr" lang="en">${p1_formatMoney(it.stockPerUnit)}</bdi>
                            </div>
                            <div class="min-w-0 flex flex-col items-center gap-1">
                                <span class="text-[11px] font-bold text-slate-600 leading-tight">للمخزون</span>
                                <bdi data-stock-qty class="font-mono font-extrabold text-sky-800 text-xs leading-8" dir="ltr" lang="en">${p1_formatMoney(it.stockQty)}</bdi>
                            </div>
                            <div class="min-w-0 flex flex-col items-center gap-1">
                                <span class="text-[11px] font-bold text-slate-600 leading-tight">تكلفة الوحدة</span>
                                <bdi data-unit-cost class="font-mono font-extrabold text-slate-800 text-xs leading-8" dir="ltr" lang="en">${pur_unitCostFormat.format(it.unitCost)}</bdi>
                            </div>
                        </div>
                    </div>
                `).join('') + '</div>';
            } else {
                cont.innerHTML = `<table class="app-data-table w-full text-sm text-right">
                    <thead class="bg-slate-100 text-slate-700 font-bold">
                        <tr><th class="p-2 min-w-[160px]">الصنف</th><th class="p-2">كمية الشراء</th><th class="p-2">سعر شراء العبوة</th><th class="p-2">الإجمالي</th><th class="p-2 w-14 text-center" style="width:56px;">إجراء</th></tr>
                    </thead>
                    <tbody>` + window.pur_items.map((it, idx) => `
                        <tr class="border-b border-slate-100">
                            <td class="p-2 font-bold">${window.escapeHtml(it.name)}${stockDetails(it, idx)}</td>
                            <td class="p-2 font-mono"><bdi>${pur_unitCostFormat.format(it.quantity)}</bdi></td>
                            <td class="p-2 font-mono"><bdi>${pur_unitCostFormat.format(it.price)}</bdi></td>
                            <td class="p-2 font-mono font-bold text-[#0284C7]"><bdi>${p1_formatMoney(it.total)}</bdi></td>
                            <td class="p-2 text-center"><button type="button" onclick="window.pur_removeItem(${idx})" class="w-8 h-8 mx-auto rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 inline-flex items-center justify-center shadow-xs transition" title="حذف الصنف" aria-label="حذف الصنف">${purTrashSvg}</button></td>
                        </tr>
                    `).join('') + '</tbody></table>';
            }
        };

        window.pur_resetForm = function() {
            window.pur_items = [];
            const notes = document.getElementById('pur_notesInput');
            if (notes) notes.value = '';
            const supId = document.getElementById('pur_selectedSupplierId');
            const supInp = document.getElementById('pur_supplierSearchInput');
            const supInfoBtn = document.getElementById('pur_btnSupplierInfo');
            const paidInp = document.getElementById('pur_paidInput');
            if (supId) supId.value = 'supp_walkin';
            if (supInp) supInp.value = '';
            if (supInfoBtn) supInfoBtn.classList.add('hidden');
            pur_resetItemInputs();
            if (paidInp) paidInp.value = '';
            window.pur_renderItems();
        };

        window.pur_savePurchaseInvoice = async function(autoPrint = false) {
            if (window.pur_items.length === 0) {
                if (typeof p1_showToast === 'function') p1_showToast('يرجى إضافة صنف واحد على الأقل', 'error');
                return;
            }
            const invalidPackSize = document.querySelector('#pur_itemsContainer [data-pur-line-factor][aria-invalid="true"]');
            if (invalidPackSize) {
                p1_showToast('يرجى تصحيح عدد الوحدات بالعبوة قبل الحفظ', 'error');
                invalidPackSize.focus();
                return;
            }
            const data = window.pur_getStore();
            if (!Array.isArray(data.products)) data.products = [];
            if (!Array.isArray(data.invoices)) data.invoices = [];
            if (!Array.isArray(data.parties)) data.parties = [];

            const total = Math.round(window.pur_items.reduce((s, it) => s + (it.total || 0), 0) * 100) / 100;
            const paidInp = document.getElementById('pur_paidInput');
            const paidText = (paidInp?.value || '').trim();
            const parsedPaid = p1_parseDecimalInput(paidText);
            if (!paidText || !Number.isFinite(parsedPaid) || parsedPaid < 0) {
                if (typeof window.appAlert === 'function') {
                    window.appAlert('يرجى إدخال المبلغ المدفوع أولاً (أو إدخال 0 لتسجيلها بالآجل)', 'error');
                } else if (typeof p1_showToast === 'function') {
                    p1_showToast('يرجى إدخال المبلغ المدفوع أولاً', 'error');
                }
                if (paidInp) paidInp.focus();
                return;
            }
            const paid = Math.round(parsedPaid * 100) / 100;
            const paymentMethod = document.getElementById('pur_paymentMethodSelect')?.value || 'cash';
            const supId = document.getElementById('pur_selectedSupplierId')?.value || 'supp_walkin';
            const typedSupName = (document.getElementById('pur_supplierSearchInput')?.value || '').trim();
            const matchedSup = data.parties.find(p => p.id === supId && p.type === 'supplier');
            const isRegisteredSup = matchedSup && matchedSup.id !== 'supp_walkin' &&
                (!typedSupName || (window.normalizeArabicName ? window.normalizeArabicName(typedSupName) === window.normalizeArabicName(matchedSup.name) : typedSupName.toLowerCase() === matchedSup.name.trim().toLowerCase()));
            const sup = isRegisteredSup
                ? matchedSup
                : { id: 'supp_walkin', name: typedSupName || 'مورد عام / نقدي' };

            const diffCheck = Math.round((total - paid) * 100) / 100;
            if (diffCheck !== 0 && !isRegisteredSup) {
                const msg = diffCheck > 0
                    ? 'لا يمكن تسجيل فاتورة شراء بالآجل أو بدفع جزئي لمورد عام / نقدي. يرجى اختيار مورد مسجل أولاً.'
                    : 'لا يمكن تسجيل رصيد دائن (دفعة زائدة) لمورد عام / نقدي. يرجى اختيار مورد مسجل أولاً.';
                if (typeof window.appAlert === 'function') window.appAlert(msg, 'error');
                else if (typeof p1_showToast === 'function') p1_showToast(msg, 'error');
                document.getElementById('pur_supplierSearchInput')?.focus();
                return;
            }

            // Wallet Overdraft Protection: allow credit/debt (آجل) or negative balance ONLY for Cash (كاش)
            const isDebt = typeof p1_isDebtPaymentMethod === 'function' ? p1_isDebtPaymentMethod(paymentMethod) : (paymentMethod === 'debt');
            const isCash = typeof p1_isCashWallet === 'function' ? p1_isCashWallet(paymentMethod) : (paymentMethod === 'cash');
            if (paid > 0 && !isDebt && !isCash && typeof p1_getWalletCurrentBalance === 'function') {
                const bal = p1_getWalletCurrentBalance(paymentMethod);
                if (paid > bal + 0.0001) {
                    if (typeof p1_showToast === 'function') p1_showToast(`رصيد المحفظة / البنك غير كافٍ لإتمام الشراء (المتاح: ${bal})`, 'error');
                    return;
                }
            }

            const products = new Map(data.products.map(prod => [prod.id, prod]));
            if (window.pur_items.some(it => !products.has(it.productId))) {
                p1_showToast('أحد أصناف الفاتورة غير متاح في المخزون. يرجى إزالته وإعادة اختياره.', 'error');
                return;
            }
            const deficits = new Map();
            for (const item of window.pur_items) {
                const prod = products.get(item.productId);
                const oldQty = p1_parseFloat(prod.stockQuantity, 0);
                if (oldQty < 0 && !deficits.has(prod.id)) deficits.set(prod.id, { product: prod, oldQty });
                prod.stockQuantity = Math.round((oldQty + p1_getPurchaseStockQty(item)) * 100) / 100;
                if (item.price > 0) prod.costPrice = item.unitCost;
            }

            const diff = Math.round((total - paid) * 100) / 100;
            if (sup.id !== 'supp_walkin' && sup.id !== 'cust_walkin') {
                sup.balance = Math.round(((parseFloat(sup.balance) || 0) + diff) * 100) / 100;
            }

            const now = new Date();
            const normDate = typeof p1_getWesternDateString === 'function' ? p1_getWesternDateString(now) : '2026-11-29';
            const chosenDate = (document.getElementById('pur_dateInput')?.value || normDate).slice(0, 10);
            const normItems = window.pur_items.map(it => ({
                ...it,
                id: it.productId || '',
                qty: it.quantity,
                unitPrice: it.price,
                cost: it.unitCost,
                costPrice: it.unitCost
            }));
            const pmUsed = (paid > 0 && isDebt) ? 'cash' : paymentMethod;
            const newPurId = 'PUR_' + Date.now();
            data.invoices.unshift({
                id: newPurId,
                type: 'purchase',
                partyId: sup.id,
                partyName: sup.name,
                customerName: sup.name,
                date: chosenDate,
                time: typeof p1_getWesternTimeString === 'function' ? p1_getWesternTimeString(now) : '12:00:00',
                timestamp: now.getTime(),
                items: normItems,
                servicesText: normItems.map(it => `${it.name} (${it.quantity})`).join(' + '),
                subtotal: total,
                discount: 0,
                totalAmount: total,
                total: total,
                paidAmount: paid,
                paid: paid,
                remaining: Math.max(0, Math.round((total - paid) * 100) / 100),
                paymentMethod: pmUsed,
                wallet: pmUsed,
                notes: document.getElementById('pur_notesInput')?.value.trim() || ''
            });

            window.unifiedSaveData();
            window.pur_resetForm();
            await window.pur_initAndRender();
            const successMessage = 'تم حفظ فاتورة المشتريات وتحديث المخزون بنجاح';
            const notices = [...deficits.values()].map(({ product, oldQty }) => {
                const message = `تم خصم النقص السابق (${Math.abs(oldQty)}) من الكمية المشتراة ليصبح الرصيد الفعلي (${product.stockQuantity})`;
                return deficits.size === 1 ? message : `${product.name} — ${message}`;
            });
            p1_showToast([successMessage, ...notices].join('\n'), notices.length ? 'stock' : null);
            if (autoPrint && typeof window.p4_printSavedInvoice === 'function') {
                window.p4_printSavedInvoice(newPurId);
            }
        };

        window.pur_openNewSupplierModal = function(editSupId = '', prefillName = '') {
            const m = document.getElementById('pur_newSupplierModal');
            if (!m) return;
            const titleEl = document.getElementById('pur_supModalTitle');
            const idEl = document.getElementById('pur_editSupplierId');
            const n = document.getElementById('pur_newSupName');
            const ph = document.getElementById('pur_newSupPhone');
            const d = document.getElementById('pur_newSupDebt');
            const nt = document.getElementById('pur_newSupNotes');
            const data = window.pur_getStore();
            const existing = editSupId ? (data.parties || []).find(p => p.id === editSupId && p.type === 'supplier') : null;
            if (existing) {
                if (titleEl) titleEl.textContent = `تعديل بيانات المورد: ${existing.name}`;
                if (idEl) idEl.value = existing.id;
                if (n) n.value = existing.name || '';
                if (ph) ph.value = p1_toWesternDigits(existing.phone || '');
                if (d) d.value = p1_toWesternDigits(existing.balance ?? 0);
                if (nt) nt.value = existing.notes || '';
            } else {
                if (titleEl) titleEl.textContent = 'إضافة مورد جديد';
                if (idEl) idEl.value = '';
                if (n) n.value = String(prefillName || '').trim();
                if (ph) ph.value = '';
                if (d) d.value = '';
                if (nt) nt.value = '';
            }
            m.classList.remove('hidden');
            setTimeout(() => (prefillName ? ph : n)?.focus(), 50);
        };

        window.pur_closeNewSupplierModal = function() {
            document.getElementById('pur_newSupplierModal')?.classList.add('hidden');
        };

        window.pur_saveNewSupplier = async function() {
            const editId = (document.getElementById('pur_editSupplierId')?.value || '').trim();
            const name = (document.getElementById('pur_newSupName')?.value || '').trim();
            const phone = (document.getElementById('pur_newSupPhone')?.value || '').trim();
            const debtVal = p1_parseFloat(document.getElementById('pur_newSupDebt')?.value, 0);
            const notes = (document.getElementById('pur_newSupNotes')?.value || '').trim();
            if (!name) {
                if (typeof p1_showToast === 'function') p1_showToast('يرجى إدخال اسم المورد', 'error');
                return;
            }
            const data = window.pur_getStore();
            if (!Array.isArray(data.parties)) data.parties = [];
            if (window.isDuplicateName && window.isDuplicateName(data.parties.filter(p => p.type === 'supplier'), name, editId || null)) {
                window.appAlert('هذا الاسم مسجل مسبقاً في النظام ولا يمكن تكراره', 'error');
                return;
            }
            let targetId = editId;
            if (editId) {
                if (!(await window.appConfirm('تحذير: هل توافق على حفظ التعديلات على بيانات المورد؟'))) return;
                const sup = data.parties.find(p => p.id === editId && p.type === 'supplier');
                if (sup) {
                    sup.name = name;
                    sup.phone = p1_toWesternDigits(phone);
                    sup.balance = Math.round(debtVal * 100) / 100;
                    sup.notes = notes;
                }
            } else {
                const initialDebt = Math.max(0, debtVal);
                targetId = 'SUP_' + Date.now();
                const todayStr = typeof p1_getWesternDateString === 'function' ? p1_getWesternDateString(new Date()) : '2026-12-01';
                data.parties.push({
                    id: targetId,
                    name,
                    type: 'supplier',
                    phone: p1_toWesternDigits(phone),
                    notes,
                    initialBalance: initialDebt,
                    balance: Math.round(initialDebt * 100) / 100,
                    payments: [],
                    createdAt: Date.now(),
                    createdDate: todayStr
                });
            }
            window.unifiedSaveData();
            window.pur_closeNewSupplierModal();
            const supIdInp = document.getElementById('pur_selectedSupplierId');
            const supNameInp = document.getElementById('pur_supplierSearchInput');
            const supInfoBtn = document.getElementById('pur_btnSupplierInfo');
            if (supIdInp && targetId) supIdInp.value = targetId;
            if (supNameInp) supNameInp.value = name;
            if (supInfoBtn && targetId) supInfoBtn.classList.remove('hidden');
            await window.pur_initAndRender();
            if (typeof window.p2_initSuppliers === 'function') window.p2_initSuppliers();
            if (typeof p1_showToast === 'function') p1_showToast(editId ? `تم تعديل بيانات المورد "${name}"` : `تمت إضافة المورد "${name}" بنجاح`);
        };

        /* =========================================================
           الشاشة الرئيسية (Home Dashboard - #view-home)
           ========================================================= */
        window.home_renderDashboard = function() {
            try {
                const data = window.storeData || (typeof p1_appData !== 'undefined' ? p1_appData : {}) || {};
                const todayStr = typeof p1_getWesternDateString === 'function'
                    ? p1_getWesternDateString(new Date())
                    : new Date().toISOString().slice(0, 10);
                const toEn = (v) => (typeof p1_toWesternDigits === 'function' ? p1_toWesternDigits(String(v ?? '')) : String(v ?? ''));
                const fmtMoney = (v) => (typeof p1_formatMoney === 'function' ? p1_formatMoney(v) : String(Math.round((Number(v) || 0) * 100) / 100));
                const normType = (t) => (t === 'بيع' || t === 'sale' || !t) ? 'sale' : ((t === 'شراء' || t === 'purchase') ? 'purchase' : t);
                const normDate = (d) => toEn(d).slice(0, 10);

                const todaySales = (data.invoices || []).reduce((sum, inv) => {
                    if (inv && normType(inv.type) === 'sale' && normDate(inv.date) === todayStr) {
                        return sum + p1_parseFloat(inv.totalAmount ?? inv.total, 0);
                    }
                    return sum;
                }, 0);

                const openTables = (data.p1_tables || []).filter(
                    t => t && t.order && Array.isArray(t.order.items) && t.order.items.length > 0
                ).length;

                const lowStock = (data.products || []).filter(
                    p => p && !p.isComposite && (p1_parseFloat(p.stockQuantity, 0) <= p1_parseFloat(p.minAlertQty, 5))
                ).length;

                const totalDebts = (data.parties || []).reduce((sum, p) => {
                    if (p && p.type === 'customer' && p1_parseFloat(p.balance, 0) > 0) {
                        return sum + p1_parseFloat(p.balance, 0);
                    }
                    return sum;
                }, 0);

                const elSales = document.getElementById('homeKpiTodaySales');
                const elTables = document.getElementById('homeKpiOpenTables');
                const elLow = document.getElementById('homeKpiLowStock');
                const elDebts = document.getElementById('homeKpiTotalDebts');
                if (elSales) elSales.textContent = fmtMoney(todaySales);
                if (elTables) elTables.textContent = toEn(openTables);
                if (elLow) elLow.textContent = toEn(lowStock);
                if (elDebts) elDebts.textContent = fmtMoney(totalDebts);
            } catch (e) {
                console.error('home_renderDashboard:', e);
            }
        };

        window.home_goDirectSale = function() {
            if (typeof window.navigateTo === 'function') window.navigateTo('p1_sale');
            setTimeout(() => {
                if (typeof window.syncModuleFromLocalStore === 'function' && typeof p1_appData !== 'undefined') {
                    p1_appData = window.syncModuleFromLocalStore(p1_appData);
                }
                if (typeof p1_switchToDirectSale === 'function') p1_switchToDirectSale();
            }, 0);
        };

        window.home_goCustomers = function() {
            if (typeof window.navigateTo === 'function') window.navigateTo('p2');
        };

        window.home_goPurchase = function() {
            if (typeof window.navigateTo === 'function') window.navigateTo('p1_purchase');
        };

        window.home_goExpenses = function() {
            if (typeof window.navigateTo === 'function') window.navigateTo('p3_expenses');
        };

        window.home_goReports = function() {
            if (typeof window.navigateTo === 'function') window.navigateTo('p4_reports');
        };

        window.home_openQuickTableModal = function() {
            const modal = document.getElementById('homeQuickTableModal');
            const grid = document.getElementById('homeQuickTablesGrid');
            if (!modal || !grid) return;

            const data = window.storeData || (typeof p1_appData !== 'undefined' ? p1_appData : {}) || {};
            const tables = Array.isArray(data.p1_tables) ? data.p1_tables : [];
            const toEn = (v) => (typeof p1_toWesternDigits === 'function' ? p1_toWesternDigits(String(v ?? '')) : String(v ?? ''));
            const fmtMoney = (v) => (typeof p1_formatMoney === 'function' ? p1_formatMoney(v) : String(Math.round((Number(v) || 0) * 100) / 100));

            if (tables.length === 0) {
                grid.innerHTML = '<div class="col-span-full text-center text-slate-500 py-6 font-semibold">لا توجد طاولات مسجلة</div>';
            } else {
                grid.innerHTML = tables.map(tbl => {
                    const items = (tbl.order && Array.isArray(tbl.order.items)) ? tbl.order.items : [];
                    const isOpen = items.length > 0;
                    const subtotal = items.reduce((s, it) => s + (p1_parseFloat(it.price, 0) * p1_parseFloat(it.qty ?? it.quantity, 1)), 0);
                    const badgeCls = isOpen ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700';
                    const cardCls = isOpen ? 'border-amber-300 bg-amber-50/40 hover:bg-amber-50' : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40';
                    const statusText = isOpen ? `مفتوحة (${toEn(items.length)}) • ${fmtMoney(subtotal)}` : 'متاحة';
                    return `<button type="button" onclick="window.home_selectQuickTable('${String(tbl.id).replace(/'/g, "\\'")}')" class="home-table-btn rounded-xl border ${cardCls} p-3 text-right transition flex flex-col justify-between gap-2 shadow-2xs">
                        <span class="font-semibold text-slate-900 text-sm truncate w-full">${String(tbl.name || tbl.id).replace(/</g, '&lt;')}</span>
                        <span class="text-[11px] px-2 py-0.5 rounded-full font-semibold ${badgeCls} inline-block w-fit">${statusText}</span>
                    </button>`;
                }).join('');
            }
            modal.classList.remove('hidden');
        };

        window.home_closeQuickTableModal = function() {
            document.getElementById('homeQuickTableModal')?.classList.add('hidden');
        };

        window.home_selectQuickTable = function(tableId) {
            window.home_closeQuickTableModal();
            if (typeof window.navigateTo === 'function') window.navigateTo('p1_sale');
            setTimeout(() => {
                if (typeof window.syncModuleFromLocalStore === 'function' && typeof p1_appData !== 'undefined') {
                    p1_appData = window.syncModuleFromLocalStore(p1_appData);
                }
                if (typeof p1_selectTable === 'function') p1_selectTable(tableId);
            }, 0);
        };

        let _homeCalcExpr = '';
        function _homeFormatCalcExpr(expr) {
            return String(expr || '')
                .replace(/\*/g, ' × ')
                .replace(/\//g, ' ÷ ')
                .replace(/\+/g, ' + ')
                .replace(/(?!^)-/g, ' - ')
                .replace(/\s+/g, ' ')
                .trim();
        }
        function _homeCalcEvaluate(expr) {
            let clean = String(expr || '').trim().replace(/[+\-*/.\s]+$/, '');
            if (!clean || !/^[0-9+\-*/().\s]+$/.test(clean)) return null;
            try {
                const res = Function(`"use strict"; return (${clean})`)();
                if (typeof res === 'number' && Number.isFinite(res)) {
                    return String(Math.round(res * 10000) / 10000);
                }
            } catch (e) {}
            return null;
        }
        function _homeUpdateCalcDisplay() {
            const exprEl = document.getElementById('homeCalcExprLine');
            const previewEl = document.getElementById('homeCalcDisplay');
            if (exprEl) exprEl.textContent = _homeCalcExpr ? _homeFormatCalcExpr(_homeCalcExpr) : '0';
            if (previewEl) {
                if (!_homeCalcExpr) {
                    previewEl.textContent = '0';
                } else {
                    const live = _homeCalcEvaluate(_homeCalcExpr);
                    previewEl.textContent = live !== null ? live : '0';
                }
            }
        }
        window.home_openCalculatorModal = function() {
            _homeUpdateCalcDisplay();
            document.getElementById('homeCalculatorModal')?.classList.remove('hidden');
        };
        window.home_closeCalculatorModal = function() {
            document.getElementById('homeCalculatorModal')?.classList.add('hidden');
        };
        window.home_calcClear = function() {
            _homeCalcExpr = '';
            _homeUpdateCalcDisplay();
        };
        window.home_calcBackspace = function() {
            _homeCalcExpr = _homeCalcExpr.slice(0, -1);
            _homeUpdateCalcDisplay();
        };
        window.home_calcInput = function(ch) {
            const ops = ['+', '-', '*', '/'];
            if (ops.includes(ch)) {
                if (!_homeCalcExpr && ch !== '-') return;
                if (ops.includes(_homeCalcExpr.slice(-1))) {
                    _homeCalcExpr = _homeCalcExpr.slice(0, -1) + ch;
                    _homeUpdateCalcDisplay();
                    return;
                }
            }
            _homeCalcExpr += ch;
            _homeUpdateCalcDisplay();
        };
        window.home_calcEval = function() {
            if (!_homeCalcExpr) return;
            const res = _homeCalcEvaluate(_homeCalcExpr);
            _homeCalcExpr = res !== null ? res : '';
            _homeUpdateCalcDisplay();
        };
