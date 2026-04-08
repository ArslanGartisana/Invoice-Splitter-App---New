# Invoice Splitter Pro

A static PWA for generating randomized invoice rows across date and time ranges —
useful for accountants and business owners who need to distribute invoice amounts
across a period with realistic-looking variance.

**Stack:** Vanilla HTML · CSS · JavaScript — no frameworks, no build tools, no server.

---

## Features

- Generate N invoice rows with random amounts between a min/max range
- Amounts are whole integers displayed as `9,450.00` (no fractions in the base amount)
- Invoice numbers start from a user-defined number and increment by random jumps (+2/+3/+5)
- Dates are distributed randomly across a chosen month span
- Times are distributed randomly between a chosen start/end hour
- VAT is calculated per-row; total = base + VAT
- Export: Copy to clipboard (TSV), Export CSV, Export for Google Sheets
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
├── icons/
│   ├── icon-192.svg          — App icon 192×192
│   ├── icon-512.svg          — App icon 512×512
│   └── icon-maskable-512.svg — Maskable icon for Android adaptive icons
└── README.md
```

---

## Running Locally

You need a local HTTP server (browsers block service workers on `file://` URLs).

**Option 1 — VS Code Live Server**
1. Install the [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)
2. Right-click `index.html` → **Open with Live Server**

**Option 2 — Node.js `http-server`**
```bash
npx http-server . -p 3000
# then open http://localhost:3000
```

**Option 3 — Python**
```bash
python3 -m http.server 3000
# then open http://localhost:3000
```

---

## Deployment (Free, No Paid Domain Required)

### ✅ Recommended: GitHub Pages (free, permanent URL)

1. Create a GitHub repository (public or private)
2. Push all project files to the repo root
3. Go to **Settings → Pages → Source → Deploy from a branch → main → / (root)**
4. Your app will be live at: `https://yourusername.github.io/your-repo-name/`

> **Important:** If deploying to a subdirectory (not the root of a custom domain),
> change `"start_url": "./"` in `manifest.webmanifest` to match your path,
> e.g. `"start_url": "/your-repo-name/"`.

### Netlify (drag-and-drop, instant)

1. Go to [app.netlify.com](https://app.netlify.com)
2. Drag your project folder onto the Netlify dashboard
3. Done — you get a `*.netlify.app` URL instantly

Or via CLI:
```bash
npm install -g netlify-cli
netlify deploy --dir . --prod
```

### Vercel

```bash
npm install -g vercel
vercel --prod
```

Or connect your GitHub repo at [vercel.com](https://vercel.com) and set the root directory.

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

> iOS PWA limitations: push notifications and background sync are not available.
> The app will work offline (UI shell) after first load.

---

## Export Behavior & Known Limitations

### Copy Table (TSV)
- Copies a tab-separated table to clipboard
- Paste directly into Excel or Google Sheets
- **Limitation:** Numeric columns contain comma-formatted numbers (e.g. `9,450.00`).
  Google Sheets may import these as text. Apply **Format → Number** after pasting,
  or use **Export CSV** for clean numeric values.

### Export CSV
- Downloads `filename.csv` with a UTF-8 BOM prefix for correct Hebrew display
- Numeric columns use plain decimals (`9450.00`) — Google Sheets reads these as numbers
- Compatible with Excel, LibreOffice, and Google Sheets import

### Export for Google Sheets
- Same as Export CSV but filename is suffixed with `_google_sheets`
- To import: Google Sheets → **File → Import → Upload → `filename_google_sheets.csv`**
- Select **"Detect automatically"** for separator and **"No"** for convert text to numbers

---

## Icons: Converting SVG to PNG (Optional)

SVG icons work in most modern browsers and PWAs. For maximum compatibility
(especially iOS Safari and older Android), convert to PNG:

```bash
# Using Inkscape (free)
inkscape icons/icon-192.svg  --export-png=icons/icon-192.png  -w 192 -h 192
inkscape icons/icon-512.svg  --export-png=icons/icon-512.png  -w 512 -h 512

# Or use https://svgtopng.com / Figma / ImageMagick
```

Then update `manifest.webmanifest` to reference the PNG files and add `"type": "image/png"`.

---

## Bumping the Cache Version (After Updates)

When you deploy new files, update the cache version in `service-worker.js`:

```js
const CACHE_VERSION = 'v2'; // was 'v1'
```

This causes the service worker to activate the new cache and discard the old one.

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

MIT — free to use, modify, and deploy.
