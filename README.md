# Wine Rating

A personal wine journal that runs entirely in your browser. Scan a bottle, score it from **0 to 10**,
add tasting notes and a photo, and see which grapes, regions and styles you like best.

Forked from [ProductRating](https://github.com/gray30000000/ProductRating) and rebuilt around wine,
with no backend at all.

- **Scan or add by name**: scan the barcode on the back label, or type the wine in. Bottles that are in
  [Open Food Facts](https://world.openfoodfacts.org) get their name, winery, vintage, style and picture filled in.
- **Score from 0 to 10**: 0 is undrinkable, 5 drinkable, 7 good, 10 outstanding.
- **Wine details**: winery, vintage (or NV), style (red, white, rosé, sparkling, orange, dessert, fortified),
  grape, region, price, date tasted, tasting notes and your own bottle photo.
- **Find it again**: search by name, winery, grape, region or year, filter by style, sort by score or vintage,
  or scan a bottle in the shop to see what you gave it last time.
- **Other vintages**: rate another vintage of a wine without retyping it, and see all vintages side by side.
- **Insights**: how you score, your average by style, favourite grapes and regions, and your top wines.
- Works on phones (add it to your home screen) and desktops, including offline once it has been opened.

## Where the data lives

There is no server, account or database. Everything is stored in the browser's **IndexedDB** on the device
you use it on (wines as records, photos as JPEG blobs shrunk to ≤1280px). Nothing is uploaded; the only
network request the app makes besides loading itself is the barcode lookup to Open Food Facts.

Because of that:

- Each browser/device has its own separate journal.
- Clearing site data or uninstalling the home-screen app deletes the journal. The app asks the browser for
  persistent storage so it isn't cleaned up automatically, but **Settings → Export backup** is the safe way
  to keep it. A backup is a single JSON file with every wine and photo.
- **Settings → Import backup** loads a backup on another device (wines already there are kept).

## Run locally

```powershell
npm install
npm start
```

Open http://localhost:4200. The camera needs HTTPS (or `localhost`), so to scan on your phone,
deploy to GitHub Pages.

## Deploy to GitHub Pages

1. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main` (or run the workflow by hand from the **Actions** tab). The site appears at
   `https://<your-user>.github.io/<repo-name>/`.

No configuration or secrets are needed. The app uses hash URLs (`…/#/insights`) so links and reloads work
on GitHub Pages without server-side routing.

## Install it on your phone

The app is a Progressive Web App (manifest, icons and an Angular service worker):

- **Android (Chrome)**: open the site, then tap **Install app** in the banner or ⋮ menu.
- **iPhone (Safari)**: open the site, tap **Share → Add to Home Screen**.

On iPhone the home-screen app has its own storage, separate from Safari's, so rate from one or the other
(or move between them with a backup). When a new version is deployed, the app shows an **Update** banner.

Barcode scanning uses the browser's built-in `BarcodeDetector` where it exists (Chrome on Android, macOS)
and falls back to [ZXing](https://github.com/zxing-js/browser) elsewhere (iPhone Safari, Windows, Firefox).

The logo source is [`public/icons/icon.svg`](public/icons/icon.svg).

## Project layout

```
src/app/
  core/     IndexedDB storage, wines (+ backup/import), photos, barcode lookup, models
  shared/   barcode scanner, 0–10 score picker/badge/bar, photo, icons
  pages/    my wines (search + scan), rate, wine detail, insights, settings
.github/workflows/deploy.yml   builds and publishes to GitHub Pages
```

Built with Angular 21 (standalone components, signals, zoneless).
