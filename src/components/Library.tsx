import { useEffect, useMemo, useRef, useState } from 'react';
import { chapterKey } from '../core/converter';
import {
  categoryClass,
  formatCompactNumber,
  formatDate,
  formatShortSha,
  formatShortDate,
  readingMinutes,
  shorten,
} from '../core/format';
import type { CategoryId, ChapterMeta, Lang, PackManifest, ProgressRecord } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { ArchivePlate } from './ArchivePlate';
import { DecoDivider, Kicker, Stamp } from './Artifacts';
import { Emblem } from './Emblem';
import {
  IconArchive,
  IconArrowRight,
  IconBookmark,
  IconCheck,
  IconChevronDown,
  IconRain,
  IconSearch,
  IconSync,
} from './Icons';

type CategoryFilter = CategoryId | 'all';
type SortMode = 'archive' | 'id' | 'title';

interface LibraryProps {
  onOpenSearch: () => void;
  onOpenSync: () => void;
  onOpenPrefs: () => void;
}

const PAGE_SIZE = 24;
const SORT_LABELS: Record<SortMode, string> = {
  archive: '档案顺序',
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

function useClickOutside<T extends HTMLElement>(open: boolean, onOutside: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, onOutside]);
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
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));
  const info = LANGUAGE_INFO[activeLang];
  const installedCount = Object.keys(packs).length;
  return (
    <div className="lang-menu" ref={ref}>
      <button
        className={`lang-menu__trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="listbox"
        type="button"
      >
        <span className="lang-menu__mark">{info.short}</span>
        <span className="lang-menu__label">{info.native}</span>
        <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="lang-menu__panel" role="listbox" aria-label="剧情语言">
          <div className="lang-menu__heading">
            <span>语种档案</span>
            <small>{installedCount} / {LANGS.length} 已入档</small>
          </div>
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
                <span className="lang-menu__item-main">
                  <strong>{entry.native}</strong>
                  <small>{entry.label} · {entry.htmlLang}</small>
                </span>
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
            管理语言包 / 拉取其他语种
          </button>
        </div>
      )}
    </div>
  );
}

function ChapterCard({
  chapter,
  progress,
  isNew,
  onOpen,
}: {
  chapter: ChapterMeta;
  progress?: ProgressRecord;
  isNew: boolean;
  onOpen: () => void;
}) {
  const percent = progress?.percent ?? 0;
  const showProgress = percent > 0.002 || progress?.finished;
  const minutes = readingMinutes(chapter.charCount, chapter.lang);
  return (
    <article
      className={`chapter-card ${categoryClass(chapter.category)} ${showProgress ? 'has-progress' : ''}`}
    >
      <button className="chapter-card__hit" onClick={onOpen} aria-label={`阅读 ${chapter.title}`} type="button">
        <span className="chapter-card__watermark" aria-hidden="true">
          {CATEGORY_INFO[chapter.category].numeral}
        </span>
        <span className="chapter-card__top">
          <span className="chapter-card__cat">
            <i aria-hidden="true" />
            {CATEGORY_INFO[chapter.category].label}
            <em>{CATEGORY_INFO[chapter.category].en}</em>
          </span>
        </span>
        <span className="chapter-card__title">{chapter.title}</span>
        <span className="chapter-card__synopsis">
          {chapter.synopsis ? shorten(chapter.synopsis, 94) : '这卷档案没有留下提要，故事只写在正文里。'}
        </span>
        <span className="chapter-card__meta">
          <span><b>{chapter.declaredEpisodes}</b> 幕</span>
          <span className="chapter-card__dot">·</span>
          <span><b>{chapter.declaredTrails}</b> 小径</span>
          <span className="chapter-card__dot">·</span>
          <span>{formatCompactNumber(chapter.charCount)} 字</span>
          <span className="chapter-card__dot">·</span>
          <span>{minutes} 分钟</span>
        </span>
        <span className="chapter-card__foot">
          <span className="chapter-card__status">
            {progress?.finished ? (
              <>
                <IconCheck size={13} /> 已阅
              </>
            ) : progress?.favorite ? (
              <>
                <IconBookmark size={13} /> 已收藏
              </>
            ) : (
              '未读'
            )}
          </span>
          <span className="chapter-card__arrow" aria-hidden="true">
            <IconArrowRight size={16} />
          </span>
        </span>
        {isNew && <span className="chapter-card__new">新收录</span>}
        {showProgress && (
          <span className="chapter-card__progress" aria-hidden="true">
            <span style={{ width: `${Math.max(2, Math.round(percent * 100))}%` }} />
          </span>
        )}
      </button>
    </article>
  );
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
    <div className="library-sheet library-sheet--empty">
      <div className="empty-archive">
        <Emblem size={72} className="empty-archive__emblem" />
        <Kicker>ARCHIVE NOT CONNECTED</Kicker>
        <h1>档案室还没有接通</h1>
        <p>
          本地书架是空的。你可以从 GitHub 拉取上游剧情档案，或载入随程序附带的内置快照。
          所有正文都会留在这台设备上，之后离线也能翻阅。
        </p>
        <div className="empty-archive__actions">
          <button className="btn btn--primary" onClick={onOpenSync} type="button">
            <IconSync size={17} /> 打开档案同步
          </button>
          <button className="btn btn--ghost-dark" onClick={onRetry} type="button">
            重新载入内置快照
          </button>
          <button className="btn btn--ghost-dark" onClick={onOpenPrefs} type="button">
            检查数据源设置
          </button>
        </div>
        <div className="empty-archive__foot">Ayanami0312 / Reverse1999-Story-Compendium</div>
      </div>
    </div>
  );
}

export function Library({ onOpenSearch, onOpenSync, onOpenPrefs }: LibraryProps) {
  const { packs, activeLang, setActiveLang, progressMap, updates, seedIndex, prefs, retryBootstrap } = useArchive();
  const pack = packs[activeLang];
  const latestProgressCategory = useMemo(() => {
    if (!pack) return null;
    const entries = pack.chapters
      .map((chapter) => ({ chapter, progress: progressMap[chapterKey(activeLang, chapter.id)] }))
      .filter((item): item is { chapter: ChapterMeta; progress: ProgressRecord } => Boolean(item.progress))
      .filter((item) => !item.progress.finished && item.progress.percent > 0.002)
      .sort((a, b) => b.progress.updatedAt - a.progress.updatedAt);
    return entries[0]?.chapter.category ?? null;
  }, [activeLang, pack, progressMap]);

  const [category, setCategory] = useState<CategoryFilter>(() =>
    latestProgressCategory ?? 'mainline',
  );
  const [sort, setSort] = useState<SortMode>('archive');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, sort, activeLang]);

  useEffect(() => {
    if (visibleCount > PAGE_SIZE) setVisibleCount(PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLang]);

  if (!pack) {
    return <EmptyLibrary onOpenSync={onOpenSync} onOpenPrefs={onOpenPrefs} onRetry={retryBootstrap} />;
  }

  const counts = {
    all: pack.chapters.length,
    ...Object.fromEntries(
      CATEGORY_IDS.map((id) => [id, pack.chapters.filter((chapter) => chapter.category === id).length]),
    ),
  } as Record<CategoryFilter, number>;

  const categoryList = category === 'all'
    ? pack.chapters
    : pack.chapters.filter((chapter) => chapter.category === category);
  const sorted = sortChapters(categoryList, sort);
  const archiveOrdered = [...categoryList].sort((a, b) => a.order - b.order);
  const visible = sorted.slice(0, visibleCount);
  const update = updates[activeLang];
  const newIds = new Set(pack.lastAdded ?? []);
  const locale = localeFor(activeLang);

  const continueCandidate = archiveOrdered
    .map((chapter) => ({ chapter, progress: progressMap[chapterKey(activeLang, chapter.id)] }))
    .filter((item): item is { chapter: ChapterMeta; progress: ProgressRecord } => Boolean(item.progress))
    .filter((item) => !item.progress.finished && item.progress.percent > 0.002)
    .sort((a, b) => b.progress.updatedAt - a.progress.updatedAt)[0];
  const featured = continueCandidate?.chapter ?? archiveOrdered[0];
  const featuredProgress = featured ? progressMap[chapterKey(activeLang, featured.id)] : undefined;
  const heroIsContinue = Boolean(continueCandidate);
  const packCommitShort = pack.commit.sha === 'local' ? '本地' : formatShortSha(pack.commit.sha);
  const originLabel = pack.origin === 'seed' ? '内置快照' : pack.origin === 'local' ? '本地源码' : 'GitHub';
  const categoryTitle = category === 'all' ? '全部卷宗' : CATEGORY_INFO[category].label;
  const categoryEnglish = category === 'all' ? 'THE COMPLETE CATALOGUE' : CATEGORY_INFO[category].en.toUpperCase();
  const hasMore = visible.length < sorted.length;
  const issueDate = formatDate(new Date(), true);

  const openChapter = (chapterId: string) => {
    navigate(readRoute(activeLang, chapterId));
  };

  return (
    <div className="library">
      <div className="library-sheet">
        <header className="masthead">
          <div className="masthead__brand">
            <Kicker>REVERSE: 1999 · STORY READER</Kicker>
            <h1 className="masthead__title">
              <span>档案室</span>
              <em>THE ARCHIVE ROOM</em>
            </h1>
            <p className="masthead__tagline">在暴雨落下之前，把故事重新翻开。</p>
          </div>
          <div className="masthead__side">
            <button className="search-trigger" onClick={onOpenSearch} type="button">
              <span className="search-trigger__icon"><IconSearch size={18} /></span>
              <span className="search-trigger__label">检索标题、对白、小径……</span>
              <span className="search-trigger__key">Ctrl K</span>
            </button>
            <div className="masthead__controls">
              <LanguageMenu
                packs={packs}
                activeLang={activeLang}
                onSelect={setActiveLang}
                onManage={onOpenSync}
              />
              <button
                className={`sync-chip ${update ? 'has-update' : ''}`}
                onClick={onOpenSync}
                type="button"
                title="检查更新并拉取剧情档案"
              >
                <IconSync size={15} />
                <span className="sync-chip__text">
                  {update ? '发现新档案' : '校准档案'}
                  <small>
                    {update
                      ? update.added.length + update.updated.length + update.removed.length > 0
                        ? `${update.added.length + update.updated.length + update.removed.length} 处变动`
                        : '提交已更新 · 待对齐'
                      : `${originLabel} · ${packCommitShort}`}
                  </small>
                </span>
              </button>
            </div>
          </div>
        </header>

        <div className="dateline">
          <span className="dateline__left">
            <span>VOL. 04</span>
            <i />
            <span>{LANGUAGE_INFO[activeLang].native} · {pack.chapters.length} 卷</span>
            <i />
            <span>连载中</span>
          </span>
          <span className="dateline__motto">“故事是唯一不会被暴雨带走的东西。”</span>
          <span className="dateline__right">{issueDate}</span>
        </div>

        {featured ? (
          <section className={`hero ${categoryClass(featured.category)}`} aria-labelledby="hero-title">
            <div className="hero__copy">
              <div className="hero__eyebrow">
                <span className="hero__eyebrow-line" />
                <span>{heroIsContinue ? '继续阅读 · CONTINUE' : '本期卷宗 · FEATURED FILE'}</span>
                <span className="hero__eyebrow-cat">
                  {CATEGORY_INFO[featured.category].label}
                </span>
              </div>
              <div className="hero__title-wrap">
                <h2 className="hero__title" id="hero-title">{featured.title}</h2>
              </div>
              <p className="hero__synopsis">
                {featured.synopsis
                  ? featured.synopsis
                  : '这卷档案没有留下提要。推开门，故事会自己开口。'}
              </p>
              <div className="hero__meta">
                <span><b>{featured.declaredEpisodes}</b> 幕</span>
                <span><b>{featured.declaredTrails}</b> 条小径</span>
                <span><b>{formatCompactNumber(featured.charCount)}</b> 字</span>
                <span>约 <b>{readingMinutes(featured.charCount, featured.lang)}</b> 分钟</span>
              </div>
              <div className="hero__actions">
                <button
                  className="btn btn--hero"
                  onClick={() => openChapter(featured.id)}
                  type="button"
                >
                  <span>{heroIsContinue ? '继续翻阅' : '翻开卷宗'}</span>
                  <IconArrowRight size={18} />
                </button>
                {heroIsContinue && typeof featuredProgress?.percent === 'number' && (
                  <span className="hero__progress-note">
                    上次读到 {Math.round(featuredProgress.percent * 100)}%
                  </span>
                )}
                {newIds.has(featured.id) && <Stamp tone="gold" className="hero__stamp">新收录</Stamp>}
              </div>
              <div className="hero__footnote">
                <span>{CATEGORY_INFO[featured.category].en}</span>
                <span>·</span>
                <span>{LANGUAGE_INFO[activeLang].native}</span>
              </div>
            </div>
            <div className="hero__art">
              <span className="hero__art-orbit hero__art-orbit--one" aria-hidden="true" />
              <span className="hero__art-orbit hero__art-orbit--two" aria-hidden="true" />
              <span className="hero__art-mark" aria-hidden="true">
                {CATEGORY_INFO[featured.category].mark}
              </span>
              <div className="hero__plate">
                <ArchivePlate category={featured.category} />
              </div>
              <div className="hero__art-caption">
                <span>ST. PAVLOV</span>
                <span>ARCHIVE DEPT.</span>
              </div>
            </div>
            <div className="hero__grain" aria-hidden="true" />
          </section>
        ) : (
          <section className="hero hero--empty">
            <div className="hero__copy">
              <div className="hero__eyebrow"><span>NO FILE</span></div>
              <h2 className="hero__title">这一格书架还空着</h2>
              <p className="hero__synopsis">换一个分类，或者去同步一份新的档案。</p>
            </div>
          </section>
        )}

        <section className="catalog" aria-labelledby="catalog-title">
          <div className="catalog__tabs-row">
            <div className="category-tabs" role="tablist" aria-label="卷宗分类">
              <button
                className={`category-tab ${category === 'all' ? 'is-active' : ''}`}
                onClick={() => setCategory('all')}
                role="tab"
                aria-selected={category === 'all'}
                type="button"
              >
                <span className="category-tab__numeral">ALL</span>
                <span className="category-tab__label">全部</span>
                <span className="category-tab__count">{counts.all}</span>
              </button>
              {CATEGORY_IDS.map((id) => (
                <button
                  key={id}
                  className={`category-tab ${categoryClass(id)} ${category === id ? 'is-active' : ''}`}
                  onClick={() => setCategory(id)}
                  role="tab"
                  aria-selected={category === id}
                  type="button"
                >
                  <span className="category-tab__numeral">{CATEGORY_INFO[id].numeral}</span>
                  <span className="category-tab__label">{CATEGORY_INFO[id].label}</span>
                  <span className="category-tab__count">{counts[id] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="catalog__head">
            <div className="catalog__title-wrap">
              <Kicker>{categoryEnglish}</Kicker>
              <h2 className="catalog__title" id="catalog-title">
                {categoryTitle}
                <span className="catalog__title-count">共 {sorted.length} 卷</span>
              </h2>
            </div>
            <div className="catalog__tools">
              <span className="catalog__hint">
                <IconRain size={14} /> 本地已存 · 离线可读
              </span>
              <label className="sort-select">
                <span>排序</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} aria-label="排序方式">
                  {(Object.keys(SORT_LABELS) as SortMode[]).map((key) => (
                    <option key={key} value={key}>{SORT_LABELS[key]}</option>
                  ))}
                </select>
                <IconChevronDown size={13} />
              </label>
            </div>
          </div>

          {sorted.length === 0 ? (
            <div className="catalog__empty">
              <IconArchive size={26} />
              <p>这一分类还没有收录剧情。</p>
            </div>
          ) : (
            <>
              <div className="chapter-grid" lang={locale}>
                {visible.map((chapter) => (
                  <ChapterCard
                    key={`${activeLang}:${chapter.id}`}
                    chapter={chapter}
                    progress={progressMap[chapterKey(activeLang, chapter.id)]}
                    isNew={newIds.has(chapter.id)}
                    onOpen={() => openChapter(chapter.id)}
                  />
                ))}
              </div>
              {hasMore && (
                <div className="catalog__more">
                  <button
                    className="btn btn--load"
                    onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                    type="button"
                  >
                    继续翻阅
                    <span>还有 {sorted.length - visible.length} 卷</span>
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <DecoDivider className="library__divider" />

        <footer className="library-footer">
          <div className="library-footer__brand">
            <Emblem size={26} />
            <span>暴雨档案 <i>STORM ARCHIVE</i></span>
          </div>
          <p>
            非官方同人剧情查阅器。剧情文本整理自{' '}
            <a
              href="https://github.com/Ayanami0312/Reverse1999-Story-Compendium"
              target="_blank"
              rel="noreferrer noopener"
            >
              Ayanami0312 / Reverse1999-Story-Compendium
            </a>
            ，《重返未来：1999》的名称、角色、剧情文本及相关内容的权利归其各自权利人所有。
          </p>
          <p className="library-footer__meta">
            <span>当前档案 {originLabel} · 提交 {packCommitShort}</span>
            <span>拉取于 {formatDate(pack.fetchedAt, true)}</span>
            {seedIndex?.seeds?.[activeLang] && !update && (
              <span>也可离线使用</span>
            )}
          </p>
        </footer>
      </div>
    </div>
  );
}
