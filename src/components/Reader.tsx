import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { flushSync } from 'react-dom';
import {
  addBookmark,
  deleteBookmark,
  getChapter,
  getChapterBookmarks,
  getProgress,
  patchProgress,
  progressKey,
  toggleFavorite,
} from '../core/db';
import { chapterKey, parseCleanMarkdown, stripInlineMarkup } from '../core/converter';
import { alignBlocks, sharedMarker } from '../core/align';
import { ensureReaderFont, loadGlyphs } from '../core/fontLoader';
import {
  categoryClass,
  clamp,
  formatCompactNumber,
  formatDate,
  formatRelativeTime,
  formatShortSha,
  readingMinutes,
  sanitizeFileName,
  shorten,
} from '../core/format';
import { eraColor, eraOf, latinTitle } from '../core/eras';
import { addFaces, loadFaces } from '../core/faces';
import {
  isDayTheme,
  loadTocOpen,
  readerCssVars,
  readerDataAttrs,
  saveTocOpen,
  SETTING_LIMITS,
  type ReaderSettings,
  type ThemeId,
} from '../core/preferences';
import type {
  BookmarkRecord,
  ChapterMeta,
  EpisodeDoc,
  Lang,
  PackManifest,
  ParsedChapter,
  ProgressRecord,
  StoryBlock,
  TrailDoc,
} from '../core/types';
import { CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { navigate, readRoute, type Route } from '../state/useHashRoute';
import { BilingualDialog } from './BilingualDialog';
import { ChapterJumpDialog } from './ChapterJumpDialog';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBookmark,
  IconBookmarkFilled,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCompare,
  IconDownload,
  IconFocus,
  IconFullscreen,
  IconLibrary,
  IconMenu,
  IconPause,
  IconPlay,
  IconSliders,
  IconStar,
  IconStarFilled,
  IconTrail,
} from './Icons';
import { BookmarksDrawer, TrailsDrawer } from './ReaderDrawers';
import { ReaderSettingsDrawer, type SettingsTab } from './ReaderSettings';
import { storm } from './Storm';
import { GroupedBlocks, StoryBlocks, groupRanges } from './StoryBlocks';
import { Ticket } from './Ticket';
import { tapWithoutFocus } from './tapWithoutFocus';
import { useReadingSizes, withRealSizes, type ReadingPlace } from './useReadingSizes';
import { useRainAudio } from './useRainAudio';

type ReadRoute = Extract<Route, { page: 'read' }>;
type Panel = 'settings' | 'bookmarks' | 'trails' | null;
type CompareReason =
  | 'need-second-pack'
  | 'not-configured'
  | 'same-language'
  | 'lang-missing'
  | 'chapter-missing'
  | 'content-missing'
  | 'structure-mismatch'
  | 'load-error';

interface InitTarget {
  episodeIndex: number;
  blockIndex: number | null;
  anchorStart: boolean;
}

interface ReaderViewProps {
  route: ReadRoute;
  pack: PackManifest;
  meta: ChapterMeta;
  prev: ChapterMeta | null;
  next: ChapterMeta | null;
}

export function Reader({ route }: { route: ReadRoute }) {
  const { packs } = useArchive();
  const pack = packs[route.lang];
  const index = pack?.chapters.findIndex((chapter) => chapter.id === route.chapterId) ?? -1;
  if (!pack || index < 0) {
    return <ReaderMissing route={route} />;
  }
  const meta = pack.chapters[index];
  return (
    <ReaderView
      key={route.jumpKey}
      route={route}
      pack={pack}
      meta={meta}
      prev={pack.chapters[index - 1] ?? null}
      next={pack.chapters[index + 1] ?? null}
    />
  );
}

function ReaderNotice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="library-sheet blank-page">
      <h1>{title}</h1>
      <p>{children}</p>
      <div className="blank-page__actions">
        <Ticket label="回档案室" stub="另选一卷" onClick={() => navigate('#/')} />
      </div>
    </div>
  );
}

function ReaderMissing({ route }: { route: ReadRoute }) {
  return (
    <ReaderNotice title="这一卷不在本地。">
      找不到 {route.lang}/{route.chapterId}。可能还没有取回，也可能已被上游移除；可以在“同步”里取回这个语种。
    </ReaderNotice>
  );
}

function ReaderLoading({ onBack }: { onBack: () => void }) {
  return (
    <div className="reader-loading">
      <button className="reader-loading__back" onClick={onBack} type="button">
        <IconArrowLeft size={18} /> 返回档案室
      </button>
      <p role="status">正在翻开这一卷……</p>
    </div>
  );
}

function escapeSelector(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
  return value.replace(/["\\]/g, '\\$&');
}

function flashElement(element: Element | null): void {
  if (!element) return;
  element.classList.remove('is-flash');
  // Force a reflow so rapid jumps replay the animation.
  void (element as HTMLElement).offsetWidth;
  element.classList.add('is-flash');
  window.setTimeout(() => element.classList.remove('is-flash'), 1800);
}

// Read live geometry, not cached offsets: wrapping changes with fonts and width.
function indexAt(nodes: NodeListOf<HTMLElement>, threshold: number) {
  let low = 0, high = nodes.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (nodes[mid].getBoundingClientRect().top <= threshold) low = mid + 1;
    else high = mid;
  }
  return Math.max(0, low - 1);
}

function scrollToBlockInSection(section: HTMLElement | null, blockIndex: number | null): void {
  if (!section || blockIndex === null) return;
  const blocks = Array.from(section.querySelectorAll<HTMLElement>('.block-group > [data-block]'));
  const target =
    blocks.find((block) => Number(block.dataset.block) === blockIndex) ?? blocks[blockIndex] ?? null;
  if (!target) return;
  withRealSizes(target, () => target.scrollIntoView({ block: 'center', inline: 'nearest' }));
  flashElement(target);
}

function blockExcerpt(block: StoryBlock): string {
  switch (block.type) {
    case 'dialogue':
      return `${block.speaker}：${stripInlineMarkup(block.text)}`;
    case 'list':
      return block.items.map(stripInlineMarkup).join(' / ');
    case 'rule':
      return '';
    case 'meta':
      return `${block.label}：${stripInlineMarkup(block.value)}`;
    case 'option':
      return `${block.label}：${stripInlineMarkup(block.text)}`;
    default:
      return stripInlineMarkup(block.text);
  }
}

/** Episode order must match exactly before two languages are paired. */
function episodeOrderKey(doc: ParsedChapter): string {
  return doc.episodes.map((episode) => episode.id).join('\u001f');
}

function compareUnavailableText(reason: CompareReason, compareLang: Lang | null): string {
  const target = compareLang ? LANGUAGE_INFO[compareLang].native : '对照语言';
  switch (reason) {
    case 'need-second-pack':
      return '还需要安装第二个语种，可以在“同步”里取回。';
    case 'not-configured':
      return '还没有选择对照语言。';
    case 'same-language':
      return '主语言与对照语言不能相同。';
    case 'lang-missing':
      return `对照语言${target}已不在本地。`;
    case 'chapter-missing':
      return `${target} 尚未收录本卷，对照已暂时关闭。`;
    case 'content-missing':
      return `未能读取 ${target} 的本卷正文，对照已暂时关闭。`;
    case 'structure-mismatch':
      return `${target} 本卷的幕次与当前语种不一致，无法逐幕对齐，对照已暂时关闭。`;
    case 'load-error':
      return `读取 ${target} 的对照内容时出错，对照已暂时关闭。`;
    default:
      return '当前内容暂时不支持双语对照。';
  }
}

function ChapterHeader({
  meta,
  doc,
  lang,
  latin,
  compareLang,
}: {
  meta: ChapterMeta;
  doc: ParsedChapter;
  lang: Lang;
  latin: string | null;
  compareLang?: Lang | null;
}) {
  const line = stripInlineMarkup(eraOf(meta)?.line || meta.synopsis || doc.synopsis.join('\n'));
  return (
    <header className="chapter-head">
      <h1 className="chapter-head__title">{meta.title}</h1>
      {latin && <p className="chapter-head__latin" lang="en">{latin}</p>}
      {line && <p className="chapter-head__synopsis">{line}</p>}
      <p className="chapter-head__meta" lang="zh-CN">
        <span>{doc.episodes.length} 幕</span>
        {doc.trailCount > 0 && <span>{doc.trailCount} 条小径</span>}
        <span>{formatCompactNumber(meta.charCount)}字</span>
        <span>约 {readingMinutes(meta.charCount, lang)} 分钟</span>
        {compareLang && <span>{LANGUAGE_INFO[lang].native}对照 {LANGUAGE_INFO[compareLang].native}</span>}
      </p>
    </header>
  );
}

function InlineTrail({
  trail,
  lang,
  highlight,
  keyPrefix = 'inline-trail',
  comparison,
}: {
  trail: TrailDoc;
  lang: Lang;
  highlight?: string;
  keyPrefix?: string;
  comparison?: { lang: Lang; compareLang: Lang; trail?: TrailDoc };
}) {
  return (
    <aside className="inline-trail">
      <div className="inline-trail__head">
        <div>
          <span className="inline-trail__kicker">小径</span>
          <h3>{trail.title}</h3>
          {comparison?.trail && <div lang={comparison.compareLang}>{comparison.trail.title}</div>}
        </div>
      </div>
      {trail.meta.length > 0 && (
        <div className="trail-meta">
          {trail.meta.map((meta, index) => (
            <span className="trail-meta__item" key={`${meta.label}-${index}`}>
              <em>{meta.label}</em>
              <span>{meta.value.replace(/`/g, '')}</span>
            </span>
          ))}
        </div>
      )}
      <div className="inline-trail__body">
        {comparison ? (
          <PairedBlocks a={trail.blocks} b={comparison.trail?.blocks ?? []}
            lang={comparison.lang} compareLang={comparison.compareLang} highlight={highlight} />
        ) : <StoryBlocks blocks={trail.blocks} highlight={highlight} keyPrefix={keyPrefix} lang={lang} />}
      </div>
    </aside>
  );
}

const EpisodeView = memo(function EpisodeView({
  episode,
  index,
  lang,
  showNumbers,
  trailDisplay,
  highlight,
  pageKey,
  paged,
  pending,
  onOpenTrails,
}: {
  episode: EpisodeDoc;
  index: number;
  lang: Lang;
  showNumbers: boolean;
  trailDisplay: ReaderSettings['trails'];
  highlight?: string;
  pageKey?: string;
  paged?: boolean;
  /** Only the heading for now; the text follows once the chapter is on screen. */
  pending?: boolean;
  onOpenTrails: (episodeId: string) => void;
}) {
  return (
    <section
      className={`episode ${paged ? 'episode--page' : ''}`}
      id={pageKey ? undefined : `ep-${episode.id}`}
      data-episode-section={episode.id}
      data-episode-id={episode.id}
    >
      <header className="episode__head">
        {showNumbers && (
          <div className="episode__number" aria-hidden="true">
            {index + 1}
          </div>
        )}
        <div className="episode__heading">
          <h2 className="episode__title">{episode.title}</h2>
        </div>
        {trailDisplay !== 'hidden' && episode.trails.length > 0 && (
          <button
            className="trail-chip"
            onClick={() => onOpenTrails(episode.id)}
            type="button"
            title="打开本幕小径"
          >
            小径 <i>{episode.trails.length}</i>
          </button>
        )}
      </header>
      <div className="episode__body">
        <div className="episode__body-main">
          {pending ? null : episode.blocks.length > 0 ? (
            <GroupedBlocks blocks={episode.blocks} highlight={highlight} keyPrefix={`ep-${episode.id}`} lang={lang} />
          ) : (
            <p className="block block--empty">这一幕没有收录正文。</p>
          )}
        </div>
        {trailDisplay === 'inline' && !pending &&
          episode.trails.map((trail, trailIndex) => (
            <InlineTrail
              key={trail.id}
              trail={trail}
              lang={lang}
              highlight={highlight}
              keyPrefix={`inline-trail-${episode.id}-${trailIndex}`}
            />
          ))}
      </div>
    </section>
  );
});

function PairedBlocks({ a, b, lang, compareLang, highlight, grouped }: {
  a: StoryBlock[];
  b: StoryBlock[];
  lang: Lang;
  compareLang: Lang;
  highlight?: string;
  grouped?: boolean;
}) {
  const aligned = alignBlocks(a, b);
  const pairs = aligned.map(([i, j]) => (
    <div
      className="bilingual-pair"
      data-block={i ?? undefined}
      key={`${i}-${j}`}
    >
      {i !== null && (
        <div lang={lang} data-bilingual-side="primary">
          <StoryBlocks blocks={a} range={[i, i + 1]} highlight={highlight} lang={lang} />
        </div>
      )}
      {j !== null && (i === null || !sharedMarker(a[i], b[j])) && (
        <div lang={compareLang} data-bilingual-side="secondary">
          <StoryBlocks blocks={b} range={[j, j + 1]} lang={compareLang} />
        </div>
      )}
    </div>
  ));
  if (!grouped) return pairs;
  const isRule = (index: number) => {
    const [i, j] = aligned[index];
    return (i === null ? b[j!] : a[i]).type === 'rule';
  };
  // A hidden rule has no height: at the edge of a group the spacing around it would count twice.
  return groupRanges(pairs.length, (index) => !isRule(index - 1) && !isRule(index)).map(([start, end]) => (
    <div className="block-group" key={start}>{pairs.slice(start, end)}</div>
  ));
}

const BilingualEpisodeView = memo(function BilingualEpisodeView({
  primary,
  secondary,
  index,
  showNumbers,
  trailDisplay,
  highlight,
  pageKey,
  paged,
  pending,
  lang,
  compareLang,
}: {
  primary: EpisodeDoc;
  secondary: EpisodeDoc;
  index: number;
  showNumbers: boolean;
  trailDisplay: ReaderSettings['trails'];
  highlight?: string;
  pageKey?: string;
  paged?: boolean;
  pending?: boolean;
  lang: Lang;
  compareLang: Lang;
}) {
  const showTrails = trailDisplay !== 'hidden' && !pending;
  return (
    <section
      className={`episode episode--bilingual ${paged ? 'episode--page' : ''}`}
      id={pageKey ? undefined : `ep-${primary.id}`}
      data-episode-section={primary.id}
      data-episode-id={primary.id}
    >
      <header className="episode__head episode__head--bilingual">
        {showNumbers && (
          <div className="episode__number" aria-hidden="true">
            {index + 1}
          </div>
        )}
        <div className="episode__heading">
          <h2 className="episode__title episode__title--bilingual">
            <span>{primary.title}</span>
            <span className="episode__title-alt" lang={LANGUAGE_INFO[compareLang].htmlLang}>
              {secondary.title}
            </span>
          </h2>
        </div>
      </header>
      <div className="episode__body-main bilingual-pairs">
        {!pending && (
          <PairedBlocks a={primary.blocks} b={secondary.blocks} lang={lang} compareLang={compareLang} highlight={highlight} grouped />
        )}
      </div>
      {showTrails && primary.trails.map((trail) => (
        <InlineTrail key={trail.id} trail={trail} lang={lang} highlight={highlight}
          comparison={{ lang, compareLang, trail: secondary.trails.find((other) => other.id === trail.id) }} />
      ))}
      {showTrails && secondary.trails.filter((other) => !primary.trails.some((trail) => trail.id === other.id))
        .map((trail) => <div lang={compareLang} key={trail.id}><InlineTrail trail={trail} lang={compareLang} /></div>)}
    </section>
  );
});

function BarButton({
  label,
  text,
  icon,
  onClick,
  active = false,
  disabled = false,
  badge,
  desktopOnly = false,
  title,
}: {
  label: string;
  /** Shown instead of an icon. */
  text?: string;
  icon?: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  badge?: number | string;
  desktopOnly?: boolean;
  title?: string;
}) {
  return (
    <button
      className={`reader-bar__btn ${active ? 'is-active' : ''} ${desktopOnly ? 'reader-bar__btn--desktop' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active || undefined}
      type="button"
    >
      {text ?? icon}
      {badge !== undefined && badge !== 0 && <i className="reader-bar__badge">{badge}</i>}
    </button>
  );
}

function ReaderView({ route, pack, meta, prev, next }: ReaderViewProps) {
  const {
    packs,
    prefs,
    settings,
    updateSettings,
    bumpProgress,
    updatePrefs,
    setActiveLang,
  } = useArchive();
  const { notify } = useToast();
  const lang = route.lang;
  const chapterId = route.chapterId;
  const keyString = chapterKey(lang, chapterId);
  const languageInfo = LANGUAGE_INFO[lang];
  const categoryInfo = CATEGORY_INFO[meta.category];
  const era = eraColor(meta);

  const [doc, setDoc] = useState<ParsedChapter | null>(null);
  const [storedMarkdown, setStoredMarkdown] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('type');
  const [tocCollapsed, setTocCollapsed] = useState(() => !loadTocOpen());
  const [tocMobileOpen, setTocMobileOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [restored, setRestored] = useState(false);
  /** Whether every episode has its text, or only those around the opening position. */
  const [complete, setComplete] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [activeEpisodeId, setActiveEpisodeId] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [trailFocusEpisodeId, setTrailFocusEpisodeId] = useState<string | null>(null);
  const [addingBookmark, setAddingBookmark] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [bilingualOpen, setBilingualOpen] = useState(false);
  const [compareDoc, setCompareDoc] = useState<ParsedChapter | null>(null);
  const [compareStatus, setCompareStatus] = useState<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');
  const [compareReason, setCompareReason] = useState<CompareReason>('not-configured');

  const scrollRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLSpanElement>(null);
  const tocPercentRef = useRef<HTMLElement>(null);
  const tocListRef = useRef<HTMLElement>(null);
  const activeBlockElRef = useRef<HTMLElement | null>(null);
  const placeRef = useRef<ReadingPlace>({ row: null, top: 0 });
  const activeEpisodeIdRef = useRef('');
  const activeBlockRef = useRef(0);
  const percentRef = useRef(0);
  const pageIndexRef = useRef(0);
  const prevPageIndexRef = useRef(0);
  const modeRef = useRef<ReaderSettings['readingMode']>(settings.readingMode);
  const settingsRef = useRef(settings);
  const docRef = useRef<ParsedChapter | null>(null);
  const metaRef = useRef(meta);
  const bookmarksRef = useRef(bookmarks);
  const initializedRef = useRef(false);
  const saveEnabledRef = useRef(false);
  const initTargetRef = useRef<InitTarget | null>(null);
  const pendingPageBlockRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);
  const settleTimerRef = useRef<number | null>(null);
  const saveNowRef = useRef<(() => void) | null>(null);
  const schedulePersistRef = useRef<(() => void) | null>(null);
  const autoScrollRef = useRef(false);
  const compareWasActiveRef = useRef(false);

  pageIndexRef.current = pageIndex;
  settingsRef.current = settings;
  docRef.current = doc;
  metaRef.current = meta;
  bookmarksRef.current = bookmarks;
  autoScrollRef.current = autoScroll;

  useRainAudio(settings.rainAudio, settings.rainVolume);

  useEffect(() => {
    ensureReaderFont(settings.cjkFont);
  }, [settings.cjkFont]);

  const themeStyle = useMemo(
    () => ({ ...readerCssVars(settings), '--era': era }) as CSSProperties,
    [era, settings],
  );
  const dataAttrs = useMemo(() => readerDataAttrs(settings), [settings]);

  const isDay = isDayTheme(settings);
  const otherThemeRef = useRef<ThemeId | null>(null);
  const switchShow = () => {
    // Going back returns to the theme left behind, not always to the default.
    const back = otherThemeRef.current;
    otherThemeRef.current = settings.theme;
    const fits = back !== null && isDayTheme({ ...settings, theme: back }) !== isDay;
    updateSettings({ theme: fits ? back : isDay ? 'nightshow' : 'matinee' });
  };

  const openSettings = useCallback((tab: SettingsTab = 'type') => {
    setSettingsTab(tab);
    setPanel('settings');
  }, []);

  const applyCompareLanguage = useCallback(
    (next: Lang) => {
      if (next === lang) return;
      updatePrefs({ compareLang: next, compareEnabled: true });
    },
    [lang, updatePrefs],
  );

  const disableCompare = useCallback(() => {
    updatePrefs({ compareEnabled: false });
  }, [updatePrefs]);

  const changePrimaryLanguage = useCallback(
    (next: Lang) => {
      if (next === lang) return;
      const swappedCompare = prefs.compareLang === next ? lang : prefs.compareLang;
      updatePrefs({ compareLang: swappedCompare });
      setActiveLang(next);
      setBilingualOpen(false);
      navigate(readRoute(next, chapterId));
    },
    [chapterId, lang, prefs.compareLang, setActiveLang, updatePrefs],
  );

  const openChapterJump = useCallback(() => {
    setTocMobileOpen(false);
    setJumpOpen(true);
  }, []);

  /* ------------------------------------------------------------ */
  /* Load chapter, bookmarks, and resolved starting position       */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    let cancelled = false;
    initializedRef.current = false;
    saveEnabledRef.current = false;
    setRestored(false);
    setComplete(false);
    setLoadError(null);
    setDoc(null);
    setStoredMarkdown(null);
    setPanel(null);
    setAutoScroll(false);
    setFocusMode(false);
    setBookmarks([]);
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    (async () => {
      try {
        const [chapter, progress, marks, faces] = await Promise.all([
          getChapter(lang, chapterId),
          getProgress(lang, chapterId),
          getChapterBookmarks(lang, chapterId),
          loadFaces(lang),
        ]);
        if (cancelled) return;
        if (!chapter) {
          setLoadError('本地没有这一卷的正文，可以在“同步”里重新取回这个语种。');
          return;
        }
        const parsed = parseCleanMarkdown(chapter.markdown);
        addFaces(parsed, chapterId, faces);
        if (parsed.episodes.length === 0) {
          setLoadError('这一卷里没有可以阅读的正文。');
          return;
        }
        const routeEpisodeIndex = route.ep
          ? parsed.episodes.findIndex((episode) => episode.id === route.ep)
          : -1;
        let targetIndex = 0;
        let blockIndex: number | null = null;
        let anchorStart = false;

        if (routeEpisodeIndex >= 0) {
          targetIndex = routeEpisodeIndex;
          blockIndex = route.block;
          anchorStart = true;
        } else if (progress) {
          const savedEpisodeIndex = parsed.episodes.findIndex(
            (episode) => episode.id === progress.episodeId,
          );
          targetIndex =
            savedEpisodeIndex >= 0
              ? savedEpisodeIndex
              : clamp(progress.episodeIndex, 0, parsed.episodes.length - 1);
          blockIndex = route.block ?? progress.blockIndex;
          anchorStart =
            progress.percent > 0.01 || targetIndex > 0 || (blockIndex ?? 0) > 0 || route.block !== null;
          if (!anchorStart) blockIndex = null;
        } else if (route.block !== null) {
          blockIndex = route.block;
          anchorStart = true;
        }

        const currentMode = settingsRef.current.readingMode;
        const initialPage = currentMode === 'paged' ? targetIndex : 0;
        const initialEpisode = parsed.episodes[targetIndex];

        initTargetRef.current = { episodeIndex: targetIndex, blockIndex, anchorStart };
        modeRef.current = currentMode;
        prevPageIndexRef.current = initialPage;
        pendingPageBlockRef.current = null;
        activeEpisodeIdRef.current = initialEpisode.id;
        activeBlockRef.current = 0;
        percentRef.current = progress?.percent ?? 0;

        setStoredMarkdown(chapter.markdown);
        setDoc(parsed);
        setBookmarks(marks);
        setFavorite(Boolean(progress?.favorite));
        setActiveEpisodeId(initialEpisode.id);
        setPageIndex(initialPage);
        pageIndexRef.current = initialPage;
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : '读取时出了错。');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // ReaderView is keyed by route.jumpKey, so this effect runs once per opened chapter/jump.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, chapterId]);

  /* ------------------------------------------------------------ */
  /* Bilingual companion text                                      */
  /* ------------------------------------------------------------ */

  const installedCount = LANGS.filter((item) => packs[item]).length;
  const compareLang = prefs.compareLang;
  const compareRequested = prefs.compareEnabled;

  useEffect(() => {
    let cancelled = false;
    setCompareDoc(null);
    if (!compareRequested) {
      setCompareStatus('idle');
      setCompareReason('not-configured');
      return;
    }
    if (installedCount < 2) {
      setCompareStatus('unavailable');
      setCompareReason('need-second-pack');
      return;
    }
    if (!compareLang) {
      setCompareStatus('unavailable');
      setCompareReason('not-configured');
      return;
    }
    if (compareLang === lang) {
      setCompareStatus('unavailable');
      setCompareReason('same-language');
      return;
    }
    if (!packs[compareLang]) {
      setCompareStatus('unavailable');
      setCompareReason('lang-missing');
      return;
    }
    const targetMeta = packs[compareLang]?.chapters.find((chapter) => chapter.id === chapterId);
    if (!targetMeta) {
      setCompareStatus('unavailable');
      setCompareReason('chapter-missing');
      return;
    }
    if (!doc) {
      setCompareStatus('loading');
      return;
    }
    setCompareStatus('loading');
    (async () => {
      try {
        const stored = await getChapter(compareLang, chapterId);
        if (cancelled) return;
        if (!stored) {
          setCompareStatus('unavailable');
          setCompareReason('content-missing');
          return;
        }
        const parsed = parseCleanMarkdown(stored.markdown);
        if (parsed.episodes.length === 0 || episodeOrderKey(parsed) !== episodeOrderKey(doc)) {
          setCompareStatus('unavailable');
          setCompareReason('structure-mismatch');
          return;
        }
        startTransition(() => {
          setCompareDoc(parsed);
          setCompareStatus('ready');
        });
      } catch {
        if (cancelled) return;
        setCompareStatus('unavailable');
        setCompareReason('load-error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chapterId, compareLang, compareRequested, doc, installedCount, lang, packs]);

  const compareActive =
    compareRequested &&
    compareStatus === 'ready' &&
    Boolean(compareDoc) &&
    compareLang !== null &&
    compareLang !== lang;
  const compareUnavailable = compareRequested && compareStatus === 'unavailable';
  const compareNotice = compareUnavailable
    ? compareUnavailableText(compareReason, compareLang)
    : compareRequested && compareStatus === 'loading'
      ? '正在装载对照文本……'
      : null;

  /* ------------------------------------------------------------ */
  /* Progress + scroll tracking                                    */
  /* ------------------------------------------------------------ */

  const sectionsRef = useRef<NodeListOf<HTMLElement> | null>(null);
  const groupsRef = useRef(new WeakMap<HTMLElement, NodeListOf<HTMLElement>>());
  useLayoutEffect(() => {
    sectionsRef.current = scrollRef.current?.querySelectorAll<HTMLElement>('[data-episode-section]') ?? null;
    groupsRef.current = new WeakMap();
  }, [doc, compareDoc, compareActive, complete, settings.readingMode, pageIndex]);

  const processScrollNow = useCallback(() => {
    rafRef.current = 0;
    const container = scrollRef.current;
    const currentDoc = docRef.current;
    if (!container || !currentDoc || !currentDoc.episodes.length) return;
    const currentSettings = settingsRef.current;
    const paged = currentSettings.readingMode === 'paged';
    const episodes = currentDoc.episodes;
    const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
    const scrollFraction = clamp(container.scrollTop / maxScroll, 0, 1);

    const sections = sectionsRef.current;
    if (!sections?.length) return;
    const top = container.getBoundingClientRect().top;
    const episodeIndex = paged ? clamp(pageIndexRef.current, 0, episodes.length - 1)
      : indexAt(sections, top + container.clientHeight * 0.34);
    const sectionEl = sections[paged ? 0 : episodeIndex];
    const episode = episodes[episodeIndex];
    const episodeId = episode?.id ?? episodes[0].id;
    const changedEpisode = activeEpisodeIdRef.current !== episodeId;
    activeEpisodeIdRef.current = episodeId;
    if (changedEpisode && (paged || currentSettings.followToc)) {
      setActiveEpisodeId(episodeId);
    }

    let groups = groupsRef.current.get(sectionEl);
    if (!groups) {
      groups = sectionEl.querySelectorAll<HTMLElement>('.block-group');
      groupsRef.current.set(sectionEl, groups);
    }
    // First the group, then the paragraph: asking for a paragraph away from the screen would lay out its group.
    const line = top + container.clientHeight * 0.4;
    const blocks = groups[indexAt(groups, line)]?.querySelectorAll<HTMLElement>(':scope > [data-block]');
    const blockEl = blocks?.[indexAt(blocks, line)] ?? null;
    activeBlockRef.current = Number(blockEl?.dataset.block ?? 0);
    placeRef.current = { row: blockEl, top: blockEl ? blockEl.getBoundingClientRect().top - top : 0 };

    const percent = paged
      ? clamp((episodeIndex + scrollFraction) / episodes.length, 0, 1)
      : scrollFraction;
    percentRef.current = percent;

    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${percent.toFixed(4)})`;
    }
    if (tocPercentRef.current) {
      const label = `${Math.round(percent * 100)}%`;
      if (tocPercentRef.current.textContent !== label) tocPercentRef.current.textContent = label;
    }

    if (blockEl !== activeBlockElRef.current) {
      activeBlockElRef.current?.classList.remove('is-current');
      activeBlockElRef.current = blockEl;
    }
    blockEl?.classList.toggle('is-current', currentSettings.highlightParagraph);
    schedulePersistRef.current?.();
  }, []);

  const onScroll = useCallback(() => {
    // After a long jump the text on screen only gets its true height with the next frame: look again.
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(processScrollNow, 120);
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(processScrollNow);
  }, [processScrollNow]);

  const saveNow = useCallback(() => {
    if (!saveEnabledRef.current) return;
    const currentDoc = docRef.current;
    if (!currentDoc || currentDoc.episodes.length === 0) return;
    const currentMeta = metaRef.current;
    let episodeIndex = currentDoc.episodes.findIndex(
      (episode) => episode.id === activeEpisodeIdRef.current,
    );
    if (episodeIndex < 0) {
      episodeIndex = settingsRef.current.readingMode === 'paged'
        ? clamp(pageIndexRef.current, 0, currentDoc.episodes.length - 1)
        : 0;
    }
    const episode = currentDoc.episodes[episodeIndex];
    const percent = clamp(percentRef.current, 0, 1);
    const patch: Partial<ProgressRecord> = {
      percent: Number(percent.toFixed(4)),
      episodeId: episode.id,
      episodeIndex,
      blockIndex: activeBlockRef.current,
      chapterTitle: currentMeta.title,
      category: currentMeta.category,
    };
    if (percent >= 0.985) patch.finished = true;
    void patchProgress(lang, chapterId, patch, {
      chapterTitle: currentMeta.title,
      category: currentMeta.category,
    })
      .then((record) => bumpProgress(record))
      .catch(() => undefined);
  }, [lang, chapterId, bumpProgress]);
  saveNowRef.current = saveNow;

  const schedulePersist = useCallback(() => {
    if (!saveEnabledRef.current) return;
    if (saveTimerRef.current !== null) return;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      saveNowRef.current?.();
    }, 2000);
  }, []);
  schedulePersistRef.current = schedulePersist;

  const goToEpisode = useCallback(
    (episodeId: string, blockIndex: number | null = null) => {
      const currentDoc = docRef.current;
      if (!currentDoc) return;
      const index = currentDoc.episodes.findIndex((episode) => episode.id === episodeId);
      if (index < 0) return;
      const currentSettings = settingsRef.current;
      setTocMobileOpen(false);

      if (currentSettings.readingMode === 'paged') {
        if (pageIndexRef.current === index) {
          const container = scrollRef.current;
          if (container) {
            container.scrollTop = 0;
            if (blockIndex !== null) {
              const section = container.querySelector<HTMLElement>('[data-episode-section]');
              scrollToBlockInSection(section, blockIndex);
            }
          }
          activeEpisodeIdRef.current = episodeId;
          setActiveEpisodeId(episodeId);
          processScrollNow();
        } else {
          prevPageIndexRef.current = pageIndexRef.current;
          pendingPageBlockRef.current = blockIndex;
          pageIndexRef.current = index;
          activeEpisodeIdRef.current = episodeId;
          percentRef.current = index / currentDoc.episodes.length;
          setActiveEpisodeId(episodeId);
          setPageIndex(index);
          setAutoScroll(false);
        }
        return;
      }

      // A jump may land on an episode whose text is still to come.
      flushSync(() => setComplete(true));
      activeEpisodeIdRef.current = episodeId;
      if (currentSettings.followToc) setActiveEpisodeId(episodeId);
      activeBlockRef.current = blockIndex ?? 0;
      const container = scrollRef.current;
      const section = container?.querySelector<HTMLElement>(
        `[data-episode-section="${escapeSelector(episodeId)}"]`,
      );
      if (!container || !section) return;
      section.scrollIntoView({ block: 'start', inline: 'nearest' });
      scrollToBlockInSection(section, blockIndex);
      window.requestAnimationFrame(() => processScrollNow());
    },
    [processScrollNow],
  );

  const goToPage = useCallback(
    (index: number) => {
      const currentDoc = docRef.current;
      if (!currentDoc) return;
      const target = clamp(index, 0, currentDoc.episodes.length - 1);
      const episode = currentDoc.episodes[target];
      if (target === pageIndexRef.current) return;
      prevPageIndexRef.current = pageIndexRef.current;
      pendingPageBlockRef.current = null;
      pageIndexRef.current = target;
      activeEpisodeIdRef.current = episode.id;
      percentRef.current = target / currentDoc.episodes.length;
      setActiveEpisodeId(episode.id);
      setPageIndex(target);
      setTocMobileOpen(false);
      setAutoScroll(false);
    },
    [goToEpisode],
  );

  /* ------------------------------------------------------------ */
  /* Heights of the text away from the screen                      */
  /* ------------------------------------------------------------ */

  // Colours and page effects do not move the text, so a day/night switch need not measure it again.
  const sizeKey = useMemo(() => {
    const { theme, customPaper, customInk, customAccent, brightness, contrast, paperTexture, grain, vignette,
      rainLines, rainLineIntensity, rainAudio, rainVolume, autoScrollSpeed, speakerColor, ...sizes } = settings;
    return JSON.stringify(sizes);
  }, [settings]);
  useReadingSizes(
    scrollRef,
    doc && storedMarkdown
      ? (episodeId) => {
          const index = doc.episodes.findIndex((episode) => episode.id === episodeId);
          if (index < 0) return null;
          const other = compareActive ? compareDoc?.episodes[index] : undefined;
          const shown = other ? [doc.episodes[index], other] : [doc.episodes[index]];
          const trails = other ? settings.trails !== 'hidden' : settings.trails === 'inline';
          return {
            rows: shown.map((episode) => episode.blocks),
            extra: trails ? shown.flatMap((episode) => episode.trails.map((trail) => trail.blocks)) : [],
          };
        }
      : null,
    () => activeEpisodeIdRef.current,
    placeRef,
    [doc, storedMarkdown, compareActive, compareDoc, sizeKey, pageIndex],
  );

  // Text further down asks for its characters only when it is laid out; fetch them now instead.
  useEffect(() => {
    if (storedMarkdown && complete) loadGlyphs(settingsRef.current, storedMarkdown);
  }, [complete, settings.cjkFont, settings.fontWeight, settings.latinFont, storedMarkdown]);

  /* ------------------------------------------------------------ */
  /* Initial restore (runs before paint)                           */
  /* ------------------------------------------------------------ */

  useLayoutEffect(() => {
    if (!doc || !storedMarkdown || initializedRef.current) return;
    const container = scrollRef.current;
    if (!container) return;
    const target = initTargetRef.current ?? { episodeIndex: 0, blockIndex: null, anchorStart: false };
    const paged = settingsRef.current.readingMode === 'paged';
    const episode = doc.episodes[clamp(target.episodeIndex, 0, doc.episodes.length - 1)];

    if (paged) {
      container.scrollTop = 0;
      if (target.blockIndex !== null) {
        const section = container.querySelector<HTMLElement>(
          `[data-episode-section="${escapeSelector(episode.id)}"]`,
        );
        scrollToBlockInSection(section, target.blockIndex);
      }
    } else if (target.anchorStart) {
      const section = container.querySelector<HTMLElement>(
        `[data-episode-section="${escapeSelector(episode.id)}"]`,
      );
      if (section) {
        section.scrollIntoView({ block: 'start', inline: 'nearest' });
        scrollToBlockInSection(section, target.blockIndex);
      } else {
        container.scrollTop = 0;
      }
    } else {
      container.scrollTop = 0;
    }

    prevPageIndexRef.current = paged ? clamp(target.episodeIndex, 0, doc.episodes.length - 1) : 0;
    modeRef.current = settingsRef.current.readingMode;
    initializedRef.current = true;
    saveEnabledRef.current = true;
    setRestored(true);
    processScrollNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, storedMarkdown, processScrollNow]);

  // The rest of the text follows in the background, without holding up the first page.
  useEffect(() => {
    if (restored) startTransition(() => setComplete(true));
  }, [restored]);
  useLayoutEffect(() => {
    if (complete) processScrollNow();
  }, [complete, processScrollNow]);

  // When comparison finishes loading (or is toggled) the page grows taller.
  // Re-anchor to the episode/block the reader was already looking at.
  useLayoutEffect(() => {
    if (!initializedRef.current) return;
    const previous = compareWasActiveRef.current;
    compareWasActiveRef.current = compareActive;
    if (previous === compareActive) return;
    const container = scrollRef.current;
    if (!container) return;
    const episodeId = activeEpisodeIdRef.current;
    if (!episodeId) return;
    const firstEpisodeId = docRef.current?.episodes[0]?.id;
    // Starting at the top of the chapter should not skip past its header when
    // the companion text finishes loading.
    if (episodeId === firstEpisodeId && activeBlockRef.current === 0) {
      window.requestAnimationFrame(() => processScrollNow());
      return;
    }
    const section = container.querySelector<HTMLElement>(
      `[data-episode-section="${escapeSelector(episodeId)}"]`,
    );
    if (!section) return;
    section.scrollIntoView({ block: 'start', inline: 'nearest' });
    if (activeBlockRef.current > 0) {
      scrollToBlockInSection(section, activeBlockRef.current);
    }
    window.requestAnimationFrame(() => processScrollNow());
  }, [compareActive, processScrollNow]);

  /* ------------------------------------------------------------ */
  /* Reading-mode switching                                        */
  /* ------------------------------------------------------------ */

  useLayoutEffect(() => {
    if (!doc || !storedMarkdown || !initializedRef.current) return;
    if (modeRef.current === settings.readingMode) return;
    modeRef.current = settings.readingMode;
    const container = scrollRef.current;
    if (!container) return;

    if (settings.readingMode === 'paged') {
      setAutoScroll(false);
      const index = Math.max(
        0,
        doc.episodes.findIndex((episode) => episode.id === activeEpisodeIdRef.current),
      );
      const episode = doc.episodes[index];
      if (pageIndexRef.current !== index) {
        prevPageIndexRef.current = pageIndexRef.current;
        pageIndexRef.current = index;
        percentRef.current = index / doc.episodes.length;
        activeEpisodeIdRef.current = episode.id;
        setActiveEpisodeId(episode.id);
        setPageIndex(index);
      } else {
        container.scrollTop = 0;
        activeEpisodeIdRef.current = episode.id;
        setActiveEpisodeId(episode.id);
        percentRef.current = index / doc.episodes.length;
        processScrollNow();
        schedulePersist();
      }
    } else {
      const index = clamp(pageIndexRef.current, 0, doc.episodes.length - 1);
      const episode = doc.episodes[index];
      activeEpisodeIdRef.current = episode.id;
      if (settingsRef.current.followToc) setActiveEpisodeId(episode.id);
      const section = container.querySelector<HTMLElement>(
        `[data-episode-section="${escapeSelector(episode.id)}"]`,
      );
      if (section) section.scrollIntoView({ block: 'start', inline: 'nearest' });
      else container.scrollTop = 0;
      processScrollNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.readingMode, doc, storedMarkdown]);

  /* ------------------------------------------------------------ */
  /* Page changes in paged mode                                    */
  /* ------------------------------------------------------------ */

  useLayoutEffect(() => {
    if (!doc || !storedMarkdown || !initializedRef.current) return;
    if (settings.readingMode !== 'paged') return;
    if (prevPageIndexRef.current === pageIndex) return;
    prevPageIndexRef.current = pageIndex;
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTop = 0;
    const pendingBlock = pendingPageBlockRef.current;
    pendingPageBlockRef.current = null;
    if (pendingBlock !== null) {
      const section = container.querySelector<HTMLElement>('[data-episode-section]');
      scrollToBlockInSection(section, pendingBlock);
    }
    processScrollNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIndex, settings.readingMode, doc, storedMarkdown]);

  /* ------------------------------------------------------------ */
  /* Scroll cleanup + unmount flush                                */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      if (saveEnabledRef.current) saveNowRef.current?.();
    };
  }, []);

  /* ------------------------------------------------------------ */
  /* Auto scroll                                                   */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    if (!autoScroll || settings.readingMode !== 'scroll') return;
    let raf = 0;
    let last = performance.now();
    let place = scrollRef.current?.scrollTop ?? 0;
    const step = (now: number) => {
      const container = scrollRef.current;
      if (!container) return;
      const delta = Math.min(64, now - last) / 1000;
      last = now;
      // The page only stands on whole pixels, so the exact place is kept here: at a slow speed a frame
      // moves less than one. After a move by hand it goes on from there.
      if (Math.abs(container.scrollTop - place) > 1) place = container.scrollTop;
      place += delta * settings.autoScrollSpeed * 13;
      container.scrollTop = place;
      if (container.scrollTop + container.clientHeight >= container.scrollHeight - 2) {
        setAutoScroll(false);
        return;
      }
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [autoScroll, settings.autoScrollSpeed, settings.readingMode]);

  /* ------------------------------------------------------------ */
  /* Paragraph reveal                                              */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    if (!settings.paragraphReveal) return;
    const blocks = container.querySelectorAll<HTMLElement>('.reading-canvas .block:not(.is-revealed)');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        }
      },
      { root: container, rootMargin: '0px 0px -6% 0px', threshold: 0.04 },
    );
    blocks.forEach((block) => observer.observe(block));
    return () => observer.disconnect();
  }, [
    settings.paragraphReveal,
    compareActive,
    compareDoc,
    complete,
    doc,
    pageIndex,
    settings.readingMode,
    settings.showChapterHeader,
    settings.trails,
    storedMarkdown,
  ]);

  /* ------------------------------------------------------------ */
  /* Settings that alter DOM focus highlight                       */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    if (!initializedRef.current) return;
    if (!settings.highlightParagraph) {
      scrollRef.current
        ?.querySelectorAll<HTMLElement>('.is-current')
        .forEach((element) => element.classList.remove('is-current'));
    }
    window.requestAnimationFrame(processScrollNow);
  }, [settings.highlightParagraph, processScrollNow]);

  useEffect(() => {
    if (settings.followToc && activeEpisodeIdRef.current) {
      setActiveEpisodeId(activeEpisodeIdRef.current);
    }
    window.requestAnimationFrame(processScrollNow);
  }, [settings.followToc, processScrollNow]);

  useEffect(() => {
    if (!settings.followToc) return;
    const list = tocListRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>('.toc-item.is-active');
    if (!active) return;
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < list.scrollTop + 8) {
      list.scrollTo({ top: Math.max(0, top - 14), behavior: 'smooth' });
    } else if (bottom > list.scrollTop + list.clientHeight - 8) {
      list.scrollTo({ top: bottom - list.clientHeight + 14, behavior: 'smooth' });
    }
  }, [activeEpisodeId, settings.followToc]);

  /* ------------------------------------------------------------ */
  /* Fullscreen                                                    */
  /* ------------------------------------------------------------ */

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify('当前环境不允许进入全屏', 'info');
    }
  }, [notify]);

  /* ------------------------------------------------------------ */
  /* Bookmarks                                                     */
  /* ------------------------------------------------------------ */

  const addCurrentBookmark = useCallback(async () => {
    const currentDoc = docRef.current;
    if (!currentDoc) return;
    setAddingBookmark(true);
    try {
      let index = currentDoc.episodes.findIndex(
        (episode) => episode.id === activeEpisodeIdRef.current,
      );
      if (index < 0) {
        index = settingsRef.current.readingMode === 'paged'
          ? clamp(pageIndexRef.current, 0, currentDoc.episodes.length - 1)
          : 0;
      }
      const episode = currentDoc.episodes[index];
      const blockIndex = episode.blocks.length > 0 ? clamp(activeBlockRef.current, 0, episode.blocks.length - 1) : null;
      const duplicate = bookmarksRef.current.some(
        (bookmark) => bookmark.episodeId === episode.id && bookmark.blockIndex === blockIndex,
      );
      if (duplicate) {
        notify('这一句已经有书签了', 'info');
        return;
      }
      const block = blockIndex !== null ? episode.blocks[blockIndex] : null;
      const excerpt = block ? blockExcerpt(block) : episode.title;
      const record = await addBookmark({
        chapterKey: keyString,
        lang,
        chapterId,
        chapterTitle: meta.title,
        category: meta.category,
        episodeId: episode.id,
        episodeIndex: index,
        episodeTitle: episode.title,
        blockIndex,
        excerpt: shorten(excerpt || episode.title, 150),
      });
      setBookmarks((current) => [record, ...current]);
      notify(`已添加书签：${episode.title}`, 'success');
    } catch {
      notify('没有存下书签，请再试一次', 'error');
    } finally {
      setAddingBookmark(false);
    }
  }, [chapterId, keyString, lang, meta.category, meta.title, notify]);

  const handleDeleteBookmark = useCallback(
    async (bookmark: BookmarkRecord) => {
      try {
        await deleteBookmark(bookmark.id);
        setBookmarks((current) => current.filter((item) => item.id !== bookmark.id));
        notify('已删除书签', 'info');
      } catch {
        notify('没有删掉书签，请再试一次', 'error');
      }
    },
    [notify],
  );

  const handleJumpBookmark = useCallback(
    (bookmark: BookmarkRecord) => {
      setPanel(null);
      goToEpisode(bookmark.episodeId, bookmark.blockIndex);
    },
    [goToEpisode],
  );

  /* ------------------------------------------------------------ */
  /* Trails, favorites, export, TOC, keyboard                      */
  /* ------------------------------------------------------------ */

  const openTrails = useCallback(
    (focusEpisodeId?: string) => {
      const currentDoc = docRef.current;
      if (!currentDoc) return;
      const withTrails = currentDoc.episodes.filter((episode) => episode.trails.length > 0);
      if (withTrails.length === 0) {
        notify('这一卷没有小径', 'info');
        return;
      }
      const requested = focusEpisodeId ?? activeEpisodeIdRef.current;
      const target =
        withTrails.find((episode) => episode.id === requested)?.id ?? withTrails[0].id;
      setTrailFocusEpisodeId(target);
      setPanel('trails');
    },
    [notify],
  );

  const handleToggleFavorite = useCallback(async () => {
    try {
      const record = await toggleFavorite(lang, chapterId, {
        title: meta.title,
        category: meta.category,
      });
      setFavorite(record.favorite);
      bumpProgress(record);
      notify(record.favorite ? '已收藏' : '已取消收藏', 'success');
    } catch {
      notify('无法写入收藏', 'error');
    }
  }, [bumpProgress, chapterId, lang, meta.category, meta.title, notify]);

  const exportMarkdown = useCallback(() => {
    if (!storedMarkdown) return;
    const blob = new Blob([storedMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${meta.id}-${sanitizeFileName(meta.title)}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('已导出这一卷的 Markdown', 'success');
  }, [meta.id, meta.title, notify, storedMarkdown]);

  const toggleToc = useCallback(() => {
    if (window.matchMedia('(max-width: 1000px)').matches) {
      setTocMobileOpen((value) => !value);
    } else {
      setTocCollapsed((value) => {
        saveTocOpen(value);
        return !value;
      });
    }
  }, []);

  const adjustFontSize = useCallback(
    (delta: number) => {
      const next = clamp(settingsRef.current.fontSize + delta, ...SETTING_LIMITS.fontSize);
      updateSettings({ fontSize: next });
    },
    [updateSettings],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Modal dialogs own their keyboard handling (Escape included).
      if (jumpOpen || bilingualOpen) return;
      const target = event.target as HTMLElement | null;
      if (event.key === 'Escape') {
        if (panel) {
          event.preventDefault();
          setPanel(null);
        } else if (tocMobileOpen) {
          event.preventDefault();
          setTocMobileOpen(false);
        } else if (focusMode) {
          event.preventDefault();
          setFocusMode(false);
        }
        return;
      }
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (panel) return;

      const key = event.key.toLowerCase();
      if (key === 'j') {
        event.preventDefault();
        if (settingsRef.current.readingMode === 'paged') goToPage(pageIndexRef.current + 1);
        else if (docRef.current) {
          const currentDoc = docRef.current;
          const currentIndex = Math.max(
            0,
            currentDoc.episodes.findIndex((episode) => episode.id === activeEpisodeIdRef.current),
          );
          const nextEpisode = currentDoc.episodes[currentIndex + 1];
          if (nextEpisode) goToEpisode(nextEpisode.id);
        }
      } else if (key === 'k') {
        event.preventDefault();
        if (settingsRef.current.readingMode === 'paged') goToPage(pageIndexRef.current - 1);
        else if (docRef.current) {
          const currentDoc = docRef.current;
          const currentIndex = Math.max(
            0,
            currentDoc.episodes.findIndex((episode) => episode.id === activeEpisodeIdRef.current),
          );
          const previousEpisode = currentDoc.episodes[currentIndex - 1];
          if (previousEpisode) goToEpisode(previousEpisode.id);
        }
      } else if (event.key === 'ArrowRight' && settingsRef.current.readingMode === 'paged') {
        event.preventDefault();
        goToPage(pageIndexRef.current + 1);
      } else if (event.key === 'ArrowLeft' && settingsRef.current.readingMode === 'paged') {
        event.preventDefault();
        goToPage(pageIndexRef.current - 1);
      } else if (key === 'b') {
        event.preventDefault();
        void addCurrentBookmark();
      } else if (key === 't') {
        event.preventDefault();
        toggleToc();
      } else if (key === 's') {
        event.preventDefault();
        openSettings('type');
      } else if (key === 'f') {
        event.preventDefault();
        setFocusMode((value) => !value);
      } else if (event.key === '[') {
        event.preventDefault();
        adjustFontSize(-1);
      } else if (event.key === ']') {
        event.preventDefault();
        adjustFontSize(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addCurrentBookmark,
    adjustFontSize,
    focusMode,
    goToEpisode,
    goToPage,
    bilingualOpen,
    jumpOpen,
    openSettings,
    panel,
    tocMobileOpen,
    toggleToc,
  ]);

  /* ------------------------------------------------------------ */
  /* Render                                                        */
  /* ------------------------------------------------------------ */

  if (loadError) {
    return <ReaderNotice title="这一卷打不开。">{loadError}</ReaderNotice>;
  }
  if (!doc || !storedMarkdown) {
    return <ReaderLoading onBack={() => navigate('#/')} />;
  }

  const episodes = doc.episodes;
  const pageTotal = episodes.length;
  const currentPage = clamp(pageIndex, 0, pageTotal - 1);
  const paged = settings.readingMode === 'paged';
  const visibleEpisodes = paged ? [episodes[currentPage]] : episodes;
  const highlight = route.q ?? undefined;
  const latin = latinTitle(meta, packs.en);
  const activeIndex = episodes.findIndex((episode) => episode.id === activeEpisodeId);
  // Without "follow" the active episode only moves when it is picked by hand.
  const position = paged || settings.followToc
    ? `第 ${Math.max(0, activeIndex) + 1} 幕，共 ${pageTotal} 幕`
    : `共 ${pageTotal} 幕`;
  const openVolume = (target: string) => storm(() => navigate(readRoute(lang, target)), 640);

  return (
    <div
      className={`reader reader-surface ${focusMode ? 'is-focus' : ''} ${tocCollapsed ? 'is-toc-collapsed' : ''} ${tocMobileOpen ? 'is-toc-mobile-open' : ''} ${compareActive ? 'is-bilingual' : ''}`}
      style={themeStyle}
      {...dataAttrs}
      data-lang={lang}
      data-bilingual={compareActive ? 'on' : 'off'}
      data-spine={settings.spineShadow ? 'on' : 'off'}
      data-reveal={settings.paragraphReveal ? 'on' : 'off'}
      data-page-turn={settings.pageTurnAnimation ? 'on' : 'off'}
      onMouseDown={tapWithoutFocus}
    >
      <header className="reader-bar">
        <button
          className="reader-bar__back"
          onClick={() => navigate('#/')}
          title="返回档案室"
          type="button"
        >
          <svg width="15" height="16" viewBox="0 0 15 16" aria-hidden="true">
            <path d="M14 1.5v13L1.5 8z" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span className="reader-bar__title">{meta.title}</span>
        </button>
        <span className="reader-bar__position">{position}</span>
        <div className="reader-bar__actions">
          <BarButton
            label={tocCollapsed ? '展开目录' : '收起目录'}
            text="目录"
            title="目录（T）"
            onClick={toggleToc}
            active={!tocCollapsed && window.matchMedia('(min-width: 1001px)').matches}
          />
          <BarButton
            label="本章小径"
            text="小径"
            onClick={() => openTrails()}
            active={panel === 'trails'}
            disabled={doc.trailCount === 0}
            badge={doc.trailCount}
          />
          <BarButton
            label="本章书签"
            text="书签"
            onClick={() => setPanel('bookmarks')}
            active={panel === 'bookmarks'}
            badge={bookmarks.length}
          />
          <BarButton
            label="双语对照"
            text="双语"
            onClick={() => setBilingualOpen(true)}
            active={compareActive}
            disabled={installedCount < 2}
            title={
              installedCount < 2
                ? '安装第二个语种后可以对照阅读'
                : compareActive
                  ? '正在对照阅读，点一下更换语言'
                  : compareUnavailable
                    ? '对照暂时停用，点一下看原因'
                    : '双语对照'
            }
          />
          <BarButton
            label={isDay ? '切换到夜场' : '切换到日场'}
            text={isDay ? '夜场' : '日场'}
            onClick={switchShow}
          />
          <BarButton
            label={autoScroll ? '暂停自动滚动' : '开始自动滚动'}
            icon={autoScroll ? <IconPause size={18} /> : <IconPlay size={18} />}
            onClick={() => setAutoScroll((value) => !value)}
            active={autoScroll}
            disabled={paged}
            desktopOnly
          />
          <BarButton
            label={favorite ? '取消收藏' : '收藏这一卷'}
            icon={favorite ? <IconStarFilled size={18} /> : <IconStar size={18} />}
            onClick={() => void handleToggleFavorite()}
            active={favorite}
          />
          <BarButton
            label="全屏"
            icon={<IconFullscreen size={18} />}
            onClick={() => void toggleFullscreen()}
            active={isFullscreen}
            desktopOnly
          />
          <BarButton
            label={focusMode ? '退出专注模式' : '专注模式'}
            icon={<IconFocus size={18} />}
            title="专注模式（F）"
            onClick={() => setFocusMode((value) => !value)}
            active={focusMode}
            desktopOnly
          />
          <button
            className="reader-bar__btn reader-bar__settings"
            onClick={() => openSettings('type')}
            title="阅读设置（S）"
            aria-label="阅读设置"
            type="button"
          >
            设置
          </button>
        </div>
      </header>

      <div className="reader-body">
        {tocMobileOpen && (
          <div className="reader-toc-backdrop" onClick={() => setTocMobileOpen(false)} />
        )}
        <aside className="reader-toc" aria-label="本章目录">
          <div className="reader-toc__head">
            <h2 className="reader-toc__title">目录</h2>
            <button
              className="reader-toc__close"
              onClick={() => setTocMobileOpen(false)}
              aria-label="关闭目录"
              type="button"
            >
              <IconClose size={18} />
            </button>
          </div>
          <p className="reader-toc__under">
            {categoryInfo.label}，{languageInfo.native}
            {compareActive && compareLang ? `对照 ${LANGUAGE_INFO[compareLang].native}` : ''}，读到{' '}
            <strong ref={tocPercentRef}>0%</strong>
          </p>
          <button className="reader-toc__jump" onClick={openChapterJump} type="button">
            换一卷
            <IconArrowRight size={16} />
          </button>
          <nav className="reader-toc__list" ref={tocListRef} aria-label="章节目录">
            {episodes.map((episode, index) => (
              <button
                key={episode.id}
                className={`toc-item ${activeEpisodeId === episode.id ? 'is-active' : ''}`}
                onClick={() => goToEpisode(episode.id)}
                aria-current={activeEpisodeId === episode.id ? 'true' : undefined}
                type="button"
              >
                <span className="toc-item__num">{index + 1}</span>
                <span className="toc-item__body">
                  <span className="toc-item__title">{episode.title}</span>
                  {episode.trails.length > 0 && (
                    <span className="toc-item__trail">{episode.trails.length} 条小径</span>
                  )}
                </span>
              </button>
            ))}
          </nav>
        </aside>

        <main className="reader-stage">
          <div
            className="reader-scroll"
            ref={scrollRef}
            onScroll={onScroll}
            onWheel={() => {
              if (autoScrollRef.current) setAutoScroll(false);
            }}
            onTouchStart={() => {
              if (autoScrollRef.current) setAutoScroll(false);
            }}
          >
            <div className="reader-paper">
              <article className={`reading-canvas ${restored ? 'is-ready' : ''}`} lang={languageInfo.htmlLang}>
                {compareUnavailable && (
                  <div className="bilingual-notice" role="status">
                    <div className="bilingual-notice__text">
                      <strong>双语对照暂时停用</strong>
                      <p>{compareNotice}</p>
                    </div>
                    <button className="text-btn" onClick={() => setBilingualOpen(true)} type="button">
                      更换对照语言
                    </button>
                  </div>
                )}
                {settings.showChapterHeader && (!paged || currentPage === 0) && (
                  <ChapterHeader
                    meta={meta}
                    doc={doc}
                    lang={lang}
                    latin={latin}
                    compareLang={compareActive ? compareLang : null}
                  />
                )}
                {visibleEpisodes.map((episode, position) => {
                  const index = paged ? currentPage : position;
                  const pending = !paged && !complete && Math.abs(index - (initTargetRef.current?.episodeIndex ?? 0)) > 1;
                  const secondaryEpisode =
                    compareActive && compareDoc && compareLang
                      ? compareDoc.episodes[index] ?? null
                      : null;
                  if (secondaryEpisode && compareLang) {
                    return (
                      <BilingualEpisodeView
                        key={paged ? `${episode.id}-${currentPage}` : episode.id}
                        primary={episode}
                        secondary={secondaryEpisode}
                        index={index}
                        showNumbers={settings.showEpisodeNumbers}
                        trailDisplay={settings.trails}
                        highlight={highlight}
                        pageKey={paged ? `${currentPage}` : undefined}
                        paged={paged}
                        pending={pending}
                        lang={lang}
                        compareLang={compareLang}
                      />
                    );
                  }
                  return (
                    <EpisodeView
                      key={paged ? `${episode.id}-${currentPage}` : episode.id}
                      episode={episode}
                      index={index}
                      lang={lang}
                      showNumbers={settings.showEpisodeNumbers}
                      trailDisplay={settings.trails}
                      highlight={highlight}
                      pageKey={paged ? `${currentPage}` : undefined}
                      paged={paged}
                      pending={pending}
                      onOpenTrails={openTrails}
                    />
                  );
                })}

                {paged && (
                  <nav className="page-nav" aria-label="分幕翻页" lang="zh-CN">
                    {currentPage > 0 && (
                      <button className="page-nav__btn" onClick={() => goToPage(currentPage - 1)} type="button">
                        <small>上一幕</small>
                        {episodes[currentPage - 1].title}
                      </button>
                    )}
                    {currentPage < pageTotal - 1 && (
                      <button
                        className="page-nav__btn page-nav__btn--next"
                        onClick={() => goToPage(currentPage + 1)}
                        type="button"
                      >
                        <small>下一幕</small>
                        {episodes[currentPage + 1].title}
                      </button>
                    )}
                  </nav>
                )}

                {(!paged || currentPage === pageTotal - 1) && (
                  <footer className="chapter-end" lang="zh-CN">
                    <h2>谢幕。</h2>
                    {next && (
                      <Ticket
                        label={<>下一卷：{next.title}</>}
                        stub={eraOf(next)?.year ?? `${next.declaredEpisodes} 幕`}
                        onClick={() => openVolume(next.id)}
                      />
                    )}
                    <div className="chapter-end__links">
                      {prev && (
                        <button className="plain-btn" onClick={() => openVolume(prev.id)} type="button">
                          上一卷：{prev.title}
                        </button>
                      )}
                      <button className="plain-btn" onClick={() => navigate('#/')} type="button">回档案室</button>
                      <button className="plain-btn" onClick={exportMarkdown} type="button">导出这一卷 .md</button>
                    </div>
                    <p className="chapter-end__source">
                      整理自 {pack.source.owner}/{pack.source.repo}，
                      {pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地源文件' : `提交 ${formatShortSha(pack.commit.sha)}`}，
                      {formatDate(pack.commit.date, true)}。
                    </p>
                  </footer>
                )}
              </article>
            </div>
          </div>

          {settings.rainLines && <div className="reader-fx reader-fx--rain" aria-hidden="true" />}
          {settings.vignette > 0 && <div className="reader-fx reader-fx--vignette" aria-hidden="true" />}
          <div className="reader-progress-line" aria-hidden="true">
            <span ref={progressFillRef} />
          </div>

          {autoScroll && !paged && (
            <div className="auto-pill" role="status">
              自动滚动，速度 {settings.autoScrollSpeed}
              <button onClick={() => setAutoScroll(false)} type="button" aria-label="暂停自动滚动">
                <IconPause size={13} />
              </button>
            </div>
          )}

          {focusMode && (
            <div className="focus-tools">
              <button
                className="focus-tools__btn"
                onClick={() => openSettings('type')}
                title="阅读设置 (S)"
                type="button"
              >
                <IconSliders size={18} />
              </button>
              <button
                className="focus-tools__btn focus-tools__btn--text"
                onClick={() => setFocusMode(false)}
                title="退出专注模式 (Esc)"
                type="button"
              >
                <IconFocus size={18} />
                退出专注
              </button>
            </div>
          )}
        </main>
      </div>

      {panel === 'settings' && (
        <ReaderSettingsDrawer onClose={() => setPanel(null)} initialTab={settingsTab} />
      )}
      {panel === 'bookmarks' && (
        <BookmarksDrawer
          bookmarks={bookmarks}
          chapterTitle={meta.title}
          chapterSubtitle={`${categoryInfo.label}，共 ${pageTotal} 幕`}
          onClose={() => setPanel(null)}
          onAdd={() => void addCurrentBookmark()}
          onJump={handleJumpBookmark}
          onDelete={(bookmark) => void handleDeleteBookmark(bookmark)}
          adding={addingBookmark}
        />
      )}
      {panel === 'trails' && (
        <TrailsDrawer
          doc={doc}
          lang={lang}
          languageLabel={languageInfo.label}
          focusEpisodeId={trailFocusEpisodeId}
          settings={settings}
          highlight={highlight}
          onClose={() => setPanel(null)}
          onJumpEpisode={(episodeId) => {
            setPanel(null);
            goToEpisode(episodeId);
          }}
        />
      )}

      {jumpOpen && (
        <ChapterJumpDialog
          pack={pack}
          lang={lang}
          currentChapterId={chapterId}
          onClose={() => setJumpOpen(false)}
          onJump={(targetId) => {
            setJumpOpen(false);
            if (targetId !== chapterId) navigate(readRoute(lang, targetId));
          }}
        />
      )}

      {bilingualOpen && (
        <BilingualDialog
          packs={packs}
          lang={lang}
          chapterId={chapterId}
          compareLang={compareLang}
          compareEnabled={compareRequested}
          compareActive={compareActive}
          compareMessage={compareNotice}
          onApply={applyCompareLanguage}
          onDisable={disableCompare}
          onChangePrimary={changePrimaryLanguage}
          onClose={() => setBilingualOpen(false)}
        />
      )}

      <style>{settings.customCss}</style>
    </div>
  );
}
