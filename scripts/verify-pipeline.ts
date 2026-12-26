import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { parseLanguageReadme, reconcileCatalog } from '../src/core/catalog';
import {
  buildCleanChapter,
  countReadableChars,
  makeSearchRecord,
  parseCleanMarkdown,
  parsedChapterToPlainText,
} from '../src/core/converter';
import type { Lang } from '../src/core/types';
import { DEFAULT_SOURCE, LANGS, UPSTREAM_BASE_PATH } from '../src/core/types';

const projectRoot = resolve(import.meta.dirname, '..');
const upstreamRoot = process.env.UPSTREAM_REPO ?? resolve(projectRoot, '..', '_upstream', 'repo');
const toPosix = (path: string) => path.split(sep).join('/');
const blobSha = (bytes: Buffer) => {
  const normalized = Buffer.from(bytes.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8');
  return createHash('sha1').update(`blob ${normalized.length}\0`).update(normalized).digest('hex');
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const badMarkers = [
  '<details',
  'client-body',
  'reader-body',
  'reading-navigation',
  '<a id="episode-',
  '客户端原文',
  'Client transcript',
];
let totalFiles = 0;
let totalRaw = 0;
let totalClean = 0;
let totalEpisodes = 0;
let totalTrails = 0;
let totalErrors = 0;

for (const lang of LANGS) {
  const langDir = join(upstreamRoot, ...UPSTREAM_BASE_PATH.split('/'), lang);
  if (!existsSync(langDir)) {
    console.error(`[${lang}] missing directory`);
    totalErrors++;
    continue;
  }
  const readme = readFileSync(join(langDir, 'README.md'), 'utf8');
  const paths = walk(langDir).map((file) => toPosix(relative(upstreamRoot, file)));
  const catalog = reconcileCatalog(parseLanguageReadme(readme, lang), paths, lang);
  const errors: string[] = [];
  let chapters = 0;
  let episodes = 0;
  let trails = 0;
  let rawChars = 0;
  let cleanChars = 0;
  let readmeEpisodes = 0;
  let readmeTrails = 0;

  for (const entry of catalog) {
    const fullPath = join(langDir, ...entry.relativePath.split('/'));
    if (!existsSync(fullPath)) {
      errors.push(`${entry.relativePath}: file missing`);
      continue;
    }
    const bytes = readFileSync(fullPath);
    const raw = bytes.toString('utf8');
    readmeEpisodes += entry.declaredEpisodes;
    readmeTrails += entry.declaredTrails;
    const sha = blobSha(bytes);
    const converted = buildCleanChapter(raw, {
      id: entry.id,
      title: entry.title,
      lang,
      category: entry.category,
      owner: DEFAULT_SOURCE.owner,
      repo: DEFAULT_SOURCE.repo,
      branch: DEFAULT_SOURCE.branch,
      blobSha: sha,
      relativePath: entry.relativePath,
    });
    const parsed = parseCleanMarkdown(converted.markdown);
    const plain = parsedChapterToPlainText(parsed);
    const meta = {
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
    // Exercise the search-record builder too, so the pipeline is fully covered.
    const search = makeSearchRecord(meta, converted.markdown, parsed);
    if (!search.text || search.episodes.length !== parsed.episodes.length) {
      errors.push(`${entry.id}: empty search record`);
    }
    for (const marker of badMarkers) {
      if (converted.markdown.includes(marker)) errors.push(`${entry.id}: leftover marker ${marker}`);
    }
    if (!converted.markdown.startsWith('---\n')) errors.push(`${entry.id}: missing frontmatter`);
    if (parsed.episodes.length !== entry.declaredEpisodes) {
      errors.push(`${entry.id}: episodes ${parsed.episodes.length} != README ${entry.declaredEpisodes}`);
    }
    if (parsed.trailCount !== entry.declaredTrails) {
      errors.push(`${entry.id}: trails ${parsed.trailCount} != README ${entry.declaredTrails}`);
    }
    if (!parsed.episodes.every((ep) => ep.id && ep.title)) {
      errors.push(`${entry.id}: episode heading without id/title`);
    }
    // Ensure options are recognized as real choice blocks.
    const optionLike = raw.match(/^> \*\*(?:选项|Choice|選択肢|선택지|選項)\s*\d?/gm)?.length ?? 0;
    const parsedOptions = parsed.episodes.reduce(
      (sum, ep) =>
        sum +
        ep.blocks.filter((block) => block.type === 'option').length +
        ep.trails.reduce(
          (inner, trail) => inner + trail.blocks.filter((block) => block.type === 'option').length,
          0,
        ),
      0,
    );
    if (optionLike > 0 && parsedOptions === 0) {
      errors.push(`${entry.id}: detected ${optionLike} source choices but parsed none`);
    }
    chapters++;
    episodes += parsed.episodes.length;
    trails += parsed.trailCount;
    rawChars += raw.length;
    cleanChars += converted.markdown.length;
    totalFiles++;
  }

  totalRaw += rawChars;
  totalClean += cleanChars;
  totalEpisodes += episodes;
  totalTrails += trails;
  totalErrors += errors.length;
  console.log(
    `[${lang}] ${chapters} chapters · ${episodes} episodes (README ${readmeEpisodes}) · ${trails} trails (README ${readmeTrails}) · ` +
      `${(rawChars / 1024 / 1024).toFixed(1)} MB → ${(cleanChars / 1024 / 1024).toFixed(1)} MB · ` +
      `${errors.length ? `${errors.length} ERROR(S)` : 'OK'}`,
  );
  for (const error of errors.slice(0, 12)) console.log(`    ! ${error}`);
  if (errors.length > 12) console.log(`    ... ${errors.length - 12} more`);
}

console.log(
  `\nTOTAL: ${totalFiles} files · ${totalEpisodes} episodes · ${totalTrails} trails · ` +
    `${(totalRaw / 1024 / 1024).toFixed(1)} MB → ${(totalClean / 1024 / 1024).toFixed(1)} MB ` +
    `(${((1 - totalClean / totalRaw) * 100).toFixed(1)}% smaller) · ${totalErrors} error(s)`,
);
if (totalErrors > 0) process.exitCode = 1;
