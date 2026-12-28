import { fontStack, type CjkFontId, type ReaderSettings } from './preferences';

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

/** The bundled fonts come in about a hundred parts each; load those that hold the characters of `text`. */
export function loadGlyphs(settings: ReaderSettings, text: string): void {
  const characters = [...new Set(text)].join('');
  void document.fonts?.load(`${settings.fontWeight} 1em ${fontStack(settings)}`, characters).catch(() => undefined);
}
