<div align="center">

# openQR

**Ad-Free · Login-Free · Offline-First · Privacy-Focused**

A fast, modern, and privacy-first QR code generator and reader that runs entirely in your browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-white.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Made with Vanilla JS](https://img.shields.io/badge/Built%20with-Vanilla%20JS-yellow.svg)]()
[![No Backend](https://img.shields.io/badge/Backend-None-lightgrey.svg)]()

[Live Demo](https://raigenlabs.github.io/openQR) · [Report Bug](../../issues) · [Request Feature](../../issues)

</div>

---

## What is openQR?

Most QR tools force you through ads, account signups, and paywalls just to download a clean image or scan a code. openQR eliminates all of that.

Generate customizable QR codes (solid or linear gradient, 6 dot styles, center logo), export as PNG or SVG, share configurations via URL, and scan QR codes via live camera or image upload — all locally in your browser with full offline PWA support.

---

## Features

| Feature | Details |
|---|---|
| ⚡ Instant generation | QR codes render in real-time as you type |
| 🎨 Solid & Gradient colors | 9 solid presets (including white), 5 linear gradient presets, custom color pickers, rotation angles, and contrast warnings |
| ⬜ Background color | Independent transparent default, 7 background presets, and custom background color picker |
| 🔵 Dot styles | 6 styles — Rounded, Square, Dots, Classy, Classy+, Extra-Rounded |
| 🖼 Logo embedding | Upload any image and embed it in the center of the QR |
| 📥 PNG & SVG export | Export raster PNG or scalable vector SVG with descriptive filenames, watermark-free |
| 📷 QR Scanner / Reader | Unified camera toggle + front/rear camera switching or local image upload (PNG, JPG, JPEG, WEBP) |
| 🔗 Share via URL | Encode QR content and styling into shareable query parameters without a backend |
| 🌗 Dark & Light theme | System-aware theme with manual toggle and `localStorage` persistence |
| 📱 Installable PWA | Self-hosted dependencies and service worker caching for offline generation and image scanning |
| 🔒 100% client-side | Zero server, zero database, zero data collection |

---

## Tech Stack

- **HTML5 & CSS3** — Semantic markup, CSS custom properties (`[data-theme]`), responsive layout down to 320px
- **Vanilla JavaScript** — Modular scripts under `js/` with zero frameworks and zero build steps
- **[qr-code-styling](https://github.com/kozakdenys/qr-code-styling)** *(MIT, self-hosted)* — QR generation with gradient, dot style, logo, PNG, and SVG support
- **[jsQR](https://github.com/cozmo/jsQR)** *(Apache-2.0, self-hosted)* — Pure JS QR decoding fallback alongside native `BarcodeDetector`
- **[Lucide Icons](https://lucide.dev)** *(ISC, self-hosted)* — Consistent outline iconography

---

## Getting Started

No install. No build step.

**1. Clone the repository:**
```bash
git clone https://github.com/raigenlabs/openQR.git
cd openQR
```

**2. Run a local server (recommended for PWA, service worker, and camera access):**
```bash
# with Python
python3 -m http.server 3000

# with Node
npx serve .
```

Then visit `http://localhost:3000` in your browser.

> **Note on `file://`:** Opening `index.html` directly via `file://` works for basic QR generation and image scanning, but Service Worker registration, PWA installation, and camera access require `https://` or `http://localhost`.

---

## PWA & Offline Capabilities

After your first visit over HTTPS (or `localhost`), `service-worker.js` caches the HTML, CSS, JavaScript modules, icons, and self-hosted runtime libraries (`qr-code-styling.js`, `jsQR.min.js`, `lucide.min.js`).

Once cached:
- **Works offline:** App startup, QR generation, customization, PNG/SVG export, and local image scanning all work without network access.
- **Installable:** Supported browsers display an **Install App** button in the header and allow standalone installation via `manifest.json`.
- **Online/Offline indicator:** The header displays live connectivity status.

---

## Scanner Compatibility

- **Image Upload (PNG, JPG, JPEG, WEBP):** Works across modern desktop and mobile browsers using native `BarcodeDetector` when available and `jsQR` as a universal fallback.
- **Live Camera:** Uses `navigator.mediaDevices.getUserMedia` with rear-camera preference (`facingMode: { ideal: 'environment' }`) and multi-camera switching. Requires HTTPS (or `localhost`) and user permission.
- **Safety:** Scanned URLs are never opened automatically; only validated `http:` / `https:` links show an explicit **Open Link** action.

---

## Privacy Guarantees

- All QR generation, rendering, exporting, and scanning happen strictly in your browser.
- Uploaded logos and scanned images are never transmitted to any server.
- Share URLs never include uploaded base64 logo data.
- The only optional external network request is fetching the public GitHub repository star count when online (and fetching optional Google Font `Manrope`, which gracefully falls back to `system-ui` offline).

---

## Project Structure

```text
openQR
├── .gitignore
├── CONTRIBUTING.md
├── LICENSE
├── README.md
├── index.html
├── manifest.json
├── offline.html
├── service-worker.js
├── styles.css
├── wireframe.tldr
├── assets/
│   ├── github-stats/
│   │   ├── star-history-dark.svg
│   │   ├── star-history.json
│   │   ├── star-history.svg
│   │   └── stargazers.svg
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512-maskable.png
│   │   └── icon-512.png
│   └── libraries/
│       ├── jsQR.min.js
│       ├── lucide.min.js
│       └── qr-code-styling.js
├── .github/
│   ├── scripts/
│   │   └── update-stargazers.mjs
│   └── workflows/
│       └── update-stargazers.yml
└── js/
    ├── app.js
    ├── pwa.js
    ├── qr-export.js
    ├── qr-generator.js
    ├── qr-scanner.js
    ├── share.js
    └── theme.js
```

---

## Stargazers

Thank you to everyone who stars openQR. Your support motivates us to keep building.

[![Stargazers](assets/github-stats/stargazers.svg)](https://github.com/raigenlabs/openQR/stargazers)

## Star History

<a href="https://www.star-history.com/#raigenlabs/openQR&Date">
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="assets/github-stats/star-history-dark.svg"
    />
    <img
      alt="Star history of openQR"
      src="assets/github-stats/star-history.svg"
    />
  </picture>
</a>

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a pull request.

---

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for more information.

---

## Author

**Raghvendra Sahu**

> *Built with care — simple, clean, and free.*
