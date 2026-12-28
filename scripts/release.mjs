// 发布检查与归档。
//   node scripts/release.mjs check    打包前：版本号、更新日志、Git 状态是否就绪
//   node scripts/release.mjs collect  打包后：把三个包收进 release/v<版本>-build<构建号>/ 并打标签
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import JSZip from 'jszip';

const root = resolve(import.meta.dirname, '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const pkg = JSON.parse(read('package.json'));
const version = pkg.version;
const build = pkg.buildNumber;
const tag = `v${version}-build${build}`;
const target = join(root, 'release', tag);

function changelogSection() {
  const lines = read('CHANGELOG.md').split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## ${version} 构建 ${build} `));
  if (start === -1) return null;
  const length = lines.slice(start + 1).findIndex((line) => line.startsWith('## '));
  const body = lines.slice(start + 1, length === -1 ? undefined : start + 1 + length).join('\n').trim();
  return body ? { title: lines[start].slice(3).trim(), body } : null;
}

function check() {
  const problems = [];
  if (!Number.isInteger(build) || build < 1) problems.push('package.json 的 buildNumber 必须是正整数');
  const places = [
    ['package-lock.json', JSON.parse(read('package-lock.json')).version, version],
    ['android/app/build.gradle 的 versionName', read('android/app/build.gradle').match(/versionName "([^"]+)"/)?.[1], version],
    ['android/app/build.gradle 的 versionCode', read('android/app/build.gradle').match(/versionCode (\d+)/)?.[1], String(build)],
    ['src/components/PrefsDialog.tsx 的“关于”页', read('src/components/PrefsDialog.tsx').match(/STORM ARCHIVE · v([\d.]+)/)?.[1], version],
    ['docs/PORTABLE-README.txt 首行', read('docs/PORTABLE-README.txt').match(/便携版 v([\d.]+)/)?.[1], version],
    ['public/sw.js 的缓存名', read('public/sw.js').match(/storm-archive-shell-v([\d.]+)-/)?.[1], version],
  ];
  for (const [place, actual, expected] of places) {
    if (actual !== expected) problems.push(`${place} 是 ${actual ?? '（没找到）'}，应为 ${expected}`);
  }
  if (!changelogSection()) problems.push(`CHANGELOG.md 缺少“## ${version} 构建 ${build} — 日期”一节，或内容为空`);
  if (git('status', '--porcelain')) problems.push('有未提交的改动；先提交，保证每个包都能找到对应源码');
  if (git('tag', '--list', tag)) problems.push(`标签 ${tag} 已存在；请提高 buildNumber`);
  if (existsSync(target)) problems.push(`release/${tag} 已存在；不会覆盖已发布的包`);
  if (problems.length) {
    console.error(`发布检查未通过（${tag}）：\n${problems.map((item) => `  - ${item}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`发布检查通过：${tag}`);
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

async function collect() {
  check();
  const windowsZip = join(root, 'out', 'windows', `StormArchive-${version}-Windows-x64-portable.zip`);
  const apk = join(root, 'out', 'android', `StormArchive-${version}-Android.apk`);
  const dist = join(root, 'dist');
  const committedAt = Number(git('log', '-1', '--format=%ct')) * 1000;
  for (const file of [join(dist, 'index.html'), windowsZip, apk]) {
    if (!existsSync(file)) throw new Error(`缺少 ${relative(root, file)}，请先完成打包`);
    if (statSync(file).mtimeMs < committedAt) throw new Error(`${relative(root, file)} 早于最近一次提交，请重新打包`);
  }

  // 三个包必须来自同一次界面构建。
  const entry = readFileSync(join(dist, 'index.html'), 'utf8').match(/assets\/(index-[\w-]+\.js)/)?.[1];
  if (!entry) throw new Error('dist/index.html 里找不到入口脚本');
  if (!(await JSZip.loadAsync(readFileSync(windowsZip))).file(`app/assets/${entry}`)) {
    throw new Error('Windows 包与 dist 不是同一次构建');
  }
  if (!(await JSZip.loadAsync(readFileSync(apk))).file(`assets/public/assets/${entry}`)) {
    throw new Error('Android 包与 dist 不是同一次构建');
  }

  const staging = join(root, 'out', `staging-${tag}`);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  const prefix = `StormArchive-${version}-build${build}`;
  copyFileSync(windowsZip, join(staging, `${prefix}-Windows-x64-portable.zip`));
  copyFileSync(apk, join(staging, `${prefix}-Android.apk`));
  const web = new JSZip();
  for (const file of walk(dist)) web.file(relative(dist, file).split(sep).join('/'), readFileSync(file));
  writeFileSync(join(staging, `${prefix}-Web-static.zip`), await web.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));

  // 安装包及其内容的文件名只用英文。
  for (const name of readdirSync(staging)) {
    const inside = Object.keys((await JSZip.loadAsync(readFileSync(join(staging, name)))).files);
    const bad = [name, ...inside].find((item) => /[^\x20-\x7e]/.test(item));
    if (bad) throw new Error(`${name} 里有非英文的文件名：${bad}`);
  }

  const sums = readdirSync(staging).sort().map((name) =>
    `${createHash('sha256').update(readFileSync(join(staging, name))).digest('hex')}  ${name}`,
  );
  writeFileSync(join(staging, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`);
  const { title, body } = changelogSection();
  const commit = git('rev-parse', '--short', 'HEAD');
  writeFileSync(
    join(staging, 'RELEASE_NOTES.md'),
    `# 暴雨档案 ${title}\n\n- 源码：标签 \`${tag}\`（提交 \`${commit}\`）\n- Android 内部版本号：${build}\n- 校验值：见 \`SHA256SUMS.txt\`\n\n${body}\n`,
  );
  mkdirSync(join(root, 'release'), { recursive: true });
  renameSync(staging, target);
  git('tag', '-a', tag, '-m', `暴雨档案 ${version} 构建 ${build}`);
  console.log(`已归档到 release/${tag}，并打上标签 ${tag}。\n最后提交发布记录：git add release && git commit -m "记录 ${tag} 发布"`);
}

const command = process.argv[2];
if (command === 'check') check();
else if (command === 'collect') await collect().catch((error) => { console.error(`归档中止：${error.message}`); process.exit(1); });
else { console.error('用法：node scripts/release.mjs check|collect'); process.exit(1); }
