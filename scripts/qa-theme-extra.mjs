import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });
const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const baseUrl = process.env.APP_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--disable-gpu'] });

async function shot(page, name) {
  await page.screenshot({ path: join(outDir, `${name}.png`), type: 'png' });
  console.log('saved', name);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log('ok:', message);
}

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.library-sheet', { timeout: 30000 });
await page.waitForTimeout(1000);

// Search modal.
await page.keyboard.press('Control+K');
await page.waitForSelector('.search-modal');
await page.locator('.search-modal__query input').fill('维尔汀');
await page.waitForSelector('.search-hit', { timeout: 15000 });
await page.waitForTimeout(500);
assert((await page.locator('.search-hit__id').count()) === 0, 'search results hide chapter numbers');
await shot(page, 'qa-search-old-screen');
await page.keyboard.press('Escape');
await page.waitForTimeout(250);

// Sync modal.
await page.locator('.rail__item').filter({ hasText: '同步' }).click();
await page.waitForSelector('.sync-modal');
await page.waitForTimeout(600);
await shot(page, 'qa-sync-old-screen');
await page.locator('.sync-modal .icon-btn--close').click();
await page.waitForTimeout(200);

// Preferences modal.
await page.locator('.rail__item').filter({ hasText: '设置' }).click();
await page.waitForSelector('.prefs-modal');
await page.waitForTimeout(400);
await shot(page, 'qa-prefs-old-screen');
await page.locator('.prefs-modal .icon-btn--close').click();
await page.waitForTimeout(200);

// Save reading progress at a later episode, then inspect the reading log and trails drawer.
await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await page.waitForSelector('.reading-canvas', { timeout: 15000 });
await page.waitForTimeout(500);
await page.locator('button[aria-label="展开目录"]').click();
await page.locator('.toc-item').nth(7).click();
await page.waitForTimeout(1200);
const activeToc = await page.locator('.toc-item.is-active .toc-item__title').innerText();
assert(activeToc === '槲寄生', 'TOC jumps to a later episode');

await page.locator('button[aria-label="本章小径"]').click();
await page.waitForSelector('.trails-drawer');
await page.waitForTimeout(400);
assert((await page.locator('.trail-group__num').count()) === 0, 'trail drawer no longer displays trail/episode ordinals');
await shot(page, 'qa-trails-drawer-old-screen');
await page.locator('.trails-drawer .icon-btn').first().click();
await page.waitForTimeout(200);

await page.evaluate(() => { location.hash = '#/log'; });
await page.waitForSelector('.log-sheet');
await page.waitForTimeout(500);
const logKickers = await page.locator('.log-file__kicker').allInnerTexts();
assert((await page.locator('.log-file').count()) > 0 && !logKickers.some((line) => /\b101\b/.test(line)), 'reading log hides chapter numbers');
await shot(page, 'qa-log-old-screen');
console.log('page errors:', errors);
await context.close();

// One-time migration from the former default themes to Night Show.
const migrateContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
await migrateContext.addInitScript(() => {
  localStorage.setItem('storm-archive.reader-settings.v1', JSON.stringify({ theme: 'manuscript' }));
});
const migratePage = await migrateContext.newPage();
await migratePage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await migratePage.waitForSelector('.library-sheet', { timeout: 30000 });
await migratePage.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await migratePage.waitForSelector('.reading-canvas', { timeout: 15000 });
await migratePage.waitForTimeout(500);
const migratedBg = await migratePage.locator('.reader').evaluate((el) => getComputedStyle(el).getPropertyValue('--rd-bg').trim());
assert(migratedBg === '#151412', 'former default manuscript theme migrates to Night Show once');
const storedAfterMigration = await migratePage.evaluate(() => JSON.parse(localStorage.getItem('storm-archive.reader-settings.v1')).theme);
assert(storedAfterMigration === 'nightshow', 'migrated theme is persisted');
await migrateContext.close();

// Explicit non-default themes must stay untouched.
const customContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
await customContext.addInitScript(() => {
  localStorage.setItem('storm-archive.reader-settings.v1', JSON.stringify({ theme: 'storm' }));
});
const customPage = await customContext.newPage();
await customPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await customPage.waitForSelector('.library-sheet', { timeout: 30000 });
await customPage.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await customPage.waitForSelector('.reading-canvas', { timeout: 15000 });
await customPage.waitForTimeout(500);
const customBg = await customPage.locator('.reader').evaluate((el) => getComputedStyle(el).getPropertyValue('--rd-bg').trim());
assert(customBg === '#0e1b17', 'explicit Storm Night theme is preserved');
await customContext.close();

await browser.close();
