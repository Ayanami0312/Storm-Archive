import type { CjkFontId } from './preferences';

const optionalFontLoaders: Partial<Record<CjkFontId, () => Promise<unknown>>> = {
  wenkai: () => import('@fontsource/lxgw-wenkai/500.css'),
};

const loaded = new Set<CjkFontId>();
const pending = new Map<CjkFontId, Promise<unknown>>();

/**
 * LXGW WenKai is a single ~7 MB font file. Load its stylesheet (and therefore
 * the font) only when it is actually chosen as the reading face, keeping the
 * initial archive room light.
 */
export function ensureReaderFont(font: CjkFontId): void {
  if (loaded.has(font)) return;
  const loader = optionalFontLoaders[font];
  if (!loader) return;
  let promise = pending.get(font);
  if (!promise) {
    promise = loader()
      .then(() => {
        loaded.add(font);
      })
      .catch(() => undefined)
      .finally(() => {
        pending.delete(font);
      });
    pending.set(font, promise);
  }
}
