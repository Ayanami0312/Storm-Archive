import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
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
import { ensureReaderFont } from '../core/fontLoader';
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
import {
  readerCssVars,
  readerDataAttrs,
  type ReaderSettings,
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
import { DecoDivider } from './Artifacts';
import { BilingualDialog } from './BilingualDialog';
import { ChapterJumpDialog } from './ChapterJumpDialog';
import { Emblem } from './Emblem';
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
import { StoryBlocks } from './StoryBlocks';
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

function ReaderMissing({ route }: { route: ReadRoute }) {
  return (
    <div className="reader-missing">
      <div className="reader-missing__card">
        <Emblem size={64} />
        <span className="reader-missing__kicker">FILE NOT FOUND</span>
        <h1>这卷档案不在本地书架上</h1>
        <p>
          找不到 <code>{route.lang}/{route.chapterId}</code>。它可能尚未拉取，或已被上游移除。
          回到档案室重新选择，或者在同步面板里获取这份语言包。
        </p>
        <button className="btn btn--primary" onClick={() => navigate('#/')} type="button">
          <IconArrowLeft size={16} /> 返回档案室
        </button>
      </div>
    </div>
  );
}

function ReaderLoading({ onBack }: { onBack: () => void }) {
  return (
    <div className="reader-loading">
      <button className="reader-loading__back" onClick={onBack} type="button">
        <IconArrowLeft size={20} /> 返回档案室
      </button>
      <div className="reader-loading__inner">
        <Emblem size={56} />
        <span>UNFOLDING FILE</span>
        <h2>正在展开卷宗</h2>
        <div className="reader-loading__lines" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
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
  const blocks = Array.from(section.querySelectorAll<HTMLElement>('.episode__body-main > [data-block]'));
  const target =
    blocks.find((block) => Number(block.dataset.block) === blockIndex) ?? blocks[blockIndex] ?? null;
  if (!target) return;
  target.scrollIntoView({ block: 'center', inline: 'nearest' });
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
      return '还需要至少安装第二个语言包。请前往「同步」拉取或载入另一个语种。';
    case 'not-configured':
      return '尚未选择对照语言，请打开双语对照窗口选择。';
    case 'same-language':
      return '主语言与对照语言不能相同。';
    case 'lang-missing':
      return `所选对照语言包（${target}）已不在本地书架上。`;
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
  pack,
  doc,
  lang,
  compareLang,
}: {
  meta: ChapterMeta;
  pack: PackManifest;
  doc: ParsedChapter;
  lang: ReadRoute['lang'];
  compareLang?: Lang | null;
}) {
  const info = CATEGORY_INFO[meta.category];
  const synopsis = meta.synopsis || doc.synopsis.join('\n');
  const languageLine = compareLang
    ? `${LANGUAGE_INFO[lang].label} ⇄ ${LANGUAGE_INFO[compareLang].label}`
    : LANGUAGE_INFO[lang].label;
  return (
    <header className="chapter-head">
      <div className="chapter-head__topline">
        <span className="chapter-head__file">ARCHIVE FILE</span>
        <span className="chapter-head__line" />
        <span className="chapter-head__origin">
          {pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地源码' : `GITHUB · ${formatShortSha(pack.commit.sha)}`}
        </span>
      </div>
      <div className="chapter-head__kicker">
        <span>{info.en.toUpperCase()}</span>
        <i aria-hidden="true">{info.mark}</i>
        <span>{languageLine}</span>
      </div>
      <h1 className="chapter-head__title">{meta.title}</h1>
      {synopsis && <p className="chapter-head__synopsis">{synopsis}</p>}
      <div className="chapter-head__meta">
        <span><b>{doc.episodes.length}</b> 幕</span>
        <span><b>{doc.trailCount}</b> 条小径</span>
        <span><b>{formatCompactNumber(meta.charCount)}</b> 字</span>
        <span>约 <b>{readingMinutes(meta.charCount, lang)}</b> 分钟</span>
        <span className="chapter-head__date">档案同步于 {formatDate(pack.commit.date, true)}</span>
      </div>
      <DecoDivider className="chapter-head__divider" />
    </header>
  );
}

function InlineTrail({
  trail,
  highlight,
  keyPrefix = 'inline-trail',
  comparison,
}: {
  trail: TrailDoc;
  highlight?: string;
  keyPrefix?: string;
  comparison?: { lang: Lang; compareLang: Lang; trail?: TrailDoc };
}) {
  return (
    <aside className="inline-trail">
      <div className="inline-trail__head">
        <span className="inline-trail__mark"><IconTrail size={15} /></span>
        <div>
          <span className="inline-trail__kicker">TRAIL</span>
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
        ) : <StoryBlocks blocks={trail.blocks} highlight={highlight} keyPrefix={keyPrefix} />}
      </div>
    </aside>
  );
}

const EpisodeView = memo(function EpisodeView({
  episode,
  index,
  total,
  episodeIndex,
  showNumbers,
  trailDisplay,
  highlight,
  pageKey,
  paged,
  onOpenTrails,
}: {
  episode: EpisodeDoc;
  index: number;
  total: number;
  episodeIndex: number;
  showNumbers: boolean;
  trailDisplay: ReaderSettings['trails'];
  highlight?: string;
  pageKey?: string;
  paged?: boolean;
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
            {String(index + 1).padStart(2, '0')}
          </div>
        )}
        <div className="episode__heading">
          <span className="episode__kicker">
            EPISODE {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <h2 className="episode__title">{episode.title}</h2>
        </div>
        {trailDisplay !== 'hidden' && episode.trails.length > 0 && (
          <button
            className="trail-chip"
            onClick={() => onOpenTrails(episode.id)}
            type="button"
            title="打开本幕小径"
          >
            <IconTrail size={14} />
            <span>小径</span>
            <b>{episode.trails.length}</b>
          </button>
        )}
      </header>
      <div className="episode__body">
        <div className="episode__body-main">
          {episode.blocks.length > 0 ? (
            <StoryBlocks blocks={episode.blocks} highlight={highlight} keyPrefix={`ep-${episode.id}`} />
          ) : (
            <p className="block block--empty">这一幕没有留下正文记录。</p>
          )}
        </div>
        {trailDisplay === 'inline' &&
          episode.trails.map((trail, trailIndex) => (
            <InlineTrail
              key={trail.id}
              trail={trail}
              highlight={highlight}
              keyPrefix={`inline-trail-${episode.id}-${trailIndex}`}
            />
          ))}
      </div>
    </section>
  );
});

function PairedBlocks({ a, b, lang, compareLang, highlight }: {
  a: StoryBlock[];
  b: StoryBlock[];
  lang: Lang;
  compareLang: Lang;
  highlight?: string;
}) {
  return alignBlocks(a, b).map(([i, j]) => (
    <div className="bilingual-pair" data-block={i ?? undefined} key={`${i}-${j}`}>
      {i !== null && (
        <div lang={lang} data-bilingual-side="primary">
          <StoryBlocks blocks={[a[i]]} startIndex={i} highlight={highlight} />
        </div>
      )}
      {j !== null && (i === null || !sharedMarker(a[i], b[j])) && (
        <div lang={compareLang} data-bilingual-side="secondary">
          <StoryBlocks blocks={[b[j]]} startIndex={j} />
        </div>
      )}
    </div>
  ));
}

const BilingualEpisodeView = memo(function BilingualEpisodeView({
  primary,
  secondary,
  index,
  total,
  showNumbers,
  trailDisplay,
  highlight,
  pageKey,
  paged,
  lang,
  compareLang,
}: {
  primary: EpisodeDoc;
  secondary: EpisodeDoc;
  index: number;
  total: number;
  showNumbers: boolean;
  trailDisplay: ReaderSettings['trails'];
  highlight?: string;
  pageKey?: string;
  paged?: boolean;
  lang: Lang;
  compareLang: Lang;
}) {
  const showTrails = trailDisplay !== 'hidden';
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
            {String(index + 1).padStart(2, '0')}
          </div>
        )}
        <div className="episode__heading">
          <span className="episode__kicker">
            EPISODE {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            <em> · 双语对照</em>
          </span>
          <h2 className="episode__title episode__title--bilingual">
            <span>{primary.title}</span>
            <i aria-hidden="true">/</i>
            <span className="episode__title-alt" lang={LANGUAGE_INFO[compareLang].htmlLang}>
              {secondary.title}
            </span>
          </h2>
        </div>
      </header>
      <div className="episode__body-main bilingual-pairs">
        <PairedBlocks a={primary.blocks} b={secondary.blocks} lang={lang} compareLang={compareLang} highlight={highlight} />
      </div>
      {showTrails && primary.trails.map((trail) => (
        <InlineTrail key={trail.id} trail={trail} highlight={highlight}
          comparison={{ lang, compareLang, trail: secondary.trails.find((other) => other.id === trail.id) }} />
      ))}
      {showTrails && secondary.trails.filter((other) => !primary.trails.some((trail) => trail.id === other.id))
        .map((trail) => <div lang={compareLang} key={trail.id}><InlineTrail trail={trail} /></div>)}
    </section>
  );
});

function BarButton({
  label,
  icon,
  onClick,
  active = false,
  disabled = false,
  badge,
  desktopOnly = false,
  title,
}: {
  label: string;
  icon: React.ReactNode;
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
      {icon}
      {badge !== undefined && badge !== 0 && <span className="reader-bar__badge">{badge}</span>}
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
  const chapterMinutes = readingMinutes(meta.charCount, lang);

  const [doc, setDoc] = useState<ParsedChapter | null>(null);
  const [storedMarkdown, setStoredMarkdown] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('type');
  const [tocCollapsed, setTocCollapsed] = useState(false);
  const [tocMobileOpen, setTocMobileOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [restored, setRestored] = useState(false);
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
  const tocFillRef = useRef<HTMLSpanElement>(null);
  const tocPercentRef = useRef<HTMLElement>(null);
  const tocListRef = useRef<HTMLElement>(null);
  const activeBlockElRef = useRef<HTMLElement | null>(null);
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

  const themeStyle = useMemo(() => readerCssVars(settings) as CSSProperties, [settings]);
  const dataAttrs = useMemo(() => readerDataAttrs(settings), [settings]);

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
        const [chapter, progress, marks] = await Promise.all([
          getChapter(lang, chapterId),
          getProgress(lang, chapterId),
          getChapterBookmarks(lang, chapterId),
        ]);
        if (cancelled) return;
        if (!chapter) {
          setLoadError('这卷档案还没有拉取到本地。请回到档案室，先在同步面板中补全该语言包。');
          return;
        }
        const parsed = parseCleanMarkdown(chapter.markdown);
        if (parsed.episodes.length === 0) {
          setLoadError('这卷档案里没有可阅读的正文。');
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
          setLoadError(error instanceof Error ? error.message : '读取档案时发生错误');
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
        setCompareDoc(parsed);
        setCompareStatus('ready');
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
  const blocksRef = useRef(new WeakMap<HTMLElement, NodeListOf<HTMLElement>>());
  useLayoutEffect(() => {
    sectionsRef.current = scrollRef.current?.querySelectorAll<HTMLElement>('[data-episode-section]') ?? null;
    blocksRef.current = new WeakMap();
  }, [doc, compareDoc, compareActive, settings.readingMode, pageIndex]);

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

    let blocks = blocksRef.current.get(sectionEl);
    if (!blocks) {
      blocks = sectionEl.querySelectorAll<HTMLElement>('.episode__body-main > [data-block]');
      blocksRef.current.set(sectionEl, blocks);
    }
    const blockEl = blocks[indexAt(blocks, top + container.clientHeight * 0.4)] ?? null;
    activeBlockRef.current = Number(blockEl?.dataset.block ?? 0);

    const percent = paged
      ? clamp((episodeIndex + scrollFraction) / episodes.length, 0, 1)
      : scrollFraction;
    percentRef.current = percent;

    if (progressFillRef.current) {
      progressFillRef.current.style.width = `${(percent * 100).toFixed(2)}%`;
    }
    if (tocFillRef.current) {
      tocFillRef.current.style.width = `${(percent * 100).toFixed(2)}%`;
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
    const step = (now: number) => {
      const container = scrollRef.current;
      if (!container) return;
      const delta = Math.min(64, now - last) / 1000;
      last = now;
      container.scrollTop += delta * settings.autoScrollSpeed * 13;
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
        notify('这里已经夹着一枚书签了', 'info');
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
      notify(`已夹入书签 · ${episode.title}`, 'success');
    } catch {
      notify('书签写入失败，请稍后再试', 'error');
    } finally {
      setAddingBookmark(false);
    }
  }, [chapterId, keyString, lang, meta.category, meta.title, notify]);

  const handleDeleteBookmark = useCallback(
    async (bookmark: BookmarkRecord) => {
      try {
        await deleteBookmark(bookmark.id);
        setBookmarks((current) => current.filter((item) => item.id !== bookmark.id));
        notify('已取下书签', 'info');
      } catch {
        notify('无法删除这枚书签', 'error');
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
        notify('这卷档案没有收录小径', 'info');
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
      notify(record.favorite ? '已收藏这卷档案' : '已取消收藏', 'success');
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
    notify('已导出本章的简洁 Markdown', 'success');
  }, [meta.id, meta.title, notify, storedMarkdown]);

  const toggleToc = useCallback(() => {
    if (window.matchMedia('(max-width: 1000px)').matches) {
      setTocMobileOpen((value) => !value);
    } else {
      setTocCollapsed((value) => !value);
    }
  }, []);

  const adjustFontSize = useCallback(
    (delta: number) => {
      const next = clamp(settingsRef.current.fontSize + delta, 14, 34);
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
    return (
      <div className="reader-missing">
        <div className="reader-missing__card">
          <Emblem size={64} />
          <span className="reader-missing__kicker">CANNOT OPEN FILE</span>
          <h1>卷宗暂时无法展开</h1>
          <p>{loadError}</p>
          <button className="btn btn--primary" onClick={() => navigate('#/')} type="button">
            <IconArrowLeft size={16} /> 返回档案室
          </button>
        </div>
      </div>
    );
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
    >
      <header className="reader-bar">
        <div className="reader-bar__left">
          <button
            className="reader-bar__back"
            onClick={() => navigate('#/')}
            title="返回档案室"
            type="button"
          >
            <IconArrowLeft size={18} />
            <span>档案室</span>
          </button>
          <span className="reader-bar__divider" aria-hidden="true" />
          <div className="reader-bar__crumb">
            <span className={`reader-bar__cat ${categoryClass(meta.category)}`}>
              <i aria-hidden="true" />
              {categoryInfo.label}
            </span>
            <span className="reader-bar__slash">/</span>
            <span className="reader-bar__title">{meta.title}</span>
          </div>
        </div>
        <div className="reader-bar__actions">
          <BarButton
            label={tocCollapsed ? '展开目录' : '收起目录'}
            icon={<IconMenu size={19} />}
            onClick={toggleToc}
            active={!tocCollapsed && window.matchMedia('(min-width: 1001px)').matches}
          />
          <BarButton
            label="本章小径"
            icon={<IconTrail size={19} />}
            onClick={() => openTrails()}
            active={panel === 'trails'}
            disabled={doc.trailCount === 0}
            badge={doc.trailCount}
          />
          <BarButton
            label="本章书签"
            icon={<IconBookmark size={19} />}
            onClick={() => setPanel('bookmarks')}
            active={panel === 'bookmarks'}
            badge={bookmarks.length}
          />
          <BarButton
            label="双语对照"
            icon={<IconCompare size={19} />}
            onClick={() => setBilingualOpen(true)}
            active={compareActive}
            disabled={installedCount < 2}
            title={
              installedCount < 2
                ? '至少安装两个语言包后可使用双语对照'
                : compareActive
                  ? '正在双语对照 · 点击更换语言'
                  : compareUnavailable
                    ? '双语对照已暂时停用 · 点击查看原因'
                    : '双语对照'
            }
          />
          <BarButton
            label={autoScroll ? '暂停自动滚动' : '开始自动滚动'}
            icon={autoScroll ? <IconPause size={19} /> : <IconPlay size={19} />}
            onClick={() => setAutoScroll((value) => !value)}
            active={autoScroll}
            disabled={paged}
            desktopOnly
          />
          <BarButton
            label={favorite ? '取消收藏' : '收藏这卷档案'}
            icon={favorite ? <IconStarFilled size={19} /> : <IconStar size={19} />}
            onClick={() => void handleToggleFavorite()}
            active={favorite}
          />
          <BarButton
            label="全屏"
            icon={<IconFullscreen size={19} />}
            onClick={() => void toggleFullscreen()}
            active={isFullscreen}
            desktopOnly
          />
          <BarButton
            label={focusMode ? '退出专注模式' : '专注模式'}
            icon={<IconFocus size={19} />}
            onClick={() => setFocusMode((value) => !value)}
            active={focusMode}
            desktopOnly
          />
          <span className="reader-bar__sep" aria-hidden="true" />
          <button
            className="reader-bar__settings"
            onClick={() => openSettings('type')}
            title="阅读设置 (S)"
            type="button"
          >
            <IconSliders size={19} />
            <span>阅读设置</span>
          </button>
        </div>
      </header>

      <div className="reader-body">
        {tocMobileOpen && (
          <div className="reader-toc-backdrop" onClick={() => setTocMobileOpen(false)} />
        )}
        <aside className="reader-toc" aria-label="本章目录">
          <div className="reader-toc__head">
            <div className="reader-toc__kicker-row">
              <span className="reader-toc__kicker">CONTENTS / 目录</span>
              <button
                className="reader-toc__close"
                onClick={() => setTocMobileOpen(false)}
                aria-label="关闭目录"
                type="button"
              >
                <IconClose size={17} />
              </button>
            </div>
            <h2 className="reader-toc__title">{meta.title}</h2>
            <p className="reader-toc__under">
              {categoryInfo.label} · {languageInfo.native}
              {compareActive && compareLang ? ` ⇄ ${LANGUAGE_INFO[compareLang].native}` : ''}
            </p>
          </div>
          <div className="reader-toc__progress">
            <div className="reader-toc__progress-label">
              <span>阅读进度</span>
              <strong ref={tocPercentRef}>0%</strong>
            </div>
            <div className="reader-toc__progress-track" aria-hidden="true">
              <span ref={tocFillRef} />
            </div>
            <div className="reader-toc__progress-meta">
              {pageTotal} 幕 · {doc.trailCount} 条小径 · 约 {chapterMinutes} 分钟
            </div>
          </div>
          <button
            className="reader-toc__jump"
            onClick={openChapterJump}
            title="跨卷跳转到其他章节"
            type="button"
          >
            <span className="reader-toc__jump-icon"><IconLibrary size={16} /></span>
            <span className="reader-toc__jump-text">
              <strong>跨卷跳转</strong>
              <small>主线 · 活动 · 角色 · 轶事 · 其他 · 小径</small>
            </span>
            <IconArrowRight size={15} />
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
                <span className="toc-item__num">{String(index + 1).padStart(2, '0')}</span>
                <span className="toc-item__body">
                  <span className="toc-item__title">{episode.title}</span>
                  {episode.trails.length > 0 && (
                    <span className="toc-item__trail">
                      <IconTrail size={11} /> 附 {episode.trails.length} 条小径
                    </span>
                  )}
                </span>
              </button>
            ))}
          </nav>
          <div className="reader-toc__foot">
            <span className="reader-toc__foot-line" />
            <p>“暴雨”将至，故事长存。</p>
            <span className="reader-toc__foot-line" />
          </div>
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
                    <span className="bilingual-notice__icon"><IconCompare size={17} /></span>
                    <div className="bilingual-notice__text">
                      <strong>双语对照已暂时停用</strong>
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
                    pack={pack}
                    doc={doc}
                    lang={lang}
                    compareLang={compareActive ? compareLang : null}
                  />
                )}
                {visibleEpisodes.map((episode, position) => {
                  const index = paged ? currentPage : position;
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
                        total={pageTotal}
                        showNumbers={settings.showEpisodeNumbers}
                        trailDisplay={settings.trails}
                        highlight={highlight}
                        pageKey={paged ? `${currentPage}` : undefined}
                        paged={paged}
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
                      total={pageTotal}
                      episodeIndex={index}
                      showNumbers={settings.showEpisodeNumbers}
                      trailDisplay={settings.trails}
                      highlight={highlight}
                      pageKey={paged ? `${currentPage}` : undefined}
                      paged={paged}
                      onOpenTrails={openTrails}
                    />
                  );
                })}

                {paged && (
                  <nav className="page-nav" aria-label="分幕翻页">
                    <button
                      className="page-nav__btn"
                      onClick={() => goToPage(currentPage - 1)}
                      disabled={currentPage === 0}
                      type="button"
                    >
                      <IconChevronLeft size={17} />
                      <span>
                        <small>上一幕</small>
                        <strong>{currentPage > 0 ? episodes[currentPage - 1].title : '已是卷首'}</strong>
                      </span>
                    </button>
                    <div className="page-nav__count" aria-live="polite">
                      <span>{String(currentPage + 1).padStart(2, '0')}</span>
                      <i>/</i>
                      <span>{String(pageTotal).padStart(2, '0')}</span>
                    </div>
                    <button
                      className="page-nav__btn page-nav__btn--next"
                      onClick={() => goToPage(currentPage + 1)}
                      disabled={currentPage >= pageTotal - 1}
                      type="button"
                    >
                      <span>
                        <small>下一幕</small>
                        <strong>
                          {currentPage < pageTotal - 1 ? episodes[currentPage + 1].title : '已是卷末'}
                        </strong>
                      </span>
                      <IconChevronRight size={17} />
                    </button>
                  </nav>
                )}

                {(!paged || currentPage === pageTotal - 1) && (
                <footer className="chapter-end">
                  <DecoDivider label="卷末" className="chapter-end__divider" />
                  <div className="chapter-end__emblem" aria-hidden="true">
                    <Emblem size={38} />
                  </div>
                  <p className="chapter-end__note">本卷完 · END OF FILE</p>
                  <p className="chapter-end__source">
                    整理自 {pack.source.owner}/{pack.source.repo} · {pack.chapters.length} 卷中的一卷
                  </p>
                  <div className="chapter-end__nav">
                    {prev ? (
                      <button
                        className="chapter-link chapter-link--prev"
                        onClick={() => navigate(readRoute(lang, prev.id))}
                        type="button"
                      >
                        <span className="chapter-link__dir"><IconArrowLeft size={14} /> 上一卷</span>
                        <strong>{prev.title}</strong>
                      </button>
                    ) : (
                      <span className="chapter-link chapter-link--ghost">已经是第一卷</span>
                    )}
                    {next ? (
                      <button
                        className="chapter-link chapter-link--next"
                        onClick={() => navigate(readRoute(lang, next.id))}
                        type="button"
                      >
                        <span className="chapter-link__dir">下一卷 <IconArrowRight size={14} /></span>
                        <strong>{next.title}</strong>
                      </button>
                    ) : (
                      <span className="chapter-link chapter-link--ghost">已经是最后一卷</span>
                    )}
                  </div>
                  <div className="chapter-end__tools">
                    <button className="text-btn" onClick={exportMarkdown} type="button">
                      <IconDownload size={15} /> 导出本章 .md
                    </button>
                    <button className="text-btn" onClick={() => navigate('#/')} type="button">
                      <IconArrowLeft size={15} /> 回到档案室
                    </button>
                  </div>
                </footer>
                )}
              </article>
            </div>
          </div>

          <div className="reader-fx reader-fx--texture" aria-hidden="true" />
          <div className="reader-fx reader-fx--grain" aria-hidden="true" />
          <div className="reader-fx reader-fx--rain" aria-hidden="true" />
          <div className="reader-fx reader-fx--vignette" aria-hidden="true" />
          <div className="reader-progress-line" aria-hidden="true">
            <span ref={progressFillRef} />
          </div>

          {autoScroll && !paged && (
            <div className="auto-pill" role="status">
              <span className="auto-pill__dot" />
              AUTO SCROLL · {settings.autoScrollSpeed}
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
                <span>退出专注</span>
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
          chapterSubtitle={`${categoryInfo.label} · 共 ${pageTotal} 幕`}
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
