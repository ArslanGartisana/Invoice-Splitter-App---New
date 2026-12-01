/** Invoice Splitter Pro — row generation, table and local downloads. */

/* ============================================================
   1. STATE
   ============================================================ */

let rowIdCounter = 0; // monotonically increasing unique ID per row

const state = {
  rows: [],
  exportingPdf: false,
  installPrompt: null
};

/* ============================================================
   2. DOM UTILITIES
   ============================================================ */

const el  = (id) => document.getElementById(id);
const val = (id) => el(id).value.trim();
const num = (id) => Number(el(id).value);

/* ============================================================
   3. PURE UTILITY FUNCTIONS
   ============================================================ */

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function money(n) {
  return round2(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function sanitizeFilename(name) {
  const clean = String(name || '').trim().replace(/[\\/:*?"<>|]+/g, '_');
  return clean || 'invoice_rows';
}

function timeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function formatTimeDisplay(totalMinutes) {
  const n  = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(n / 60)).padStart(2, '0');
  const mm = String(n % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatDateDisplay(dateObj) {
  const dd   = String(dateObj.getDate()).padStart(2, '0');
  const mm   = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function monthInputToDate(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

function addMonths(dateObj, n) {
  return new Date(dateObj.getFullYear(), dateObj.getMonth() + n, 1);
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

/* ============================================================
   4. BUSINESS LOGIC (pure)
   ============================================================ */

function parseInvoiceStart(value) {
  const match = String(value).match(/^(.*?)(\d+)$/);
  if (!match) throw new Error('صيغة رقم البداية غير صحيحة. مثال صحيح: 01/000748');
  return { prefix: match[1], num: parseInt(match[2], 10), width: match[2].length };
}

function formatInvoice(prefix, num, width) {
  return prefix + String(num).padStart(width, '0');
}

function generateInvoiceNumbers(startValue, count) {
  const inv    = parseInvoiceStart(startValue);
  const jumps  = [2, 3, 5];
  const values = [];
  let current  = inv.num;
  values.push(formatInvoice(inv.prefix, current, inv.width));
  for (let i = 1; i < count; i++) {
    current += jumps[randomInt(0, jumps.length - 1)];
    values.push(formatInvoice(inv.prefix, current, inv.width));
  }
  return values;
}

function randomUniqueDates(monthStr, monthsSpan, count) {
  const start = monthInputToDate(monthStr);
  const pool  = [];
  for (let i = 0; i < monthsSpan; i++) {
    const first = addMonths(start, i);
    const next  = addMonths(start, i + 1);
    const days  = new Date(next.getFullYear(), next.getMonth(), 0).getDate();
    for (let d = 1; d <= days; d++) pool.push(new Date(first.getFullYear(), first.getMonth(), d));
  }
  if (count > pool.length) throw new Error('עדد الصفوف أكبر من عدد الأيام المتاحة ضمن الأشهر المحددة.');
  shuffle(pool);
  return pool.slice(0, count).sort((a, b) => a - b);
}

function randomUniqueTimes(startTime, endTime, count) {
  const start = timeToMinutes(startTime);
  const end   = timeToMinutes(endTime);
  if (end <= start) throw new Error('وقت النهاية يجب أن يكون بعد وقت البداية.');
  const pool = [];
  for (let t = start; t <= end; t += 5) pool.push(t);
  if (count > pool.length) throw new Error('عدد الصفوف أكبر من عدد الأوقات المتاحة ضمن المجال الزمني.');
  shuffle(pool);
  return pool.slice(0, count).sort((a, b) => a - b);
}

function randomBaseAmounts(rows, min, max) {
  const minInt = Math.ceil(min);
  const maxInt = Math.floor(max);
  if (minInt > maxInt) throw new Error('המינימום והמקסימום לא מאפשרים ייצור מספרים שלמים.');
  return Array.from({ length: rows }, () => randomInt(minInt, maxInt));
}

/** Validate inputs and return an array of new row objects. */
function buildRows() {
  const companyName  = val('companyNameField');
  const companyHp    = val('companyHpField');
  const issuer       = val('issuerField') || companyName;
  const forText      = val('forField');
  const toText       = val('toField');
  const idText       = val('idField');
  const vat          = num('vatField');
  const min          = num('minField');
  const max          = num('maxField');
  const rows         = num('rowsField');
  const invoiceStart = val('invoiceStartField');
  const monthStr     = val('monthField');
  const monthsSpan   = num('monthsSpanField');
  const timeStart    = val('timeStartField');
  const timeEnd      = val('timeEndField');

  if (!forText || !toText || !idText)  throw new Error('יש למלא את השדות הבסיסיים: עבור، לכבוד، ח.פ/ת.ז');
  if (vat < 0)                         throw new Error('אחוז מע״מ לא יכול להיות שלילי.');
  if (min < 0 || max <= 0)             throw new Error('ערכי מינימום/מקסימום אינם תקינים.');
  if (min > max)                       throw new Error('המינימום לא יכול להיות גדול מהמקסימום.');
  if (rows < 1)                        throw new Error('מספר השורות חייב להיות לפחות 1.');
  if (!monthStr)                       throw new Error('יש לבחור את חודש הפתיחה.');
  if (monthsSpan < 1)                  throw new Error('מספר החודשים חייב להיות לפחות 1.');
  if (!timeStart || !timeEnd)          throw new Error('יש להגדיר את טווח השעות.');

  const dates   = randomUniqueDates(monthStr, monthsSpan, rows);
  const times   = randomUniqueTimes(timeStart, timeEnd, rows);
  const bases   = randomBaseAmounts(rows, min, max);
  const numbers = generateInvoiceNumbers(invoiceStart, rows);

  return bases.map((base, i) => {
    const vatAmount = round2(base * vat / 100);
    return {
      _id:         ++rowIdCounter,
      companyName,
      companyHp,
      issuer,
      vatRate:     vat,
      invoice:     numbers[i],
      forText,
      toText,
      idText,
      dateText:    formatDateDisplay(dates[i]),
      timeText:    formatTimeDisplay(times[i]),
      base,
      vat:         vatAmount,
      total:       round2(base + vatAmount)
    };
  });
}

/* ============================================================
   5. RENDER FUNCTIONS
   ============================================================ */

/** True if any row in the current state has a company name filled */
function hasCompanyName() { return state.rows.some(r => r.companyName); }
/** True if any row in the current state has a company HP filled */
function hasCompanyHp()   { return state.rows.some(r => r.companyHp); }

/** Rebuild <thead> dynamically based on which optional columns are active */
function renderTableHead() {
  const showName = hasCompanyName();
  const showHp   = hasCompanyHp();
  let html = '<tr>';
  if (showName) html += '<th>שם</th>';
  if (showHp)   html += '<th>ח.פ</th>';
  html += `
    <th>מספר</th>
    <th>עבור</th>
    <th>לכבוד</th>
    <th>ח.פ/ת.ז</th>
    <th>תאריך</th>
    <th>שעה</th>
    <th>ללא מע״מ</th>
    <th>מע״מ</th>
    <th>לתשלום</th>
    <th></th>
  `;
  html += '</tr>';
  el('tableHead').innerHTML = html;
}

function updateSummary(rows) {
  if (!rows.length) {
    el('sumRows').textContent  = '0';
    el('sumBase').textContent  = '0.00';
    el('sumVat').textContent   = '0.00';
    el('sumTotal').textContent = '0.00';
    return;
  }
  el('sumRows').textContent  = String(rows.length);
  el('sumBase').textContent  = money(round2(rows.reduce((a, r) => a + r.base,  0)));
  el('sumVat').textContent   = money(round2(rows.reduce((a, r) => a + r.vat,   0)));
  el('sumTotal').textContent = money(round2(rows.reduce((a, r) => a + r.total, 0)));
}

function updateExportButtons() {
  el('pdfBtn').disabled = !state.rows.length || state.exportingPdf;
  el('gsBtn').disabled = !state.rows.length;
  el('pdfBtn').setAttribute('aria-busy', String(state.exportingPdf));
}

function renderRows(rows) {
  state.rows = rows.slice();
  updateExportButtons();
  const tbody    = el('tbody');
  const showName = hasCompanyName();
  const showHp   = hasCompanyHp();

  renderTableHead();

  if (!rows.length) {
    const cols = 9 + (showName ? 1 : 0) + (showHp ? 1 : 0) + 1;
    tbody.innerHTML = `
      <tr>
        <td colspan="${cols}" class="empty">
          <span>لا توجد نتائج بعد</span>
          <small>מלא את הטופס ולחץ Generate Rows</small>
        </td>
      </tr>`;
    updateSummary([]);
    return;
  }

  tbody.innerHTML = rows.map((r) => {
    let html = '<tr>';
    if (showName) html += `<td>${escapeHtml(r.companyName)}</td>`;
    if (showHp)   html += `<td>${escapeHtml(r.companyHp)}</td>`;
    html += `
      <td>${escapeHtml(r.invoice)}</td>
      <td>${escapeHtml(r.forText)}</td>
      <td>${escapeHtml(r.toText)}</td>
      <td>${escapeHtml(r.idText)}</td>
      <td>${escapeHtml(r.dateText)}</td>
      <td>${escapeHtml(r.timeText)}</td>
      <td class="col-num">${money(r.base)}</td>
      <td class="col-num">${money(r.vat)}</td>
      <td class="col-total">${money(r.total)}</td>
      <td class="col-delete">
        <button class="btn-row-delete" onclick="deleteRow(${r._id})" title="מחק שורה">✕</button>
      </td>
    `;
    html += '</tr>';
    return html;
  }).join('');

  updateSummary(rows);
}

/** Remove a single row by its unique _id and re-render. */
function deleteRow(id) {
  state.rows = state.rows.filter(r => r._id !== id);
  renderRows(state.rows);
  if (state.rows.length === 0) {
    clearStatus();
  } else {
    showStatus(`✓ נמחקה שורה. נותרו ${state.rows.length} שורות.`, 'ok');
  }
}

/* ============================================================
   6. EXPORT FUNCTIONS
   ============================================================ */

/** CSV preserves the displayed dates, times and monetary values when imported into Sheets. */
function rowsToCSV(rows) {
  const showName = rows.some(row => row.companyName);
  const showHp = rows.some(row => row.companyHp);
  const headers = [];
  if (showName) headers.push('שם');
  if (showHp) headers.push('ח.פ');
  headers.push('מספר','עבור','לכבוד','ח.פ/ת.ז','תאריך','שעה','ללא מע"מ','מע"מ','לתשלום');

  const quote = value => '"' + String(value).replace(/"/g, '""') + '"';
  const textCell = value => value === '' ? '' : quote('="' + String(value).replace(/"/g, '""') + '"');
  const labelCell = value => /^[=+@-]/.test(value) ? textCell(value) : quote(value);
  const amountCell = value => quote('=TEXT(' + value.toFixed(2) + ',"#,##0.00")');
  const csvRows = [headers.map(quote).join(',')];
  for (const row of rows) {
    const cells = [];
    if (showName) cells.push(labelCell(row.companyName));
    if (showHp) cells.push(textCell(row.companyHp));
    cells.push(textCell(row.invoice), labelCell(row.forText), labelCell(row.toText),
      textCell(row.idText), textCell(row.dateText), textCell(row.timeText));
    cells.push(...[row.base, row.vat, row.total].map(amountCell));
    csvRows.push(cells.join(','));
  }
  return csvRows.join('\n');
}

function downloadFile(blob, filename) {
  const a        = document.createElement('a');
  a.href         = URL.createObjectURL(blob);
  a.download     = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ============================================================
   7. STATUS UI HELPERS
   ============================================================ */

let statusTimer = null;

function showStatus(msg, type, autoDismiss = true) {
  const box       = el('statusBox');
  clearTimeout(statusTimer);
  box.textContent = msg;
  box.className   = `status ${type} visible`;
  if (autoDismiss) {
    statusTimer = setTimeout(clearStatus, type === 'err' ? 6000 : 4000);
  }
}

function clearStatus() {
  const box       = el('statusBox');
  box.textContent = '';
  box.className   = 'status';
}

/* ============================================================
   8. SAMPLE DATA
   ============================================================ */

function loadSample() {
  el('companyNameField').value  = '';
  el('companyHpField').value    = '';
  el('issuerField').value       = '';
  el('forField').value          = 'שירות לדוגמה';
  el('toField').value           = 'לקוח לדוגמה';
  el('idField').value           = 'DEMO-01';
  el('notesField').value        = '';
  el('vatField').value          = '18';
  el('minField').value          = '1000';
  el('maxField').value          = '1500';
  el('rowsField').value         = '6';
  el('invoiceStartField').value = 'DEMO/000001';
  const today = new Date();
  el('monthField').value = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
  el('monthsSpanField').value   = '1';
  el('timeStartField').value    = '08:00';
  el('timeEndField').value      = '18:00';
  el('exportNameField').value   = 'invoice_rows';
  el('freeNotes').value         = '';
  clearStatus();
}

/* ============================================================
   9. EVENT BINDINGS
   ============================================================ */

// Generate Rows — replaces all existing rows
el('generateBtn').addEventListener('click', () => {
  try {
    clearStatus();
    const rows = buildRows();
    renderRows(rows);
    showStatus(`✓ תם ייצור ${rows.length} שורות בהצלחה.`, 'ok');
  } catch (err) {
    renderRows([]);
    showStatus(err.message || 'אירעה שגיאה בלתי צפויה.', 'err');
  }
});

// Generate Rows+ — prepends new rows on top of existing ones (no clear)
el('generatePlusBtn').addEventListener('click', () => {
  try {
    clearStatus();
    const newRows  = buildRows();
    const combined = [...newRows, ...state.rows];
    renderRows(combined);
    showStatus(`✓ נוספו ${newRows.length} שורות. סה"כ ${combined.length} שורות.`, 'ok');
  } catch (err) {
    showStatus(err.message || 'אירעה שגיאה בלתי צפויה.', 'err');
  }
});

function exportBaseName() {
  return sanitizeFilename(val('exportNameField')).replace(/\.(csv|pdf)$/i, '') || 'invoice_rows';
}

async function downloadPdf(templateFile) {
  if (!state.rows.length || state.exportingPdf) return;
  const rows = state.rows.slice();
  const filename = exportBaseName() + '.pdf';
  state.exportingPdf = true;
  updateExportButtons();
  showStatus('جارٍ تجهيز ملف PDF…', 'info', false);
  try {
    await new Promise(resolve => setTimeout(resolve, 0));
    if (templateFile) await InvoiceTemplate.select(templateFile);
    const blob = await InvoicePdf.create(rows, money);
    downloadFile(blob, filename);
    showStatus('تم تجهيز ملف PDF. عدد الصفحات ' + rows.length + '.', 'ok');
  } catch (err) {
    showStatus(err.message || 'تعذّر تجهيز ملف PDF.', 'err', false);
  } finally {
    state.exportingPdf = false;
    updateExportButtons();
  }
}

el('pdfBtn').addEventListener('click', () => {
  if (InvoiceTemplate.get()) {
    downloadPdf();
    return;
  }
  showStatus('اختر قالب PDF الأصلي مرّة واحدة على هذا الجهاز.', 'info', false);
  el('templateFile').click();
});

el('templateFile').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) downloadPdf(file);
});

el('gsBtn').addEventListener('click', () => {
  try {
    if (!state.rows.length) return;
    const blob = new Blob(['\uFEFF', rowsToCSV(state.rows)], { type: 'text/csv;charset=utf-8;' });
    downloadFile(blob, exportBaseName() + '_google_sheets.csv');
    showStatus('ملف CSV جاهز للاستيراد في Google Sheets.', 'ok');
  } catch (err) {
    showStatus(err.message || 'تعذّر تنزيل ملف CSV.', 'err');
  }
});

el('sampleBtn').addEventListener('click', () => {
  loadSample();
  renderRows([]);
  showStatus('✓ נטענו נתוני הדוגמה.', 'ok');
});

el('clearBtn').addEventListener('click', () => {
  renderRows([]);
  clearStatus();
});

/* ============================================================
   10. PWA: INSTALL PROMPT
   ============================================================ */

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.installPrompt = e;
  el('installBanner').hidden    = false;
  el('headerInstallBtn').hidden = false;
});

async function triggerInstall() {
  if (!state.installPrompt) return;
  state.installPrompt.prompt();
  const { outcome } = await state.installPrompt.userChoice;
  if (outcome === 'accepted') {
    el('installBanner').hidden    = true;
    el('headerInstallBtn').hidden = true;
    state.installPrompt = null;
  }
}

el('installBtn').addEventListener('click', triggerInstall);
el('headerInstallBtn').addEventListener('click', triggerInstall);
el('dismissBannerBtn').addEventListener('click', () => { el('installBanner').hidden = true; });

window.addEventListener('appinstalled', () => {
  el('installBanner').hidden    = true;
  el('headerInstallBtn').hidden = true;
  state.installPrompt = null;
});

/* ============================================================
   11. SERVICE WORKER REGISTRATION
   ============================================================ */

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./service-worker.js')
      .catch((err) => console.warn('Service worker registration failed:', err));
  });
}

/* ============================================================
   12. INIT
   ============================================================ */

loadSample();
renderRows([]);
