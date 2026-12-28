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

async function bilingualLabels(target) {
  return target.locator('.bilingual-pair:has(> :nth-child(2))').first().evaluate((pair) =>
    Array.from(pair.children, (node) => node.lang));
}

async function checkPairs(target) {
  // Only text near the screen is laid out, so bring the pair there before measuring it.
  const first = target.locator('.bilingual-pair:has(> :nth-child(2))').first();
  await first.scrollIntoViewIfNeeded();
  await target.waitForTimeout(100);
  const layout = await first.evaluate((pair) => {
    const [a, b] = Array.from(pair.children, (node) => node.getBoundingClientRect());
    return b.top >= a.bottom && Math.abs(a.left - b.left) < 1 &&
      pair.nextElementSibling.getBoundingClientRect().top - b.bottom > b.top - a.bottom;
  });
  assert(layout, 'translation below primary, with a larger gap between pairs');
}

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'zh-CN' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.library-sheet', { timeout: 30000 });
await page.waitForTimeout(1200);

assert((await page.locator('.chapter-card__id').count()) === 0, 'chapter card numbers are not displayed');
assert(!/\b1\d\d\b/.test(await page.locator('.stage').innerText()), 'the volume on stage hides its chapter id');
await shot(page, 'qa-home-old-screen');

// Language dropdown must sit above the posters (regression for the stacking bug).
await page.locator('.lang-menu__trigger').click();
await page.waitForSelector('.lang-menu__panel');
await page.waitForTimeout(250);
const panelBox = await page.locator('.lang-menu__panel').boundingBox();
if (!panelBox) throw new Error('language panel has no layout box');
const topElement = await page.evaluate(({ x, y }) => {
  const node = document.elementFromPoint(x, y);
  return node ? { tag: node.tagName, text: node.textContent?.slice(0, 40), inPanel: Boolean(node.closest('.lang-menu__panel')) } : null;
}, { x: panelBox.x + panelBox.width / 2, y: panelBox.y + 70 });
assert(Boolean(topElement?.inPanel), 'language picker sits above the posters and stays clickable');
await shot(page, 'qa-language-menu');
await page.keyboard.press('Escape');
await page.locator('.lang-menu__panel').waitFor({ state: 'detached' });

// Reader (default theme should be "Night Show").
const backBox = page.evaluate(() => new Promise((resolve) => {
  const observer = new MutationObserver(() => {
    const button = document.querySelector('.reader-loading__back');
    if (!button) return;
    observer.disconnect();
    const rect = button.getBoundingClientRect();
    resolve({ left: rect.left, middle: rect.top + rect.height / 2, height: rect.height });
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => { observer.disconnect(); resolve(null); }, 5000);
}));
await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
const loadingBack = await backBox;
await page.waitForSelector('.reading-canvas', { timeout: 15000 });
const readerBack = await page.locator('.reader-bar__back').boundingBox();
assert(loadingBack?.height >= 44 && Math.abs(loadingBack.left - readerBack.x) < 2 && Math.abs(loadingBack.middle - readerBack.y - readerBack.height / 2) < 4,
  'loading back button sits where the reader puts it, with a large hit area');
await page.waitForTimeout(900);
assert(await page.locator('.reader').evaluate((el) => getComputedStyle(el).getPropertyValue('--rd-bg').trim()) === '#151412', 'reader defaults to the Night Show palette');
assert(!(await page.locator('.reader-bar__title').innerText()).includes('101'), 'reader breadcrumb hides the chapter number');
assert(!(await page.locator('.reader-toc').isVisible()), 'contents stay closed until asked for');
await page.locator('button[aria-label="展开目录"]').click();
assert(!(await page.locator('.reader-toc__under').innerText()).includes('101'), 'TOC subtitle hides the chapter number');
assert(!/\b101\b/.test(await page.locator('.chapter-head').innerText()), 'chapter header hides the chapter number');
assert((await page.locator('.episode__number').first().innerText()) === '1', 'episode number is its place, not the raw episode id');
assert(await page.locator('button[aria-label="双语对照"]').isDisabled(), 'comparison button is disabled while only one language is installed');
await shot(page, 'qa-reader-old-screen');

// Cross-chapter jump dialog.
await page.locator('.reader-toc__jump').click();
await page.waitForSelector('.jump-modal');
await page.waitForTimeout(350);
const jumpGroups = await page.locator('.jump-group h3').allInnerTexts();
assert(jumpGroups.join('|') === '主线|活动剧情|角色剧情|轶事|其他剧情|独立小径', 'jump dialog groups every story category');
await shot(page, 'qa-jump-dialog');
const jumpBefore = await page.locator('.reader-bar__title').innerText();
const activityGroup = page.locator('.jump-group').filter({ has: page.locator('h3', { hasText: '活动剧情' }) });
await activityGroup.locator('.jump-item').first().click();
await page.waitForTimeout(700);
const jumpAfter = await page.locator('.reader-bar__title').innerText();
assert((await page.evaluate(() => location.hash)).startsWith('#/read/zh-CN/11101') && jumpBefore !== jumpAfter, 'cross-chapter jump navigates into another category');

// Install the bundled English snapshot to exercise bilingual reading.
await page.evaluate(() => { location.hash = '#/'; });
await page.waitForSelector('.library-sheet');
await page.locator('.rail__item').filter({ hasText: '同步' }).click();
await page.waitForSelector('.sync-modal');
await page.locator('.sync-lang').filter({ hasText: 'English' }).click();
await page.waitForTimeout(200);
const loadSeed = page.getByRole('button', { name: /载入内置快照/ });
await loadSeed.waitFor({ timeout: 10000 });
await loadSeed.click();
await page.waitForSelector('.sync[data-state="success"]', { timeout: 90000 });
await page.waitForTimeout(300);
await page.getByRole('button', { name: /回到书架/ }).click();
await page.waitForSelector('.library-sheet');

// Bilingual view on a supported chapter.
await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await page.waitForSelector('.reading-canvas', { timeout: 15000 });
await page.waitForTimeout(500);
await page.locator('button[aria-label="双语对照"]').click();
await page.waitForSelector('.bilingual-modal');
await page.waitForTimeout(300);
await shot(page, 'qa-bilingual-dialog');
const bilingualSelects = page.locator('.bilingual-modal select');
await bilingualSelects.nth(1).selectOption('en');
await page.waitForTimeout(600);
await page.getByRole('button', { name: '完成' }).click();
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
await page.waitForTimeout(500);
await checkPairs(page);
assert(await page.locator('.bilingual-pair').evaluateAll((pairs) => {
  const combat = pairs.filter((pair) => /COMBAT|战斗。?$/.test(pair.textContent) && pair.querySelector('.block--stage'));
  return combat.length > 0 && combat.every((pair) => pair.textContent === '此处有一场战斗');
}), 'shared COMBAT cues appear only once, in the primary language');
let labels = await bilingualLabels(page);
assert(labels.join('|') === 'zh-CN|en', 'bilingual view shows both selected languages');
assert(await page.locator('[data-bilingual-side][lang="en"] .block').count() > 5, 'comparison line renders translated story blocks');
assert((await page.locator('.bilingual-notice').count()) === 0, 'supported chapter shows no suspension notice');
console.log('header language line:', await page.locator('.chapter-head__meta').innerText());
await shot(page, 'qa-bilingual-chapter');
await page.locator('.bilingual-pair').nth(4).evaluate((pair) => pair.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(650);
await shot(page, 'qa-paired-dialogue');

// Saved reading position should survive the switch from single-language to bilingual layout.
await page.locator('.toc-item').nth(7).click();
await page.waitForTimeout(1000);
let activeToc = await page.locator('.toc-item.is-active .toc-item__title').innerText();
assert(activeToc === '槲寄生', 'TOC works in bilingual mode');
await page.evaluate(() => { location.hash = '#/read/zh-CN/102'; });
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
await page.waitForTimeout(300);
await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
await page.waitForTimeout(1000);
activeToc = await page.locator('.toc-item.is-active .toc-item__title').innerText();
assert(activeToc === '槲寄生', 'bilingual layout restores the saved episode position');

// Unsupported chapter (not yet in the English pack) must suspend comparison, then resume automatically.
await page.evaluate(() => { location.hash = '#/read/zh-CN/114'; });
await page.waitForSelector('.reading-canvas', { timeout: 15000 });
await page.waitForSelector('.bilingual-notice', { timeout: 15000 });
await page.waitForTimeout(500);
assert((await page.locator('.bilingual-pairs').count()) === 0, 'missing chapter falls back to the original language');
assert((await page.locator('.bilingual-notice').innerText()).includes('English 尚未收录本卷'), 'suspension notice names the unsupported comparison language');
assert(!(await page.locator('button[aria-label="双语对照"]').evaluate((el) => el.classList.contains('is-active'))), 'comparison button is disabled while suspended');
await shot(page, 'qa-bilingual-suspended');
await page.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
assert((await page.locator('.bilingual-notice').count()) === 0, 'comparison resumes automatically on the next supported chapter');

// Swap primary/comparison languages from inside the dialog.
await page.locator('button[aria-label="双语对照"]').click();
await page.waitForSelector('.bilingual-modal');
await page.locator('.bilingual-modal select').nth(0).selectOption('en');
await page.waitForTimeout(900);
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
labels = await bilingualLabels(page);
assert((await page.evaluate(() => location.hash)) === '#/read/en/101' && labels.join('|') === 'en|zh-CN', 'changing the primary language swaps the pair and navigates to the same chapter');
await shot(page, 'qa-bilingual-swapped');
await page.locator('button[aria-label="双语对照"]').click();
await page.waitForSelector('.bilingual-modal');
await page.locator('.bilingual-modal select').nth(0).selectOption('zh-CN');
await page.waitForTimeout(900);
await page.waitForSelector('.bilingual-pairs', { timeout: 15000 });
labels = await bilingualLabels(page);
assert((await page.evaluate(() => location.hash)) === '#/read/zh-CN/101' && labels.join('|') === 'zh-CN|en', 'swapping back restores the original pair');

// Mobile bilingual layout shares the same context data.
const mobilePage = await context.newPage();
await mobilePage.setViewportSize({ width: 390, height: 844 });
await mobilePage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await mobilePage.waitForSelector('.library-sheet', { timeout: 30000 });
await mobilePage.evaluate(() => { location.hash = '#/read/zh-CN/101'; });
await mobilePage.waitForSelector('.bilingual-pairs', { timeout: 15000 });
await mobilePage.waitForTimeout(500);
await checkPairs(mobilePage);
await mobilePage.screenshot({ path: join(outDir, 'qa-mobile-bilingual.png'), type: 'png' });
console.log('saved qa-mobile-bilingual');
await mobilePage.close();

// Settings paper tab should show the new default.
await page.locator('.reader-bar__settings').click();
await page.waitForSelector('.settings-drawer');
await page.locator('.settings-tab').filter({ hasText: '纸面' }).click();
await page.waitForTimeout(400);
const activeTheme = await page.locator('.theme-card.is-active').innerText();
assert(activeTheme.includes('夜场'), 'reading settings default to the Night Show theme');
await shot(page, 'qa-reader-settings-old-screen');
await page.locator('.settings-tab').filter({ hasText: '阅读' }).click();
await page.locator('.ink-segment button').filter({ hasText: '分幕翻页' }).click();
await page.waitForTimeout(400);
await page.locator('.settings-drawer__foot .btn--primary').click();
await page.waitForSelector('.episode--page.bilingual-episode, .episode--page .bilingual-pairs', { timeout: 15000 });
assert((await page.locator('.episode--page .bilingual-pairs').count()) === 1, 'bilingual comparison also works in paged reading mode');

assert(!errors.length, `page errors: ${errors.join('; ')}`);
await context.close();
await browser.close();
