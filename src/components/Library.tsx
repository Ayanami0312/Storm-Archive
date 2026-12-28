import { memo, startTransition, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { chapterKey, stripInlineMarkup } from '../core/converter';
import { eraColor, eraOf, latinTitle } from '../core/eras';
import { formatCompactNumber, formatDate, formatShortSha, readingMinutes } from '../core/format';
import type { CategoryId, ChapterMeta, Lang, PackManifest, ProgressRecord } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { ArchivePlate } from './ArchivePlate';
import { IconCheck, IconChevronDown, IconSync } from './Icons';
import { storm } from './Storm';
import { Ticket } from './Ticket';

type CategoryFilter = CategoryId | 'all';
type SortMode = 'archive' | 'id' | 'title';

interface LibraryProps {
  onOpenSync: () => void;
  onOpenPrefs: () => void;
}

const PAGE_SIZE = 24;
/** Set behind the stage when a volume has no year of its own. */
const GHOST_WORDS: Record<CategoryId, string> = {
  mainline: 'Story',
  activity: 'Event',
  character: 'Character',
  anecdote: 'Anecdote',
  other: 'Other',
  trails: 'Trails',
};
const SORT_LABELS: Record<SortMode, string> = {
  archive: '收录顺序',
  id: '编号顺序',
  title: '标题顺序',
};

function localeFor(lang: Lang): string {
  switch (lang) {
    case 'zh-CN':
      return 'zh-Hans-CN';
    case 'zh-TW':
      return 'zh-Hant-TW';
    case 'ja':
      return 'ja-JP';
    case 'ko':
      return 'ko-KR';
    default:
      return 'en';
  }
}

function compareChapterId(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true });
}

function sortChapters(chapters: ChapterMeta[], mode: SortMode): ChapterMeta[] {
  const list = [...chapters];
  if (mode === 'archive') return list.sort((a, b) => a.order - b.order);
  if (mode === 'id') return list.sort((a, b) => compareChapterId(a.id, b.id));
  return list.sort((a, b) => a.title.localeCompare(b.title, localeFor(a.lang)));
}

function useDismiss<T extends HTMLElement>(open: boolean, onDismiss: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onDismiss();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onDismiss]);
  return ref;
}

function LanguageMenu({
  packs,
  activeLang,
  onSelect,
  onManage,
}: {
  packs: Partial<Record<Lang, PackManifest>>;
  activeLang: Lang;
  onSelect: (lang: Lang) => void;
  onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const info = LANGUAGE_INFO[activeLang];
  return (
    <div className="lang-menu" ref={ref}>
      <button
        className={`lang-menu__trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        type="button"
      >
        {info.native}
        <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="lang-menu__panel" role="listbox" aria-label="剧情语言">
          {LANGS.map((lang) => {
            const pack = packs[lang];
            const entry = LANGUAGE_INFO[lang];
            return (
              <button
                key={lang}
                className={`lang-menu__item ${lang === activeLang ? 'is-active' : ''} ${pack ? '' : 'is-missing'}`}
                role="option"
                aria-selected={lang === activeLang}
                onClick={() => {
                  if (pack) {
                    onSelect(lang);
                    setOpen(false);
                  } else {
                    setOpen(false);
                    onManage();
                  }
                }}
                type="button"
              >
                <strong>{entry.native}</strong>
                {pack ? (
                  <span className="lang-menu__item-side">
                    <span>{pack.chapters.length} 卷</span>
                    {lang === activeLang && <IconCheck size={14} />}
                  </span>
                ) : (
                  <span className="lang-menu__item-side lang-menu__item-side--missing">未安装</span>
                )}
              </button>
            );
          })}
          <button
            className="lang-menu__manage"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
            type="button"
          >
            <IconSync size={14} />
            管理语言包
          </button>
        </div>
      )}
    </div>
  );
}

const isStarted = (progress?: ProgressRecord) => Boolean(progress && !progress.finished && progress.percent > 0.002);

function readingState(progress: ProgressRecord | undefined, isNew: boolean): string | null {
  if (progress?.finished) return '已读完';
  if (isStarted(progress)) return `读到 ${Math.max(1, Math.round(progress!.percent * 100))}%`;
  if (isNew) return '新收录';
  return progress?.favorite ? '已收藏' : null;
}

const ChapterCard = memo(function ChapterCard({
  chapter,
  isDrawn,
  progress,
  isNew,
  isStaged,
  onPick,
}: {
  chapter: ChapterMeta;
  isDrawn: boolean;
  progress?: ProgressRecord;
  isNew: boolean;
  isStaged: boolean;
  onPick: (chapterId: string) => void;
}) {
  const state = readingState(progress, isNew);
  const year = eraOf(chapter)?.year;
  return (
    <article className={`chapter-card ${isStaged ? 'is-staged' : ''}`}>
      <button
        className="chapter-card__hit"
        onClick={() => onPick(chapter.id)}
        aria-current={isStaged ? 'true' : undefined}
        type="button"
      >
        <span className="chapter-card__plate">
          {isDrawn && <ArchivePlate volume={chapter} />}
        </span>
        <span className="chapter-card__title">{chapter.title}</span>
        <span className="chapter-card__note">
          {year ? <i>{year}</i> : <span>{chapter.declaredEpisodes} 幕</span>}
          {state && <span className="chapter-card__state">{state}</span>}
        </span>
      </button>
    </article>
  );
});

const POSTER_BATCH = 6;

/** How many posters may be drawn: at first those on the opening screen, then a few more at a time. */
function useDrawnPosters(total: number): number {
  const [drawn, setDrawn] = useState(() => {
    const perRow = Math.ceil(window.innerWidth / 190);
    return perRow * Math.max(1, Math.ceil((window.innerHeight - 700) / 330));
  });
  useEffect(() => {
    if (drawn >= total) return;
    const timer = window.setTimeout(() => startTransition(() => setDrawn(drawn + POSTER_BATCH)), 30);
    return () => window.clearTimeout(timer);
  }, [drawn, total]);
  return drawn;
}

function EmptyLibrary({
  onOpenSync,
  onOpenPrefs,
  onRetry,
}: {
  onOpenSync: () => void;
  onOpenPrefs: () => void;
  onRetry: () => void;
}) {
  return (
    <div className="library-sheet blank-page">
      <div className="blank-page__ghost" aria-hidden="true">Empty</div>
      <h1>书架还是空的。</h1>
      <p>从 GitHub 取回剧情，或者载入随程序附带的快照。正文只存在这台设备上，之后离线也能读。</p>
      <div className="blank-page__actions">
        <Ticket label="去同步" stub="取回剧情" onClick={onOpenSync} />
        <button className="plain-btn" onClick={onRetry} type="button">载入内置快照</button>
        <button className="plain-btn" onClick={onOpenPrefs} type="button">检查数据源设置</button>
      </div>
    </div>
  );
}

export function Library({ onOpenSync, onOpenPrefs }: LibraryProps) {
  const { packs, activeLang, setActiveLang, progressMap, updates, retryBootstrap } = useArchive();
  const pack = packs[activeLang];

  // The volume read last, over all categories, decides where the shelf opens.
  const latest = useMemo(
    () => pack?.chapters
      .filter((chapter) => isStarted(progressMap[chapterKey(activeLang, chapter.id)]))
      .sort((a, b) =>
        progressMap[chapterKey(activeLang, b.id)].updatedAt - progressMap[chapterKey(activeLang, a.id)].updatedAt),
    [activeLang, pack, progressMap],
  );

  const [category, setCategory] = useState<CategoryFilter>(() => latest?.[0]?.category ?? 'mainline');
  const [sort, setSort] = useState<SortMode>('archive');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [stagedId, setStagedId] = useState<string | null>(null);
  const ticketRef = useRef<HTMLButtonElement>(null);
  const pickRef = useRef<(chapterId: string) => void>(() => undefined);
  const onPick = useRef((chapterId: string) => pickRef.current(chapterId)).current;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, sort, activeLang]);

  const categoryList = useMemo(
    () => pack?.chapters.filter((chapter) => category === 'all' || chapter.category === category) ?? [],
    [category, pack],
  );
  const sorted = useMemo(() => sortChapters(categoryList, sort), [categoryList, sort]);
  const newIds = useMemo(() => new Set(pack?.lastAdded ?? []), [pack]);
  const drawn = useDrawnPosters(Math.min(visibleCount, sorted.length));

  const staged =
    categoryList.find((chapter) => chapter.id === stagedId) ??
    latest?.find((chapter) => category === 'all' || chapter.category === category) ??
    sortChapters(categoryList, 'archive')[0];
  const era = staged ? eraColor(staged) : null;

  useEffect(() => {
    if (!era) return;
    document.documentElement.style.setProperty('--era', era);
  }, [era]);

  if (!pack) {
    return <EmptyLibrary onOpenSync={onOpenSync} onOpenPrefs={onOpenPrefs} onRetry={retryBootstrap} />;
  }

  const openChapter = (chapterId: string) => {
    storm(() => navigate(readRoute(activeLang, chapterId)), 640);
  };
  pickRef.current = (chapterId) => {
    if (chapterId === staged?.id) {
      openChapter(chapterId);
      return;
    }
    storm(() => {
      setStagedId(chapterId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      ticketRef.current?.focus({ preventScroll: true });
    });
  };

  const visible = sorted.slice(0, visibleCount);
  const update = updates[activeLang];
  const htmlLang = LANGUAGE_INFO[activeLang].htmlLang;
  const originLabel = pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地文件' : ' GitHub';

  const stagedProgress = staged && progressMap[chapterKey(activeLang, staged.id)];
  const stagedEra = staged && eraOf(staged);
  const ghost = staged ? stagedEra?.year ?? GHOST_WORDS[staged.category] : '';
  const latin = staged && latinTitle(staged, packs.en);
  const line = staged && stripInlineMarkup(stagedEra?.line ?? staged.synopsis);
  const started = isStarted(stagedProgress);

  return (
    <div className="library-sheet">
      {staged && (
        <section className="stage" aria-labelledby="stage-title">
          <div className="stage__ghost" style={{ '--len': ghost.length } as CSSProperties} aria-hidden="true" data-melt="">
            {ghost}
          </div>
          <div className="stage__lead">
            <h1 className="stage__title" id="stage-title" lang={htmlLang} data-melt="">{staged.title}</h1>
            {latin && <p className="stage__latin" lang="en">{latin}</p>}
            {line && <p className="stage__line" lang={htmlLang}>{line}</p>}
            <p className="stage__facts">
              <span>{staged.declaredEpisodes} 幕</span>
              {staged.declaredTrails > 0 && <span>{staged.declaredTrails} 条小径</span>}
              <span>{formatCompactNumber(staged.charCount)}字</span>
              <span>约 {readingMinutes(staged.charCount, staged.lang)} 分钟</span>
            </p>
            <div className="stage__go">
              <Ticket
                ref={ticketRef}
                label={started ? '继续阅读' : stagedProgress?.finished ? '重新阅读' : '开始阅读'}
                stub={`第 ${started ? stagedProgress!.episodeIndex + 1 : 1} 幕`}
                onClick={() => openChapter(staged.id)}
              />
              {(started || stagedProgress?.finished) && <span>{readingState(stagedProgress, false)}</span>}
            </div>
          </div>
          <button
            className="stage__poster"
            onClick={() => openChapter(staged.id)}
            tabIndex={-1}
            aria-hidden="true"
            type="button"
          >
            <ArchivePlate volume={staged} large />
          </button>
        </section>
      )}

      <section className="catalog" aria-label="全部剧情">
        <div className="catalog__bar">
          <div className="category-tabs" role="tablist" aria-label="剧情分类">
            {([...CATEGORY_IDS, 'all'] as CategoryFilter[]).map((id) => (
              <button
                key={id}
                className={`category-tab ${category === id ? 'is-active' : ''}`}
                onClick={() => {
                  setCategory(id);
                  setStagedId(null);
                }}
                role="tab"
                aria-selected={category === id}
                type="button"
              >
                {id === 'all' ? '全部' : CATEGORY_INFO[id].label.replace('剧情', '')}
                <i>{id === 'all' ? pack.chapters.length : pack.chapters.filter((chapter) => chapter.category === id).length}</i>
              </button>
            ))}
          </div>
          <div className="catalog__tools">
            <label className="sort-select">
              <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} aria-label="排序方式">
                {(Object.keys(SORT_LABELS) as SortMode[]).map((key) => (
                  <option key={key} value={key}>{SORT_LABELS[key]}</option>
                ))}
              </select>
              <IconChevronDown size={14} />
            </label>
            <LanguageMenu packs={packs} activeLang={activeLang} onSelect={setActiveLang} onManage={onOpenSync} />
          </div>
        </div>

        {sorted.length === 0 ? (
          <p className="catalog__empty">这一类还没有收录剧情。</p>
        ) : (
          <div className="chapter-grid" lang={localeFor(activeLang)}>
            {visible.map((chapter, index) => (
              <ChapterCard
                key={`${activeLang}:${chapter.id}`}
                chapter={chapter}
                isDrawn={index < drawn}
                progress={progressMap[chapterKey(activeLang, chapter.id)]}
                isNew={newIds.has(chapter.id)}
                isStaged={chapter.id === staged?.id}
                onPick={onPick}
              />
            ))}
          </div>
        )}
        {visible.length < sorted.length && (
          <button
            className="catalog__more"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            type="button"
          >
            再看 {Math.min(PAGE_SIZE, sorted.length - visible.length)} 卷
            <span>还有 {sorted.length - visible.length} 卷</span>
          </button>
        )}
      </section>

      <footer className="library-footer">
        <p>
          非官方同人剧情查阅器。剧情文本整理自{' '}
          <a href="https://github.com/Ayanami0312/Reverse1999-Story-Compendium" target="_blank" rel="noreferrer noopener">
            Ayanami0312 / Reverse1999-Story-Compendium
          </a>
          ；书架海报取自游戏美术，版权归深蓝互动所有。《重返未来：1999》的名称、角色、剧情文本及相关内容的权利归其各自权利人所有。
        </p>
        <p>
          本地档案来自{originLabel}
          {pack.commit.sha !== 'local' && `，提交 ${formatShortSha(pack.commit.sha)}`}，{formatDate(pack.fetchedAt, true)}取回。
          {update ? '上游有更新，可在“同步”里取回。' : '离线也能读。'}
        </p>
      </footer>
    </div>
  );
}
