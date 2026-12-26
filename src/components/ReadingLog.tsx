import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteBookmark,
  getAllBookmarks,
  toggleFavorite,
} from '../core/db';
import {
  formatDateTime,
  formatRelativeTime,
} from '../core/format';
import type { BookmarkRecord, ProgressRecord } from '../core/types';
import { CATEGORY_INFO, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { useToast } from '../state/ToastContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { ArchivePlate } from './ArchivePlate';
import {
  IconStar,
  IconStarFilled,
  IconTrash,
} from './Icons';
import { Ticket } from './Ticket';

type LogFilter = 'reading' | 'finished' | 'favorites' | 'all';

const FILTERS: Array<{ id: LogFilter; label: string }> = [
  { id: 'reading', label: '在读' },
  { id: 'finished', label: '已读完' },
  { id: 'favorites', label: '收藏' },
  { id: 'all', label: '全部' },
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
  const [onlyValid, setOnlyValid] = useState(false);
  const bookmarkValid = (bookmark: BookmarkRecord): boolean =>
    Boolean(packs[bookmark.lang]?.chapters.some((chapter) => chapter.id === bookmark.chapterId));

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

  if (counts.all === 0 && bookmarks.length === 0) {
    return (
      <div className="library-sheet log-sheet blank-page">
        <div className="blank-page__ghost" aria-hidden="true">Empty</div>
        <h1>还没有阅读记录。</h1>
        <p>翻开任意一卷，读到哪里会自动记下来，只存在这台设备上。</p>
        <div className="blank-page__actions">
          <Ticket label="去档案室" stub="选一卷" onClick={() => navigate('#/')} />
        </div>
      </div>
    );
  }

  return (
    <div className="library-sheet log-sheet">
      <section className="log-files" aria-labelledby="log-files-title">
        <h1 id="log-files-title">阅读记录</h1>
        <div className="category-tabs" role="tablist" aria-label="筛选记录">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              className={`category-tab ${filter === item.id ? 'is-active' : ''}`}
              onClick={() => setFilter(item.id)}
              role="tab"
              aria-selected={filter === item.id}
              type="button"
            >
              {item.label}
              <i>{counts[item.id]}</i>
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="log-empty">这里还没有记录。</p>
        ) : (
          <ul className="log-list">
            {visible.map((record) => {
              const chapter = packs[record.lang]!.chapters.find((item) => item.id === record.chapterId)!;
              return (
                <li className="log-file" key={record.key}>
                  <button className="log-file__main" onClick={() => openRecord(record)} type="button">
                    <ArchivePlate volume={chapter} />
                    <span className="log-file__content">
                      <strong className="log-file__title" lang={LANGUAGE_INFO[record.lang].htmlLang}>
                        {record.chapterTitle}
                      </strong>
                      <span className="log-file__kicker">
                        {CATEGORY_INFO[record.category].label} · {LANGUAGE_INFO[record.lang].native} · {formatRelativeTime(record.updatedAt)}
                      </span>
                    </span>
                    <span className="log-file__state">
                      {record.finished
                        ? '已读完'
                        : record.percent > 0.002
                          ? `第 ${record.episodeIndex + 1} 幕，共 ${chapter.declaredEpisodes} 幕`
                          : '未读'}
                    </span>
                  </button>
                  <button
                    className={`log-file__fav icon-btn ${record.favorite ? 'is-on' : ''}`}
                    onClick={() => void onToggleFavorite(record)}
                    aria-label={record.favorite ? '取消收藏' : '收藏'}
                    title={record.favorite ? '取消收藏' : '收藏'}
                    type="button"
                  >
                    {record.favorite ? <IconStarFilled size={18} /> : <IconStar size={18} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="log-bookmarks" aria-labelledby="log-bookmarks-title">
        <div className="log-bookmarks__head">
          <h2 id="log-bookmarks-title">书签</h2>
          {bookmarks.some((bookmark) => !bookmarkValid(bookmark)) && (
            <button
              className="plain-btn"
              onClick={() => setOnlyValid((value) => !value)}
              aria-pressed={onlyValid}
              type="button"
            >
              {onlyValid ? '显示全部书签' : '只看能打开的'}
            </button>
          )}
        </div>
        {bookmarks.length === 0 ? (
          <p className="log-empty">
            还没有书签。
            <span className="for-keys">读到想留下的句子，按 <kbd>B</kbd>。</span>
            <span className="for-touch">读到想留下的句子，点一下“书签”。</span>
          </p>
        ) : (
          <ul className="log-list">
            {bookmarks.filter((bookmark) => !onlyValid || bookmarkValid(bookmark)).map((bookmark) => {
              const valid = bookmarkValid(bookmark);
              return (
                <li className="log-bookmark" key={bookmark.id}>
                  <button
                    className="log-bookmark__main"
                    onClick={() => openBookmark(bookmark)}
                    disabled={!valid}
                    type="button"
                  >
                    <span className="log-bookmark__excerpt" lang={LANGUAGE_INFO[bookmark.lang].htmlLang}>
                      {bookmark.excerpt}
                    </span>
                    <span className="log-bookmark__from">
                      {bookmark.chapterTitle}，{bookmark.episodeTitle} · {formatRelativeTime(bookmark.createdAt)}
                      {!valid && <em>这个语种已不在本地，暂时打不开</em>}
                    </span>
                  </button>
                  <button
                    className="log-bookmark__delete icon-btn"
                    onClick={() => void onDeleteBookmark(bookmark)}
                    aria-label="删除书签"
                    title={`删除（${formatDateTime(bookmark.createdAt)} 添加）`}
                    type="button"
                  >
                    <IconTrash size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="log-footer">记录与书签只存在这台设备上，可在“设置”的“本地数据”里清除。</p>
    </div>
  );
}
