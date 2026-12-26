import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'fflate';
import { parseLanguageReadme, reconcileCatalog } from '../src/core/catalog';
import { buildCleanChapter, countReadableChars, makeSearchRecord, parseCleanMarkdown, parsedChapterToPlainText } from '../src/core/converter';
import type { ChapterMeta, CommitInfo, Lang, PackManifest, SeedFile } from '../src/core/types';
import { DEFAULT_SOURCE, LANGS, LANGUAGE_INFO, UPSTREAM_BASE_PATH } from '../src/core/types';

const projectRoot = resolve(import.meta.dirname, '..');
const upstreamRoot = process.env.UPSTREAM_REPO ?? resolve(projectRoot, '..', '_upstream', 'repo');
const seedDir = join(projectRoot, 'public', 'seed');
const requestedLangs = (process.env.SEED_LANGS ?? LANGS.join(','))
  .split(',')
  .map((value) => value.trim())
  .filter((value): value is Lang => (LANGS as string[]).includes(value));
const sourceOwner = process.env.SOURCE_OWNER ?? DEFAULT_SOURCE.owner;
const sourceRepo = process.env.SOURCE_REPO ?? DEFAULT_SOURCE.repo;
const branch = process.env.SOURCE_BRANCH ?? DEFAULT_SOURCE.branch;

function git(args: string[]): string {
  return execFileSync('git', ['-C', upstreamRoot, ...args], { encoding: 'utf8' }).trim();
}

function getCommit(): CommitInfo {
  const raw = git(['log', '-1', '--format=%H%x00%cI%x00%an%x00%s']);
  const [sha, date, author, message] = raw.split('\0');
  return {
    sha,
    date,
    author,
    message,
    url: `https://github.com/${sourceOwner}/${sourceRepo}/commit/${sha}`,
  };
}

function blobSha(bytes: Buffer): string {
  // The working tree may contain CRLF files on Windows; Git stores LF. Hash the
  // normalized text so seed file hashes match the upstream tree hashes.
  const normalized = Buffer.from(bytes.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8');
  return createHash('sha1').update(`blob ${normalized.length}\0`).update(normalized).digest('hex');
}

function walk(dir: string): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function toPosix(path: string): string {
  return path.split(sep).join('/');
}

function buildLanguage(lang: Lang, commit: CommitInfo): { seed: SeedFile; blobCount: number } {
  const langDir = join(upstreamRoot, ...UPSTREAM_BASE_PATH.split('/'), lang);
  if (!existsSync(langDir)) throw new Error(`Missing language folder: ${langDir}`);
  const readmeBytes = readFileSync(join(langDir, 'README.md'));
  const readmeText = readmeBytes.toString('utf8');
  const paths = walk(langDir).map((file) => toPosix(relative(upstreamRoot, file)));
  const readmePath = `${UPSTREAM_BASE_PATH}/${lang}/README.md`;
  const catalog = reconcileCatalog(parseLanguageReadme(readmeText, lang), paths, lang);
  const files: Record<string, string> = {
    [readmePath]: blobSha(readmeBytes),
  };
  const chapters: SeedFile['chapters'] = [];
  const warnings: string[] = [];

  for (const entry of catalog) {
    const fullPath = join(upstreamRoot, ...entry.sourcePath.split('/'));
    if (!existsSync(fullPath)) {
      warnings.push(`missing file ${entry.sourcePath}`);
      continue;
    }
    const bytes = readFileSync(fullPath);
    const raw = bytes.toString('utf8');
    const sha = blobSha(bytes);
    files[entry.sourcePath] = sha;
    const converted = buildCleanChapter(raw, {
      id: entry.id,
      title: entry.title,
      lang,
      category: entry.category,
      owner: sourceOwner,
      repo: sourceRepo,
      branch,
      blobSha: sha,
      relativePath: entry.relativePath,
    });
    const parsed = parseCleanMarkdown(converted.markdown);
    const plain = parsedChapterToPlainText(parsed);
    if (parsed.episodes.length !== entry.declaredEpisodes) {
      warnings.push(
        `${entry.id}: README says ${entry.declaredEpisodes} episodes, parser found ${parsed.episodes.length}`,
      );
    }
    if (parsed.trailCount !== entry.declaredTrails) {
      warnings.push(
        `${entry.id}: README says ${entry.declaredTrails} trails, parser found ${parsed.trailCount}`,
      );
    }
    const meta: ChapterMeta = {
      id: entry.id,
      title: entry.title,
      lang,
      category: entry.category,
      order: entry.order,
      sourcePath: entry.sourcePath,
      sourceBlobSha: sha,
      declaredEpisodes: parsed.episodes.length,
      declaredTrails: parsed.trailCount,
      synopsis: converted.synopsis,
      charCount: countReadableChars(plain),
    };
    chapters.push({ meta, markdown: converted.markdown });
  }

  if (warnings.length) {
    console.warn(`  [${lang}] ${warnings.length} warning(s):`);
    for (const warning of warnings.slice(0, 12)) console.warn(`    - ${warning}`);
    if (warnings.length > 12) console.warn(`    ... and ${warnings.length - 12} more`);
  }

  const manifest: PackManifest = {
    schema: 1,
    language: lang,
    source: { owner: sourceOwner, repo: sourceRepo, branch },
    commit,
    fetchedAt: new Date().toISOString(),
    origin: 'seed',
    readmePath,
    chapters: chapters.map((chapter) => chapter.meta),
    files,
    lastAdded: [],
  };

  return {
    seed: { schema: 1, manifest, chapters },
    blobCount: Object.keys(files).length,
  };
}

mkdirSync(seedDir, { recursive: true });
const commit = getCommit();
console.log(`Upstream: ${sourceOwner}/${sourceRepo}@${commit.sha.slice(0, 12)} (${upstreamRoot})`);
console.log(`Upstream commit: ${commit.message} — ${commit.author}, ${commit.date}`);

const indexPath = join(seedDir, 'index.json');
const previousIndex = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : null;
const indexSeeds: Record<string, unknown> = previousIndex?.seeds ?? {};
let totalChapters = 0;
let totalBytes = 0;

for (const lang of requestedLangs) {
  const started = Date.now();
  const { seed } = buildLanguage(lang, commit);
  const text = JSON.stringify(seed);
  const jsonBytes = Buffer.byteLength(text, 'utf8');
  // Markdown text compresses well; level 9 keeps the seed small for PWA bundles.
  const gz = gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
  const filename = `seed.${lang}.json.gz`;
  writeFileSync(join(seedDir, filename), gz);
  let totalEpisodes = 0;
  let totalTrails = 0;
  for (const chapter of seed.chapters) {
    totalEpisodes += chapter.meta.declaredEpisodes;
    totalTrails += chapter.meta.declaredTrails;
  }
  totalChapters += seed.chapters.length;
  totalBytes += gz.length;
  indexSeeds[lang] = {
    file: filename,
    bytes: gz.length,
    rawBytes: jsonBytes,
    chapters: seed.chapters.length,
    episodes: totalEpisodes,
    trails: totalTrails,
    label: LANGUAGE_INFO[lang].label,
    commitSha: commit.sha,
    generatedAt: seed.manifest.fetchedAt,
  };
  console.log(
    `[${lang}] ${seed.chapters.length} chapters, ${totalEpisodes} episodes, ${totalTrails} trails — ` +
      `${(jsonBytes / 1024 / 1024).toFixed(1)} MB raw → ${(gz.length / 1024 / 1024).toFixed(2)} MB gzip (${Date.now() - started} ms)`,
  );
}

const index = {
  schema: 1,
  repo: `${sourceOwner}/${sourceRepo}`,
  commitSha: commit.sha,
  commitDate: commit.date,
  generatedAt: new Date().toISOString(),
  seeds: indexSeeds,
};
writeFileSync(indexPath, JSON.stringify(index, null, 2));
console.log(`Seed index written: ${totalChapters} chapters, ${(totalBytes / 1024 / 1024).toFixed(2)} MB gzip total.`);
