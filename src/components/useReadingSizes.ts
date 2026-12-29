import { useLayoutEffect, type RefObject } from 'react';
import type { StoryBlock } from '../core/types';

/* Text away from the screen is not laid out (`content-visibility` in reader.css). The
   scrollbar and the reading percentage still need its height, so it is worked out from
   the length of the text and the spacing of a few paragraphs that are really on the page. */

export interface EpisodeText {
  /** The text itself: one list, or two when a second language stands below each line. */
  rows: StoryBlock[][];
  /** Trails shown under it. */
  extra: StoryBlock[][];
}

const SAMPLE = 24;
/** Groups that hold at least so many paragraphs (GROUP_SIZE in StoryBlocks). */
const SAMPLE_GROUPS = 3;

/** Width of a text in em: a CJK character is 1, anything else about half. */
function emWidth(text: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i += 1) width += text.charCodeAt(i) > 0x2e7f ? 1 : 0.48;
  return width;
}

function countLines(lists: StoryBlock[][], perLine: number): number {
  let lines = 0;
  for (const block of lists.flat()) {
    if (block.type === 'rule') continue;
    const texts = block.type === 'list' ? block.items : (block.type === 'meta' ? block.value : block.text).split('\n');
    for (const text of texts) lines += Math.max(1, Math.ceil(emWidth(text) / perLine));
  }
  return lines;
}

function applySizes(container: HTMLElement, textOf: (episodeId: string) => EpisodeText | null, currentId: string): void {
  const sections = [...container.querySelectorAll<HTMLElement>('[data-episode-section]')];
  const current = sections.find((section) => section.dataset.episodeId === currentId) ?? sections[0];
  const body = current?.querySelector<HTMLElement>('.episode__body-main');
  const text = current && textOf(current.dataset.episodeId ?? '');
  if (!body || !text) return;

  for (const group of container.querySelectorAll<HTMLElement>('.block-group')) group.style.contentVisibility = '';
  const groups = ([...body.children] as HTMLElement[]).slice(0, SAMPLE_GROUPS);
  const sample = groups.flatMap((group) => [...group.children]).slice(0, SAMPLE);
  for (const group of groups) group.style.contentVisibility = 'visible';
  for (const section of sections) section.style.contentVisibility = '';
  const style = getComputedStyle(body);
  const fontSize = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.9;
  const perLine = Math.max(4, body.clientWidth / (fontSize + (parseFloat(style.letterSpacing) || 0)) - 0.5);
  const rects = sample.map((row) => row.getBoundingClientRect());
  const head = body.getBoundingClientRect().top - current.getBoundingClientRect().top;
  for (const group of groups) group.style.contentVisibility = '';

  let spacing = fontSize * 1.1;
  let margin = fontSize;
  if (rects.length >= 6) {
    const span = rects[rects.length - 1].bottom - rects[0].top;
    const lines = countLines(text.rows.map((list) => list.slice(0, rects.length)), perLine);
    spacing = Math.max(0, (span - lines * lineHeight) / rects.length);
    margin = Math.max(0, (span - rects.reduce((sum, rect) => sum + rect.height, 0)) / (rects.length - 1));
  }

  const sizes = sections.map((section) => {
    const { rows, extra } = textOf(section.dataset.episodeId ?? '') ?? { rows: [], extra: [] };
    const count = Math.max(1, ...rows.map((list) => list.length));
    const main = countLines(rows, perLine) * lineHeight + count * spacing;
    const below = countLines(extra, perLine) * lineHeight + extra.flat().length * spacing;
    return [Math.round(head + main + below), main / count];
  });
  const write = (prefix: string) => sections.forEach((section, index) => {
    section.style.setProperty('--episode-size', `${prefix}${sizes[index][0]}px`);
    for (const group of section.querySelectorAll<HTMLElement>('.block-group')) {
      const height = group.childElementCount * sizes[index][1] - margin;
      group.style.setProperty('--rows-size', `${prefix}${Math.max(1, Math.round(height))}px`);
    }
  });
  // Without `auto` for a moment the browser forgets the heights of the previous font size;
  // with it, it keeps the true height of whatever has been on screen.
  write('');
  requestAnimationFrame(() => requestAnimationFrame(() => write('auto ')));
}

/** Open the episode after the current one, or else the one before it, so that scrolling into it does not
    stutter. Its paragraphs still wait until they come near. Returns whether there was one to open. */
function openNearby(container: HTMLElement, currentId: string): boolean {
  const sections = [...container.querySelectorAll<HTMLElement>('[data-episode-section]')];
  const current = sections.findIndex((section) => section.dataset.episodeId === currentId);
  if (current < 0) return false;
  sections.forEach((section, index) => {
    if (Math.abs(index - current) > 1) section.style.contentVisibility = '';
  });
  const next = [sections[current + 1], sections[current - 1]]
    .find((section) => section && section.style.contentVisibility !== 'visible');
  if (next) next.style.contentVisibility = 'visible';
  return Boolean(next);
}

/** Where the paragraph being read stands, measured from the top of the page. */
export interface ReadingPlace {
  row: HTMLElement | null;
  top: number;
}

/** Runs before the effects that scroll to a saved position, so it must be called above them. */
export function useReadingSizes(
  scrollRef: RefObject<HTMLDivElement | null>,
  textOf: ((episodeId: string) => EpisodeText | null) | null,
  currentId: () => string,
  place: RefObject<ReadingPlace>,
  deps: unknown[],
): void {
  useLayoutEffect(() => {
    const container = scrollRef.current;
    const canvas = container?.querySelector<HTMLElement>('.reading-canvas');
    if (!container || !canvas || !textOf) return;
    let width = canvas.clientWidth;
    let timer = 0;
    let frame = 0;
    const rest = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (openNearby(container, currentId())) rest(150);
      }, delay);
    };
    const onScroll = () => rest(250);
    const update = () => {
      applySizes(container, textOf, currentId());
      rest(600);
      // A new font size or width moves everything; stay with the paragraph being read.
      const { row, top } = place.current;
      if (!row?.isConnected || container.scrollTop <= 0) return;
      const stay = () => {
        container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - top;
      };
      // The browser would correct the place once more, from where the text stood before.
      container.style.overflowAnchor = 'none';
      withRealSizes(row, stay);
      const placed = container.scrollTop;
      // The heights settle within two frames (see applySizes and withRealSizes).
      window.cancelAnimationFrame(frame);
      const after = (frames: number) => {
        frame = window.requestAnimationFrame(() => {
          if (frames > 1) return after(frames - 1);
          if (container.scrollTop === placed) stay();
          container.style.overflowAnchor = '';
        });
      };
      after(3);
    };
    update();
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      update();
    });
    observer.observe(canvas);
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      container.style.overflowAnchor = '';
      container.removeEventListener('scroll', onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Lay out the text around a paragraph for real, so that scrolling to it is exact. It stays that way until
    the next change of size: giving it back to the browser would move the paragraph again. */
export function withRealSizes(row: HTMLElement, action: () => void): void {
  const group = row.closest<HTMLElement>('.block-group') ?? row;
  const around: HTMLElement[] = [group];
  for (const step of ['previousElementSibling', 'nextElementSibling'] as const) {
    let other = group[step];
    for (let i = 0; i < SAMPLE_GROUPS && other; i += 1, other = other[step]) around.push(other as HTMLElement);
  }
  for (const item of around) item.style.contentVisibility = 'visible';
  action();
}
