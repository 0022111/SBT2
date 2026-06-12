/**
 * Generates the PWA icons referenced by the manifest (pwa-192x192.png,
 * pwa-512x512.png) by rasterizing the brand SVG with Playwright.
 * Usage: node scripts/make-icons.mjs
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

// Flame glyph (same path as Icons.tsx), drawn on a dark rounded tile with
// an ember glow. Flame kept to ~55% of the tile so a maskable crop is safe.
const iconSvg = (size) => `<!doctype html>
<html><body style="margin:0">
<svg id="icon" width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="glow" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#ff8a2a" stop-opacity="0.32"/>
      <stop offset="55%" stop-color="#ff7a1a" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#ff7a1a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="flame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffb877"/>
      <stop offset="55%" stop-color="#ff8a2a"/>
      <stop offset="100%" stop-color="#f25c0a"/>
    </linearGradient>
  </defs>
  <rect width="100" height="100" rx="22" fill="#0c0a09"/>
  <rect width="100" height="100" rx="22" fill="url(#glow)"/>
  <rect x="0.75" y="0.75" width="98.5" height="98.5" rx="21.5" fill="none"
        stroke="rgba(255,138,42,0.28)" stroke-width="1.5"/>
  <g transform="translate(50 52) scale(2.45) translate(-12 -12.5)">
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3 1.072-1.222 2.36-2.597 2.5-4.5 2.5 2 5 4.9 5 8a6.5 6.5 0 1 1-13 0c0-1.535.692-2.94 1.5-4 .5 1.5 1 2.5 2.5 3z"
          fill="none" stroke="url(#flame)" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();

for (const size of [192, 512]) {
  await page.setContent(iconSvg(size));
  const el = page.locator("#icon");
  const png = await el.screenshot({ omitBackground: true });
  const out = new URL(`../public/pwa-${size}x${size}.png`, import.meta.url).pathname;
  writeFileSync(out, png);
  console.log(`wrote public/pwa-${size}x${size}.png (${png.length} bytes)`);
}

await browser.close();
