import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const resDir = join(root, 'android', 'app', 'src', 'main', 'res');
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const iconSvg = readFileSync(join(root, 'public', 'icon.svg'), 'utf8');
const emblemGroup = iconSvg.match(/<g[\s\S]*<\/g>/)?.[0];
if (!emblemGroup) throw new Error('Could not find the emblem group in public/icon.svg');

const PAPER = '#1e1915';
const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 256) scale(0.84) translate(-256 -256)">${emblemGroup}</g></svg>`;

const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--disable-gpu'] });

async function render(html, width, height, output, transparent = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  mkdirSync(dirname(output), { recursive: true });
  await page.screenshot({ path: output, omitBackground: transparent });
  await page.close();
  console.log('saved', output.slice(resDir.length + 1));
}

function iconHtml(svg, size, round) {
  return `<!doctype html><html><head><style>
    html,body{margin:0;width:${size}px;height:${size}px;background:transparent;overflow:hidden}
    svg{display:block;width:100%;height:100%}
    .round{width:100%;height:100%;border-radius:50%;background:${PAPER};overflow:hidden;display:flex;align-items:center;justify-content:center}
    .round svg{width:92%;height:92%}
  </style></head><body>${round ? `<div class="round">${svg}</div>` : svg}</body></html>`;
}

function foregroundHtml() {
  return `<!doctype html><html><head><style>
    html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}
    svg{display:block;width:100%;height:100%}
  </style></head><body>${foregroundSvg}</body></html>`;
}

function splashHtml(width, height) {
  return `<!doctype html><html><head><style>
    html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}
    body{
      background:radial-gradient(ellipse at 50% 36%, #3d2a1e 0%, #231b15 46%, #120e0b 100%);
      color:#f0e2ca;
      font-family:'Songti SC','STSong','SimSun',serif;
      display:flex;
      align-items:center;
      justify-content:center;
    }
    .wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;transform:translateY(-1vmin)}
    .wrap>svg{width:min(34vmin,420px);height:auto;filter:drop-shadow(0 0 16px rgba(204,118,82,.18))}
    .title{margin-top:3.5vmin;padding-left:.22em;font-size:min(8.6vmin,104px);font-weight:700;letter-spacing:.22em;line-height:1.2;color:#f0e2ca}
    .latin{margin-top:1.2vmin;font-family:Georgia,'Times New Roman',serif;font-size:min(3.1vmin,38px);font-style:italic;letter-spacing:.18em;color:rgba(240,226,202,.5)}
  </style></head><body><div class="wrap">${foregroundSvg}<div class="title">暴雨档案</div><div class="latin">STORM ARCHIVE</div></div></body></html>`;
}

const densities = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432],
];

for (const [density, iconSize, foregroundSize] of densities) {
  const dir = join(resDir, `mipmap-${density}`);
  await render(iconHtml(iconSvg, iconSize, false), iconSize, iconSize, join(dir, 'ic_launcher.png'));
  await render(iconHtml(foregroundSvg, iconSize, true), iconSize, iconSize, join(dir, 'ic_launcher_round.png'), true);
  await render(foregroundHtml(), foregroundSize, foregroundSize, join(dir, 'ic_launcher_foreground.png'), true);
}

// Android 12+ splash icon (a transparent Old Screen emblem).
await render(foregroundHtml(), 512, 512, join(resDir, 'drawable-nodpi', 'ic_splash_logo.png'), true);

// Legacy splash screens (pre-Android 12).
const splashes = [
  ['drawable', 480, 320],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
];
for (const [dirName, width, height] of splashes) {
  await render(splashHtml(width, height), width, height, join(resDir, dirName, 'splash.png'));
}

await browser.close();
console.log('Android icons and splash screens generated in', resDir);
