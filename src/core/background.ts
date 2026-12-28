import { installSeedPack } from './packs';
import { loadSearchEntries, searchEntries, type SearchHit } from './search';
import type { Lang, PackManifest, PullProgress, SeedIndex } from './types';

/* Work on whole language packs, kept off the page so that it never stops drawing. */

/** Unpack and store a built-in snapshot. */
export async function installSeed(
  lang: Lang,
  options: {
    index: SeedIndex | null;
    /** Replace a pack that is already there. */
    force?: boolean;
    signal?: AbortSignal;
    onProgress?: (progress: PullProgress) => void;
  },
): Promise<PackManifest | null> {
  const { index, force = false, signal, onProgress } = options;
  const worker = new Worker(new URL('./installWorker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<PackManifest | null>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason));
      worker.onerror = () => resolve(installSeedPack(lang, { index, force, signal, onProgress }));
      worker.onmessage = ({ data }) => {
        if (data.progress) onProgress?.(data.progress);
        else if (data.error) reject(new Error(data.error));
        else resolve(data.manifest);
      };
      worker.postMessage({ lang, index, force, base: document.baseURI });
    });
  } finally {
    worker.terminate();
  }
}

export interface SearchSession {
  find: (lang: Lang, query: string) => Promise<SearchHit[]>;
  close: () => void;
}

/** The text of a language stays in memory for as long as the session is open, and goes with it. */
export function openSearch(lang: Lang): SearchSession {
  const worker = new Worker(new URL('./searchWorker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (hits: SearchHit[]) => void; reject: (error: Error) => void }>();
  let failed = false;
  let count = 0;
  worker.onmessage = ({ data }) => {
    const request = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.hits);
  };
  worker.onerror = () => {
    failed = true;
    for (const request of waiting.values()) request.reject(new Error('检索失败'));
    waiting.clear();
  };
  const find = async (target: Lang, query: string) => {
    if (failed) return searchEntries(await loadSearchEntries(target), query);
    return new Promise<SearchHit[]>((resolve, reject) => {
      count += 1;
      waiting.set(count, { resolve, reject });
      worker.postMessage({ id: count, lang: target, query });
    });
  };
  // Read the text while the first word is still being typed.
  find(lang, '').catch(() => undefined);
  return { find, close: () => worker.terminate() };
}
