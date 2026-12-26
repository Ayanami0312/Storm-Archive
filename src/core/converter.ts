import type {
  ChapterMeta,
  EpisodeDoc,
  Lang,
  LabelBlock,
  ListBlock,
  MetaBlock,
  ParsedChapter,
  QuoteBlock,
  SearchRecord,
  StoryBlock,
  TrailDoc,
} from './types';
import { CATEGORY_INFO, UPSTREAM_BASE_PATH } from './types';

const TRAIL_HEADING_RE =
  /^(小径|小徑|Trail|トレイル|트레일)\s*[·•:：]\s*(.+)$/i;

const TRAIL_LABEL_RE = /^(小径|小徑|Trail|トレイル|트레일)\s*[·•:：]\s*/i;

const TOC_NAMES = new Set(['目录', '目錄', 'Contents', 'Table of Contents', '目次', '목차']);

const OPTION_LABEL_RE =
  /^(?:选项|選項|选择|選擇|Choice|Option|選択肢|선택지)(?:\s*[0-9０-９]+)?$/i;

const TITLECARD_LABEL_RE = /^(?:标题卡|標題卡|Title\s*card|タイトルカード|타이틀\s*카드)$/i;
const SUBTITLE_LABEL_RE = /^(?:副标题|副標題|Subtitle|サブタイトル|부제)$/i;

// Match only standalone client cues, never punctuation or commands in dialogue.
const CLIENT_PROMPT_RE = /^(?:对话结束|對話結束|END OF DIALOGUE|会話終了|대화 종료|点击任意区域退出|點擊任意區域退出|Tap any area to exit|タップして閉じる|아무 곳이나 터치해 나가기)$/;
const STAGE_CUE_RE = /^(COMBAT(?: ONLY)?|GAMEPLAY(?: ONLY)?|TALK AGAIN|NEXT SCENE|SUMMONING TUTORIAL|AFTER SUMMONING|INVESTIGATION)\s*[:：]?$/;

function normalizeStageText(text: string): string {
  const cue = text.replace(/^\*\*([^*\n]+)\*\*$/, '$1');
  if (CLIENT_PROMPT_RE.test(cue)) return '';
  if (/^TO BE CONTINUED(?:\s*(?:…+|\.{3}))?$/.test(cue)) return 'TO BE CONTINUED';
  return cue.match(STAGE_CUE_RE)?.[1] ?? text;
}

const META_LABEL_RE =
  /^(?:元素|操作|说明|說明|补充资料|補充資料|要素|説明|補足資料|요소|조작|설명|Element|Elements|Effect|Effects|Operation|Note|Notes|Additional Notes|Comment|How to obtain|Requirement|Requirements)$/i;

const NON_SPEAKER_PREFIXES = new Set(
  [
    'note',
    'notes',
    'location',
    'time',
    'date',
    'source',
    'title',
    'warning',
    'tip',
    'tips',
    'chapter',
    'part',
    'act',
    'scene',
    'name',
    'author',
    'to',
    'from',
    'input',
    'description',
    'sender',
    'codename',
    'exhibits',
    'appendix',
    'classification',
    'occurrence',
    'discovery',
    'response',
    'tuesday',
    'requirements',
    '说明',
    '說明',
    '注',
    '註',
    '备注',
    '備註',
    '地点',
    '地點',
    '时间',
    '時間',
    '位置',
    '来源',
    '來源',
    '标题',
    '標題',
    '注意',
    '补充',
    '補充',
    '提示',
    '解说',
    '解說',
    '场所',
    '場所',
    '出典',
    '메모',
    '위치',
    '시간',
    '출처',
    '제목',
  ].map((value) => value.toLowerCase()),
);

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.+)$/;
const RULE_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const H2_RE = /^##\s+(.+?)\s*$/;
const H3_RE = /^###\s+(.+?)\s*$/;
const H4_RE = /^#{4,6}\s+(.+?)\s*$/;
const ANCHOR_RE = /^<a\s+id="[^"]+"\s*><\/a>\s*$/i;

const BLOCK_START_RE = /^(?:>|#{1,6}\s|[-*+]\s|\d+[.)]\s|<a\s+id=)/i;

export function normalizeNewlines(input: string): string {
  return input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

export function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '');
}

export function cleanInlineText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Upstream writes bold and italics as Markdown in some files and as HTML tags in others.
 * Bring the plain cases to Markdown; tags around other markup stay and are drawn as tags.
 */
export function htmlToMarkdown(text: string): string {
  if (!/<\/(?:strong|b|em|i)>/.test(text)) return text;
  // Innermost first, then once more for italics inside bold and bold inside italics.
  // A few files nest a tag inside itself; only the outermost one means anything.
  const depth = { bold: 0, italic: 0 };
  let out = text.replace(/<(\/?)(strong|b|em|i)>/g, (tag, close: string, name: string) => {
    const kind = name === 'strong' || name === 'b' ? 'bold' : 'italic';
    return (close ? --depth[kind] : depth[kind]++) > 0 ? '' : tag;
  });
  for (let pass = 0; pass < 2; pass++) {
    out = out
      .replace(/<(strong|b)>((?:\\.|[^<*\\\n]|\*(?!\*)(?:\\.|[^<*\\\n])+\*)+)<\/\1>/g, '**$2**')
      .replace(/<(em|i)>((?:\\.|[^<*\\\n]|\*\*(?:\\.|[^<*\\\n])+\*\*)+)<\/\1>/g, '*$2*');
  }
  return out;
}

/** Remove nested/non-nested <details> blocks from the upstream reader files. */
function removeDetails(text: string): string {
  let out = text;
  let previous = '';
  while (out !== previous) {
    previous = out;
    out = out.replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, '');
  }
  return out;
}

function removeTocBlocks(text: string): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const h2 = line.match(H2_RE);
    if (h2) {
      const name = h2[1].replace(/\s*\(\d+\)\s*$/, '').trim();
      if (TOC_NAMES.has(name)) {
        // Consume the heading, blank lines, episode-link list items and one trailing rule.
        let j = i + 1;
        let sawLink = false;
        while (j < lines.length) {
          const candidate = lines[j].trim();
          if (!candidate) {
            j++;
            continue;
          }
          if (/^- \[[^\]]+\]\(#episode-[^)]+\)/.test(candidate)) {
            sawLink = true;
            j++;
            continue;
          }
          break;
        }
        if (sawLink) {
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && RULE_RE.test(lines[j])) j++;
          i = j;
          continue;
        }
      }
    }
    out.push(line);
    i++;
  }
  return out.join('\n');
}

function splitHeaderAndBody(text: string): { headerLines: string[]; bodyLines: string[] } {
  const lines = text.split('\n');
  const headerLines: string[] = [];
  let bodyStart = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('# ')) continue;
    if (/^<a\s+id="episode-/i.test(trimmed) || /^##\s+/.test(trimmed)) {
      bodyStart = i;
      break;
    }
    headerLines.push(line);
  }
  return { headerLines, bodyLines: lines.slice(bodyStart) };
}

function extractSynopsis(headerLines: string[]): string[] {
  const lines: string[] = [];
  for (const line of headerLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (RULE_RE.test(trimmed)) continue;
    if (/^<!--/.test(trimmed)) continue;
    // Metadata counters such as "- 剧情单元：`16`" / "- Story units: `16`".
    if (/^-\s+[^\n]*[：:]\s*`\d[\d,]*`\s*$/.test(trimmed)) continue;
    if (/^-\s+[^\n]*\b\d[\d,]*$/.test(trimmed) && /小径|Trail|trail|劇情單元|剧情单元/.test(trimmed)) continue;
    const unquoted = trimmed.replace(/^>\s?/, '');
    if (unquoted) lines.push(unquoted);
  }
  return lines;
}

export function parseEpisodeHeading(heading: string): { id: string; title: string } {
  const match = heading.match(/^([0-9]+)\s*[·•.:：]\s*(.+)$/);
  if (match) return { id: match[1], title: match[2].trim() };
  return { id: '', title: heading.trim() };
}

export function trailTitleFromHeading(heading: string): { title: string; isTrail: boolean } {
  const match = heading.match(TRAIL_HEADING_RE);
  if (match) return { title: match[2].trim(), isTrail: true };
  return { title: heading.trim(), isTrail: false };
}

function normalizeRuleLines(lines: string[]): string[] {
  return lines.map((line) => {
    if (/^\s*\*{3,}\s*$/.test(line) || /^\s*_{3,}\s*$/.test(line)) {
      return line.replace(/^\s*/, '').replace(/\*{3,}|_{3,}/, '---');
    }
    return line;
  });
}

function cleanupBody(lines: string[]): string[] {
  const upgradeDialogue = (line: string): string => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (/^[>#\-*+<|`]/.test(trimmed) || RULE_RE.test(trimmed) || LIST_RE.test(trimmed)) return line;
    if (ANCHOR_RE.test(trimmed) || /^<!--/.test(trimmed)) return line;
    if (/^\*\*[^*\n]+[:：]\*\*/.test(trimmed) || /^\*\*[^*\n]+\*\*\s*[:：]/.test(trimmed)) return line;
    const cjk = trimmed.match(/^([^\s:：]{1,12})[:：]\s+(.+)$/);
    const latin = trimmed.match(
      /^((?:[A-Z][\w'’.-]*|Mr\.|Mrs\.|Ms\.|Dr\.)(?:\s+[A-Z][\w'’.-]*){0,4})[:：]\s+(.+)$/,
    );
    const matched = cjk ?? latin;
    if (!matched) return line;
    const prefix = matched[1].trim();
    if (!prefix || NON_SPEAKER_PREFIXES.has(prefix.toLowerCase()) || /^\d+$/.test(prefix)) return line;
    if (
      /(?:^|\s)(?:Number|No\.?|Name|Level|Code|Report|Record|Department|Division|Guide|Requirements?|Materials?|Schedule|Venue|List|Classification|Occurrence|Discovery|Response|Appendix|Description|Location|Input|Source|Notes?|Author|Sender|Codename|Chapter|Lesson|Segment)(?:\s|$)/i.test(
        prefix,
      )
    ) {
      return line;
    }
    // Pure CJK prefixes containing sentence punctuation are almost always narration.
    if (/[。！？!?,.，、；;]/.test(prefix.replace(/？|\?/g, ''))) return line;
    if (prefix.length > 20) return line;
    const text = matched[2].trim();
    return prefix.match(/^[?？]+$/)
      ? `**${prefix}:** ${text}`
      : `**${prefix}:** ${text}`;
  };
  let cleaned = normalizeRuleLines(lines.map(upgradeDialogue)).filter((line) => {
    const t = line.trim();
    if (ANCHOR_RE.test(t)) return false;
    if (/^<!--/.test(t)) return false;
    return true;
  });
  // Strip wrapping rules that only served as separators in the upstream document.
  while (cleaned.length && !cleaned[0].trim()) cleaned.shift();
  while (cleaned.length && !cleaned[cleaned.length - 1].trim()) cleaned.pop();
  while (cleaned.length && RULE_RE.test(cleaned[0])) {
    cleaned.shift();
    while (cleaned.length && !cleaned[0].trim()) cleaned.shift();
  }
  while (cleaned.length && RULE_RE.test(cleaned[cleaned.length - 1])) {
    cleaned.pop();
    while (cleaned.length && !cleaned[cleaned.length - 1].trim()) cleaned.pop();
  }
  return cleaned;
}

interface RawTrail {
  heading: string;
  title: string;
  lines: string[];
}

interface RawEpisode {
  heading: string;
  lines: string[];
  trails: RawTrail[];
}

function splitEpisodes(bodyLines: string[]): RawEpisode[] {
  const episodes: RawEpisode[] = [];
  let current: RawEpisode | null = null;
  let currentTrail: RawTrail | null = null;

  for (const line of bodyLines) {
    const trimmed = line.trim();
    const h2 = trimmed.match(H2_RE);
    if (h2) {
      const heading = h2[1];
      current = { heading, lines: [], trails: [] };
      currentTrail = null;
      episodes.push(current);
      continue;
    }
    const h3 = trimmed.match(H3_RE);
    if (h3) {
      const parsed = trailTitleFromHeading(h3[1]);
      if (parsed.isTrail && current) {
        currentTrail = { heading: h3[1], title: parsed.title, lines: [] };
        current.trails.push(currentTrail);
        continue;
      }
    }
    if (!current) continue;
    if (currentTrail) currentTrail.lines.push(line);
    else current.lines.push(line);
  }
  return episodes;
}

function bodyToMarkdown(lines: string[]): string {
  const joined = cleanupBody(lines)
    .join('\n')
    .replace(/\{p\}/gi, '\n\n')
    .replace(/\{img\}/gi, '');
  return joined
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function quoteSynopsis(lines: string[]): string[] {
  return lines.map((line) => (line ? `> ${line}` : '>'));
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

export interface CleanChapterSource {
  owner: string;
  repo: string;
  branch: string;
  remotePath: string;
  blobSha: string;
}

export interface CleanConversionResult {
  markdown: string;
  synopsis: string;
  episodes: EpisodeDoc[];
  trailCount: number;
}

/**
 * Convert an upstream reader file into our compact Markdown dialect.
 * The output keeps only reader-facing story text: navigation, generated TOC,
 * duplicate client transcripts and <details> variant boxes are removed.
 */
export function convertUpstreamMarkdown(
  raw: string,
  meta: Pick<ChapterMeta, 'id' | 'title' | 'lang' | 'category'>,
  source: CleanChapterSource,
): CleanConversionResult {
  let text = normalizeNewlines(raw);
  text = removeDetails(text);
  text = text.replace(
    /<!--\s*reading-navigation:start\s*-->[\s\S]*?<!--\s*reading-navigation:end\s*-->/gi,
    '',
  );
  text = htmlToMarkdown(stripHtmlComments(text));
  text = removeTocBlocks(text);

  const { headerLines, bodyLines } = splitHeaderAndBody(text);
  const synopsisLines = extractSynopsis(headerLines);
  const rawEpisodes = splitEpisodes(bodyLines);

  // Build clean Markdown first, then parse it back into the exact same structure the app uses.
  const sections: string[] = [];
  const frontmatter = [
    '---',
    `title: ${yamlString(meta.title)}`,
    `chapter_id: ${yamlString(meta.id)}`,
    `category: ${yamlString(meta.category)}`,
    `language: ${yamlString(meta.lang)}`,
    `source: ${yamlString(`${source.owner}/${source.repo}`)}`,
    `source_path: ${yamlString(source.remotePath)}`,
    `source_blob: ${yamlString(source.blobSha)}`,
    '---',
  ];
  sections.push(frontmatter.join('\n'));
  sections.push(`# ${meta.id} · ${meta.title}`);
  if (synopsisLines.length) sections.push(quoteSynopsis(synopsisLines).join('\n'));

  for (const episode of rawEpisodes) {
    sections.push(`## ${episode.heading}`);
    const main = bodyToMarkdown(episode.lines);
    if (main) sections.push(main);
    for (const trail of episode.trails) {
      sections.push(`### ${trail.heading}`);
      const body = bodyToMarkdown(trail.lines);
      if (body) sections.push(body);
    }
  }

  const markdown = `${sections.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
  const parsed = parseCleanMarkdown(markdown);
  let synopsis = synopsisLines.join('\n');
  if (!synopsis) {
    const firstQuote = parsed.episodes[0]?.blocks.find((block) => block.type === 'quote');
    if (firstQuote && firstQuote.type === 'quote') synopsis = firstQuote.text.replace(/\n+/g, ' ');
  }
  return {
    markdown,
    synopsis,
    episodes: parsed.episodes,
    trailCount: parsed.trailCount,
  };
}

/* ------------------------------------------------------------------ */
/* Clean Markdown parser                                               */
/* ------------------------------------------------------------------ */

function stripFrontmatter(markdown: string): string {
  const text = normalizeNewlines(markdown);
  if (!text.startsWith('---\n')) return text;
  const end = text.indexOf('\n---\n', 4);
  if (end === -1) {
    const tail = text.indexOf('\n---', 4);
    return tail === -1 ? text : text.slice(tail + 4).replace(/^\n/, '');
  }
  return text.slice(end + 5).replace(/^\n/, '');
}

function stripQuoteMarker(line: string): string {
  return line.replace(/^>\s?/, '');
}

function classifyQuoteLabel(label: string): 'option' | 'titlecard' | 'note' | null {
  const clean = label.replace(/[:：]\s*$/, '').trim();
  if (OPTION_LABEL_RE.test(clean)) return 'option';
  if (TITLECARD_LABEL_RE.test(clean)) return 'titlecard';
  return null;
}

interface ParsedQuoteLine {
  hasLabel: boolean;
  type?: 'option' | 'titlecard' | 'note';
  label?: string;
  text: string;
}

function parseQuoteLine(raw: string): ParsedQuoteLine {
  const inner = stripQuoteMarker(raw).trim();
  const bold = inner.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  if (bold) {
    const captured = bold[1];
    const trailing = bold[2] ?? '';
    const labelHasColon = /[:：]\s*$/.test(captured);
    const textHasColon = /^[:：]/.test(trailing);
    if (labelHasColon || textHasColon) {
      const label = captured.replace(/[:：]\s*$/, '').trim();
      const text = trailing.replace(/^[:：]\s*/, '').trim();
      if (label && label.length <= 24) {
        const known = classifyQuoteLabel(label);
        return {
          hasLabel: true,
          type: known ?? 'note',
          label,
          text: cleanInlineText(text),
        };
      }
    } else {
      const known = classifyQuoteLabel(captured);
      if (known) {
        return {
          hasLabel: true,
          type: known,
          label: captured.trim(),
          text: cleanInlineText(trailing),
        };
      }
    }
  }
  return { hasLabel: false, text: cleanInlineText(inner) };
}

function isDialogue(line: string): { speaker: string; text: string } | null {
  const inside = line.match(/^\*\*([^*\n]{1,80}?)([:：])\*\*\s*(.*)$/);
  if (inside) {
    return { speaker: inside[1].trim(), text: inside[3] ?? '' };
  }
  const outside = line.match(/^\*\*([^*\n]{1,80}?)\*\*\s*([:：])\s*(.*)$/);
  if (outside) {
    return { speaker: outside[1].trim(), text: outside[3] ?? '' };
  }
  return null;
}

function isListLine(line: string): boolean {
  return LIST_RE.test(line);
}

function parseList(lines: string[], start: number): { block: ListBlock | MetaBlock; next: number } {
  const first = lines[start].match(LIST_RE)!;
  const ordered = /\d/.test(first[2]);
  const items: string[] = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) break;
    const match = line.match(LIST_RE);
    if (!match) break;
    // Only treat top-level items of the same list kind; keep sub-lines with their parent.
    if (/\d/.test(match[2]) !== ordered && match[1].length === 0) break;
    let item = match[3].trim();
    i++;
    while (i < lines.length && lines[i].trim() && !LIST_RE.test(lines[i])) {
      item += `\n${lines[i].trim()}`;
      i++;
    }
    items.push(item);
  }
  return {
    block: { type: 'list', ordered, items },
    next: i,
  };
}

function splitMetaItems(items: string[]): Array<ListBlock | MetaBlock> {
  const blocks: Array<ListBlock | MetaBlock> = [];
  let pending: string[] = [];
  const flush = () => {
    if (pending.length) {
      blocks.push({ type: 'list', ordered: false, items: pending });
      pending = [];
    }
  };
  for (const item of items) {
    const match = item.match(/^\*\*([^*]+?)\*\*\s*[:：]\s*(.+)$/s) ?? item.match(/^([^:：\n]{1,16})[：:]\s*(.+)$/s);
    if (match && META_LABEL_RE.test(match[1].trim())) {
      flush();
      blocks.push({
        type: 'meta',
        label: match[1].replace(/\*\*/g, '').trim(),
        value: cleanInlineText(match[2]),
      });
    } else {
      pending.push(item);
    }
  }
  flush();
  return blocks;
}

export function parseBlocks(lines: string[]): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) {
      i++;
      continue;
    }
    if (ANCHOR_RE.test(line)) {
      i++;
      continue;
    }
    if (/^<!--/.test(line)) {
      i++;
      continue;
    }
    if (RULE_RE.test(line)) {
      blocks.push({ type: 'rule' });
      i++;
      continue;
    }
    const h4 = line.match(H4_RE);
    if (h4) {
      blocks.push({ type: 'heading', level: 4, text: h4[1].trim() });
      i++;
      continue;
    }
    const h3 = line.match(H3_RE);
    if (h3) {
      blocks.push({ type: 'heading', level: 3, text: h3[1].trim() });
      i++;
      continue;
    }
    const h2 = line.match(H2_RE);
    if (h2) {
      blocks.push({ type: 'heading', level: 2, text: h2[1].trim() });
      i++;
      continue;
    }
    if (/^>/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim());
        i++;
      }
      const parsed = quoteLines.map(parseQuoteLine).filter((q) => q.text || q.hasLabel);
      if (!parsed.length) continue;
      if (!parsed.some((q) => q.hasLabel)) {
        const merged = parsed.map((q) => q.text).join('\n');
        if (merged) blocks.push({ type: 'quote', text: merged });
        continue;
      }
      const quoteStart = blocks.length;
      for (const q of parsed) {
        if (!q.hasLabel) {
          const prev = blocks[blocks.length - 1];
          if (
            blocks.length > quoteStart && prev &&
            (prev.type === 'option' || prev.type === 'titlecard' || prev.type === 'note') &&
            (prev as LabelBlock).text !== undefined
          ) {
            (prev as LabelBlock).text = `${(prev as LabelBlock).text}${(prev as LabelBlock).text ? '\n' : ''}${q.text}`;
          } else if (q.text) {
            const quote: QuoteBlock = { type: 'quote', text: q.text };
            blocks.push(quote);
          }
        } else {
          blocks.push({
            type: q.type ?? 'note',
            label: q.label ?? '',
            text: q.text ?? '',
          } as LabelBlock);
        }
      }
      // Normalize only after continuation lines have joined their labels.
      for (let j = blocks.length - 1; j >= quoteStart; j--) {
        const block = blocks[j];
        if (block.type === 'titlecard') {
          block.text = normalizeStageText(block.text);
          if (!block.text || /^\d+#\d+$/.test(block.text)) blocks.splice(j, 1);
        } else if (block.type === 'note' && SUBTITLE_LABEL_RE.test(block.label)) {
          blocks[j] = { type: 'quote', text: block.text };
        }
      }
      continue;
    }
    if (isListLine(line)) {
      const parsed = parseList(lines, i);
      i = parsed.next;
      if (parsed.block.type === 'list') {
        blocks.push(...splitMetaItems(parsed.block.items));
      } else {
        blocks.push(parsed.block);
      }
      continue;
    }
    const dialogue = isDialogue(line);
    if (dialogue) {
      blocks.push({
        type: 'dialogue',
        speaker: stripInlineMarkup(dialogue.speaker.replace(/[:：]\s*$/, '')),
        text: cleanInlineText(dialogue.text),
      });
      i++;
      continue;
    }
    // Paragraph: consume consecutive plain lines.
    const para: string[] = [];
    while (i < lines.length) {
      const candidate = lines[i].trim();
      if (!candidate) break;
      if (para.length > 0 && (RULE_RE.test(candidate) || /^>/.test(candidate) || isListLine(candidate) || /^#{2,6}\s/.test(candidate) || ANCHOR_RE.test(candidate))) {
        break;
      }
      if (isDialogue(candidate)) break;
      if (/^<!--/.test(candidate)) {
        i++;
        continue;
      }
      para.push(candidate);
      i++;
    }
    const text = normalizeStageText(cleanInlineText(para.join('\n')));
    if (text) blocks.push({ type: 'paragraph', text });
  }
  return blocks;
}

interface InteriorEpisode {
  heading: string;
  lines: string[];
  trails: Array<{ heading: string; title: string; lines: string[] }>;
}

export function parseCleanMarkdown(markdown: string): ParsedChapter {
  const text = htmlToMarkdown(stripFrontmatter(markdown));
  const lines = text.split('\n');
  const intro: string[] = [];
  const episodes: InteriorEpisode[] = [];
  let currentEpisode: InteriorEpisode | null = null;
  let currentTrail: InteriorEpisode['trails'][number] | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!currentEpisode) {
      if (trimmed.startsWith('# ')) continue;
      if (trimmed.startsWith('## ')) {
        currentEpisode = { heading: trimmed.slice(3).trim(), lines: [], trails: [] };
        episodes.push(currentEpisode);
        currentTrail = null;
        continue;
      }
      if (trimmed.startsWith('>')) {
        const value = stripQuoteMarker(trimmed).trim();
        if (value) intro.push(value);
        continue;
      }
      if (trimmed && !ANCHOR_RE.test(trimmed) && !/^<!--/.test(trimmed) && !RULE_RE.test(trimmed)) {
        intro.push(trimmed);
      }
      continue;
    }
    const h2 = trimmed.match(H2_RE);
    if (h2) {
      currentEpisode = { heading: h2[1].trim(), lines: [], trails: [] };
      episodes.push(currentEpisode);
      currentTrail = null;
      continue;
    }
    const h3 = trimmed.match(H3_RE);
    if (h3) {
      const parsed = trailTitleFromHeading(h3[1]);
      if (parsed.isTrail) {
        currentTrail = { heading: h3[1].trim(), title: parsed.title, lines: [] };
        currentEpisode.trails.push(currentTrail);
        continue;
      }
    }
    if (currentTrail) currentTrail.lines.push(rawLine);
    else currentEpisode.lines.push(rawLine);
  }

  const parsedEpisodes: EpisodeDoc[] = episodes.map((episode, index) => {
    const parsedHead = parseEpisodeHeading(episode.heading);
    const trails: TrailDoc[] = episode.trails.map((trail, trailIndex) => {
      const blocks = parseBlocks(trail.lines);
      const meta: TrailDoc['meta'] = [];
      const rest: StoryBlock[] = [];
      for (const block of blocks) {
        if (block.type === 'meta') {
          meta.push({ label: block.label, value: block.value });
        } else {
          rest.push(block);
        }
      }
      return {
        id: `${parsedHead.id || `ep${index + 1}`}-trail-${trailIndex + 1}`,
        title: trail.title,
        heading: trail.heading,
        blocks: rest,
        meta,
      };
    });
    return {
      id: parsedHead.id || `ep-${index + 1}`,
      title: parsedHead.title,
      heading: episode.heading,
      blocks: parseBlocks(episode.lines),
      trails,
    };
  });

  return {
    synopsis: intro,
    episodes: parsedEpisodes,
    trailCount: parsedEpisodes.reduce((sum, ep) => sum + ep.trails.length, 0),
  };
}

/* ------------------------------------------------------------------ */
/* Plain text, statistics, search                                      */
/* ------------------------------------------------------------------ */

/**
 * One piece of inline markup, in the order the groups are read:
 * tag, its content · ruby base, reading · bold · italic · code · escaped character · entity.
 */
export const INLINE_MARKUP =
  /<(strong|b|em|i|u|del|sup)>([\s\S]*?)<\/\1>|<ruby>([\s\S]*?)<rt>([\s\S]*?)<\/rt><\/ruby>|\*\*((?:\\.|[^*\\]|\*(?!\*)(?:\\.|[^*\\])+\*)+)\*\*|\*((?:\\.|[^*\\\n]|\*\*(?:\\.|[^*\\\n])+\*\*)+)\*|`([^`]+)`|<br\s*\/?>|\\([!-/:-@[-`{-~])|&(lt|gt|amp);/g;

export const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&' };

export function stripInlineMarkup(text: string): string {
  const strip = (value: string): string =>
    value.replace(INLINE_MARKUP, (_all, _tag, tagged, base, _reading, bold, italic, code, escaped, entity) => {
      const inner = tagged ?? base ?? bold ?? italic;
      if (inner !== undefined) return strip(inner);
      return code ?? escaped ?? (entity ? ENTITIES[entity] : '\n');
    });
  return strip(text).trim();
}

export function blocksToPlainText(blocks: StoryBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'dialogue':
        parts.push(`${block.speaker}: ${stripInlineMarkup(block.text)}`);
        break;
      case 'list':
        parts.push(...block.items.map(stripInlineMarkup));
        break;
      case 'rule':
        break;
      case 'heading':
        parts.push(stripInlineMarkup(block.text));
        break;
      case 'meta':
        parts.push(`${block.label} ${stripInlineMarkup(block.value)}`);
        break;
      default:
        parts.push(stripInlineMarkup(block.text));
    }
  }
  return parts.filter(Boolean).join('\n');
}

export function parsedChapterToPlainText(parsed: ParsedChapter): string {
  const parts: string[] = [];
  for (const episode of parsed.episodes) {
    parts.push(episode.title);
    parts.push(blocksToPlainText(episode.blocks));
    for (const trail of episode.trails) {
      parts.push(trail.title);
      for (const meta of trail.meta) parts.push(`${meta.label} ${stripInlineMarkup(meta.value)}`);
      parts.push(blocksToPlainText(trail.blocks));
    }
  }
  return parts.join('\n');
}

export function countReadableChars(text: string): number {
  return text.replace(/\s+/g, '').length;
}

export function makeSearchRecord(
  meta: ChapterMeta,
  markdown: string,
  parsed: ParsedChapter,
): SearchRecord {
  const episodes = parsed.episodes.map((episode) => {
    const pieces: string[] = [episode.title, blocksToPlainText(episode.blocks)];
    for (const trail of episode.trails) {
      pieces.push(trail.title);
      for (const metaItem of trail.meta) pieces.push(`${metaItem.label} ${stripInlineMarkup(metaItem.value)}`);
      pieces.push(blocksToPlainText(trail.blocks));
    }
    return {
      id: episode.id,
      title: episode.title,
      text: pieces.join('\n'),
    };
  });
  return {
    key: chapterKey(meta.lang, meta.id),
    lang: meta.lang,
    chapterId: meta.id,
    title: meta.title,
    category: meta.category,
    synopsis: meta.synopsis,
    text: parsedChapterToPlainText(parsed),
    episodes,
  };
}

export function chapterKey(lang: Lang, chapterId: string): string {
  return `${lang}:${chapterId}`;
}

export function getCategoryLabel(category: keyof typeof CATEGORY_INFO): string {
  return CATEGORY_INFO[category].label;
}

export function buildCleanChapter(
  raw: string,
  info: {
    id: string;
    title: string;
    lang: Lang;
    category: ChapterMeta['category'];
    owner: string;
    repo: string;
    branch: string;
    blobSha: string;
    relativePath: string;
  },
): CleanConversionResult {
  return convertUpstreamMarkdown(
    raw,
    { id: info.id, title: info.title, lang: info.lang, category: info.category },
    {
      owner: info.owner,
      repo: info.repo,
      branch: info.branch,
      remotePath: `${UPSTREAM_BASE_PATH}/${info.lang}/${info.relativePath}`,
      blobSha: info.blobSha,
    },
  );
}
