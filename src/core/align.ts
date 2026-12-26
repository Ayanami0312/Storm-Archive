import type { StoryBlock } from './types';

type Pair = [number | null, number | null];

// Language-independent scene markers need only one visual separator/card.
// Never collapse spoken lines, even if both speakers use the same words.
export function sharedMarker(a: StoryBlock, b: StoryBlock): boolean {
  if (a.type === 'rule') return b.type === 'rule';
  if (a.type === 'titlecard') return b.type === 'titlecard' && a.text === b.text;
  return a.type === 'paragraph' && b.type === 'paragraph' && a.text === b.text && /^[A-Z][A-Z ]+$/.test(a.text);
}

// A dialogue turn is the shared unit: punctuation and sentence counts vary
// across translations. Speaker recurrence is independent of localized names.
function cues(blocks: StoryBlock[]) {
  const last = new Map<string, number>();
  return blocks.map((block, i) => {
    if (block.type !== 'dialogue') return 0;
    const previous = last.get(block.speaker);
    last.set(block.speaker, i);
    return previous === undefined ? -1 : Math.min(i - previous, 6);
  });
}

export function alignBlocks(a: StoryBlock[], b: StoryBlock[]): Pair[] {
  const n = a.length, m = b.length;
  // Fast path, also bounding memory for unusually large imported documents.
  if ((n === m && a.every((block, i) => block.type === b[i].type)) || n * m > 1_000_000 || !n || !m) {
    return Array.from({ length: Math.max(n, m) }, (_, i) => [i < n ? i : null, i < m ? i : null]);
  }

  // Leave gaps for omitted directions or extra turns, then resume pairing.
  const left = cues(a), right = cues(b);
  const width = m + 1;
  const cost = new Int32Array((n + 1) * width);
  const gap = 5;
  const penalty = (i: number, j: number) => a[i].type !== b[j].type ? 11 : left[i] === right[j] ? 0 : 2;
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      const k = i * width + j;
      if (i === n || j === m) cost[k] = (n - i + m - j) * gap;
      else cost[k] = Math.min(cost[k + width + 1] + penalty(i, j), cost[k + width] + gap, cost[k + 1] + gap);
    }
  }
  const pairs: Pair[] = [];
  for (let i = 0, j = 0; i < n || j < m;) {
    const k = i * width + j;
    if (i < n && j < m && cost[k] === cost[k + width + 1] + penalty(i, j)) pairs.push([i++, j++]);
    else if (i < n && cost[k] === cost[k + width] + gap) pairs.push([i++, null]);
    else pairs.push([null, j++]);
  }
  return pairs;
}
