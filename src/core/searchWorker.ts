import { loadSearchEntries, searchEntries, type SearchEntry } from './search';
import type { Lang } from './types';

let loaded: { lang: Lang; entries: Promise<SearchEntry[]> } | null = null;

self.onmessage = async (event: MessageEvent<{ id: number; lang: Lang; query: string }>) => {
  const { id, lang, query } = event.data;
  try {
    if (loaded?.lang !== lang) loaded = { lang, entries: loadSearchEntries(lang) };
    const entries = await loaded.entries;
    self.postMessage({ id, hits: searchEntries(entries, query) });
  } catch (error) {
    loaded = null;
    self.postMessage({ id, error: error instanceof Error ? error.message : '检索失败' });
  }
};
