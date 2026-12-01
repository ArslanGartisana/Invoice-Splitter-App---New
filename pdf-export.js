/* Fill the supplied design in PDF points measured from its top-left corner. */
const InvoicePdf = (() => {
  const pageSize = [595.5, 842.2499787];
  const faces = {
    heading: ['David', 'bold'],
    body: ['Arimo', 'normal'],
    amount: ['helvetica', 'normal'],
    amountBold: ['helvetica', 'bold'],
    rate: ['times', 'bold'],
    unicode: ['DejaVu', 'normal']
  };

  // left and right bound the value, y is its original text baseline.
  const fields = {
    companyName: { left: 153, right: 553.5, y: 39.68, size: 15, face: 'heading', lines: 3 },
    companyHp:   { left: 22, right: 112.5, y: 39.68, size: 15, face: 'heading', ltr: true },
    hpCaption:   { left: 114, right: 137.5, y: 39.68, size: 15, face: 'heading' },
    invoice:     { left: 117, right: 313.42, y: 161.91, size: 18, face: 'heading', ltr: true },
    date:        { left: 22, right: 111.5, y: 194.61, size: 12, face: 'heading', ltr: true },
    time:        { left: 22, right: 111.6, y: 210.42, size: 12, face: 'heading', ltr: true },
    recipient:   { left: 163, right: 561.3, y: 193.96, size: 11, face: 'body' },
    recipientId: { left: 164, right: 366.2, y: 240.09, size: 11, face: 'body', ltr: true },
    description: { left: 223, right: 449.6, y: 288.44, size: 9, face: 'body', lines: 2, centerLines: true },
    unit:        { left: 102, right: 158.8, y: 288.44, size: 9, face: 'amount' },
    lineTotal:   { left: 22, right: 94.6, y: 288.44, size: 9, face: 'amount' },
    subtotal:    { left: 23, right: 96.3, y: 306.64, size: 9, face: 'amountBold' },
    net:         { left: 23, right: 96.3, y: 337.15, size: 9, face: 'amountBold' },
    vat:         { left: 23, right: 96.3, y: 353.21, size: 9, face: 'amountBold' },
    rate:        { left: 102.8, right: 137.5, y: 353.22, size: 8.2, face: 'rate' },
    total:       { left: 23, right: 96.3, y: 370.77, size: 9, face: 'amountBold' },
    issuer:      { left: 459, right: 543.2, y: 488.83, size: 8, face: 'heading', lines: 4 }
  };

  function installFonts(doc) {
    doc.addFileToVFS('David.ttf', invoiceDavidBase64);
    doc.addFont('David.ttf', ...faces.heading);
    doc.addFileToVFS('Arimo.ttf', invoiceArimoBase64);
    doc.addFont('Arimo.ttf', ...faces.body);
    doc.addFileToVFS('DejaVu.ttf', invoiceDejaVuBase64);
    doc.addFont('DejaVu.ttf', ...faces.unicode);
  }

  // Encode logical text explicitly for PDF readers while the visible glyphs follow
  // visual order. Hex-encoding also handles embedded parentheses and backslashes.
  function actualText(text) {
    let hex = 'FEFF';
    for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, '0');
    return '/Span << /ActualText <' + hex + '> >> BDC';
  }

  function selectFace(doc, preferred, shapedText) {
    if (preferred === 'amount' || preferred === 'amountBold' || preferred === 'rate') {
      return preferred;
    }
    for (const face of new Set([preferred, 'body', 'unicode'])) {
      const font = doc.getFont(...faces[face]).metadata;
      if (Array.from(shapedText).every(ch => font.characterToGlyph(ch.codePointAt(0)))) return face;
    }
    return null;
  }

  function pdfLine(doc, text, face, y, size, field, bidi) {
    const visual = bidi.doBidiReorder(doc.processArabic(text));
    doc.setFont(...faces[face]);
    doc.setFontSize(size);
    doc.internal.write(actualText(text));
    doc.text(visual, field.right, y, {
      align: 'right', isInputVisual: true, isOutputVisual: true,
      isInputRtl: false, isOutputRtl: false
    });
    doc.internal.write('EMC');
  }

  // Native shaping covers additional alphabets, emoji and combining marks.
  // Only a field needing system fallback is rasterized, at 576 dpi.
  function browserLine(doc, text, field, y, size, rtl) {
    const scale = 8;
    const width = field.right - field.left;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((width + 4) * scale);
    canvas.height = Math.ceil((size * 2 + 4) * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.font = (field.face === 'heading' ? 'bold ' : '') + size + 'px Arial, sans-serif';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, width + 2, size * 1.4, width);
    doc.internal.write(actualText(text));
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', field.left - 2, y - size * 1.4,
      canvas.width / scale, canvas.height / scale);
    doc.internal.write('EMC');
  }

  function splitLines(text, maxWidth, measure) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/u)) {
      const joined = line ? line + ' ' + word : word;
      if (line && measure(joined) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = joined;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function writeField(doc, field, value, label, rowNumber) {
    const text = String(value ?? '').trim();
    if (!text) return;
    const available = field.right - field.left;
    const firstLetter = text.match(/\p{Letter}/u)?.[0] || '';
    const rtl = !field.ltr && /[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(firstLetter);
    const bidi = new window.jspdf.jsPDF.__bidiEngine__({
      isInputVisual: false, isInputRtl: rtl,
      isOutputVisual: true, isOutputRtl: false, isSymmetricSwapping: true
    });
    const shaped = doc.processArabic(text);
    const face = selectFace(doc, field.face, shaped);
    const useCanvas = !face || /\p{Mark}|\u200d|\p{Extended_Pictographic}/u.test(text);
    let measure;
    if (useCanvas) {
      const ctx = document.createElement('canvas').getContext('2d');
      measure = (s, size) => {
        ctx.font = (field.face === 'heading' ? 'bold ' : '') + size + 'px Arial, sans-serif';
        return ctx.measureText(s).width;
      };
    } else {
      doc.setFont(...faces[face]);
      measure = (s, size) => {
        doc.setFontSize(size);
        return doc.getTextWidth(bidi.doBidiReorder(doc.processArabic(s)));
      };
    }

    // Match the template's smaller Arial Hebrew letterforms in the substitute face.
    const normalSize = face === 'body' && /\p{Script=Hebrew}/u.test(firstLetter)
      ? field.size * 0.91 : field.size;
    const minSize = Math.min(6, normalSize);
    let size = Math.min(normalSize, normalSize * available / Math.max(0.01, measure(text, normalSize)));
    let lines = [text];
    if (size < minSize && field.lines > 1) {
      size = minSize;
      lines = splitLines(text, available, s => measure(s, size));
    }
    if (size < minSize || lines.length > (field.lines || 1) ||
        lines.some(line => measure(line, size) > available + 0.05)) {
      throw new Error('الصف ' + rowNumber + '، حقل «' + label + '» أطول من المساحة المتاحة في القالب.');
    }
    const leading = size * 1.15;
    const firstY = field.y - (field.centerLines ? (lines.length - 1) * leading / 2 : 0);
    lines.forEach((line, i) => {
      const y = firstY + i * leading;
      if (useCanvas) browserLine(doc, line, field, y, size, rtl);
      else pdfLine(doc, line, face, y, size, field, bidi);
    });
  }

  function drawRow(doc, row, rowNumber, money) {
    const write = (key, value, label) => writeField(doc, fields[key], value, label, rowNumber);
    const base = money(row.base);
    write('companyName', row.companyName, 'اسم الشركة');
    if (row.companyHp) {
      write('hpCaption', 'ח.פ', 'ח.פ');
      write('companyHp', row.companyHp, 'رقم الشركة');
    }
    write('invoice', row.invoice, 'رقم الفاتورة');
    write('date', row.dateText, 'التاريخ');
    write('time', row.timeText, 'الساعة');
    write('recipient', row.toText, 'اسم العميل');
    write('recipientId', row.idText, 'رقم العميل');
    write('description', row.forText, 'وصف البند');
    write('unit', base, 'سعر الوحدة');
    write('lineTotal', base, 'مبلغ البند');
    write('subtotal', base, 'المبلغ قبل الضريبة');
    write('net', base, 'المبلغ بعد الخصم');
    write('vat', money(row.vat), 'قيمة الضريبة');
    write('rate', row.vatRate.toFixed(2) + '%', 'نسبة الضريبة');
    write('total', money(row.total), 'الإجمالي');
    write('issuer', row.issuer, 'مُعدّ المستند');
  }

  async function create(rows, money) {
    if (!rows.length) throw new Error('ولّد صفوف الجدول أولًا.');
    const overlay = new window.jspdf.jsPDF({
      unit: 'pt', format: pageSize, compress: true, putOnlyUsedFonts: true, floatPrecision: 8
    });
    installFonts(overlay);
    for (let i = 0; i < rows.length; i++) {
      if (i) overlay.addPage(pageSize);
      drawRow(overlay, rows[i], i + 1, money);
      if ((i + 1) % 12 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }

    const { PDFDocument } = window.PDFLib;
    const output = await PDFDocument.create();
    const [template] = await output.embedPdf(InvoiceTemplate.get(), [0]);
    const data = await PDFDocument.load(overlay.output('arraybuffer'));
    const layers = await output.embedPages(data.getPages());
    for (const layer of layers) {
      const page = output.addPage([template.width, template.height]);
      page.drawPage(template);
      page.drawPage(layer);
    }
    output.setTitle('Invoice Splitter Pro');
    output.setProducer('Invoice Splitter Pro');
    output.setLanguage('he-IL');
    return new Blob([await output.save()], { type: 'application/pdf' });
  }

  return { create };
})();

