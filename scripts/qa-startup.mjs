import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Use an isolated profile and real IndexedDB. Never touch the user's archive.
const server = await createServer({ server: { host: '127.0.0.1', port: 5197 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://**', (route) => route.abort());
  let downloads = 0;
  page.on('request', (req) => { if (req.url().includes('/seed/seed.')) downloads++; });
  const shelf = page.locator('.library-sheet .chapter-card').first();
  const start = Date.now();
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' });
  await shelf.waitFor();
  const counts = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('storm-archive');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const names = ['packs', 'chapters', 'search'];
    const tx = db.transaction(names);
    return Promise.all(names.map((name) => new Promise((resolve, reject) => {
      const req = tx.objectStore(name).count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    })));
  });
  console.log('Fresh install (dev server) ms:', Date.now() - start, 'packs/chapters/search:', counts);
  assert.equal(counts[0], 1);
  assert.ok(counts[1] > 0 && counts[1] === counts[2]);
  assert.equal(downloads, 1);

  // Simulate a slow/offline index. A populated shelf must render before it resolves.
  let pending;
  await page.route('**/seed/index.json', (route) => { pending = route; });
  const reload = Date.now();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await shelf.waitFor({ timeout: 5000 });
  console.log('Repeat launch with stalled index ms:', Date.now() - reload);
  assert.ok(pending);
  await pending.abort();
  await shelf.waitFor();
  assert.equal(downloads, 1);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
