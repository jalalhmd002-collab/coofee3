const p4_importCollections = {
    products: 'الأصناف', parties: 'الزبائن والموردون والعمال', invoices: 'الفواتير', expenses: 'المصروفات',
    deposits: 'الإيداعات', salaries: 'الرواتب', damaged: 'التالف', stockAdjustments: 'تسويات المخزون',
    partners: 'الشركاء', workerLeaves: 'إجازات العمال', p1_tables: 'الطاولات', paymentMethods: 'المحافظ'
};

const p4_importMetricLabels = {
    stockQuantity: 'كمية المخزون', costPrice: 'تكلفة الوحدة (مجموع القيم)', salePrice: 'سعر البيع (مجموع القيم)',
    balance: 'الأرصدة', creditLimit: 'سقوف الدين', totalAmount: 'إجمالي الفواتير', paidAmount: 'المدفوع من الفواتير',
    invoiceQuantity: 'كميات الفواتير', expenses: 'المصروفات', deposits: 'الإيداعات', salaries: 'الرواتب',
    damagedQuantity: 'كمية التالف', costTotal: 'تكلفة التالف', changeQty: 'فروق الجرد',
    partyPayments: 'دفعات الزبائن والموردين', withdrawals: 'مسحوبات الشركاء', capital: 'رأس المال'
};

let p4_latestImportReport = null;
let p4_importInProgress = false;

function p4_importNumber(value) {
    if (value == null || (typeof value === 'string' && !value.trim())) return null;
    if (typeof value !== 'number' && typeof value !== 'string') return NaN;
    const text = p4_toEnglishDigits(value).trim().replace(/[,٬]/g, '').replace(/[٫،]/g, '.');
    return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
}

function p4_importRecordTotals(collection, record) {
    const totals = {};
    const add = (field, value) => {
        const number = p4_importNumber(value);
        if (Number.isFinite(number)) totals[field] = (totals[field] || 0) + number;
    };
    const children = (key, field, read) => {
        if (Array.isArray(record[key])) record[key].forEach(item => { if (item) add(field, read(item)); });
    };
    switch (collection) {
        case 'products':
            ['stockQuantity', 'costPrice', 'salePrice'].forEach(key => add(key, record[key]));
            break;
        case 'parties':
            ['balance', 'creditLimit'].forEach(key => add(key, record[key]));
            children('payments', 'partyPayments', child => child.amount);
            break;
        case 'invoices':
            add('totalAmount', record.totalAmount ?? record.total ?? record.totalCost);
            add('paidAmount', record.paidAmount ?? record.paid);
            children('items', 'invoiceQuantity', child => child.quantity ?? child.qty);
            break;
        case 'expenses':
        case 'deposits':
        case 'salaries':
            add(collection, record.amount);
            break;
        case 'damaged':
            add('damagedQuantity', record.quantity);
            add('costTotal', record.costTotal);
            break;
        case 'stockAdjustments':
            add('changeQty', record.changeQty);
            break;
        case 'partners':
            add('capital', record.capital);
            children('withdrawals', 'withdrawals', child => child.amount);
            break;
    }
    return totals;
}

async function p4_runFileImport(event, importFile) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    if (p4_importInProgress || p4_isResettingData) {
        p4_showToast('انتظر انتهاء الاستيراد الحالي', 'error');
        return;
    }
    const account = p4_cloudUser || window.__unifiedFirebase?.user;
    const report = {
        file: file.name,
        date: new Date(),
        user: p4_appData.security?.username?.trim() || account?.displayName || account?.email || 'جلسة محلية',
        rows: []
    };
    p4_importInProgress = true;
    try {
        await importFile(file, report);
    } catch (error) {
        console.error('File import:', error);
        if (report.saved) report.error = 'تم حفظ البيانات، وتعذر تحديث إحدى واجهات العرض.';
        else p4_markImportFailure(report, 'تعذر إكمال استيراد الملف. تحقق من صيغته ومحتواه.');
    } finally {
        p4_importInProgress = false;
    }
    p4_showImportReport(report);
}

function p4_markImportFailure(report, reason) {
    report.error = reason;
    report.rows.forEach(row => {
        if (row.status === 'added' || row.status === 'updated' || !row.status) {
            row.status = 'rejected';
            row.reason = reason;
            delete row.applied;
        }
    });
}

function p4_getImportReportSummary(report) {
    const counts = { added: 0, updated: 0, rejected: 0, ignored: 0 };
    const totals = {};
    const accumulate = (values, column) => {
        Object.entries(values || {}).forEach(([key, value]) => {
            totals[key] ??= { source: 0, imported: 0 };
            totals[key][column] += value;
        });
    };
    for (const row of report.rows) {
        counts[row.status]++;
        accumulate(row.source, 'source');
        if (row.status === 'added' || row.status === 'updated') accumulate(row.applied, 'imported');
    }
    return { counts, totals, issues: report.rows.filter(row => row.status === 'rejected' || row.status === 'ignored') };
}

function p4_getImportReportView(report) {
    const { counts, totals, issues } = p4_getImportReportSummary(report);
    const stats = [
        ['صفوف البيانات', report.rows.length], ['سجلات جديدة', counts.added], ['سجلات محدّثة', counts.updated],
        ['مرفوضة', counts.rejected], ['متجاهلة', counts.ignored]
    ];
    const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
    return {
        metadata: [
            ['الملف', report.file], ['تاريخ ووقت الاستيراد', `${p4_getWesternDateString(report.date)} · ${p4_getWesternTimeString(report.date)}`],
            ['المستخدم', report.user]
        ],
        stats: stats.map(([label, value]) => [label, p4_formatMoney(value)]),
        metrics: Object.entries(totals).map(([key, value]) => [p4_importMetricLabels[key], ...[
            value.source, value.imported, Math.round((value.source - value.imported) * 1000000) / 1000000
        ].map(amount => number.format(amount))]),
        issues: issues.map(row => [row.group, row.number, row.status === 'rejected' ? 'مرفوض' : 'متجاهل', row.reason])
    };
}

function p4_importReportMarkup(report) {
    const { metadata, stats, metrics, issues } = p4_getImportReportView(report);
    const list = rows => rows.map(([label, value]) => `<div><dt>${label}</dt><dd><bdi>${p4_reportText(value)}</bdi></dd></div>`).join('');
    const table = (headers, rows) => `<table class="p4_import_table"><thead><tr>${headers.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(row => `<tr>${row.map(value => `<td><bdi>${p4_reportText(value)}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table>`;
    return `<article class="space-y-4" dir="rtl">
        <dl class="p4_import_metadata">${list(metadata)}</dl>
        ${report.error ? `<p class="p4_import_error" role="alert">${p4_reportText(report.error)}</p>` : ''}
        <dl class="p4_import_counts">${list(stats)}</dl>
        <section>
            <h3>مقارنة المجاميع</h3>
            ${metrics.length ? table(['الحقل', 'في الملف', 'تم استيراده', 'الفرق'], metrics) : '<p>لا توجد قيم رقمية للمقارنة.</p>'}
        </section>
        <section>
            <h3>السجلات المرفوضة والمتجاهلة</h3>
            ${issues.length ? table(['المجموعة', 'الصف', 'النتيجة', 'السبب'], issues) : '<p>لا توجد سجلات مرفوضة أو متجاهلة.</p>'}
        </section>
    </article>`;
}

function p4_showImportReport(report) {
    p4_latestImportReport = report;
    const modal = document.getElementById('p4_importReportModal');
    const body = document.getElementById('p4_importReportBody');
    if (!modal || !body) return;
    body.innerHTML = p4_importReportMarkup(report);
    document.getElementById('p4_importRejectedButton').disabled = !report.rows.some(row => row.status === 'rejected');
    modal.classList.remove('hidden');
    modal.scrollTop = 0;
    document.getElementById('p4_importReportCloseButton')?.focus({ preventScroll: true });
}

function p4_closeImportReport() {
    document.getElementById('p4_importReportModal')?.classList.add('hidden');
}

function p4_printImportReport() {
    const area = document.getElementById('unifiedPrintableArea');
    if (!area || !p4_latestImportReport) return;
    area.innerHTML = `<div dir="rtl" class="p4_import_print"><h2>تقرير ما بعد الاستيراد</h2>${p4_importReportMarkup(p4_latestImportReport)}</div>`;
    area.classList.remove('hidden');
    try {
        window.print();
    } finally {
        area.classList.add('hidden');
        area.replaceChildren();
    }
}

async function p4_buildImportPdf(report) {
    const { metadata, stats, metrics, issues } = p4_getImportReportView(report);
    const doc = await PDFLib.PDFDocument.create();
    doc.setTitle('تقرير ما بعد الاستيراد');
    doc.setSubject(report.file);
    doc.setAuthor(report.user);
    doc.setCreationDate(report.date);

    await document.fonts?.ready;
    const canvas = document.createElement('canvas');
    const width = 794;
    const height = 1123;
    const margin = 42;
    const contentWidth = width - margin * 2;
    const bottom = height - 58;
    const lineHeight = 24;
    const rowPadding = 6;
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext('2d');
    context.scale(2, 2);
    context.direction = 'rtl';
    context.textAlign = 'right';
    context.textBaseline = 'top';
    let y;

    function startPage() {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#075985';
        context.font = 'bold 25px Cairo, Tahoma, sans-serif';
        context.fillText('تقرير ما بعد الاستيراد', width - margin, margin);
        context.fillRect(margin, margin + 37, contentWidth, 2);
        y = margin + 54;
    }

    async function savePage() {
        context.fillStyle = '#475569';
        context.font = '14px Cairo, Tahoma, sans-serif';
        context.fillText(`صفحة ${doc.getPageCount() + 1}`, width - margin, height - margin + 3);
        // The browser shapes Arabic and bidirectional text before each page is embedded in the PDF.
        const image = await doc.embedJpg(canvas.toDataURL('image/jpeg', 0.92));
        const page = doc.addPage(PDFLib.PageSizes.A4);
        page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    }

    function wrap(value, maxWidth) {
        const words = p4_toEnglishDigits(value).trim().split(/\s+/);
        const lines = [];
        let line = '';
        const fits = text => context.measureText(text).width <= maxWidth;
        for (const word of words) {
            const candidate = line ? `${line} ${word}` : word;
            if (fits(candidate)) {
                line = candidate;
                continue;
            }
            if (line) lines.push(line);
            line = '';
            for (const char of word) {
                if (line && !fits(line + char)) {
                    lines.push(line);
                    line = '';
                }
                line += char;
            }
        }
        lines.push(line);
        return lines;
    }

    async function drawTable(title, headers, rows, fractions) {
        const widths = fractions.map(fraction => fraction * contentWidth);
        const font = '16px Cairo, Tahoma, sans-serif';
        const headerFont = `bold ${font}`;
        function drawRow(cells, start, count, heading) {
            const rowHeight = count * lineHeight + rowPadding * 2;
            let x = width - margin;
            context.font = heading ? headerFont : font;
            context.strokeStyle = '#cbd5e1';
            for (const [index, columnWidth] of widths.entries()) {
                if (heading) {
                    context.fillStyle = '#e0f2fe';
                    context.fillRect(x - columnWidth, y, columnWidth, rowHeight);
                }
                context.strokeRect(x - columnWidth, y, columnWidth, rowHeight);
                context.fillStyle = heading ? '#075985' : '#0f172a';
                cells[index].slice(start, start + count).forEach((line, lineIndex) => {
                    context.fillText(line, x - 8, y + rowPadding + lineIndex * lineHeight);
                });
                x -= columnWidth;
            }
            y += rowHeight;
        }
        context.font = headerFont;
        const header = headers.map((label, index) => wrap(label, widths[index] - 16));
        const headerLines = Math.max(...header.map(cell => cell.length));
        function tableHeader(continuation) {
            context.fillStyle = '#075985';
            context.font = 'bold 19px Cairo, Tahoma, sans-serif';
            context.fillText(continuation ? `${title} (تابع)` : title, width - margin, y);
            y += 28;
            drawRow(header, 0, headerLines, true);
        }
        if (y + 28 + (headerLines + 1) * lineHeight + rowPadding * 4 > bottom) {
            await savePage();
            startPage();
        }
        tableHeader(false);
        for (const row of rows) {
            context.font = font;
            const cells = row.map((value, index) => wrap(value, widths[index] - 16));
            const lines = Math.max(...cells.map(cell => cell.length));
            for (let start = 0; start < lines;) {
                let available = Math.floor((bottom - y - rowPadding * 2) / lineHeight);
                if (available < Math.min(lines - start, 2)) {
                    await savePage();
                    startPage();
                    tableHeader(true);
                    available = Math.floor((bottom - y - rowPadding * 2) / lineHeight);
                }
                const count = Math.min(available, lines - start);
                drawRow(cells, start, count, false);
                start += count;
            }
        }
        y += 16;
    }

    startPage();
    const operationRows = report.error ? [...metadata, ['تنبيه', report.error]] : metadata;
    await drawTable('بيانات العملية', ['البيان', 'القيمة'], operationRows, [0.28, 0.72]);
    await drawTable('إحصائيات السجلات', ['البيان', 'العدد'], stats, [0.72, 0.28]);
    await drawTable('مقارنة المجاميع', ['الحقل', 'في الملف', 'تم استيراده', 'الفرق'],
        metrics.length ? metrics : [['لا توجد قيم رقمية للمقارنة', '-', '-', '-']], [0.43, 0.19, 0.19, 0.19]);
    await drawTable('السجلات المرفوضة والمتجاهلة', ['المجموعة', 'الصف', 'النتيجة', 'السبب'],
        issues.length ? issues : [['-', '-', '-', 'لا توجد سجلات مرفوضة أو متجاهلة']], [0.24, 0.10, 0.14, 0.52]);
    await savePage();
    return doc.save();
}

async function p4_downloadImportPdf() {
    const report = p4_latestImportReport;
    const button = document.getElementById('p4_importPdfButton');
    if (!report || button?.disabled) return;
    if (button) button.disabled = true;
    try {
        const bytes = await p4_buildImportPdf(report);
        const date = p4_getWesternDateString(report.date);
        p4_downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `تقرير_الاستيراد_${date}.pdf`);
    } catch (error) {
        console.error('Import report PDF:', error);
        p4_showToast('تعذر تنزيل PDF. يمكنك استخدام زر الطباعة لحفظ التقرير.', 'error');
    } finally {
        if (button) button.disabled = false;
    }
}

function p4_exportRejectedImportRows() {
    const rejected = p4_latestImportReport?.rows.filter(row => row.status === 'rejected') || [];
    if (!rejected.length) return;
    try {
        const book = XLSX.utils.book_new();
        const groups = new Map();
        rejected.forEach(row => {
            if (!groups.has(row.group)) groups.set(row.group, []);
            groups.get(row.group).push(row);
        });
        for (const [group, rows] of groups) {
            const headers = rows[0].headers || [...new Set(rows.flatMap(row => Object.keys(row.raw)))];
            const safeCell = cell => cell != null && typeof cell === 'object' ? JSON.stringify(cell) : cell;
            const sheet = XLSX.utils.aoa_to_sheet([
                [...headers, 'رقم الصف الأصلي', 'سبب الرفض'],
                ...rows.map(row => [...headers.map((key, index) => safeCell(row.headers ? row.raw[index] : row.raw[key])), row.number, row.reason])
            ]);
            const base = group.replace(/[\\/?*\[\]:]/g, '_').slice(0, 31) || 'السجلات المرفوضة';
            let name = base;
            for (let suffix = 2; book.SheetNames.includes(name); suffix++) name = `${base.slice(0, 26)}_${suffix}`;
            XLSX.utils.book_append_sheet(book, sheet, name);
        }
        const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true });
        const date = p4_getWesternDateString(p4_latestImportReport.date);
        p4_downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `السجلات_المرفوضة_${date}.xlsx`);
    } catch (error) {
        console.error('Rejected rows export:', error);
        p4_showToast('تعذر تصدير السجلات المرفوضة إلى Excel', 'error');
    }
}

const p4_tabularImportColumns = {
    id: ['id', 'المعرف'], name: ['name', 'الاسم', 'اسم الصنف', 'اسم المنتج', 'اسم الزبون', 'اسم المورد'],
    code: ['code', 'barcode', 'الكود', 'الباركود'], unit: ['unit', 'الوحدة'],
    stockQuantity: ['stockQuantity', 'quantity', 'qty', 'الكمية', 'كمية المخزون', 'الكمية بالمخزن'],
    stockPerUnit: ['stockPerUnit', 'عدد الوحدات بالعبوة'], costPrice: ['costPrice', 'التكلفة', 'سعر الشراء', 'تكلفة الوحدة', 'تكلفة وحدة المخزون'],
    salePrice: ['salePrice', 'سعر البيع'], minAlertQty: ['minAlertQty', 'حد تنبيه النقص'],
    phone: ['phone', 'الهاتف', 'رقم الهاتف'], address: ['address', 'العنوان'],
    balance: ['balance', 'initialBalance', 'الرصيد', 'الرصيد الافتتاحي', 'رصيد علينا', 'رصيد دين'],
    creditLimit: ['creditLimit', 'سقف الدين'], notes: ['notes', 'ملاحظات', 'الملاحظات']
};

function p4_readTabularImport(report, workbook, kind) {
    const numeric = kind === 'products'
        ? ['stockQuantity', 'stockPerUnit', 'costPrice', 'salePrice', 'minAlertQty']
        : (kind === 'customer' ? ['balance', 'creditLimit'] : ['balance']);
    const allowed = ['id', 'name', 'notes', ...numeric, ...(kind === 'products' ? ['code', 'unit'] : ['phone', 'address'])];
    const columnKey = value => window.normalizeArabicName(p4_toEnglishDigits(value)).replace(/[\s_\-\u064b-\u065f]+/g, '');
    const aliases = new Map(allowed.flatMap(key => p4_tabularImportColumns[key].map(value => [columnKey(value), key])));
    const hasValue = value => value != null && String(value).trim() !== '';
    const staged = [];
    for (const group of workbook.SheetNames) {
        const sheet = workbook.Sheets[group];
        if (!sheet?.['!ref']) continue;
        const start = XLSX.utils.decode_range(sheet['!ref']).s.r;
        const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, blankrows: true });
        const headerIndex = matrix.findIndex(row => row.some(hasValue));
        if (headerIndex < 0) continue;
        // The rejected workbook can be corrected and re-imported without its reporting columns.
        const width = matrix.slice(headerIndex).reduce((max, row) => Math.max(max, row.length), 0);
        const columns = Array.from({ length: width }, (_, index) => ({
            index, label: matrix[headerIndex][index] ?? `عمود ${index + 1}`
        })).filter(column => column.label !== 'رقم الصف الأصلي' && column.label !== 'سبب الرفض');
        const headers = columns.map(column => String(column.label));
        const keys = headers.map(label => aliases.get(columnKey(label)));
        const known = keys.filter(Boolean);
        const duplicate = known.find((key, index) => known.indexOf(key) !== index);
        const headerProblem = !known.includes('name') ? 'عمود الاسم المطلوب غير موجود'
            : (duplicate ? `أكثر من عمود للحقل ${p4_tabularImportColumns[duplicate][1]}` : '');
        let end = matrix.length;
        while (end > headerIndex + 1 && !matrix[end - 1].some(hasValue)) end--;
        for (let index = headerIndex + 1; index < end; index++) {
            const raw = columns.map(column => matrix[index][column.index] ?? null);
            const row = { group, number: start + index + 1, raw, headers, source: {} };
            const values = {};
            let reason = headerProblem;
            for (const [column, key] of keys.entries()) {
                if (!key || !hasValue(raw[column])) continue;
                const value = raw[column];
                if (!numeric.includes(key)) {
                    values[key] = String(value).trim();
                    continue;
                }
                const number = p4_importNumber(value);
                if (Number.isFinite(number) && p4_importMetricLabels[key]) row.source[key] = number;
                if (!Number.isFinite(number) || (key === 'stockPerUnit' && number <= 0) ||
                    (['costPrice', 'salePrice', 'minAlertQty', 'creditLimit'].includes(key) && number < 0)) {
                    reason ||= `قيمة غير صالحة في عمود ${headers[column]}`;
                } else {
                    values[key] = number;
                }
            }
            report.rows.push(row);
            if (!raw.some(hasValue)) {
                row.status = 'ignored';
                row.reason = 'صف فارغ';
            } else if (reason || !values.name) {
                row.status = 'rejected';
                row.reason = reason || 'الاسم فارغ';
            } else {
                staged.push({ row, values });
            }
        }
    }
    return staged;
}

function p4_planTabularImport(report, workbook, kind, current) {
    const records = current.slice();
    const dates = new Date();
    const products = kind === 'products';
    const nameKey = name => window.normalizeArabicName(name || '');
    const codeKey = code => String(code || '').trim().toLowerCase();
    const byId = new Map();
    const byName = new Map();
    const byCode = new Map();
    function index(record, index) {
        if (record.id) byId.set(String(record.id), index);
        if ((products || record.type === kind) && record.name) byName.set(nameKey(record.name), index);
        if (products && record.code) byCode.set(codeKey(record.code), index);
    }
    records.forEach(index);
    const seen = new Set();
    const reservedIds = new Set(['cust_walkin', 'supp_walkin']);
    for (const { row, values } of p4_readTabularImport(report, workbook, kind)) {
        const { id, ...fields } = values;
        if (id && !/^[a-z0-9_.-]+$/i.test(id)) {
            row.status = 'rejected';
            row.reason = 'معرّف السجل غير صالح. استخدم حروفاً إنجليزية وأرقاماً أو اترك المعرّف فارغاً.';
            continue;
        }
        const idIndex = id ? byId.get(id) : undefined;
        const nameIndex = byName.get(nameKey(fields.name));
        const codeIndex = products && fields.code ? byCode.get(codeKey(fields.code)) : undefined;
        const matches = new Set([idIndex, nameIndex, codeIndex].filter(value => value !== undefined));
        const target = matches.values().next().value;
        const existing = records[target];
        if (matches.size > 1 || (id && existing && idIndex === undefined) ||
            reservedIds.has(id) || reservedIds.has(existing?.id) ||
            (existing && (products ? existing.isComposite : existing.type !== kind))) {
            row.status = 'rejected';
            row.reason = 'تعارض المعرّف أو الاسم أو الكود مع سجل آخر أو مع نوع البيانات';
            continue;
        }
        if (existing && seen.has(target)) {
            row.status = 'rejected';
            row.reason = 'سجل مكرر في الملف';
            continue;
        }
        // A spreadsheet may set opening balances for new accounts. Existing balances come from their ledger.
        if (!products && existing && 'balance' in fields && fields.balance !== p4_parseSafeFloat(existing.balance, 0)) {
            row.status = 'rejected';
            row.reason = 'الرصيد الافتتاحي متاح للحسابات الجديدة فقط. عدّل رصيد الحساب القائم من خلال حركاته.';
            continue;
        }
        if (existing && Object.entries(fields).every(([key, value]) => existing[key] === value ||
            (typeof value === 'number' && value === p4_importNumber(existing[key])))) {
            seen.add(target);
            row.status = 'ignored';
            row.reason = 'لم تتغير بيانات السجل';
            continue;
        }
        const defaults = products
            ? { unit: 'قطعة', costPrice: 0, salePrice: 0, stockQuantity: 0, stockPerUnit: 1, minAlertQty: 5, sellable: true, isComposite: false, components: [] }
            : { type: kind, phone: '', address: '', creditLimit: 0, balance: 0, initialBalance: fields.balance ?? 0,
                payments: [], createdAt: dates.getTime(), createdDate: p4_getWesternDateString(dates) };
        const record = existing ? { ...existing, ...fields } : {
            ...defaults, ...fields, id: id || `import_${globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`}`
        };
        const position = existing ? target : records.length;
        if (existing && nameKey(existing.name) !== nameKey(record.name) && byName.get(nameKey(existing.name)) === position) {
            byName.delete(nameKey(existing.name));
        }
        if (products && existing && codeKey(existing.code) !== codeKey(record.code) && byCode.get(codeKey(existing.code)) === position) {
            byCode.delete(codeKey(existing.code));
        }
        records[position] = record;
        index(record, position);
        seen.add(position);
        row.status = existing ? 'updated' : 'added';
        row.applied = Object.fromEntries(Object.keys(row.source).map(key => [key, record[key]]));
    }
    if (!report.rows.length) report.error = 'لم يتم العثور على صفوف بيانات بعد عناوين الأعمدة.';
    return records;
}

function p4_importSpreadsheet(event) {
    const kind = document.getElementById('p4_spreadsheetImportKind')?.value;
    return p4_runFileImport(event, async (file, report) => {
        if (!['products', 'customer', 'supplier'].includes(kind)) {
            report.error = 'اختر نوع البيانات قبل الاستيراد.';
            return;
        }
        const workbook = XLSX.read(await file.arrayBuffer(), { raw: true, codepage: 65001 });
        const collection = kind === 'products' ? 'products' : 'parties';
        const staged = p4_planTabularImport(report, workbook, kind, window.storeData[collection] || []);
        if (!report.rows.some(row => row.status === 'added' || row.status === 'updated')) return;
        window.storeData[collection] = staged;
        window.storeData.hasUnsavedChanges = true;
        if (!(await p4_saveData())) {
            p4_markImportFailure(report, 'تعذر تأكيد الحفظ على الجهاز. تحقق من البيانات قبل إعادة الاستيراد.');
            return;
        }
        report.saved = true;
        window.hydrateAllModulesFromStore(window.storeData);
    });
}

function p4_addJsonImportRow(report, collection, number, raw) {
    const valid = raw && typeof raw === 'object' && !Array.isArray(raw);
    const row = {
        group: p4_importCollections[collection], number,
        raw: valid ? raw : { 'القيمة': raw },
        source: valid ? p4_importRecordTotals(collection, raw) : {}
    };
    const nestedFields = { invoices: 'items', products: 'options', parties: 'payments', partners: 'withdrawals' };
    const nested = raw?.[nestedFields[collection]];
    if (!valid || (Array.isArray(nested) && nested.some(item => !item || typeof item !== 'object' || Array.isArray(item)))) {
        row.status = 'rejected';
        row.reason = valid ? 'السجل يحتوي على بيانات فرعية غير صالحة' : 'صيغة السجل غير صالحة';
    }
    report.rows.push(row);
    return row;
}

function p4_prepareBackupImport(source, report) {
    const prepared = { ...source };
    const groups = new Map();
    for (const collection of Object.keys(p4_importCollections)) {
        if (!Array.isArray(source?.[collection])) continue;
        const current = new Set((p4_appData[collection] || []).filter(row => row?.id != null).map(row => String(row.id)));
        const accepted = [];
        const seen = new Set();
        source[collection].forEach((record, index) => {
            const row = p4_addJsonImportRow(report, collection, index + 1, record);
            if (row.status === 'rejected') return;
            const id = collection === 'paymentMethods' ? window.normalizePaymentMethodId(record.id) : record.id;
            const key = id == null || id === '' ? null : String(id);
            if (key !== null && seen.has(key)) {
                row.status = 'ignored';
                row.reason = 'معرّف سجل مكرر في النسخة';
                return;
            }
            if (key !== null) seen.add(key);
            row.status = current.has(key) ? 'updated' : 'added';
            accepted.push({ row, record, key });
        });
        prepared[collection] = accepted.map(entry => entry.record);
        groups.set(collection, accepted);
    }
    return { prepared, groups };
}

function p4_captureBackupImportTotals(groups) {
    for (const [collection, entries] of groups) {
        const stored = window.storeData[collection] || [];
        const byId = new Map(stored.filter(record => record.id != null && record.id !== '').map(record => [String(record.id), record]));
        const withoutId = stored.filter(record => record.id == null || record.id === '');
        let next = 0;
        for (const { row, key } of entries) {
            const record = key === null ? withoutId[next++] : byId.get(key);
            if (record) row.applied = p4_importRecordTotals(collection, record);
            else {
                row.status = 'ignored';
                row.reason = 'لم يُحفظ السجل بعد توحيد بيانات النسخة';
            }
        }
    }
}
