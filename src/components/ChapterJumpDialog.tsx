import { useEffect, useMemo, useRef, useState } from 'react';
import { stripInlineMarkup } from '../core/converter';
import { eraOf } from '../core/eras';
import type { CategoryId, Lang, PackManifest } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGUAGE_INFO } from '../core/types';
import { CloseButton, Modal } from './Modal';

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
    <Modal onClose={onClose} className="sheet jump-modal" labelledBy="jump-title">
      <CloseButton onClick={onClose} label="关闭" />
      <header className="sheet__head">
        <div className="jump-modal__title">
          <h2 id="jump-title">换一卷</h2>
          <input
            type="search"
            className="ink-input"
            data-autofocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="卷名或提要"
            aria-label="按卷名或提要查找"
            spellCheck={false}
          />
        </div>
        <div className="category-tabs" role="tablist" aria-label="按分类筛选">
          <button
            className={`category-tab ${category === 'all' ? 'is-active' : ''}`}
            onClick={() => setCategory('all')}
            role="tab"
            aria-selected={category === 'all'}
            type="button"
          >
            全部<i>{counts.all}</i>
          </button>
          {categoryOptions.map((item) => (
            <button
              key={item}
              className={`category-tab ${category === item ? 'is-active' : ''}`}
              onClick={() => setCategory(item)}
              role="tab"
              aria-selected={category === item}
              type="button"
            >
              {CATEGORY_INFO[item].label}<i>{counts[item]}</i>
            </button>
          ))}
        </div>
      </header>

      <div className="sheet__body">
        {groups.length === 0 ? (
          <div className="sheet-blank">
            <h3>没有找到这一卷。</h3>
            <p>换一个词，或者在“全部”里再找。</p>
          </div>
        ) : (
          groups.map((group) => (
            <section className="jump-group" key={group.category} aria-labelledby={`jump-group-${group.category}`}>
              <h3 id={`jump-group-${group.category}`}>{CATEGORY_INFO[group.category].label}</h3>
              <ul>
                {group.chapters.map((chapter) => {
                  const current = chapter.id === currentChapterId;
                  const era = eraOf(chapter);
                  const line = stripInlineMarkup(era?.line ?? chapter.synopsis).replace(/\s+/g, ' ').trim();
                  return (
                    <li key={chapter.id}>
                      <button
                        className={`jump-item ${current ? 'is-current' : ''}`}
                        ref={current ? currentRef : undefined}
                        onClick={() => onJump(chapter.id)}
                        aria-current={current ? 'page' : undefined}
                        type="button"
                      >
                        {era && <i>{era.year}</i>}
                        <span>
                          <strong>{chapter.title}</strong>
                          <small>{current ? '正在读' : line || `${chapter.declaredEpisodes} 幕`}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      <footer className="sheet__foot">
        <span>{LANGUAGE_INFO[lang].native}，{filtered.length === chapters.length ? '' : `${filtered.length} / `}{chapters.length} 卷</span>
        <span className="for-keys">Esc 关闭</span>
      </footer>
    </Modal>
  );
}
