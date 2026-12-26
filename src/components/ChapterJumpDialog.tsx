import { useEffect, useMemo, useRef, useState } from 'react';
import { categoryClass, shorten } from '../core/format';
import type { CategoryId, Lang, PackManifest } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGUAGE_INFO } from '../core/types';
import { CloseButton, Modal } from './Modal';
import { IconArrowRight, IconClose, IconSearch } from './Icons';

type JumpCategory = CategoryId | 'all';

interface ChapterJumpDialogProps {
  pack: PackManifest;
  lang: Lang;
  currentChapterId: string;
  onClose: () => void;
  onJump: (chapterId: string) => void;
}

export function ChapterJumpDialog({
  pack,
  lang,
  currentChapterId,
  onClose,
  onJump,
}: ChapterJumpDialogProps) {
  const [category, setCategory] = useState<JumpCategory>('all');
  const [query, setQuery] = useState('');
  const currentRef = useRef<HTMLButtonElement>(null);
  const trimmed = query.trim().toLowerCase();

  const chapters = useMemo(
    () => [...pack.chapters].sort((a, b) => a.order - b.order),
    [pack.chapters],
  );
  const counts = useMemo(() => {
    const next: Record<JumpCategory, number> = {
      all: chapters.length,
      mainline: 0,
      activity: 0,
      character: 0,
      anecdote: 0,
      other: 0,
      trails: 0,
    };
    for (const chapter of chapters) next[chapter.category] += 1;
    return next;
  }, [chapters]);
  const categoryOptions = CATEGORY_IDS.filter((item) => counts[item] > 0);
  const filtered = useMemo(
    () =>
      chapters.filter((chapter) => {
        if (category !== 'all' && chapter.category !== category) return false;
        if (!trimmed) return true;
        return (
          chapter.title.toLowerCase().includes(trimmed) ||
          chapter.synopsis.toLowerCase().includes(trimmed) ||
          chapter.id.toLowerCase().includes(trimmed)
        );
      }),
    [category, chapters, trimmed],
  );
  const groups = useMemo(
    () =>
      CATEGORY_IDS.map((id) => ({
        category: id,
        chapters: filtered.filter((chapter) => chapter.category === id),
      })).filter((group) => group.chapters.length > 0),
    [filtered],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      currentRef.current?.scrollIntoView({ block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Modal onClose={onClose} className="jump-modal" labelledBy="jump-title">
      <header className="jump-modal__head">
        <div>
          <span className="modal-kicker">CHAPTER DIRECTORY · {LANGUAGE_INFO[lang].label}</span>
          <h2 id="jump-title">跨卷跳转</h2>
          <p>从主线、活动剧情到角色、轶事、其他剧情与独立小径，可以直接跳到当前语种的任意一卷。</p>
        </div>
        <CloseButton onClick={onClose} label="关闭跨卷跳转" />
      </header>

      <div className="jump-modal__tools">
        <label className="jump-search">
          <IconSearch size={16} />
          <input
            type="search"
            data-autofocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索卷名或提要……"
            aria-label="搜索卷宗"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="清空搜索" type="button">
              <IconClose size={14} />
            </button>
          )}
        </label>
      </div>

      <div className="jump-cats" role="tablist" aria-label="按分类筛选卷宗">
        <button
          className={`jump-cat ${category === 'all' ? 'is-active' : ''}`}
          onClick={() => setCategory('all')}
          role="tab"
          aria-selected={category === 'all'}
          type="button"
        >
          <span>全部</span>
          <b>{counts.all}</b>
        </button>
        {categoryOptions.map((item) => (
          <button
            key={item}
            className={`jump-cat ${categoryClass(item)} ${category === item ? 'is-active' : ''}`}
            onClick={() => setCategory(item)}
            role="tab"
            aria-selected={category === item}
            type="button"
          >
            <i aria-hidden="true">{CATEGORY_INFO[item].mark}</i>
            <span>{CATEGORY_INFO[item].label}</span>
            <b>{counts[item]}</b>
          </button>
        ))}
      </div>

      <div className="jump-modal__body">
        {groups.length === 0 ? (
          <div className="jump-empty">
            <IconSearch size={28} />
            <h3>目录里没有找到这卷</h3>
            <p>换一个关键词，或者切换到「全部」分类再看。</p>
          </div>
        ) : (
          groups.map((group) => (
            <section
              className={`jump-group ${categoryClass(group.category)}`}
              key={group.category}
              aria-labelledby={`jump-group-${group.category}`}
            >
              <header className="jump-group__head">
                <span className="jump-group__mark" aria-hidden="true">
                  {CATEGORY_INFO[group.category].mark}
                </span>
                <h3 id={`jump-group-${group.category}`}>{CATEGORY_INFO[group.category].label}</h3>
                <em>{CATEGORY_INFO[group.category].en}</em>
                <span className="jump-group__count">{group.chapters.length} 卷</span>
              </header>
              <ul className="jump-list">
                {group.chapters.map((chapter) => {
                  const current = chapter.id === currentChapterId;
                  return (
                    <li key={chapter.id}>
                      <button
                        className={`jump-item ${current ? 'is-current' : ''}`}
                        ref={current ? currentRef : undefined}
                        onClick={() => onJump(chapter.id)}
                        aria-current={current ? 'page' : undefined}
                        type="button"
                      >
                        <span className="jump-item__main">
                          <span className="jump-item__title">{chapter.title}</span>
                          <span className="jump-item__meta">
                            {chapter.declaredEpisodes} 幕
                            <i aria-hidden="true">·</i>
                            {chapter.declaredTrails} 条小径
                            {chapter.synopsis && (
                              <>
                                <i aria-hidden="true">·</i>
                                <span className="jump-item__synopsis">{shorten(chapter.synopsis, 52)}</span>
                              </>
                            )}
                          </span>
                        </span>
                        {current ? (
                          <span className="jump-item__badge">当前阅读</span>
                        ) : (
                          <IconArrowRight size={15} className="jump-item__arrow" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      <footer className="jump-modal__foot">
        <span>{filtered.length} / {chapters.length} 卷 · {LANGUAGE_INFO[lang].native}</span>
        <span><kbd>Esc</kbd> 关闭</span>
      </footer>
    </Modal>
  );
}
