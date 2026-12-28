import { installSeedPack } from './packs';
import type { Lang, SeedIndex } from './types';

self.onmessage = async (event: MessageEvent<{ lang: Lang; index: SeedIndex | null; force: boolean; base: string }>) => {
  const { lang, index, force, base } = event.data;
  try {
    const manifest = await installSeedPack(lang, {
      index,
      base,
      force,
      onProgress: (progress) => self.postMessage({ progress }),
    });
    self.postMessage({ manifest });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : '内置剧情包读取失败' });
  }
};
