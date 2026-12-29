import type { Lang, SourceConfig } from './types';
import { DEFAULT_SOURCE, LANGS } from './types';

export type ThemeId = 'nightshow' | 'matinee' | 'manuscript' | 'archive' | 'storm' | 'nightflight' | 'cinema' | 'custom';
export type CjkFontId = 'notoSerif' | 'notoSans' | 'wenkai' | 'xiaowei' | 'systemSong' | 'systemKai';
export type LatinFontId = 'cormorant' | 'bodoni' | 'typewriter' | 'mono' | 'system';
export type DialogueStyle = 'gutter' | 'inline' | 'script' | 'minimal';
export type NarrationStyle = 'normal' | 'italic' | 'muted';
export type ChoiceStyle = 'label' | 'minimal';
export type ReadingMode = 'scroll' | 'paged';
export type TrailDisplay = 'drawer' | 'inline' | 'hidden';

export interface ReaderSettings {
  /* 纸面 */
  theme: ThemeId;
  customPaper: string;
  customInk: string;
  customAccent: string;
  brightness: number;
  contrast: number;
  paperTexture: number;
  grain: number;
  vignette: number;
  rainLines: boolean;
  rainLineIntensity: number;
  spineShadow: boolean;
  /* 字体 */
  cjkFont: CjkFontId;
  latinFont: LatinFontId;
  fontWeight: number;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  paragraphGap: number;
  firstLineIndent: boolean;
  textAlign: 'left' | 'justify';
  /* 版式与语气 */
  measure: number;
  pagePadding: number;
  dialogueStyle: DialogueStyle;
  narrationStyle: NarrationStyle;
  speakerColor: boolean;
  choiceStyle: ChoiceStyle;
  showChapterHeader: boolean;
  showEpisodeNumbers: boolean;
  /* 阅读行为 */
  readingMode: ReadingMode;
  autoScrollSpeed: number;
  highlightParagraph: boolean;
  paragraphReveal: boolean;
  followToc: boolean;
  trails: TrailDisplay;
  pageTurnAnimation: boolean;
  rainAudio: boolean;
  rainVolume: number;
  customCss: string;
}

export interface AppPrefs {
  activeLang: Lang;
  /** Secondary language shown next to the active reading language. */
  compareLang: Lang | null;
  /** Comparison preference is kept across chapters; unsupported chapters only suspend it. */
  compareEnabled: boolean;
  source: SourceConfig;
  lastChecks: Partial<Record<Lang, number>>;
  autoSeedDone: boolean;
}

export interface ReaderPreset {
  id: string;
  name: string;
  createdAt: number;
  settings: ReaderSettings;
}

export const READER_SETTINGS_KEY = 'storm-archive.reader-settings.v1';
export const READER_PRESETS_KEY = 'storm-archive.reader-presets.v1';
export const APP_PREFS_KEY = 'storm-archive.app-prefs.v1';
const TOC_OPEN_KEY = 'storm-archive.toc-open.v1';
const OLD_SCREEN_THEME_MIGRATION_KEY = 'storm-archive.old-screen-theme.v1';
const NIGHT_SHOW_MIGRATION_KEY = 'storm-archive.night-show-theme.v1';
const PHONE_FONT_SIZE_MIGRATION_KEY = 'storm-archive.phone-font-size.v1';
const UNIFIED_BRANCH_MIGRATION_KEY = 'storm-archive.unified-branch.v1';

/** A phone is held closer than a screen, so its text starts smaller. */
const ON_PHONE = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;
const OLD_FONT_SIZE = 19;

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'nightshow',
  customPaper: '#e9e0cd',
  customInk: '#241f18',
  customAccent: '#7b2d28',
  brightness: 100,
  contrast: 100,
  paperTexture: 20,
  grain: 20,
  vignette: 0,
  rainLines: false,
  rainLineIntensity: 30,
  spineShadow: false,
  cjkFont: 'notoSerif',
  latinFont: 'cormorant',
  fontWeight: 400,
  fontSize: ON_PHONE ? 16 : OLD_FONT_SIZE,
  lineHeight: 1.95,
  letterSpacing: 0.015,
  paragraphGap: 1.05,
  firstLineIndent: false,
  textAlign: 'left',
  measure: 760,
  pagePadding: 48,
  dialogueStyle: 'gutter',
  narrationStyle: 'muted',
  speakerColor: false,
  choiceStyle: 'label',
  showChapterHeader: true,
  showEpisodeNumbers: true,
  readingMode: 'scroll',
  autoScrollSpeed: 4,
  highlightParagraph: false,
  paragraphReveal: false,
  followToc: true,
  trails: 'drawer',
  pageTurnAnimation: true,
  rainAudio: false,
  rainVolume: 32,
  customCss: '',
};

/** Defaults that belonged to the former "Old Screen" look. */
const OLD_SCREEN_DEFAULTS: Partial<ReaderSettings> = {
  theme: 'cinema',
  paperTexture: 42,
  vignette: 18,
  spineShadow: true,
  dialogueStyle: 'inline',
  narrationStyle: 'normal',
  speakerColor: true,
};

export const DEFAULT_APP_PREFS: AppPrefs = {
  activeLang: 'zh-CN',
  compareLang: null,
  compareEnabled: false,
  source: DEFAULT_SOURCE,
  lastChecks: {},
  autoSeedDone: false,
};

export interface ReaderTheme {
  id: ThemeId;
  label: string;
  en: string;
  note: string;
  tokens: {
    bg: string;
    ink: string;
    soft: string;
    accent: string;
    accent2: string;
    rule: string;
    selection: string;
  };
}

export const READER_THEMES: ReaderTheme[] = [
  {
    id: 'nightshow',
    label: '夜场',
    en: 'Night Show',
    note: '近黑、骨白与铁锈',
    tokens: {
      bg: '#151412',
      ink: '#ded8ca',
      soft: '#a39d8c',
      accent: '#d9683c',
      accent2: '#b9ae93',
      rule: 'rgba(222, 216, 202, 0.16)',
      selection: 'rgba(210, 89, 43, 0.3)',
    },
  },
  {
    id: 'matinee',
    label: '日场',
    en: 'Matinee',
    note: '说明书纸、墨与铁锈',
    tokens: {
      bg: '#dcd6c8',
      ink: '#26231e',
      soft: '#625b4e',
      accent: '#a83f18',
      accent2: '#6d6455',
      rule: 'rgba(38, 35, 30, 0.2)',
      selection: 'rgba(168, 63, 24, 0.2)',
    },
  },
  {
    id: 'manuscript',
    label: '手稿',
    en: 'Manuscript',
    note: '旧纸、咖啡墨与酒红',
    tokens: {
      bg: '#e9e0cd',
      ink: '#241f18',
      soft: '#746754',
      accent: '#7b2d28',
      accent2: '#a17a41',
      rule: 'rgba(36, 31, 24, 0.16)',
      selection: 'rgba(123, 45, 40, 0.18)',
    },
  },
  {
    id: 'archive',
    label: '档案纸',
    en: 'Bureau File',
    note: '冷白纸、墨绿与黄铜',
    tokens: {
      bg: '#f0ebdf',
      ink: '#1d2a25',
      soft: '#5e6b62',
      accent: '#2e5750',
      accent2: '#a1783e',
      rule: 'rgba(29, 42, 37, 0.15)',
      selection: 'rgba(46, 87, 80, 0.18)',
    },
  },
  {
    id: 'storm',
    label: '暴雨夜',
    en: 'Storm Night',
    note: '墨绿夜色与旧金',
    tokens: {
      bg: '#0e1b17',
      ink: '#e4d9c2',
      soft: '#97a297',
      accent: '#d3a85f',
      accent2: '#b96050',
      rule: 'rgba(228, 217, 194, 0.15)',
      selection: 'rgba(211, 168, 95, 0.22)',
    },
  },
  {
    id: 'nightflight',
    label: '夜航',
    en: 'Night Flight',
    note: '深海蓝与星图',
    tokens: {
      bg: '#111a24',
      ink: '#e2e4db',
      soft: '#8f9ca8',
      accent: '#c9a25c',
      accent2: '#7594a8',
      rule: 'rgba(226, 228, 219, 0.15)',
      selection: 'rgba(201, 162, 92, 0.22)',
    },
  },
  {
    id: 'cinema',
    label: '旧银幕',
    en: 'Old Screen',
    note: '炭褐、暖橙与放映机',
    tokens: {
      bg: '#1e1915',
      ink: '#f0e2ca',
      soft: '#ad9a80',
      accent: '#cc7652',
      accent2: '#c8a46b',
      rule: 'rgba(240, 226, 202, 0.14)',
      selection: 'rgba(204, 118, 82, 0.22)',
    },
  },
  {
    id: 'custom',
    label: '自调',
    en: 'Custom',
    note: '纸色、墨色与朱砂',
    tokens: {
      bg: '#e9e0cd',
      ink: '#241f18',
      soft: '#746754',
      accent: '#7b2d28',
      accent2: '#a17a41',
      rule: 'rgba(36, 31, 24, 0.16)',
      selection: 'rgba(123, 45, 40, 0.18)',
    },
  },
];

export const CJK_FONTS: Array<{
  id: CjkFontId;
  label: string;
  note: string;
  stack: string;
}> = [
  {
    id: 'notoSerif',
    label: '思源宋体',
    note: '端正、书卷气',
    stack: "'Noto Serif SC Variable', 'Noto Serif SC', 'Noto Serif JP', 'Noto Serif KR', 'Songti SC', 'SimSun', serif",
  },
  {
    id: 'notoSans',
    label: '思源黑体',
    note: '清晰、现代',
    stack: "'Noto Sans SC Variable', 'Noto Sans SC', 'Noto Sans JP', 'Noto Sans KR', 'Microsoft YaHei', sans-serif",
  },
  {
    id: 'wenkai',
    label: '霞鹜文楷',
    note: '温润、手写感',
    stack: "'LXGW WenKai', 'Noto Serif SC Variable', 'Noto Serif JP', 'Noto Serif KR', 'KaiTi', serif",
  },
  {
    id: 'xiaowei',
    label: '小薇明朝',
    note: '纤细、旧杂志感',
    stack: "'ZCOOL XiaoWei', 'Noto Serif SC Variable', 'Noto Serif JP', 'Noto Serif KR', serif",
  },
  {
    id: 'systemSong',
    label: '系统宋体',
    note: '使用设备自带宋体',
    stack: "'Songti SC', 'STSong', 'SimSun', 'Noto Serif CJK SC', 'Noto Serif SC', serif",
  },
  {
    id: 'systemKai',
    label: '系统楷体',
    note: '使用设备自带楷体',
    stack: "'Kaiti SC', 'STKaiti', 'KaiTi', 'LXGW WenKai', serif",
  },
];

export const LATIN_FONTS: Array<{
  id: LatinFontId;
  label: string;
  note: string;
  stack: string;
}> = [
  {
    id: 'cormorant',
    label: 'Cormorant',
    note: '古典衬线',
    stack: "'Cormorant Garamond Variable', 'Cormorant Garamond', 'EB Garamond', Georgia, serif",
  },
  {
    id: 'bodoni',
    label: 'Bodoni Moda',
    note: '高反差、杂志感',
    stack: "'Bodoni Moda', 'Bodoni 72', 'Times New Roman', serif",
  },
  {
    id: 'typewriter',
    label: 'Special Elite',
    note: '打字机、调查卷宗',
    stack: "'Special Elite', 'Courier New', monospace",
  },
  {
    id: 'mono',
    label: 'IBM Plex Mono',
    note: '冷静、技术档案',
    stack: "'IBM Plex Mono', 'Cascadia Mono', 'Consolas', monospace",
  },
  {
    id: 'system',
    label: '系统衬线',
    note: '使用设备自带西文字体',
    stack: "Georgia, 'Times New Roman', 'Noto Serif', serif",
  },
];

export function fontStack(settings: Pick<ReaderSettings, 'cjkFont' | 'latinFont'>): string {
  const cjk = CJK_FONTS.find((font) => font.id === settings.cjkFont) ?? CJK_FONTS[0];
  const latin = LATIN_FONTS.find((font) => font.id === settings.latinFont) ?? LATIN_FONTS[0];
  // 通用字体（serif / monospace）在中文页面会直接落到系统宋体，排在中文字体前面会让所选字体失效。
  const latinNames = latin.stack.replace(/, (?:serif|monospace)$/, '');
  return `${latinNames}, ${cjk.stack}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeReaderSettings(input: unknown): ReaderSettings {
  if (!isObject(input)) return { ...DEFAULT_READER_SETTINGS };
  const merged = { ...DEFAULT_READER_SETTINGS, ...input } as ReaderSettings;
  const clamp = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  merged.brightness = clamp(merged.brightness, 80, 120, DEFAULT_READER_SETTINGS.brightness);
  merged.contrast = clamp(merged.contrast, 85, 130, DEFAULT_READER_SETTINGS.contrast);
  merged.paperTexture = clamp(merged.paperTexture, 0, 100, DEFAULT_READER_SETTINGS.paperTexture);
  merged.grain = clamp(merged.grain, 0, 70, DEFAULT_READER_SETTINGS.grain);
  merged.vignette = clamp(merged.vignette, 0, 70, DEFAULT_READER_SETTINGS.vignette);
  merged.rainLineIntensity = clamp(merged.rainLineIntensity, 0, 100, DEFAULT_READER_SETTINGS.rainLineIntensity);
  merged.fontSize = clamp(merged.fontSize, ...SETTING_LIMITS.fontSize, DEFAULT_READER_SETTINGS.fontSize);
  merged.lineHeight = clamp(merged.lineHeight, 1.4, 2.6, DEFAULT_READER_SETTINGS.lineHeight);
  merged.letterSpacing = clamp(merged.letterSpacing, -0.02, 0.12, DEFAULT_READER_SETTINGS.letterSpacing);
  merged.paragraphGap = clamp(merged.paragraphGap, 0, 2.4, DEFAULT_READER_SETTINGS.paragraphGap);
  merged.measure = clamp(merged.measure, 480, 1120, DEFAULT_READER_SETTINGS.measure);
  merged.pagePadding = clamp(merged.pagePadding, 20, 100, DEFAULT_READER_SETTINGS.pagePadding);
  merged.autoScrollSpeed = clamp(merged.autoScrollSpeed, 1, 10, DEFAULT_READER_SETTINGS.autoScrollSpeed);
  merged.rainVolume = clamp(merged.rainVolume, 0, 100, DEFAULT_READER_SETTINGS.rainVolume);
  merged.customCss = typeof merged.customCss === 'string' ? merged.customCss : '';
  merged.textAlign = merged.textAlign === 'justify' ? 'justify' : 'left';
  if (!READER_THEMES.some((theme) => theme.id === merged.theme)) merged.theme = DEFAULT_READER_SETTINGS.theme;
  if (!CJK_FONTS.some((font) => font.id === merged.cjkFont)) merged.cjkFont = 'notoSerif';
  if (!LATIN_FONTS.some((font) => font.id === merged.latinFont)) merged.latinFont = 'cormorant';
  if (!['gutter', 'inline', 'script', 'minimal'].includes(merged.dialogueStyle)) merged.dialogueStyle = 'gutter';
  if (!['normal', 'italic', 'muted'].includes(merged.narrationStyle)) merged.narrationStyle = 'normal';
  if (!['label', 'minimal'].includes(merged.choiceStyle)) merged.choiceStyle = 'label';
  if (!['scroll', 'paged'].includes(merged.readingMode)) merged.readingMode = 'scroll';
  if (!['drawer', 'inline', 'hidden'].includes(merged.trails)) merged.trails = 'drawer';
  merged.fontWeight = [300, 400, 500, 600, 700].includes(merged.fontWeight) ? merged.fontWeight : 400;
  for (const colorKey of ['customPaper', 'customInk', 'customAccent'] as const) {
    if (!/^#[0-9a-fA-F]{6}$/.test(merged[colorKey])) merged[colorKey] = DEFAULT_READER_SETTINGS[colorKey];
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(merged.customPaper)) merged.customPaper = DEFAULT_READER_SETTINGS.customPaper;
  if (!/^#[0-9a-fA-F]{6}$/.test(merged.customInk)) merged.customInk = DEFAULT_READER_SETTINGS.customInk;
  if (!/^#[0-9a-fA-F]{6}$/.test(merged.customAccent)) merged.customAccent = DEFAULT_READER_SETTINGS.customAccent;
  return merged;
}

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(READER_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_READER_SETTINGS };
    let settings = normalizeReaderSettings(JSON.parse(raw));
    // The application-wide palette moved to the "Old Screen" paper theme. Keep
    // every explicit theme choice, but migrate the former default once.
    if (!localStorage.getItem(OLD_SCREEN_THEME_MIGRATION_KEY)) {
      localStorage.setItem(OLD_SCREEN_THEME_MIGRATION_KEY, '1');
      if (settings.theme === 'manuscript') settings = { ...settings, theme: 'cinema' };
    }
    // Same again for "Night Show": whoever still reads on Old Screen follows it,
    // keeping every value they changed themselves.
    if (!localStorage.getItem(NIGHT_SHOW_MIGRATION_KEY)) {
      localStorage.setItem(NIGHT_SHOW_MIGRATION_KEY, '1');
      if (settings.theme === 'cinema') {
        const untouched = (Object.keys(OLD_SCREEN_DEFAULTS) as Array<keyof ReaderSettings>)
          .filter((key) => settings[key] === OLD_SCREEN_DEFAULTS[key]);
        settings = {
          ...settings,
          ...Object.fromEntries(untouched.map((key) => [key, DEFAULT_READER_SETTINGS[key]])),
        };
      }
    }
    // Phones used to start at the size meant for a screen. Who never changed it gets the smaller one, once.
    if (!localStorage.getItem(PHONE_FONT_SIZE_MIGRATION_KEY)) {
      localStorage.setItem(PHONE_FONT_SIZE_MIGRATION_KEY, '1');
      if (settings.fontSize === OLD_FONT_SIZE) settings = { ...settings, fontSize: DEFAULT_READER_SETTINGS.fontSize };
    }
    return settings;
  } catch {
    return { ...DEFAULT_READER_SETTINGS };
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(READER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage can be unavailable in private browsing */
  }
}

export function loadReaderPresets(): ReaderPreset[] {
  try {
    const raw = localStorage.getItem(READER_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ReaderPreset => isObject(item) && typeof item.id === 'string' && isObject(item.settings))
      .map((item) => ({ ...item, settings: normalizeReaderSettings(item.settings) }));
  } catch {
    return [];
  }
}

export function saveReaderPresets(presets: ReaderPreset[]): void {
  try {
    localStorage.setItem(READER_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    /* ignore */
  }
}

export function loadAppPrefs(): AppPrefs {
  try {
    const raw = localStorage.getItem(APP_PREFS_KEY);
    if (!raw) return { ...DEFAULT_APP_PREFS, source: { ...DEFAULT_SOURCE } };
    const parsed = JSON.parse(raw);
    if (!isObject(parsed)) return { ...DEFAULT_APP_PREFS, source: { ...DEFAULT_SOURCE } };
    const source = { ...DEFAULT_SOURCE, ...(isObject(parsed.source) ? parsed.source : {}) } as SourceConfig;
    // Up to build 4 the default was "main". Follow the new default once; a source chosen by hand stays.
    if (!localStorage.getItem(UNIFIED_BRANCH_MIGRATION_KEY)) {
      localStorage.setItem(UNIFIED_BRANCH_MIGRATION_KEY, '1');
      if (source.owner === DEFAULT_SOURCE.owner && source.repo === DEFAULT_SOURCE.repo && source.branch === 'main') {
        source.branch = DEFAULT_SOURCE.branch;
      }
    }
    const activeLang = LANGS.includes(parsed.activeLang as Lang) ? (parsed.activeLang as Lang) : 'zh-CN';
    const compareLang = LANGS.includes(parsed.compareLang as Lang)
      ? (parsed.compareLang as Lang)
      : null;
    return {
      activeLang,
      compareLang,
      compareEnabled: compareLang !== null && parsed.compareEnabled === true,
      source,
      lastChecks: isObject(parsed.lastChecks) ? (parsed.lastChecks as Partial<Record<Lang, number>>) : {},
      autoSeedDone: parsed.autoSeedDone === true,
    };
  } catch {
    return { ...DEFAULT_APP_PREFS, source: { ...DEFAULT_SOURCE } };
  }
}

export function saveAppPrefs(prefs: AppPrefs): void {
  try {
    localStorage.setItem(APP_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function themeTokens(settings: ReaderSettings): ReaderTheme['tokens'] {
  if (settings.theme !== 'custom') {
    return (READER_THEMES.find((theme) => theme.id === settings.theme) ?? READER_THEMES[0]).tokens;
  }
  return {
    bg: settings.customPaper,
    ink: settings.customInk,
    soft: `color-mix(in srgb, ${settings.customInk} 62%, ${settings.customPaper})`,
    accent: settings.customAccent,
    accent2: `color-mix(in srgb, ${settings.customAccent} 55%, ${settings.customInk})`,
    rule: `color-mix(in srgb, ${settings.customInk} 16%, transparent)`,
    selection: `color-mix(in srgb, ${settings.customAccent} 22%, transparent)`,
  };
}

/** Whether the desktop reader keeps its table of contents open. */
export function loadTocOpen(): boolean {
  try {
    return localStorage.getItem(TOC_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTocOpen(open: boolean): void {
  try {
    localStorage.setItem(TOC_OPEN_KEY, open ? '1' : '0');
  } catch {
    /* ignore */
  }
}

/** Whether the page is light, for the day/night switch in the reader. */
export function isDayTheme(settings: ReaderSettings): boolean {
  const paper = settings.theme === 'custom' ? settings.customPaper : themeTokens(settings).bg;
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(paper.slice(start, start + 2), 16));
  return red * 0.3 + green * 0.59 + blue * 0.11 > 128;
}

/** Fine noise as a background picture. Its strength is written into the picture, so that it can be blended
    into the paper once instead of being a layer that is blended again for every frame. */
function noiseImage(strength: number): string {
  if (strength <= 0) return 'none';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#n)' opacity='${(strength * 0.55).toFixed(4)}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** CSS custom properties consumed by the reader and settings preview. */
export function readerCssVars(settings: ReaderSettings): Record<string, string> {
  const tokens = themeTokens(settings);
  return {
    '--rd-bg': tokens.bg,
    '--rd-ink': tokens.ink,
    '--rd-soft': tokens.soft,
    '--rd-accent': tokens.accent,
    '--rd-accent2': tokens.accent2,
    '--rd-rule': tokens.rule,
    '--rd-selection': tokens.selection,
    '--rd-font': fontStack(settings),
    '--rd-size': `${settings.fontSize}px`,
    '--rd-weight': String(settings.fontWeight),
    '--rd-lh': String(settings.lineHeight),
    '--rd-ls': `${settings.letterSpacing}em`,
    '--rd-pgap': String(settings.paragraphGap),
    '--rd-measure': `${settings.measure}px`,
    '--rd-pad': `${settings.pagePadding}px`,
    '--rd-align': settings.textAlign,
    '--rd-indent': settings.firstLineIndent ? '2em' : '0em',
    '--rd-texture': String(settings.paperTexture / 100),
    '--rd-texture-img': noiseImage((settings.paperTexture / 100) * 0.34),
    '--rd-grain-img': noiseImage((settings.grain / 100) * 0.6),
    '--rd-vignette': String(settings.vignette / 100),
    '--rd-rainlines': String(settings.rainLines ? settings.rainLineIntensity / 100 : 0),
    // A filter costs a pass over the whole page for every frame, even when it changes nothing.
    '--rd-filter': settings.brightness === 100 && settings.contrast === 100
      ? 'none'
      : `brightness(${settings.brightness / 100}) contrast(${settings.contrast / 100})`,
  };
}

/** Data attributes shared by the reading surface and the live preview. */
export function readerDataAttrs(settings: ReaderSettings): Record<string, string> {
  return {
    'data-theme': settings.theme,
    'data-dialogue': settings.dialogueStyle,
    'data-narration': settings.narrationStyle,
    'data-choice': settings.choiceStyle,
    'data-speaker-color': settings.speakerColor ? 'on' : 'off',
    'data-trails': settings.trails,
    'data-indent': settings.firstLineIndent ? 'on' : 'off',
  };
}

export const SETTING_LIMITS = {
  brightness: [80, 120] as const,
  contrast: [85, 130] as const,
  paperTexture: [0, 100] as const,
  grain: [0, 70] as const,
  vignette: [0, 70] as const,
  rainLineIntensity: [0, 100] as const,
  fontSize: [10, 34] as const,
  lineHeight: [1.4, 2.6] as const,
  letterSpacing: [-0.02, 0.12] as const,
  paragraphGap: [0, 2.4] as const,
  measure: [480, 1120] as const,
  pagePadding: [20, 100] as const,
  autoScrollSpeed: [1, 10] as const,
  rainVolume: [0, 100] as const,
};
