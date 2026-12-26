import { chromium } from 'playwright-core';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';

// Simulates the asset layout produced by Android AAPT2, which unpacks
// `seed.*.json.gz` into raw `seed.*.json` files without the .gz suffix.
const root = resolve(import.meta.dirname, '..');
const tempRoot = resolve(root, '..', 'toolchains', 'android-sim-web');
if (existsSync(tempRoot)) rmSync(tempRoot, { recursive: true, force: true });
cpSync(join(root, 'dist'), tempRoot, { recursive: true });
const seedDir = join(tempRoot, 'seed');
for (const name of readdirSync(seedDir)) {
  if (!name.endsWith('.json.gz')) continue;
  const source = join(seedDir, name);
  writeFileSync(source.slice(0, -3), gunzipSync(readFileSync(source)));
  unlinkSync(source);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json',
};

const requests = [];
const server = http.createServer((request, response) => {
  let pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const target = resolve(tempRoot, `.${pathname}`);
  if (target !== tempRoot && !target.startsWith(tempRoot + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = readFileSync(target);
    requests.push({ path: pathname, status: 200 });
    response.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream' });
    response.end(body);
  } catch {
    requests.push({ path: pathname, status: 404 });
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('not found');
  }
});
await new Promise((done) => server.listen(4181, '127.0.0.1', done));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto('http://127.0.0.1:4181/?sim=android-assets', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.library-sheet', { timeout: 30000 });
await page.waitForTimeout(1500);

const result = {
  title: await page.locator('.masthead__title span').innerText(),
  chapters: await page.locator('.chapter-card').count(),
  bootError: await page.locator('.boot-screen').count(),
  gzHits: requests.filter((item) => item.path.endsWith('.gz')),
  rawJsonHits: requests.filter((item) => /\/seed\/seed\.[^.]+\.json$/.test(item.path)),
  pageErrors: errors,
};
console.log(JSON.stringify(result, null, 2));
if (result.chapters === 0 || result.bootError > 0) {
  throw new Error('Android-style asset fallback failed to boot the library');
}

await browser.close();
server.close();
