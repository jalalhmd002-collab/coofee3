        // === STRICT DATA PERSISTENCE GUARD ===
        window.__allowExplicitReset = false;
        window.hasMeaningfulStoreData = function(obj) {
            if (!obj || typeof obj !== 'object') return false;
            return (
                (Array.isArray(obj.products) && obj.products.length > 0) ||
                (Array.isArray(obj.invoices) && obj.invoices.length > 0) ||
                (Array.isArray(obj.parties) && obj.parties.some(party => party &&
                    (party.id !== 'cust_walkin' && party.id !== 'supp_walkin' || party.balance || party.payments?.length))) ||
                (Array.isArray(obj.p1_tables) && obj.p1_tables.some(t => t && t.order && Array.isArray(t.order.items) && t.order.items.length > 0)) ||
                (Array.isArray(obj.salaries) && obj.salaries.length > 0) ||
                (Array.isArray(obj.expenses) && obj.expenses.length > 0) ||
                (Array.isArray(obj.deposits) && obj.deposits.length > 0) ||
                (Array.isArray(obj.damaged) && obj.damaged.length > 0) ||
                (Array.isArray(obj.stockAdjustments) && obj.stockAdjustments.length > 0) ||
                (Array.isArray(obj.workerLeaves) && obj.workerLeaves.length > 0) ||
                (Array.isArray(obj.partners) && obj.partners.length > 0)
            );
        };

        function canReplaceStoreWithEmptyCatalog(incoming, existing) {
            return incoming?._catalogExplicitlyEmptied === true &&
                Array.isArray(incoming.products) && incoming.products.length === 0 &&
                !window.hasMeaningfulStoreData({ ...existing, products: [] });
        }

        const p1_STORAGE_KEY = 'ABU_HAZEM_COMMERCIAL_STORE_CLEAN_V3';
        const p1_IDB_NAME = 'ABU_HAZEM_COMMERCIAL_IDB';
        const p1_IDB_STORE = 'commercial_store_data';
        const p1_BACKUP_SNAPSHOT_KEY = 'ABU_HAZEM_COMMERCIAL_STORE_AUTO_SNAPSHOT_V3';
        const p1_EMERGENCY_RESTORE_KEY = 'ABU_HAZEM_COMMERCIAL_STORE_EMERGENCY_DATA_V3';
        const restorePointsKey = 'POS_SECURE_RESTORE_POINTS';

        const p1_FIREBASE_CONFIG = null;
        const UNIFIED_FIREBASE_CONFIG_CACHE_KEY = 'UNIFIED_FIREBASE_CONFIG_V1';
        let unifiedFirebaseConfigCache = null;
        let unifiedFirebaseConfigPromise = null;

        window.getUnifiedFirebaseConfig = async function() {
            if (unifiedFirebaseConfigCache) return unifiedFirebaseConfigCache;
            if (unifiedFirebaseConfigPromise) return unifiedFirebaseConfigPromise;

            unifiedFirebaseConfigPromise = (async () => {
                try {
                    const cachedRaw = sessionStorage.getItem(UNIFIED_FIREBASE_CONFIG_CACHE_KEY);
                    if (cachedRaw) {
                        const parsed = JSON.parse(cachedRaw);
                        if (parsed && typeof parsed === 'object' && parsed.apiKey && parsed.projectId) {
                            unifiedFirebaseConfigCache = parsed;
                            return parsed;
                        }
                    }
                } catch (e) {}

                try {
                    if (typeof window !== 'undefined' && window.location?.protocol === 'file:') {
                        return null;
                    }
                    const response = await fetch('/api/firebase-config', {
                        method: 'GET',
                        headers: { 'Accept': 'application/json' }
                    });
                    if (!response.ok) return null;
                    const config = await response.json();
                    if (!config || typeof config !== 'object' || !config.apiKey || !config.projectId) {
                        return null;
                    }
                    unifiedFirebaseConfigCache = config;
                    try {
                        sessionStorage.setItem(UNIFIED_FIREBASE_CONFIG_CACHE_KEY, JSON.stringify(config));
                    } catch (e) {}
                    return config;
                } catch (e) {
                    return null;
                } finally {
                    unifiedFirebaseConfigPromise = null;
                }
            })();

            return unifiedFirebaseConfigPromise;
        };

        const zainaAppName = 'مقهى زينة';
        const autoRestorePointLimit = 5;
        const manualRestorePointLimit = 8;
        const zainaLegacyAppNames = new Set([
            'مقهى زينة — نظام الإدارة والكاشير',
            'الربع الأول - نقطة البيع والطاولات'
        ]);

        const p1_defaultData = {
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
            p1_tables: [
                { id: 'p1_tbl_1', name: 'طاولة 1', order: null },
                { id: 'p1_tbl_2', name: 'طاولة 2', order: null },
                { id: 'p1_tbl_3', name: 'طاولة 3', order: null },
                { id: 'p1_tbl_4', name: 'طاولة 4', order: null }
            ],
            hasUnsavedChanges: false,
            importedBackupFileName: '',
            _lastUpdated: 0
        };

        window.storeData = JSON.parse(JSON.stringify(p1_defaultData));

        window.isStoredItemLinkedToProduct = function(item, product) {
            if (!item || !product?.id) return false;
            const itemProductId = item.productId || item.id;
            if (itemProductId) return itemProductId === product.id;
            // Older invoices could record just the catalog name.
            return !Object.hasOwn(item, 'productId') && typeof item.name === 'string' &&
                item.name.trim().toLowerCase() === String(product.name || '').trim().toLowerCase();
        };

        window.preserveProductInvoiceItems = function(data, product) {
            const readNumber = value => {
                const text = window.toWesternDigitsGlobal(value).trim().replace(/,/g, '').replace(/[،٫]/g, '.');
                const number = text ? Number(text) : NaN;
                return Number.isFinite(number) ? number : undefined;
            };
            for (const invoice of data.invoices || []) {
                if (!Array.isArray(invoice.items)) continue;
                const type = String(invoice.type || '').trim().toLowerCase();
                const isPurchase = type === 'purchase' || type === 'شراء';
                for (const item of invoice.items) {
                    if (!window.isStoredItemLinkedToProduct(item, product)) continue;
                    const quantity = readNumber(item.quantity) ?? readNumber(item.qty);
                    const lineTotal = readNumber(item.total);
                    const inferredPrice = quantity > 0 && lineTotal !== undefined ? lineTotal / quantity : undefined;
                    const unitPrice = readNumber(item.unitPrice) ?? readNumber(item.price) ?? inferredPrice ??
                        readNumber(isPurchase ? product.costPrice : product.salePrice);
                    const costPrice = readNumber(item.costPrice) ?? readNumber(item.cost) ??
                        (isPurchase ? unitPrice : readNumber(product.costPrice));

                    if (!String(item.name || '').trim()) item.name = product.name;
                    if (unitPrice !== undefined && readNumber(item.unitPrice) === undefined) item.unitPrice = unitPrice;
                    if (unitPrice !== undefined && readNumber(item.price) === undefined) item.price = unitPrice;
                    if (costPrice !== undefined && readNumber(item.costPrice) === undefined) item.costPrice = costPrice;
                    if (lineTotal === undefined && quantity !== undefined && unitPrice !== undefined) {
                        item.total = Math.round(quantity * unitPrice * 100) / 100;
                    }
                }
            }
        };

        function uniqueStoreRecords(records) {
            const seen = new Set();
            return records.filter(record => {
                const id = record?.id;
                if (id == null || id === '') return true;
                if (seen.has(id)) return false;
                seen.add(id);
                return true;
            });
        }

        function compactStoreData(source) {
            // Work on a copy so live references and legacy readers keep their existing shape.
            const data = JSON.parse(JSON.stringify(source));
            const compactRecord = (record, aliases = []) => {
                if (!record || typeof record !== 'object') return;
                for (const key of ['name', 'partyName', 'customerName', 'employeeName', 'productName', 'jobTitle', 'notes', 'note', 'reason']) {
                    if (typeof record[key] === 'string') record[key] = record[key].trim();
                }
                for (const [canonical, alias] of aliases) {
                    if (record[alias] === record[canonical]) delete record[alias];
                }
            };
            for (const key of ['invoices', 'expenses', 'deposits', 'stockAdjustments', 'damaged', 'salaries', 'workerLeaves']) {
                if (!Array.isArray(data[key])) continue;
                data[key] = uniqueStoreRecords(data[key]);
                data[key].forEach(record => compactRecord(record));
            }
            for (const invoice of Array.isArray(data.invoices) ? data.invoices : []) {
                compactRecord(invoice, [['paymentMethod', 'wallet'], ['totalAmount', 'total'], ['paidAmount', 'paid'], ['partyName', 'customerName']]);
                if (!Array.isArray(invoice?.items)) continue;
                invoice.items.forEach(item => compactRecord(item, [['quantity', 'qty'], ['unitPrice', 'price'], ['costPrice', 'cost']]));
            }
            const parties = Array.isArray(data.parties) ? data.parties : [];
            for (const party of parties) {
                compactRecord(party);
                if (!Array.isArray(party?.payments)) continue;
                party.payments = uniqueStoreRecords(party.payments);
                party.payments.forEach(payment => compactRecord(payment));
            }
            for (const partner of Array.isArray(data.partners) ? data.partners : []) {
                compactRecord(partner);
                if (!Array.isArray(partner?.withdrawals)) continue;
                partner.withdrawals = uniqueStoreRecords(partner.withdrawals);
                partner.withdrawals.forEach(withdrawal => compactRecord(withdrawal));
            }
            // Some older exports contained only the per-employee payroll history.
            if (!Array.isArray(data.salaries)) {
                const legacySalaries = parties.flatMap(party =>
                    Array.isArray(party?.salaryPayments)
                        ? party.salaryPayments.filter(Boolean).map(payment => ({ employeeId: party.id, ...payment }))
                        : []
                );
                if (legacySalaries.length) data.salaries = uniqueStoreRecords(legacySalaries);
            }
            for (const party of parties) {
                if (party?.type === 'employee') delete party.salaryPayments;
            }
            if (Array.isArray(data.processedMobileCloudBatches)) {
                data.processedMobileCloudBatches = [...new Set(data.processedMobileCloudBatches)];
            }
            return data;
        }

        function serializeStoreData(data) {
            return JSON.stringify(compactStoreData(data));
        }

        let p1_appData = window.storeData;
        let p1_idbDatabase = null;
        let p1_idbWriteChain = Promise.resolve();
        let p1_firestoreDb = null;
        let p1_firestoreFunctions = null;
        let p1_cloudUser = null;
        let p1_cloudSaveTimer = null;

        function p1_openCommercialIDB() {
            return new Promise((resolve) => {
                if (!window.indexedDB) return resolve(null);
                const req = indexedDB.open(p1_IDB_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(p1_IDB_STORE)) {
                        db.createObjectStore(p1_IDB_STORE);
                    }
                };
                req.onsuccess = (e) => {
                    p1_idbDatabase = e.target.result;
                    resolve(p1_idbDatabase);
                };
                req.onerror = () => resolve(null);
            });
        }

        function p1_syncToIndexedDB(data) {
            const json = typeof data === 'string' ? data : serializeStoreData(data);
            const write = p1_idbWriteChain.then(async () => {
                const db = p1_idbDatabase || await p1_openCommercialIDB();
                if (!db) return false;
                return new Promise((resolve, reject) => {
                    const tx = db.transaction(p1_IDB_STORE, 'readwrite');
                    tx.oncomplete = () => resolve(true);
                    tx.onabort = () => reject(tx.error);
                    tx.objectStore(p1_IDB_STORE).put(json, 'main_store_backup');
                });
            }).catch(err => {
                console.warn('IndexedDB write error:', err);
                return false;
            });
            p1_idbWriteChain = write;
            return write;
        }

        async function p1_restoreFromIndexedDB() {
            try {
                const db = p1_idbDatabase || await p1_openCommercialIDB();
                if (!db) return null;
                return new Promise((resolve) => {
                    const tx = db.transaction(p1_IDB_STORE, 'readonly');
                    const req = tx.objectStore(p1_IDB_STORE).get('main_store_backup');
                    req.onsuccess = () => {
                        if (!req.result) return resolve(null);
                        try { resolve(JSON.parse(req.result)); } catch (e) { resolve(null); }
                    };
                    req.onerror = () => resolve(null);
                });
            } catch (err) {
                return null;
            }
        }

        window.escapeHtml = function(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };

        window.toWesternDigitsGlobal = function(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/[٠-٩]/g, d => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
                .replace(/[۰-۹]/g, d => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
        };
        window.toEnDigits = window.toWesternDigitsGlobal;

        window.normalizeArabicName = function(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .trim()
                .replace(/\s+/g, ' ')
                .replace(/[أإآ]/g, 'ا')
                .replace(/ة/g, 'ه')
                .replace(/ى/g, 'ي')
                .toLowerCase();
        };

        window.isDuplicateName = function(list, name, excludeId = null) {
            const target = window.normalizeArabicName(name);
            if (!target || !Array.isArray(list)) return false;
            return list.some(item => {
                if (!item || (excludeId && item.id === excludeId)) return false;
                return window.normalizeArabicName(item.name) === target;
            });
        };

        // Normalize numeric and phone fields before app handlers read their values.
        (function enforceWesternInputValues() {
            const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
            if (!desc || !desc.set || !desc.get) return;
            const fieldKind = (el) => {
                if (el.type === 'tel') return 'phone';
                if (el.type === 'number') return 'number';
                if (el.type !== 'text' && el.type !== 'search') return '';
                const names = [el.id, el.name].map(name => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2'));
                if (el.inputMode === 'tel' || names.some(name => /phone|mobile|(?:^|[^a-z])tel(?:[^a-z]|$)/i.test(name)) ||
                    /^059/.test(window.toWesternDigitsGlobal(el.placeholder).trim())) return 'phone';
                if (/^(decimal|numeric)$/i.test(el.inputMode) ||
                    names.some(name => /numeric|amount|qty|quantity|price|discount|share|capital/i.test(name))) return 'number';
                return '';
            };
            const sanitize = (str, kind) => {
                const value = window.toWesternDigitsGlobal(str);
                if (kind === 'phone') return (value.startsWith('+') ? '+' : '') + value.replace(/[^0-9]/g, '');
                if (kind === 'number') {
                    return value
                        .replace(/,(?=[\d,]*[.٫])/g, '')
                        .replace(/[,٫]/g, '.')
                        .replace(/[^0-9.]/g, '')
                        .replace(/\..*/, decimal => '.' + decimal.slice(1).replace(/\./g, ''));
                }
                return value;
            };
            // Keep the native calendar and show its ISO value when the field is idle.
            const syncDateDisplay = (el) => {
                if (el.type !== 'date' || !el.isConnected) return;
                let frame = el.parentElement;
                if (!frame.classList.contains('app-date-field')) {
                    frame = document.createElement('span');
                    frame.className = 'app-date-field';
                    frame.dir = 'ltr';
                    el.before(frame);
                    frame.append(el);
                }
                frame.dataset.isoDate = desc.get.call(el);
            };
            const setDirection = (el, kind) => {
                if (el.type === 'date' && el.lang !== 'en') el.lang = 'en';
                if ((kind || el.type === 'date' || el.getAttribute('lang') === 'en') && el.dir !== 'ltr') el.dir = 'ltr';
            };

            Object.defineProperty(HTMLInputElement.prototype, 'value', {
                configurable: true,
                enumerable: desc.enumerable,
                get: desc.get,
                set: function(v) {
                    const kind = fieldKind(this);
                    setDirection(this, kind);
                    const next = v == null ? '' : String(v);
                    desc.set.call(this, kind || this.type === 'date' || this.getAttribute('lang') === 'en' ? sanitize(next, kind) : next);
                    syncDateDisplay(this);
                }
            });
            document.addEventListener('DOMContentLoaded', () => {
                document.querySelectorAll('input').forEach(el => {
                    setDirection(el, fieldKind(el));
                    syncDateDisplay(el);
                });
            });
            document.addEventListener('change', e => syncDateDisplay(e.target), true);
            document.addEventListener('input', (e) => {
                const el = e.target;
                if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
                const kind = el.tagName === 'INPUT' ? fieldKind(el) : '';
                setDirection(el, kind);
                syncDateDisplay(el);
                const current = el.value;
                const next = sanitize(current, kind);
                if (next === current) return;
                const start = el.selectionStart;
                const end = el.selectionEnd;
                el.value = next;
                if (start !== null && end !== null) {
                    el.setSelectionRange(sanitize(current.slice(0, start), kind).length, sanitize(current.slice(0, end), kind).length);
                }
            }, true);

            // Native number inputs can reject pasted or typed text before input fires.
            document.addEventListener('beforeinput', (e) => {
                if (e.target.type !== 'number' || !e.cancelable || e.data == null) return;
                let next = sanitize(e.data, 'number');
                if (e.target.value.includes('.')) next = next.replace('.', '');
                if (next === e.data) return;
                e.preventDefault();
                if (next) document.execCommand('insertText', false, next);
            }, true);
            document.addEventListener('paste', (e) => {
                const el = e.target;
                if (el.tagName !== 'INPUT' || el.readOnly || el.disabled || !e.clipboardData) return;
                const kind = fieldKind(el);
                if (!kind) return;
                const text = e.clipboardData.getData('text/plain');
                const next = sanitize(text, kind);
                if (next === text) return;
                e.preventDefault();
                if (!next) return;
                if (el.type === 'number') {
                    document.execCommand('insertText', false, next);
                    return;
                }
                el.setRangeText(next, el.selectionStart, el.selectionEnd, 'end');
                el.dispatchEvent(new Event('input', { bubbles: true }));
            }, true);
        })();

        window.__openBrandedDialog = function({ title, message, type = 'info', isConfirm = false, onConfirm = null }) {
            return new Promise((resolve) => {
                const modal = document.getElementById('unifiedAppDialogModal');
                const titleEl = document.getElementById('unifiedAppDialogTitle');
                const msgEl = document.getElementById('unifiedAppDialogMessage');
                const badgeEl = document.getElementById('unifiedAppDialogBadge');
                const okBtn = document.getElementById('unifiedAppDialogConfirmBtn');
                const cancelBtn = document.getElementById('unifiedAppDialogCancelBtn');
                const closeBtn = document.getElementById('unifiedAppDialogCloseBtn');
                if (!modal || !okBtn || !cancelBtn) {
                    if (isConfirm && typeof onConfirm === 'function') onConfirm();
                    resolve(true);
                    return;
                }

                const isDanger = (type === 'error' || type === 'danger' || /حذف|تحذير|إلغاء/.test(String(message || '')));
                if (titleEl) titleEl.textContent = title || (isConfirm ? 'تأكيد الإجراء' : 'تنبيه النظام');
                if (msgEl) msgEl.textContent = window.toWesternDigitsGlobal(message || '');
                if (badgeEl) {
                    badgeEl.className = isDanger
                        ? 'w-8 h-8 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center font-extrabold text-sm'
                        : 'w-8 h-8 rounded-xl bg-sky-50 text-[#0284C7] border border-sky-200 flex items-center justify-center font-extrabold text-sm';
                    badgeEl.textContent = isDanger ? '!' : 'i';
                }

                okBtn.textContent = isConfirm ? 'تأكيد' : 'حسناً';
                okBtn.className = isDanger && isConfirm
                    ? 'flex-1 h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold transition'
                    : 'flex-1 h-[42px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-extrabold transition';
                cancelBtn.classList.toggle('hidden', !isConfirm);

                const cleanup = (result) => {
                    modal.classList.add('hidden');
                    okBtn.onclick = null;
                    cancelBtn.onclick = null;
                    if (closeBtn) closeBtn.onclick = null;
                    modal.onclick = null;
                    document.removeEventListener('keydown', onKey);
                    resolve(result);
                };

                const onKey = (e) => {
                    if (e.key === 'Escape') cleanup(false);
                };

                okBtn.onclick = () => {
                    cleanup(true);
                    if (typeof onConfirm === 'function') onConfirm();
                };
                cancelBtn.onclick = () => cleanup(false);
                if (closeBtn) closeBtn.onclick = () => cleanup(false);
                modal.onclick = (e) => { if (e.target === modal) cleanup(false); };
                document.addEventListener('keydown', onKey);

                modal.classList.remove('hidden');
                setTimeout(() => okBtn.focus(), 30);
            });
        };

        window.appAlert = function(msg, type = 'info') {
            return window.__openBrandedDialog({
                title: type === 'error' ? 'تنبيه خطأ' : 'تنبيه النظام',
                message: msg,
                type,
                isConfirm: false
            });
        };

        window.appConfirm = function(msg, onConfirm) {
            return window.__openBrandedDialog({
                title: 'تأكيد الإجراء',
                message: msg,
                type: 'warning',
                isConfirm: true,
                onConfirm
            });
        };

        window.normalizePaymentMethodId = function(pm) {
            const s = String(pm || '').trim();
            if (s === 'bank') return 'bank_palestine';
            if (s === 'wallet') return 'jawwal_pay';
            return s || 'cash';
        };

        window.getInvoiceWalletAmount = function(invoice, walletId) {
            const norm = window.normalizePaymentMethodId;
            const paid = Number(invoice.paidAmount ?? invoice.paid) || 0;
            const split = invoice.legacyPayments;
            if (split && typeof split === 'object' && !Array.isArray(split)) {
                const tenders = Object.entries(split).map(([key, amount]) => [norm(key), Number(amount)]);
                const total = tenders.reduce((sum, [, amount]) => sum + amount, 0);
                if (tenders.every(([, amount]) => Number.isFinite(amount) && amount >= 0) && Math.abs(total - paid) < 0.005) {
                    return tenders.reduce((sum, [key, amount]) => sum + (key === norm(walletId) ? amount : 0), 0);
                }
            }
            return norm(invoice.paymentMethod || invoice.wallet) === norm(walletId) ? paid : 0;
        };

        window.getPartyPaymentDirection = function(party, payment) {
            if (party.type === 'customer') return payment.type === 'payout' ? -1 : 1;
            if (party.type !== 'supplier' || ['debt_increase', 'credit_note'].includes(payment.type)) return 0;
            return payment.type === 'receipt_in' ? -1 : 1;
        };

        function recordCustomerReceipt(customer, receipt) {
            if (!Array.isArray(customer.payments)) customer.payments = [];
            customer.payments.push(receipt);
            const balance = parseFloat(window.toWesternDigitsGlobal(customer.balance).replace(/,/g, '').replace(/[،٫]/g, '.')) || 0;
            customer.balance = Math.round((balance - receipt.amount) * 100) / 100;
            customer.balanceUpdatedAt = receipt.timestamp;
        }

        window.getPayrollWalletDirection = function(entry) {
            if (entry.legacyConsumptionType === 'worker_price' || ['payment_in', 'cafe_funding'].includes(entry.type)) return -1;
            return entry.type === 'deduction' ? 0 : 1;
        };

        window.getWalletCurrentBalance = function(walletId, dataObj) {
            const data = dataObj || (typeof p1_appData !== 'undefined' ? p1_appData : null);
            if (!data) return 0;
            const normPm = window.normalizePaymentMethodId;
            const targetId = normPm(walletId);
            const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

            const fromSales = (data.invoices || [])
                .filter(i => i.type === 'sale')
                .reduce((s, i) => s + window.getInvoiceWalletAmount(i, targetId), 0);

            let fromCustPayments = 0;
            (data.parties || []).filter(p => p.type === 'customer').forEach(c => {
                (c.payments || []).forEach(pay => {
                    if (normPm(pay.wallet) === targetId) fromCustPayments += window.getPartyPaymentDirection(c, pay) * num(pay.amount);
                });
            });

            const fromDeposits = (data.deposits || [])
                .filter(d => normPm(d.wallet) === targetId)
                .reduce((s, d) => s + num(d.amount), 0);

            const toPurchases = (data.invoices || [])
                .filter(i => i.type === 'purchase')
                .reduce((s, i) => s + window.getInvoiceWalletAmount(i, targetId), 0);

            let toSuppPayments = 0;
            (data.parties || []).filter(p => p.type === 'supplier').forEach(sp => {
                (sp.payments || []).forEach(pay => {
                    if (normPm(pay.wallet) === targetId) toSuppPayments += window.getPartyPaymentDirection(sp, pay) * num(pay.amount);
                });
            });

            const toExpenses = (data.expenses || [])
                .filter(e => normPm(e.wallet) === targetId)
                .reduce((s, e) => s + num(e.amount), 0);

            const toSalaries = (data.salaries || [])
                .filter(sl => normPm(sl.wallet) === targetId)
                .reduce((s, sl) => s + window.getPayrollWalletDirection(sl) * num(sl.amount), 0);

            const toPartners = (data.partners || []).reduce((sum, pt) => {
                const wSum = (pt.withdrawals || [])
                    .filter(w => normPm(w.wallet) === targetId && !w.isPartnerDeposit && w.type !== 'deposit')
                    .reduce((ws, w) => ws + num(w.amount), 0);
                return sum + wSum;
            }, 0);

            const { openingCash, cashTransfers } = data.legacyMetadata || {};
            const opening = Object.entries(openingCash || {}).reduce((sum, [key, amount]) =>
                sum + (normPm(key) === targetId ? num(amount) : 0), 0);
            const transfers = Array.isArray(cashTransfers) ? cashTransfers.reduce((sum, transfer) => {
                const direction = Number(normPm(transfer.toMethod) === targetId) - Number(normPm(transfer.fromMethod) === targetId);
                return sum + direction * num(transfer.amount);
            }, 0) : 0;
            return Math.round((opening + transfers + fromSales + fromCustPayments + fromDeposits
                - toPurchases - toSuppPayments - toExpenses - toSalaries - toPartners) * 100) / 100;
        };

        window.__unifiedFirebase = window.__unifiedFirebase || {
            app: null,
            auth: null,
            db: null,
            authSdk: null,
            fsSdk: null,
            user: null,
            initPromise: null,
            authListeners: [],
            writeChain: Promise.resolve(),
            saveTimer: null,
            lastSavedSignature: null,
            pendingSave: null,
            hydratedUid: null,
            cloudHadMeaningfulData: false
        };
        const cloudCleanupDates = new Map();
        const cloudChunkGracePeriod = 86400000;

        window.onUnifiedFirebaseAuth = function(cb) {
            if (typeof cb !== 'function') return;
            window.__unifiedFirebase.authListeners.push(cb);
            if (window.__unifiedFirebase.initPromise && window.__unifiedFirebase.auth) {
                try { cb(window.__unifiedFirebase.user); } catch (e) {}
            }
        };

        window.unifiedReadCloudChunks = async function(uid) {
            const uf = window.__unifiedFirebase;
            if (!uf || !uf.db || !uf.fsSdk || !uid) return null;
            const manRef = uf.fsSdk.doc(uf.db, 'zaina_cafe_stores', uid);
            // A sync can retire the old generation while another device is fetching it.
            for (let attempt = 0; attempt < 2; attempt++) {
                const manSnap = await uf.fsSdk.getDoc(manRef);
                if (!manSnap.exists()) return null;
                const man = manSnap.data();
                let payload = man.payload;
                if (typeof payload !== 'string') {
                    const generation = man.generation != null ? String(man.generation).trim() : '';
                    const chunkCount = Number(man.chunkCount);
                    if (!generation || !Number.isSafeInteger(chunkCount) || chunkCount < 1) return null;
                    const refs = Array.from({ length: chunkCount }, (_, idx) =>
                        uf.fsSdk.doc(uf.db, 'zaina_cafe_stores', uid, 'appDataChunks', `${generation}_${idx}`)
                    );
                    const snaps = await Promise.all(refs.map(ref => uf.fsSdk.getDoc(ref)));
                    if (snaps.some(snap => !snap.exists() || typeof snap.data()?.payload !== 'string')) continue;
                    payload = snaps.map(snap => snap.data().payload).join('');
                }
                const parsed = JSON.parse(payload);
                const manLastUpdated = typeof man.lastUpdated?.toMillis === 'function'
                    ? man.lastUpdated.toMillis()
                    : (Number(man.lastUpdated) || 0);
                parsed._lastUpdated = Math.max(Number(parsed._lastUpdated) || 0, manLastUpdated);
                return parsed;
            }
            throw new Error('Cloud backup has missing chunks.');
        };

        async function deleteCloudChunks(uf, refs) {
            for (let i = 0; i < refs.length; i += 450) {
                const batch = uf.fsSdk.writeBatch(uf.db);
                refs.slice(i, i + 450).forEach(ref => batch.delete(ref));
                await batch.commit();
            }
        }

        async function writeCloudSnapshot(uid, jsonStr) {
            const uf = window.__unifiedFirebase;
            const { fsSdk, db } = uf;
            const enc = new TextEncoder();
            const chunks = [];
            let cur = '';
            let bytes = 0;
            for (const ch of jsonStr) {
                const b = enc.encode(ch).length;
                if (cur && bytes + b > 700000) {
                    chunks.push(cur);
                    cur = '';
                    bytes = 0;
                }
                cur += ch;
                bytes += b;
            }
            if (cur || chunks.length === 0) chunks.push(cur);

            const now = Date.now();
            const generation = `v2_${now}_${Math.random().toString(36).slice(2, 8)}`;
            const chunkRef = (version, index) => fsSdk.doc(db, 'zaina_cafe_stores', uid, 'appDataChunks', `${version}_${index}`);
            const refs = chunks.map((_, index) => chunkRef(generation, index));
            let attemptedChunks = 0;
            try {
                // Bound the byte size of each commit as well as the document count.
                for (let i = 0; i < chunks.length; i += 12) {
                    const batch = fsSdk.writeBatch(db);
                    const group = chunks.slice(i, i + 12);
                    attemptedChunks += group.length;
                    group.forEach((payload, offset) => batch.set(refs[i + offset], { payload }));
                    await batch.commit();
                }
            } catch (err) {
                try { await deleteCloudChunks(uf, refs.slice(0, attemptedChunks)); } catch (cleanupError) {
                    console.warn('Unpublished cloud chunk cleanup failed:', cleanupError);
                }
                throw err;
            }
            const manifestRef = fsSdk.doc(db, 'zaina_cafe_stores', uid);
            const previous = await fsSdk.runTransaction(db, async transaction => {
                const snapshot = await transaction.get(manifestRef);
                if (Date.now() - now >= cloudChunkGracePeriod) throw new Error('Staged cloud backup expired.');
                const prior = snapshot.exists() ? snapshot.data() : null;
                transaction.set(manifestRef, { generation, chunkCount: chunks.length, lastUpdated: Date.now() });
                return prior;
            });
            try {
                if (typeof previous?.generation === 'string' && Number.isSafeInteger(previous.chunkCount) && previous.chunkCount > 0) {
                    await deleteCloudChunks(uf, Array.from({ length: previous.chunkCount }, (_, index) => chunkRef(previous.generation, index)));
                }
                const day = Math.floor(now / cloudChunkGracePeriod);
                if (cloudCleanupDates.get(uid) === day) return;
                cloudCleanupDates.set(uid, day);
                const collection = fsSdk.collection(db, 'zaina_cafe_stores', uid, 'appDataChunks');
                const documentId = fsSdk.documentId();
                const cutoff = String(now - cloudChunkGracePeriod);
                const [legacy, staged] = await Promise.all([
                    fsSdk.getDocs(fsSdk.query(collection, fsSdk.where(documentId, '<', cutoff))),
                    fsSdk.getDocs(fsSdk.query(collection, fsSdk.where(documentId, '>=', 'v2_'), fsSdk.where(documentId, '<', `v2_${cutoff}`)))
                ]);
                const old = [...legacy.docs, ...staged.docs].flatMap(doc => {
                    const match = /^((?:v2_)?\d{13}_[a-z0-9]+)_\d+$/.exec(doc.id);
                    return match ? [{ ref: doc.ref, generation: match[1] }] : [];
                });
                for (let i = 0; i < old.length; i += 450) {
                    await fsSdk.runTransaction(db, async transaction => {
                        const active = (await transaction.get(manifestRef)).data()?.generation;
                        old.slice(i, i + 450).forEach(chunk => {
                            if (chunk.generation !== active) transaction.delete(chunk.ref);
                        });
                    });
                }
            } catch (err) {
                // A cleanup failure must not invalidate the newly published snapshot.
                console.warn('Superseded cloud chunk cleanup failed:', err);
            }
        }

        window.unifiedWriteCloudChunks = function(uid, jsonStr) {
            const uf = window.__unifiedFirebase;
            if (!uf.db || !uf.fsSdk || !uid) return Promise.reject(new Error('Cloud storage is unavailable.'));
            const data = compactStoreData(JSON.parse(jsonStr));
            const { _lastUpdated, ...content } = data;
            const signature = JSON.stringify(content);
            const write = uf.writeChain.then(async () => {
                if (uf.user?.uid !== uid) throw new Error('Cloud account changed before saving.');
                await writeCloudSnapshot(uid, JSON.stringify(data));
                uf.lastSavedSignature = { uid, signature };
            });
            uf.writeChain = write.catch(() => {});
            return write;
        };

        window.cancelScheduledCloudSave = function() {
            const uf = window.__unifiedFirebase;
            clearTimeout(uf.saveTimer);
            uf.pendingSave = null;
        };

        window.unifiedScheduleCloudSave = function(jsonStr) {
            const uf = window.__unifiedFirebase;
            if (!uf.user || !uf.db || !uf.fsSdk || (typeof p4_isResettingData !== 'undefined' && p4_isResettingData)) return;
            const uid = uf.user.uid;
            if (uf.hydratedUid !== uid) return;
            let signature;
            try {
                const parsed = compactStoreData(JSON.parse(jsonStr));
                if (!window.__allowExplicitReset && uf.cloudHadMeaningfulData && !window.hasMeaningfulStoreData(parsed)) {
                    console.warn('Blocked automatic overwrite of meaningful cloud data with empty local store.');
                    return;
                }
                const { _lastUpdated, ...content } = parsed;
                signature = JSON.stringify(content);
            } catch (e) { return; }
            if (uf.pendingSave?.uid === uid && uf.pendingSave.signature === signature) return;
            const pending = { uid, signature };
            uf.pendingSave = pending;
            clearTimeout(uf.saveTimer);
            uf.saveTimer = setTimeout(async () => {
                try {
                    await uf.writeChain;
                    if (uf.pendingSave !== pending || uf.user?.uid !== uid) return;
                    if (uf.lastSavedSignature?.uid === uid && uf.lastSavedSignature.signature === signature) return;
                    if (typeof p4_setCloudStatus === 'function') p4_setCloudStatus('جارٍ الحفظ سحابياً...', 'working');
                    await window.unifiedWriteCloudChunks(uid, jsonStr);
                    try { localStorage.setItem('ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1', uid); } catch (e) {}
                    if (typeof p1_updateCloudBadge === 'function') p1_updateCloudBadge('متزامن', 'success');
                    if (typeof p4_clearCloudError === 'function') p4_clearCloudError();
                    if (typeof p4_setCloudStatus === 'function') p4_setCloudStatus('متزامن مع Firebase', 'success');
                } catch (err) {
                    if (typeof p1_updateCloudBadge === 'function') p1_updateCloudBadge('محلي فقط', 'error');
                    if (typeof p4_reportCloudError === 'function') p4_reportCloudError('تعذر الحفظ السحابي', err);
                } finally {
                    if (uf.pendingSave === pending) uf.pendingSave = null;
                }
            }, 5000);
        };

        let unifiedFirebaseStartupPromise = null;
        function waitForUnifiedFirebaseCloud() {
            return unifiedFirebaseStartupPromise || window.initUnifiedFirebaseCloud();
        }

        window.initUnifiedFirebaseCloud = function() {
            const uf = window.__unifiedFirebase;
            if (uf.initPromise) return uf.initPromise;
            if (unifiedFirebaseStartupPromise) return unifiedFirebaseStartupPromise;
            uf.initPromise = (async () => {
                try {
                    const firebaseConfig = await window.getUnifiedFirebaseConfig();
                    if (!firebaseConfig) {
                        if (typeof p1_updateCloudBadge === 'function') p1_updateCloudBadge('متزامن', 'idle');
                        return uf;
                    }
                    const [appSdk, authSdk, fsSdk] = await Promise.all([
                        import('https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js'),
                        import('https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js'),
                        import('https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js')
                    ]);
                    const app = appSdk.getApps().find(a => a.name === '[DEFAULT]') || appSdk.initializeApp(firebaseConfig);
                    uf.app = app;
                    uf.auth = authSdk.getAuth(app);
                    uf.db = fsSdk.getFirestore(app);
                    uf.authSdk = authSdk;
                    uf.fsSdk = fsSdk;
                    p1_firestoreDb = uf.db;
                    p1_firestoreFunctions = fsSdk;

                    await new Promise(resolve => {
                        let resolved = false;
                        const finish = () => { if (!resolved) { resolved = true; resolve(); } };
                        setTimeout(finish, 1800);
                        authSdk.onAuthStateChanged(uf.auth, user => {
                            const prevUid = uf.user?.uid || null;
                            const nextUid = user?.uid || null;
                            if (prevUid !== nextUid) {
                                window.cancelScheduledCloudSave();
                                uf.lastSavedSignature = null;
                                uf.hydratedUid = null;
                                uf.cloudHadMeaningfulData = false;
                            }
                            uf.user = user;
                            p1_cloudUser = user;
                            if (typeof p1_updateCloudBadge === 'function') {
                                p1_updateCloudBadge(user ? 'متصل بالسحابة' : 'متزامن', user ? 'success' : 'idle');
                            }
                            const hadListeners = uf.authListeners.length > 0;
                            uf.authListeners.forEach(fn => {
                                try { fn(user, prevUid); } catch (e) {}
                            });
                            if (resolved && nextUid && prevUid !== nextUid && !hadListeners) {
                                window.unifiedLoadData(true).then(() => {
                                    window.dispatchEvent(new Event('unifiedDataHydrated'));
                                }).catch(() => {});
                            }
                            finish();
                        }, () => finish());
                    });
                } catch (e) {
                    if (typeof p1_updateCloudBadge === 'function') p1_updateCloudBadge('متزامن', 'idle');
                }
                return uf;
            })();
            return uf.initPromise;
        };

        function p1_scheduleCloudSave(jsonStr) {
            window.unifiedScheduleCloudSave(jsonStr);
        }

        window.getStoreRestorePoints = function() {
            try {
                const points = JSON.parse(localStorage.getItem(restorePointsKey));
                return Array.isArray(points) ? points.filter(Boolean) : [];
            } catch (e) { return []; }
        };

        function keepRecentRestorePoints(points) {
            const timestamp = point => point.timestamp || Number(String(point.id).split('_').at(-1)) || Date.parse(point.date) || 0;
            const sorted = uniqueStoreRecords(points).sort((a, b) => timestamp(b) - timestamp(a));
            const autoDates = new Set();
            let manualCount = 0;
            return sorted.filter(point => {
                if (!point.isAutoDaily) return manualCount++ < manualRestorePointLimit;
                const day = point.date || point.id;
                if (autoDates.size >= autoRestorePointLimit || autoDates.has(day)) return false;
                autoDates.add(day);
                return true;
            });
        }

        function dropOldestAutoRestorePoint(points, protectedId) {
            const index = points.findLastIndex(point => point.isAutoDaily && point.id !== protectedId);
            if (index < 0) return false;
            points.splice(index, 1);
            return true;
        }

        function writeRestorePoints(points, protectedId) {
            for (;;) {
                try {
                    localStorage.setItem(restorePointsKey, JSON.stringify(points));
                    return;
                } catch (err) {
                    if (err.name !== 'QuotaExceededError' || !dropOldestAutoRestorePoint(points, protectedId)) throw err;
                }
            }
        }

        function pruneStoredRestorePoints() {
            const existing = window.getStoreRestorePoints();
            const points = keepRecentRestorePoints(existing);
            let changed = points.length !== existing.length;
            for (const point of points) {
                const key = typeof point.data === 'string' ? 'data' : 'payload';
                try {
                    const data = JSON.parse(point[key]);
                    if (!data || typeof data !== 'object' || Array.isArray(data)) continue;
                    const compact = serializeStoreData(data);
                    if (compact === point[key]) continue;
                    point[key] = compact;
                    changed = true;
                } catch (e) {
                    // Keep legacy points that cannot be decoded by this version.
                }
            }
            if (!changed) return;
            try { writeRestorePoints(points); } catch (err) { console.warn('Restore point cleanup failed:', err); }
        }

        window.addManualStoreRestorePoint = function(point) {
            const points = keepRecentRestorePoints([{ ...point, data: serializeStoreData(window.storeData) }, ...window.getStoreRestorePoints()]);
            writeRestorePoints(points, point.id);
        };

        window.ensureDailyAutoSnapshot = function(jsonStr = serializeStoreData(window.storeData)) {
            const existing = window.getStoreRestorePoints();
            const points = keepRecentRestorePoints(existing);
            const now = new Date();
            const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            if (!points.some(point => point.isAutoDaily && point.date === today)) {
                const point = { id: `AUTO_${today}_${now.getTime()}`, date: today, isAutoDaily: true, timestamp: now.getTime(), data: jsonStr };
                try {
                    writeRestorePoints(keepRecentRestorePoints([point, ...points]), point.id);
                    return;
                } catch (err) {
                    if (err.name !== 'QuotaExceededError') return;
                }
            }
            if (points.length !== existing.length) {
                try { writeRestorePoints(points); } catch (err) { console.warn('Restore point cleanup failed:', err); }
            }
        };

        let unifiedStoreRevision = 0;
        window.applyStoreDataInPlace = function(parsed) {
            const base = JSON.parse(JSON.stringify(p1_defaultData));
            const merged = (parsed && typeof parsed === 'object') ? { ...base, ...compactStoreData(parsed) } : base;
            if (zainaLegacyAppNames.has(merged.businessName)) merged.businessName = zainaAppName;
            if (zainaLegacyAppNames.has(merged.welcomeCard?.title)) {
                merged.welcomeCard = { ...merged.welcomeCard, title: zainaAppName };
            }
            if (!Array.isArray(merged.parties) || merged.parties.length === 0) {
                merged.parties = JSON.parse(JSON.stringify(p1_defaultData.parties));
            }
            if (!merged.parties.some(p => p.id === 'cust_walkin')) {
                merged.parties.unshift(JSON.parse(JSON.stringify(p1_defaultData.parties[0])));
            }
            if (!merged.parties.some(p => p.id === 'supp_walkin')) {
                merged.parties.unshift(JSON.parse(JSON.stringify(p1_defaultData.parties[1])));
            }
            ['products', 'invoices', 'expenses', 'deposits', 'stockAdjustments', 'damaged', 'salaries', 'partners', 'workerLeaves'].forEach(k => {
                if (!Array.isArray(merged[k])) merged[k] = [];
            });
            if (!Array.isArray(merged.paymentMethods) || merged.paymentMethods.length === 0) {
                merged.paymentMethods = JSON.parse(JSON.stringify(p1_defaultData.paymentMethods));
            } else {
                const stdNames = {
                    cash: 'دفع كاش',
                    bank_palestine: 'بنك فلسطين',
                    jawwal_pay: 'جوال باي',
                    debt: 'على الحساب'
                };
                const seen = new Set();
                merged.paymentMethods = merged.paymentMethods.map(pm => {
                    const id = window.normalizePaymentMethodId(pm.id);
                    return { ...pm, id, name: stdNames[id] || pm.name };
                }).filter(pm => {
                    if (seen.has(pm.id)) return false;
                    seen.add(pm.id);
                    return true;
                });
                p1_defaultData.paymentMethods.forEach(defPm => {
                    if (!seen.has(defPm.id)) merged.paymentMethods.push({ ...defPm });
                });
            }
            merged.invoices = merged.invoices.map(inv => {
                const pm = window.normalizePaymentMethodId(inv.paymentMethod || inv.wallet || 'cash');
                const totalAmount = inv.totalAmount ?? inv.total ?? inv.totalCost ?? 0;
                const paidAmount = inv.paidAmount ?? inv.paid ?? 0;
                const partyName = inv.partyName ?? inv.customerName;
                const invoice = {
                    ...inv, paymentMethod: pm, wallet: pm, totalAmount, total: inv.total ?? totalAmount,
                    paidAmount, paid: inv.paid ?? paidAmount, partyName, customerName: inv.customerName ?? partyName
                };
                if (Array.isArray(inv.items)) {
                    invoice.items = inv.items.map(item => {
                        const quantity = item.quantity ?? item.qty;
                        const unitPrice = item.unitPrice ?? item.price;
                        const costPrice = item.costPrice ?? item.cost;
                        return {
                            ...item, quantity, qty: item.qty ?? quantity, unitPrice, price: item.price ?? unitPrice,
                            costPrice, cost: item.cost ?? costPrice
                        };
                    });
                }
                return invoice;
            });
            merged.salaries = merged.salaries.map(sl => ({ ...sl, wallet: window.normalizePaymentMethodId(sl.wallet) }));
            merged.expenses = merged.expenses.map(ex => ({ ...ex, wallet: window.normalizePaymentMethodId(ex.wallet) }));
            merged.deposits = merged.deposits.map(dp => ({ ...dp, wallet: window.normalizePaymentMethodId(dp.wallet) }));
            merged.parties = merged.parties.map(p => ({
                ...p,
                payments: Array.isArray(p.payments) ? p.payments.map(pay => ({ ...pay, wallet: window.normalizePaymentMethodId(pay.wallet) })) : []
            }));
            merged.partners = merged.partners.map(pt => ({
                ...pt,
                withdrawals: Array.isArray(pt.withdrawals) ? pt.withdrawals.map(w => ({ ...w, wallet: window.normalizePaymentMethodId(w.wallet) })) : []
            }));
            merged.products = merged.products.map(prod => ({
                ...prod,
                archived: prod.archived === true,
                sellable: prod.sellable !== false,
                options: Array.isArray(prod.options)
                    ? prod.options.map((o, idx) => ({
                        id: o.id || `opt_${Date.now()}_${idx}`,
                        label: String(o.label || '').trim(),
                        price: parseFloat(o.price) || 0
                    })).filter(o => o.label)
                    : []
            }));
            if (!Array.isArray(merged.p1_tables) || merged.p1_tables.length === 0) {
                merged.p1_tables = JSON.parse(JSON.stringify(p1_defaultData.p1_tables));
            }
            Object.keys(window.storeData).forEach(k => { delete window.storeData[k]; });
            Object.assign(window.storeData, merged);
            unifiedStoreRevision++;
            p1_appData = window.storeData;
            if (typeof p2_appData !== 'undefined') p2_appData = window.storeData;
            if (typeof p3_appData !== 'undefined') p3_appData = window.storeData;
            if (typeof p4_appData !== 'undefined') p4_appData = window.storeData;
            return window.storeData;
        };

        function readLocalStore() {
            const data = [p1_STORAGE_KEY, p1_BACKUP_SNAPSHOT_KEY, p1_EMERGENCY_RESTORE_KEY].map(key => {
                try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
            });
            const [primary, ...backups] = data;
            return {
                indexedOnly: primary?.storedInIndexedDB === true,
                data: data.filter(value => value && !value.storedInIndexedDB)
                    .sort((a, b) => (b._lastUpdated || 0) - (a._lastUpdated || 0))[0] || null
            };
        }

        function writeLocalStore(json) {
            let points;
            for (;;) {
                try {
                    localStorage.setItem(p1_STORAGE_KEY, json);
                    return true;
                } catch (err) {
                    if (err.name !== 'QuotaExceededError') return false;
                    points ??= keepRecentRestorePoints(window.getStoreRestorePoints());
                    if (!dropOldestAutoRestorePoint(points)) return false;
                    try { writeRestorePoints(points); } catch (e) { return false; }
                }
            }
        }

        window.unifiedSaveData = function({ syncCloud = true, touch = true, autoSnapshot = true } = {}) {
            if (window.storeData.products?.length > 0) delete window.storeData._catalogExplicitlyEmptied;
            if (!window.__allowExplicitReset && !window.hasMeaningfulStoreData(window.storeData)) {
                const savedStore = readLocalStore().data;
                if (window.hasMeaningfulStoreData(savedStore) && !canReplaceStoreWithEmptyCatalog(window.storeData, savedStore)) {
                    console.warn('Blocked accidental overwrite of non-empty localStorage data.');
                    return Promise.resolve(false);
                }
            }
            const revision = ++unifiedStoreRevision;
            if (touch) window.storeData._lastUpdated = Date.now();
            const jsonStr = serializeStoreData(window.storeData);
            const savedLocally = writeLocalStore(jsonStr);
            const retireOldCopies = () => {
                try {
                    localStorage.removeItem(p1_BACKUP_SNAPSHOT_KEY);
                    localStorage.removeItem(p1_EMERGENCY_RESTORE_KEY);
                } catch (e) {}
            };
            if (savedLocally) {
                retireOldCopies();
                if (autoSnapshot) window.ensureDailyAutoSnapshot(jsonStr);
            }
            const durability = p1_syncToIndexedDB(jsonStr).then(savedInIndexedDB => {
                if (!savedLocally && savedInIndexedDB && revision === unifiedStoreRevision) {
                    retireOldCopies();
                    if (writeLocalStore(jsonStr)) {
                        if (autoSnapshot) window.ensureDailyAutoSnapshot(jsonStr);
                    } else {
                        try {
                            localStorage.setItem(p1_STORAGE_KEY, JSON.stringify({ storedInIndexedDB: true, revision: `${Date.now()}_${Math.random()}` }));
                        } catch (err) {
                            // The larger IndexedDB copy is still eligible during startup reconciliation.
                            console.warn('Could not mark the IndexedDB store in localStorage:', err);
                        }
                    }
                }
                if (!savedLocally && !savedInIndexedDB) {
                    console.error('Store data could not be saved locally.');
                    if (typeof p1_showToast === 'function') {
                        p1_showToast('تعذر حفظ البيانات على هذا الجهاز. يرجى تصدير نسخة احتياطية.', 'error');
                    }
                }
                return savedLocally || savedInIndexedDB;
            });
            if (syncCloud) window.unifiedScheduleCloudSave(jsonStr);
            if (typeof p1_updateHeaderState === 'function') p1_updateHeaderState();
            if (typeof p4_updateHeaderBackupState === 'function') p4_updateHeaderBackupState();
            if (typeof window.updateUnifiedHeader === 'function') setTimeout(window.updateUnifiedHeader, 0);
            return durability;
        };

        window.__unifiedLoadPromise = null;
        let unifiedLoadVersion = 0;
        window.unifiedLoadData = function(force = false) {
            if (!force && window.__unifiedLoadPromise) return window.__unifiedLoadPromise;
            const firstLoad = !window.__unifiedLoadPromise;
            const { indexedOnly, data: localParsed } = readLocalStore();
            const waitForIndexedStore = indexedOnly || !localParsed;
            const indexedRead = p1_restoreFromIndexedDB();
            const startupRevision = unifiedStoreRevision;
            const applyInitial = data => {
                if (startupRevision === unifiedStoreRevision) window.applyStoreDataInPlace(data);
                return window.storeData;
            };
            if (firstLoad) {
                pruneStoredRestorePoints();
                // Hydrate from IndexedDB before opening screens when localStorage has no active copy.
                window.__unifiedLoadPromise = waitForIndexedStore
                    ? indexedRead.then(data => applyInitial(data || localParsed))
                    : Promise.resolve(applyInitial(localParsed));
                if (!window.__unifiedFirebase.initPromise) {
                    unifiedFirebaseStartupPromise = null;
                    window.initUnifiedFirebaseCloud();
                }
            }

            const version = ++unifiedLoadVersion;
            let revision = unifiedStoreRevision;
            let applied = firstLoad ? localParsed : undefined;
            const reconcile = async () => {
                const idbParsed = await indexedRead;
                if (firstLoad && waitForIndexedStore && unifiedStoreRevision === startupRevision + 1) {
                    applied = idbParsed || localParsed;
                    revision = unifiedStoreRevision;
                }
                const applyBest = (cloudParsed, activeUid = null) => {
                    const localBest = [localParsed, idbParsed].filter(Boolean)
                        .sort((a, b) => (b._lastUpdated || 0) - (a._lastUpdated || 0))[0] || null;
                    const candidates = [cloudParsed, localParsed, idbParsed].filter(Boolean);
                    candidates.sort((a, b) => (b._lastUpdated || 0) - (a._lastUpdated || 0));

                    let chosen = candidates[0] || null;
                    // Guard: never overwrite meaningful local data with empty cloud data
                    if (chosen === cloudParsed && !window.hasMeaningfulStoreData(cloudParsed)) {
                        if (window.hasMeaningfulStoreData(localBest) && !canReplaceStoreWithEmptyCatalog(cloudParsed, localBest)) {
                            chosen = localBest;
                        }
                    }
                    // Guard: when cloud has meaningful data, never let empty local data (even with a newer _lastUpdated) hide it
                    if (cloudParsed && window.hasMeaningfulStoreData(cloudParsed)) {
                        let localOwner = null;
                        try { localOwner = localStorage.getItem('ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1'); } catch (e) {}
                        if (!window.hasMeaningfulStoreData(localBest) || (activeUid && localOwner && localOwner !== activeUid)) {
                            chosen = cloudParsed;
                        }
                    }

                    // Ignore results superseded by another load, save, or storage event.
                    if (chosen !== applied && version === unifiedLoadVersion && revision === unifiedStoreRevision) {
                        window.applyStoreDataInPlace(chosen);
                        applied = chosen;
                        revision = unifiedStoreRevision;
                        if (chosen && chosen === cloudParsed && activeUid) {
                            const jsonStr = serializeStoreData(window.storeData);
                            writeLocalStore(jsonStr);
                            p1_syncToIndexedDB(jsonStr).catch(() => {});
                            try { localStorage.setItem('ABU_HAZEM_COMMERCIAL_CLOUD_OWNER_V1', activeUid); } catch (e) {}
                            try {
                                const { _lastUpdated, ...content } = compactStoreData(window.storeData);
                                window.__unifiedFirebase.lastSavedSignature = { uid: activeUid, signature: JSON.stringify(content) };
                            } catch (e) {}
                        }
                        if (!force) window.dispatchEvent(new Event('unifiedDataHydrated'));
                    }
                };

                if (!force) applyBest(null);
                const uf = await waitForUnifiedFirebaseCloud();
                const uid = uf.user?.uid;
                let cloudParsed = null;
                if (uid && uf.db) {
                    try {
                        cloudParsed = await window.unifiedReadCloudChunks(uid);
                        if (version !== unifiedLoadVersion || uid !== uf.user?.uid) return window.storeData;
                        uf.hydratedUid = uid;
                        uf.cloudHadMeaningfulData = Boolean(cloudParsed && window.hasMeaningfulStoreData(cloudParsed));
                        if (typeof p4_cloudHydrationComplete !== 'undefined') p4_cloudHydrationComplete = true;
                        if (typeof p4_clearCloudError === 'function') p4_clearCloudError();
                    } catch (e) {
                        cloudParsed = null;
                        if (uf.hydratedUid === uid) uf.hydratedUid = null;
                        if (typeof p4_cloudHydrationComplete !== 'undefined') p4_cloudHydrationComplete = false;
                        if (force && typeof p4_reportCloudError === 'function') {
                            p4_reportCloudError('تعذر جلب البيانات من السحابة', e);
                        }
                    }
                }
                applyBest(cloudParsed, uid);
                if (typeof p4_updateCloudAccountStatus === 'function') p4_updateCloudAccountStatus();
                return window.storeData;
            };

            const reconciliation = reconcile().catch(e => {
                console.error('unifiedLoadData:', e);
                return window.storeData;
            });
            return force ? reconciliation : window.__unifiedLoadPromise;
        };

        function p1_saveData() {
            window.unifiedSaveData();
        }

        async function p1_loadData(force = false) {
            return window.unifiedLoadData(force);
        }

        window.addEventListener('storage', async (e) => {
            if (e.key === p1_STORAGE_KEY && e.newValue) {
                try {
                    const revision = unifiedStoreRevision;
                    let parsed = JSON.parse(e.newValue);
                    if (parsed?.storedInIndexedDB) parsed = await p1_restoreFromIndexedDB();
                    if (revision !== unifiedStoreRevision) return;
                    if (parsed && typeof parsed === 'object') {
                        window.applyStoreDataInPlace(parsed);
                        if (typeof window.hydrateAllModulesFromStore === 'function') {
                            window.hydrateAllModulesFromStore(window.storeData);
                        }
                    }
                } catch (err) {}
            }
        });

        let unifiedLastFocusSyncAt = 0;
        function handleUnifiedFocusSync() {
            if (document.visibilityState === 'hidden') return;
            const now = Date.now();
            if (now - unifiedLastFocusSyncAt < 2000) return;
            unifiedLastFocusSyncAt = now;
            const prevRevision = unifiedStoreRevision;
            window.unifiedLoadData(true).then(() => {
                if (unifiedStoreRevision !== prevRevision && typeof window.hydrateAllModulesFromStore === 'function') {
                    window.hydrateAllModulesFromStore(window.storeData);
                }
            }).catch(() => {});
        }
        window.addEventListener('focus', handleUnifiedFocusSync);
        window.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') handleUnifiedFocusSync();
        });

        async function p1_initializeFirebaseCloud() {
            await waitForUnifiedFirebaseCloud();
        }

        async function p1_quickCloudSync() {
            p1_saveData();
            const uf = window.__unifiedFirebase;
            if (!uf || !uf.user || !uf.db || !uf.fsSdk) {
                p1_showToast('تم حفظ البيانات محلياً بنجاح (سجّل دخول Firebase للمزامنة السحابية)');
                return;
            }
            try {
                p1_updateCloudBadge('مزامنة...', 'idle');
                await window.unifiedWriteCloudChunks(uf.user.uid, JSON.stringify(p1_appData));
                p1_updateCloudBadge('متزامن', 'success');
                p1_showToast('تمت المزامنة السحابية والمحلية بنجاح');
            } catch (err) {
                p1_updateCloudBadge('محلي فقط', 'error');
                p1_showToast('تعذرت المزامنة السحابية؛ البيانات محفوظة محلياً', 'error');
            }
        }

        window.normalizeStoreDateStr = function(d) {
            if (!d) return '';
            const map = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9' };
            let s = String(d).replace(/[٠-٩۰-۹]/g, ch => map[ch] || ch).trim().replace(/\//g, '-');
            const dmy = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
            if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
            const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
            if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
            return s.slice(0, 10);
        };

        window.formatStoreDisplayDate = function(value) {
            const datePart = String(value ?? '').trim().split(/[T\s]/, 1)[0];
            const normalized = window.normalizeStoreDateStr(datePart);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return '--';

            const parsed = new Date(normalized + 'T00:00:00Z');
            return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === normalized
                ? normalized
                : '--';
        };

        window.normalizeImportedStoreData = function(raw) {
            const data = compactStoreData(raw || {});
            const normArr = (a) => Array.isArray(a) ? a : [];
            const normPm = window.normalizePaymentMethodId;
            data.products = normArr(data.products).map(prod => ({
                ...prod,
                archived: prod.archived === true,
                sellable: prod.sellable !== false,
                options: Array.isArray(prod.options)
                    ? prod.options.map((o, idx) => ({
                        id: o.id || `opt_${Date.now()}_${idx}`,
                        label: String(o.label || '').trim(),
                        price: parseFloat(o.price) || 0
                    })).filter(o => o.label)
                    : []
            }));
            data.invoices = normArr(data.invoices).map(inv => {
                const tRaw = String(inv.type || '').trim().toLowerCase();
                const type = (tRaw === 'شراء' || tRaw === 'purchase') ? 'purchase' : 'sale';
                const total = parseFloat(inv.totalAmount ?? inv.total ?? inv.totalCost ?? 0) || 0;
                const paid = parseFloat(inv.paidAmount ?? inv.paid ?? 0) || 0;
                const pm = normPm(inv.paymentMethod || inv.wallet || 'cash');
                const pName = inv.partyName || inv.customerName || 'زبون عابر';
                return {
                    ...inv,
                    type,
                    date: window.normalizeStoreDateStr(inv.date),
                    partyName: pName,
                    customerName: pName,
                    totalAmount: total,
                    total: total,
                    paidAmount: paid,
                    paid: paid,
                    remaining: inv.remaining != null && inv.remaining !== '' && Number.isFinite(Number(inv.remaining))
                        ? Number(inv.remaining)
                        : Math.max(0, Math.round((total - paid) * 100) / 100),
                    paymentMethod: pm,
                    wallet: pm
                };
            });
            data.salaries = normArr(data.salaries).map(sl => ({ ...sl, wallet: normPm(sl.wallet), date: window.normalizeStoreDateStr(sl.date) }));
            data.expenses = normArr(data.expenses).map(ex => ({ ...ex, wallet: normPm(ex.wallet), date: window.normalizeStoreDateStr(ex.date) }));
            data.deposits = normArr(data.deposits).map(dp => ({ ...dp, wallet: normPm(dp.wallet), date: window.normalizeStoreDateStr(dp.date) }));
            data.damaged = normArr(data.damaged).map(dm => ({ ...dm, date: window.normalizeStoreDateStr(dm.date) }));
            data.parties = normArr(data.parties).map(p => ({
                ...p,
                payments: normArr(p.payments).map(pay => ({ ...pay, wallet: normPm(pay.wallet), date: window.normalizeStoreDateStr(pay.date) }))
            }));
            data.partners = normArr(data.partners).map(pt => ({
                ...pt,
                withdrawals: normArr(pt.withdrawals).map(w => ({ ...w, wallet: normPm(w.wallet), date: window.normalizeStoreDateStr(w.date) }))
            }));
            return data;
        };

        window.hydrateAllModulesFromStore = function(data) {
            if (!data || typeof data !== 'object') return;
            try {
                if (data !== window.storeData) {
                    window.applyStoreDataInPlace(data);
                }
                if (typeof p1_renderTablesBar === 'function') p1_renderTablesBar();
                if (typeof p1_renderQuickItemsGrid === 'function') p1_renderQuickItemsGrid();
                if (typeof p2_renderDashboardStats === 'function') p2_renderDashboardStats();
                if (typeof p2_renderCustomersList === 'function') p2_renderCustomersList();
                if (typeof p3_renderInventoryList === 'function') p3_renderInventoryList();
                if (typeof p3_setHistSalariesFilter === 'function') p3_setHistSalariesFilter('all');
                if (typeof p3_refreshSalariesScreen === 'function') p3_refreshSalariesScreen();
                if (typeof window.updateUnifiedHeader === 'function') window.updateUnifiedHeader();
            } catch (e) { console.error('hydrateAllModulesFromStore error:', e); }
        };

        window.syncModuleFromLocalStore = function(targetAppObj) {
            return window.storeData;
        };
