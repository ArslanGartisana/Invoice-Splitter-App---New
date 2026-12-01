# Invoice Splitter Pro · PDF edition

A static PWA for generating randomized invoice rows across date and time ranges —
useful for accountants and business owners who need to distribute invoice amounts
across a period with realistic-looking variance.

Download this branch as a ZIP, extract it, and open `index.html` in a browser. On the first PDF export, choose the supplied original template from your device. The app prepares it locally and remembers it in the browser when storage is available. The portable HTML edition includes the prepared template. Both downloads work locally.

For an installed PWA, serve the extracted directory over HTTPS or localhost and open it once to cache the app.

---

## Features

- Generate N invoice rows with random amounts between a min/max range
- Amounts are whole integers displayed as `9,450.00` (no fractions in the base amount)
- Invoice numbers start from a user-defined number and increment by random jumps (+2/+3/+5)
- Dates are distributed randomly across a chosen month span
- Times are distributed randomly between a chosen start/end hour
- VAT is calculated per-row; total = base + VAT
- Download a single PDF with one template page per visible table row
- Download a UTF-8 CSV for import into Google Sheets
- Custom export file name
- Installable as a PWA — works offline after first load

---

## Project Structure

```
invoice-splitter/
├── index.html            — App shell and markup
├── styles.css            — All styles (dark theme, responsive)
├── app.js                — Business logic, rendering, export, PWA install
├── manifest.webmanifest  — PWA manifest
├── service-worker.js     — Offline caching (cache-first strategy)
├── pdf-export.js         — Measured field positions, text layout and PDF composition
├── pdf-template.js       — Local template selection and preparation
├── assets/               — Fonts, license files and optional portable template
├── vendor/               — jsPDF 4.2.1, pdf-lib 1.17.1 and their licenses
├── icon-192.svg
├── icon-512.svg
├── icon-maskable-512.svg
└── README.md
```

---

## Running from a static server

The project runs from a root or subdirectory. To test PWA installation locally, run the following command in the extracted directory and open `http://localhost:3000`.

```sh
python -m http.server 3000
```

Publish this edition at its own path or domain to keep both versions available separately.

---

## Installing as a Mobile App (PWA)

### Android (Chrome)
1. Open the app URL in Chrome
2. Tap the **"Install"** banner that appears, or tap **⋮ → Add to Home screen**
3. The app opens in standalone mode (no browser chrome)

### iOS (Safari)
Safari does not support the `beforeinstallprompt` event, so the install banner
won't appear automatically. To install:
1. Open the app URL in Safari
2. Tap the **Share** button (box with arrow)
3. Scroll down → **Add to Home Screen**
4. Tap **Add**

## Downloading the table

**تحميل PDF** creates one file in table order, using the amounts, identifiers, dates, and VAT rate captured for each row. **Generate Rows+** prepends another batch. An individual row can be removed before either download. The optional issuer field uses the company name as its default.

The PDF reuses the cleaned original page at its original size. Embedded fonts cover Hebrew, Arabic, and Latin. Text fits the measured field bounds. When a value exceeds the printable space, the app identifies its row and field.

**Google Sheets** downloads `<name>_google_sheets.csv`. In Sheets choose **File → Import → Upload** and enable conversion of formulas. The CSV preserves identifier strings, dates, times, and the displayed monetary format. The PDF uses the row data directly.

## Updating the offline cache

When changing cached assets, update the version suffix of `cacheName` in `service-worker.js`. Cache cleanup is scoped to this edition and installation path.

---

## Business Logic Reference

| Field | Behavior |
|---|---|
| `ללא מע״מ` | Random whole integer between min and max, displayed as `x.00` |
| `מע״מ` | `ללא מע״מ × vat%` rounded to 2 decimal places |
| `לתשלום` | `ללא מע״מ + מע״מ` |
| `מספר` | Starts at user-defined number (e.g. `01/000748`); increments by +2, +3, or +5 at random |
| `תאריך` | Random unique calendar days spread across the selected month span, sorted ascending |
| `שעה` | Random unique 5-minute slots between start and end time, sorted ascending |

---

## License

The application code is MIT licensed. The included libraries and fonts carry their own license files in `vendor/` and `assets/`. The PDF design was supplied for this edition.
