import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: chromePath, headless: true });

const iconSvg = readFileSync(join(root, 'public', 'icon.svg'), 'utf8');

function pageFor(svg, px) {
  return `<!doctype html><html><head><style>html,body{margin:0;background:#1e1915;width:${px}px;height:${px}px;overflow:hidden}svg{width:${px}px;height:${px}px;display:block}</style></head><body>${svg}</body></html>`;
}

async function shot(html, px, filename) {
  const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: join(outDir, filename), omitBackground: false });
  await page.close();
}

await shot(pageFor(iconSvg, 512), 512, 'icon-512.png');
await shot(pageFor(iconSvg, 192), 192, 'icon-192.png');
await shot(pageFor(iconSvg, 32), 32, 'favicon-32.png');

const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1e1915"/>
  <g transform="translate(256 256) scale(5.3) translate(-32 -32)" fill="none" stroke="#e0bf88" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="26" stroke-opacity="0.55"/>
    <path d="M9 32c6.2-8.8 13.8-13.2 23-13.2S48.8 23.2 55 32c-6.2 8.8-13.8 13.2-23 13.2S15.2 40.8 9 32Z"/>
    <circle cx="32" cy="32" r="8"/><path d="M32 25.5V32l5 3" stroke-width="1.5"/>
    <path d="M32 4.8v4.1M20.5 7.2l1.8 3.7M43.5 7.2l-1.8 3.7M11.2 13.2l2.7 2.9M52.8 13.2l-2.7 2.9" stroke-opacity="0.8"/>
    <path d="m20.2 51.6-2.1 5M28 51.9l-2.1 5M36 51.9l-2.1 5M43.8 51.6l-2.1 5" stroke-opacity="0.72"/>
    <path d="M32 49.4 33.7 52 32 54.6 30.3 52Z" fill="#cc7652" stroke="none"/>
    <circle cx="9" cy="32" r="1.1" fill="#cc7652" stroke="none"/><circle cx="55" cy="32" r="1.1" fill="#cc7652" stroke="none"/>
  </g>
</svg>`;
await shot(pageFor(maskable, 512), 512, 'icon-maskable-512.png');

// Build a Windows .ico containing 16/32/48/64/128/256 px entries rendered from the SVG.
// (PNG-in-ICO avoids any extra image dependency; 256px entry is PNG-compressed.)
const sizes = [16, 32, 48, 64, 128, 256];
const pngBuffers = [];
for (const px of sizes) {
  const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
  await page.setContent(pageFor(iconSvg, px), { waitUntil: 'load' });
  pngBuffers.push(await page.screenshot({ omitBackground: false }));
  await page.close();
}
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
const iconDir = join(root, 'build');
mkdirSync(iconDir, { recursive: true });
const entries = [];
let offset = 6 + sizes.length * 16;
for (let i = 0; i < sizes.length; i++) {
  const entry = Buffer.alloc(16);
  const px = sizes[i];
  entry.writeUInt8(px >= 256 ? 0 : px, 0);
  entry.writeUInt8(px >= 256 ? 0 : px, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffers[i].length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += pngBuffers[i].length;
}
writeFileSync(join(iconDir, 'icon.ico'), Buffer.concat([header, ...entries, ...pngBuffers]));
writeFileSync(join(iconDir, 'icon.png'), pngBuffers[5]);
await browser.close();
console.log('Icons generated in', outDir);
console.log('Windows icon generated in build/icon.ico');
