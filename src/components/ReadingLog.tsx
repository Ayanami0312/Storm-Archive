import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteBookmark,
  getAllBookmarks,
  toggleFavorite,
} from '../core/db';
import {
  categoryClass,
  formatDateTime,
  formatRelativeTime,
} from '../core/format';
import type { BookmarkRecord, ProgressRecord } from '../core/types';
import { CATEGORY_INFO, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { Kicker, Stamp } from './Artifacts';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBookOpen,
  IconBookmark,
  IconBookmarkFilled,
  IconCheck,
  IconHistory,
  IconStar,
  IconStarFilled,
  IconTrash,
} from './Icons';

type LogFilter = 'reading' | 'finished' | 'favorites' | 'all';

const FILTERS: Array<{ id: LogFilter; label: string; en: string }> = [
  { id: 'reading', label: '在读', en: 'READING' },
  { id: 'finished', label: '已读完', en: 'FINISHED' },
  { id: 'favorites', label: '收藏', en: 'STARRED' },
  { id: 'all', label: '全部', en: 'ALL' },
];

function recordMatches(record: ProgressRecord, filter: LogFilter): boolean {
  const hasProgress = record.percent > 0.002 || record.finished || record.favorite;
  if (!hasProgress) return false;
  if (filter === 'reading') return !record.finished && record.percent > 0.002;
  if (filter === 'finished') return record.finished;
  if (filter === 'favorites') return record.favorite;
  return true;
}

export function ReadingLog() {
  const { packs, progressMap, refreshProgress } = useArchive();
  const { notify } = useToast();
  const [filter, setFilter] = useState<LogFilter>('reading');
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [bookmarkFilter, setBookmarkFilter] = useState<'all' | 'valid'>('all');

  const loadBookmarks = useCallback(async () => {
    try {
      setBookmarks(await getAllBookmarks());
    } catch {
      setBookmarks([]);
    }
  }, []);

  useEffect(() => {
    void loadBookmarks();
  }, [loadBookmarks]);

  const records = useMemo(() => {
    return Object.values(progressMap)
      .filter((record) => {
        const pack = packs[record.lang];
        return Boolean(pack?.chapters.some((chapter) => chapter.id === record.chapterId));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [packs, progressMap]);

  const counts = useMemo(
    () => ({
      reading: records.filter((record) => recordMatches(record, 'reading')).length,
      finished: records.filter((record) => recordMatches(record, 'finished')).length,
      favorites: records.filter((record) => recordMatches(record, 'favorites')).length,
      all: records.filter((record) => recordMatches(record, 'all')).length,
    }),
    [records],
  );

  useEffect(() => {
    if (filter === 'reading' && counts.reading === 0 && counts.all > 0) {
      setFilter(counts.favorites > 0 ? 'favorites' : counts.finished > 0 ? 'finished' : 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts.reading, counts.all]);

  const visible = records.filter((record) => recordMatches(record, filter));
  const bookmarkValid = (bookmark: BookmarkRecord): boolean =>
    Boolean(packs[bookmark.lang]?.chapters.some((chapter) => chapter.id === bookmark.chapterId));
  const visibleBookmarks = bookmarks.filter((bookmark) => bookmarkFilter === 'all' || bookmarkValid(bookmark));

  const onToggleFavorite = async (record: ProgressRecord) => {
    try {
      const next = await toggleFavorite(record.lang, record.chapterId, {
        title: record.chapterTitle,
        category: record.category,
      });
      await refreshProgress();
      notify(next.favorite ? '已加入收藏' : '已取消收藏', 'success');
    } catch {
      notify('无法写入收藏', 'error');
    }
  };

  const onDeleteBookmark = async (bookmark: BookmarkRecord) => {
    try {
      await deleteBookmark(bookmark.id);
      setBookmarks((current) => current.filter((item) => item.id !== bookmark.id));
      notify('已删除书签', 'info');
    } catch {
      notify('无法删除书签', 'error');
    }
  };

  const openRecord = (record: ProgressRecord) => {
    navigate(readRoute(record.lang, record.chapterId));
  };

  const openBookmark = (bookmark: BookmarkRecord) => {
    if (!bookmarkValid(bookmark)) return;
    navigate(
      readRoute(bookmark.lang, bookmark.chapterId, {
        ep: bookmark.episodeId,
        block: bookmark.blockIndex,
      }),
    );
  };

  return (
    <div className="library log-page">
      <div className="library-sheet log-sheet">
        <header className="masthead masthead--log">
          <div className="masthead__brand">
            <Kicker>READING LOG · PERSONAL ARCHIVE</Kicker>
            <h1 className="masthead__title">
              <span>阅览记录</span>
              <em>READING LOG</em>
            </h1>
            <p className="masthead__tagline">读过的故事，会留下折痕。</p>
          </div>
          <div className="masthead__side masthead__side--log">
            <button className="btn btn--ghost-dark" onClick={() => navigate('#/')} type="button">
              <IconArrowLeft size={16} /> 返回档案室
            </button>
          </div>
        </header>
        <div className="dateline">
          <span className="dateline__left">
            <span>PERSONAL RECORD</span>
            <i />
            <span>{records.length} 卷有阅读痕迹</span>
            <i />
            <span>{bookmarks.length} 枚书签</span>
          </span>
          <span className="dateline__motto">“把故事读完，是对作者最好的回礼。”</span>
          <span className="dateline__right">仅保存在本机</span>
        </div>

        <div className="log-stats">
          <div className="log-stat">
            <span className="log-stat__num">{counts.reading}</span>
            <span className="log-stat__label">正在读</span>
            <small>READING</small>
          </div>
          <div className="log-stat">
            <span className="log-stat__num">{counts.finished}</span>
            <span className="log-stat__label">已读完</span>
            <small>FINISHED</small>
          </div>
          <div className="log-stat">
            <span className="log-stat__num">{counts.favorites}</span>
            <span className="log-stat__label">收藏</span>
            <small>STARRED</small>
          </div>
          <div className="log-stat">
            <span className="log-stat__num">{bookmarks.length}</span>
            <span className="log-stat__label">书签</span>
            <small>BOOKMARKS</small>
          </div>
        </div>

        <div className="log-layout">
          <section className="log-files" aria-labelledby="log-files-title">
            <div className="log-section-head">
              <div>
                <Kicker>YOUR FILES</Kicker>
                <h2 id="log-files-title">卷宗</h2>
              </div>
              <div className="log-filters" role="tablist" aria-label="筛选卷宗">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    className={`log-filter ${filter === item.id ? 'is-active' : ''}`}
                    onClick={() => setFilter(item.id)}
                    role="tab"
                    aria-selected={filter === item.id}
                    type="button"
                  >
                    {item.label}
                    <span>{counts[item.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="log-empty">
                <IconBookOpen size={34} />
                <h3>这一格还没有故事</h3>
                <p>去档案室翻开一卷吧，读过的章节会自动留下进度与折痕。</p>
                <button className="btn btn--small btn--primary" onClick={() => navigate('#/')} type="button">
                  去档案室
                </button>
              </div>
            ) : (
              <ul className="log-file-list">
                {visible.map((record) => {
                  const chapter = packs[record.lang]?.chapters.find((item) => item.id === record.chapterId);
                  const percent = Math.round(record.percent * 100);
                  return (
                    <li className={`log-file ${categoryClass(record.category)}`} key={record.key}>
                      <button className="log-file__main" onClick={() => openRecord(record)} type="button">
                        <span className="log-file__mark" aria-hidden="true">
                          {CATEGORY_INFO[record.category].mark}
                        </span>
                        <span className="log-file__content">
                          <span className="log-file__kicker">
                            {CATEGORY_INFO[record.category].label} · {LANGUAGE_INFO[record.lang].native}
                          </span>
                          <strong className="log-file__title">{record.chapterTitle}</strong>
                          <span className="log-file__meta">
                            {chapter ? `${chapter.declaredEpisodes} 幕 · ${chapter.declaredTrails} 条小径 · ` : ''}
                            {record.episodeIndex + 1 > 0 ? `第 ${record.episodeIndex + 1} 幕` : '卷首'} · {formatRelativeTime(record.updatedAt)}
                          </span>
                          <span className="log-file__progress">
                            <span className="log-file__track"><i style={{ width: `${Math.max(2, percent)}%` }} /></span>
                            <span className="log-file__percent">{record.finished ? '已读完' : `${percent}%`}</span>
                          </span>
                        </span>
                        {record.finished && (
                          <span className="log-file__stamp">
                            <IconCheck size={13} /> 已阅
                          </span>
                        )}
                        <span className="log-file__arrow" aria-hidden="true">
                          <IconArrowRight size={17} />
                        </span>
                      </button>
                      <button
                        className={`log-file__fav icon-btn ${record.favorite ? 'is-on' : ''}`}
                        onClick={() => void onToggleFavorite(record)}
                        aria-label={record.favorite ? '取消收藏' : '收藏'}
                        title={record.favorite ? '取消收藏' : '收藏这卷档案'}
                        type="button"
                      >
                        {record.favorite ? <IconStarFilled size={17} /> : <IconStar size={17} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="log-bookmarks" aria-labelledby="log-bookmarks-title">
            <div className="log-section-head">
              <div>
                <Kicker>BOOKMARKS</Kicker>
                <h2 id="log-bookmarks-title">书签</h2>
              </div>
              <div className="log-bookmark-toggle">
                <button
                  className={bookmarkFilter === 'all' ? 'is-active' : ''}
                  onClick={() => setBookmarkFilter('all')}
                  type="button"
                >
                  全部
                </button>
                <button
                  className={bookmarkFilter === 'valid' ? 'is-active' : ''}
                  onClick={() => setBookmarkFilter('valid')}
                  type="button"
                >
                  可打开
                </button>
              </div>
            </div>

            {visibleBookmarks.length === 0 ? (
              <div className="log-empty log-empty--bookmark">
                <IconBookmark size={30} />
                <h3>{bookmarks.length === 0 ? '还没有夹过书签' : '没有符合条件的书签'}</h3>
                <p>在阅读器里读到喜欢的段落时，按 B 键或打开「书签」，就可以把它夹在这里。</p>
              </div>
            ) : (
              <ul className="log-bookmark-list">
                {visibleBookmarks.map((bookmark) => {
                  const valid = bookmarkValid(bookmark);
                  return (
                    <li className="log-bookmark" key={bookmark.id}>
                      <button
                        className="log-bookmark__main"
                        onClick={() => openBookmark(bookmark)}
                        disabled={!valid}
                        type="button"
                      >
                        <span className="log-bookmark__top">
                          <span className={`log-bookmark__cat ${categoryClass(bookmark.category)}`}>
                            <IconBookmarkFilled size={12} />
                            {LANGUAGE_INFO[bookmark.lang].short} · {CATEGORY_INFO[bookmark.category].label}
                          </span>
                          <span className="log-bookmark__date">{formatRelativeTime(bookmark.createdAt)}</span>
                        </span>
                        <strong>{bookmark.chapterTitle}</strong>
                        <span className="log-bookmark__ep">{bookmark.episodeTitle}</span>
                        <span className="log-bookmark__excerpt">{bookmark.excerpt}</span>
                        {!valid && <span className="log-bookmark__invalid">所在语种档案已被移除</span>}
                      </button>
                      <button
                        className="log-bookmark__delete icon-btn"
                        onClick={() => void onDeleteBookmark(bookmark)}
                        aria-label="删除书签"
                        title={`夹入于 ${formatDateTime(bookmark.createdAt)} · 点击删除`}
                        type="button"
                      >
                        <IconTrash size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>

        <footer className="log-footer">
          <span><IconHistory size={15} /> 阅读记录按最近翻阅时间排序</span>
          <Stamp tone="ink">LOCAL ONLY</Stamp>
          <span>清除记录可在「设置 → 本地数据」中完成</span>
        </footer>
      </div>
    </div>
  );
}
