import { useEffect, useRef, type CSSProperties } from 'react';
import { formatDateTime, formatRelativeTime } from '../core/format';
import {
  readerCssVars,
  readerDataAttrs,
  type ReaderSettings,
} from '../core/preferences';
import type {
  BookmarkRecord,
  Lang,
  ParsedChapter,
  TrailDoc,
} from '../core/types';
import { CloseButton } from './Modal';
import { StoryBlocks } from './StoryBlocks';
import {
  IconArrowRight,
  IconBookmark,
  IconBookmarkFilled,
  IconPlus,
  IconTrash,
  IconTrail,
} from './Icons';

interface BookmarksDrawerProps {
  bookmarks: BookmarkRecord[];
  chapterTitle: string;
  chapterSubtitle: string;
  onClose: () => void;
  onAdd: () => void;
  onJump: (bookmark: BookmarkRecord) => void;
  onDelete: (bookmark: BookmarkRecord) => void;
  adding?: boolean;
}

export function BookmarksDrawer({
  bookmarks,
  chapterTitle,
  chapterSubtitle,
  onClose,
  onAdd,
  onJump,
  onDelete,
  adding = false,
}: BookmarksDrawerProps) {
  return (
    <div className="drawer-layer">
      <div className="drawer-layer__backdrop" onClick={onClose} />
      <aside className="side-drawer bookmarks-drawer" role="dialog" aria-modal="true" aria-label="本章书签">
        <header className="side-drawer__head">
          <div>
            <span className="side-drawer__kicker">BOOKMARKS OF THIS FILE</span>
            <h2>本章书签</h2>
            <p className="side-drawer__sub">{chapterSubtitle}</p>
          </div>
          <CloseButton onClick={onClose} label="关闭书签" />
        </header>
        <div className="side-drawer__body">
          <button className="bookmark-add" onClick={onAdd} disabled={adding} type="button">
            <span className="bookmark-add__icon"><IconBookmark size={18} /></span>
            <span>
              <strong>{adding ? '正在夹入……' : '在当前位置夹入书签'}</strong>
              <small>书签会记住你正在读的那一幕、那一段。</small>
            </span>
            <IconPlus size={17} />
          </button>

          {bookmarks.length === 0 ? (
            <div className="drawer-empty">
              <IconBookmark size={30} />
              <h3>这卷书里还没有书签</h3>
              <p>读到舍不得跳过的句子时，就把它夹在这里。</p>
            </div>
          ) : (
            <ul className="bookmark-list">
              {bookmarks.map((bookmark, index) => (
                <li className="bookmark-item" key={bookmark.id}>
                  <button
                    className="bookmark-item__main"
                    onClick={() => onJump(bookmark)}
                    type="button"
                  >
                    <span className="bookmark-item__index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="bookmark-item__content">
                      <span className="bookmark-item__ep">
                        <IconBookmarkFilled size={12} />
                        {bookmark.episodeTitle}
                      </span>
                      <span className="bookmark-item__excerpt">{bookmark.excerpt}</span>
                      <span className="bookmark-item__date" title={formatDateTime(bookmark.createdAt)}>
                        {formatRelativeTime(bookmark.createdAt)} · 夹入
                      </span>
                    </span>
                    <IconArrowRight size={15} />
                  </button>
                  <button
                    className="bookmark-item__delete icon-btn"
                    onClick={() => onDelete(bookmark)}
                    aria-label="删除书签"
                    title="删除这枚书签"
                    type="button"
                  >
                    <IconTrash size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="side-drawer__foot">
          <span>{bookmarks.length} 枚书签</span>
          <button className="btn btn--small btn--primary" onClick={onClose} type="button">继续阅读</button>
        </footer>
      </aside>
    </div>
  );
}

interface TrailsDrawerProps {
  doc: ParsedChapter;
  lang: Lang;
  languageLabel: string;
  focusEpisodeId: string | null;
  settings: ReaderSettings;
  highlight?: string;
  onClose: () => void;
  onJumpEpisode: (episodeId: string) => void;
}

export function TrailsDrawer({
  doc,
  lang,
  languageLabel,
  focusEpisodeId,
  settings,
  highlight,
  onClose,
  onJumpEpisode,
}: TrailsDrawerProps) {
  const focusGroupRef = useRef<HTMLElement>(null);
  const style = readerCssVars(settings) as CSSProperties;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      focusGroupRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusEpisodeId]);

  const episodesWithTrails = doc.episodes
    .map((episode, index) => ({ episode, index }))
    .filter(({ episode }) => episode.trails.length > 0);
  return (
    <div className="drawer-layer">
      <div className="drawer-layer__backdrop" onClick={onClose} />
      <aside
        className="side-drawer trails-drawer reader-surface"
        style={style}
        {...readerDataAttrs(settings)}
        data-lang={lang}
        role="dialog"
        aria-modal="true"
        aria-label="本章小径"
      >
        <header className="side-drawer__head">
          <div>
            <span className="side-drawer__kicker">TRAILS OF THIS FILE</span>
            <h2>本章小径</h2>
            <p className="side-drawer__sub">
              {doc.trailCount} 条小径 · {languageLabel} · {doc.episodes.length} 幕正文
            </p>
          </div>
          <CloseButton onClick={onClose} label="关闭小径" />
        </header>
        <div className="side-drawer__body trails-drawer__body">
          {episodesWithTrails.length === 0 ? (
            <div className="drawer-empty">
              <IconTrail size={30} />
              <h3>这卷档案没有附小径</h3>
              <p>有些故事只在正文里。去下一卷看看吧。</p>
            </div>
          ) : (
            episodesWithTrails.map(({ episode, index }) => (
              <section
                className="trail-group"
                key={episode.id}
                ref={episode.id === focusEpisodeId ? focusGroupRef : undefined}
                data-trail-focus={episode.id === focusEpisodeId ? 'true' : undefined}
              >
                <button
                  className="trail-group__head"
                  onClick={() => onJumpEpisode(episode.id)}
                  type="button"
                  title={`跳到第 ${index + 1} 幕正文`}
                >
                  <span className="trail-group__title">{episode.title}</span>
                  <span className="trail-group__count">{episode.trails.length} 条</span>
                </button>
                {episode.trails.map((trail, trailIndex) => (
                  <TrailSheet
                    key={trail.id}
                    trail={trail}
                    episodeIndex={index}
                    trailIndex={trailIndex}
                    defaultOpen={episode.id === focusEpisodeId && trailIndex === 0}
                    highlight={highlight}
                  />
                ))}
              </section>
            ))
          )}
        </div>
        <footer className="side-drawer__foot trails-drawer__foot">
          <span>小径来自上游档案例的 Trail 收录</span>
          <button className="btn btn--small btn--primary" onClick={onClose} type="button">回到正文</button>
        </footer>
      </aside>
    </div>
  );
}

function TrailSheet({
  trail,
  episodeIndex,
  trailIndex,
  defaultOpen,
  highlight,
}: {
  trail: TrailDoc;
  episodeIndex: number;
  trailIndex: number;
  defaultOpen: boolean;
  highlight?: string;
}) {
  return (
    <details className="trail-sheet" open={defaultOpen || undefined}>
      <summary className="trail-sheet__summary">
        <span className="trail-sheet__mark" aria-hidden="true">
          <IconTrail size={15} />
        </span>
        <span className="trail-sheet__title">{trail.title}</span>
        <span className="trail-sheet__fold" aria-hidden="true" />
      </summary>
      <div className="trail-sheet__body">
        {trail.meta.length > 0 && (
          <div className="trail-meta">
            {trail.meta.map((meta, metaIndex) => (
              <span className="trail-meta__item" key={`${meta.label}-${metaIndex}`}>
                <em>{meta.label}</em>
                <span>{meta.value.replace(/`/g, '')}</span>
              </span>
            ))}
          </div>
        )}
        <StoryBlocks
          blocks={trail.blocks}
          highlight={highlight}
          keyPrefix={`trail-${episodeIndex}-${trailIndex}`}
        />
      </div>
    </details>
  );
}
