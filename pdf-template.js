/* Keep the supplied PDF on this device. The portable build includes its template. */
const InvoiceTemplate = (() => {
  const key = 'invoice-splitter-pdf.template.v1';
  const originalHash = '032df875ce0e700f5e37833b1cdf3ebd8976e983919546d9e98ad1c39a45144f';
  const preparedHash = '2afd1e8a9bb542dc4f41527ce0c660535e9b529efe53e226228124751f15525d';
  let template = invoiceTemplateBase64;
  if (!template) {
    try { template = localStorage.getItem(key) || ''; } catch { /* Session-only storage. */ }
  }

  function binaryString(bytes) {
    let result = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      result += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return result;
  }

  // This transformation is specific to the identified original template.
  // Preserve its resources and replace only the content of the selected stream.
  function replaceStream(context, ref, original, data) {
    const next = context.flateStream(data);
    for (const [name, value] of original.dict.entries()) {
      if (!['/Filter', '/Length', '/DecodeParms'].includes(name.toString())) next.dict.set(name, value);
    }
    context.assign(ref, next);
  }

  async function prepareOriginal(input) {
    const { PDFDocument, PDFName, decodePDFRawStream } = window.PDFLib;
    const name = PDFName.of;
    const pdf = await PDFDocument.load(input);
    const page = pdf.getPages()[0];
    const ctx = pdf.context;
    const ref = page.node.Resources().lookup(name('XObject')).get(name('X12'));
    const form = ctx.lookup(ref);
    const objects = form.dict.lookup(name('Resources')).lookup(name('XObject'));
    const read = stream => decodePDFRawStream(stream).decode();

    // Remove sample text while retaining the fixed document-number and client-ID captions.
    let block = -1;
    const operators = binaryString(read(form)).split('\n')
      .filter(line => !/(?:\s(?:BMC|BDC)|^EMC)\s*$/.test(line))
      .join('\n')
      .replace(/^BT\r?\n[\s\S]*?^ET(?=\r?$)/gm, text => [0, 1, 6].includes(++block) ? text : '')
      .replace(/^\/X10 Do\r?$/gm, '');
    if (block !== 20) throw new Error('تعذّرت قراءة حقول القالب.');
    objects.delete(name('X10'));
    replaceStream(ctx, ref, form, Uint8Array.from(operators, c => c.charCodeAt(0)));

    // The source stores its sample VAT rate in the image and its opacity mask.
    const imageRef = objects.get(name('X4'));
    const image = ctx.lookup(imageRef);
    for (const [partRef, channels] of [[imageRef, 3], [image.dict.get(name('SMask')), 1]]) {
      const stream = ctx.lookup(partRef);
      const bytes = read(stream);
      const stride = 1191 * channels;
      for (let y = 692; y < 714; y++) bytes.fill(255, y * stride + 218 * channels, y * stride + 279 * channels);
      replaceStream(ctx, partRef, stream, bytes);
    }

    const { x, y, width, height } = page.getMediaBox();
    page.translateContent(-x, -y);
    page.setMediaBox(0, 0, width, height);
    page.setCropBox(0, 0, width, height);
    page.setTrimBox(0, 0, width, height);
    page.setBleedBox(0, 0, width, height);
    page.node.delete(name('StructParents'));
    const output = await PDFDocument.create();
    const [clean] = await output.copyPages(pdf, [0]);
    output.addPage(clean);
    return output.save();
  }

  async function select(file) {
    if (!window.crypto?.subtle) throw new Error('افتح التطبيق من ملفه المحلي أو عبر HTTPS لاختيار القالب.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
    if (hash !== originalHash && hash !== preparedHash) {
      throw new Error('اختر ملف PDF الأصلي الذي أُعدّت له هذه النسخة.');
    }
    const clean = hash === originalHash ? await prepareOriginal(bytes) : bytes;
    template = btoa(binaryString(clean));
    try { localStorage.setItem(key, template); } catch { /* Available until this tab closes. */ }
  }

  return { get: () => template, select };
})();

