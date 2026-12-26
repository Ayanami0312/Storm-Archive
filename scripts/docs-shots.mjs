import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'docs', 'screenshots');
mkdirSync(outDir, { recursive: true });
const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const baseUrl = process.env.APP_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--disable-gpu'] });

async function jpeg(page, name) {
  await page.screenshot({ path: join(outDir, `${name}.jpg`), type: 'jpeg', quality: 88 });
  console.log('saved', name);
}

async function desktop() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.library-sheet', { timeout: 30000 });
  await page.waitForTimeout(1000);
  await jpeg(page, 'archive-room');

  // Reader (light manuscript theme) on a dialogue-heavy chapter.
  await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
  await page.waitForSelector('.reading-canvas', { timeout: 10000 });
  await page.waitForTimeout(800);
  await page.locator('.toc-item').nth(1).click();
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const sc = document.querySelector('.reader-scroll');
    if (sc) sc.scrollTop += 10;
  });
  await page.waitForTimeout(500);
  await jpeg(page, 'reader');

  // Reading settings drawer.
  await page.locator('.reader-bar__settings').click();
  await page.waitForSelector('.settings-drawer');
  await page.locator('.settings-tab').filter({ hasText: '纸面' }).click();
  await page.waitForTimeout(500);
  await jpeg(page, 'reader-settings');
  await page.locator('.theme-card').filter({ hasText: '暴雨夜' }).click();
  await page.waitForTimeout(400);
  await page.locator('.settings-drawer__foot .btn').click();
  await page.waitForTimeout(650);
  await jpeg(page, 'reader-storm-night');

  // Card catalogue search.
  await page.keyboard.press('Control+K');
  await page.waitForSelector('.search-modal');
  await page.locator('.search-modal__query input').fill('维尔汀');
  await page.waitForTimeout(900);
  await jpeg(page, 'search');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  // Sync dialog.
  await page.locator('.reader-bar__back').click();
  await page.waitForSelector('.library-sheet');
  await page.waitForTimeout(300);
  await page.locator('.rail__item').filter({ hasText: '同步' }).click();
  await page.waitForSelector('.sync-modal');
  await page.waitForFunction(() => {
    const status = document.querySelector('.sync-status')?.textContent || '';
    return (status.includes('已校准') || status.includes('可更新')) && !status.includes('校准中');
  }, { timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  await jpeg(page, 'sync');
  console.log('desktop page errors:', errors.slice(0, 5));
  await context.close();
}

async function mobile() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.library-sheet', { timeout: 30000 });
  await page.waitForTimeout(900);
  await jpeg(page, 'mobile-archive');
  await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
  await page.waitForSelector('.reading-canvas', { timeout: 10000 });
  await page.waitForTimeout(700);
  await page.locator('.toc-item').nth(1).click().catch(async () => {
    await page.locator('.reader-bar button[aria-label="收起目录"]').click();
    await page.locator('.toc-item').nth(1).click();
  });
  await page.waitForTimeout(700);
  await jpeg(page, 'mobile-reader');
  await context.close();
}

async function bilingual() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'zh-CN' });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.library-sheet', { timeout: 30000 });
  await page.waitForTimeout(700);

  // Load the bundled English snapshot so the parallel reading view has a pair.
  await page.locator('.rail__item').filter({ hasText: '同步' }).click();
  await page.waitForSelector('.sync-modal');
  await page.locator('.sync-lang').filter({ hasText: 'English' }).click();
  await page.getByRole('button', { name: /载入内置快照/ }).click();
  await page.waitForSelector('.sync-result--success', { timeout: 90000 });
  await page.getByRole('button', { name: /回到书架继续阅读/ }).click();
  await page.waitForSelector('.library-sheet');

  await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
  await page.waitForSelector('.reading-canvas', { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.locator('button[aria-label="双语对照"]').click();
  await page.waitForSelector('.bilingual-modal');
  await page.locator('.bilingual-modal select').nth(1).selectOption('en');
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '完成' }).click();
  await page.waitForSelector('.bilingual-pairs', { timeout: 10000 });
  await page.waitForTimeout(600);
  await jpeg(page, 'bilingual');

  await page.locator('.reader-toc__jump').click();
  await page.waitForSelector('.jump-modal');
  await page.waitForTimeout(450);
  await jpeg(page, 'jump-dialog');
  await context.close();
}

await desktop();
await mobile();
await bilingual();
await browser.close();
