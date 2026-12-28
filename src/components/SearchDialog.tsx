import { useEffect, useMemo, useRef, useState } from 'react';
import { openSearch, type SearchSession } from '../core/background';
import { eraOf } from '../core/eras';
import { formatCompactNumber } from '../core/format';
import type { SearchHit } from '../core/search';
import type { CategoryId, Lang } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { IconChevronDown } from './Icons';
import { CloseButton, Modal } from './Modal';

const SUGGESTIONS: Record<Lang, string[]> = {
  'zh-CN': ['维尔汀', '暴雨', '小径', '芝加哥', '星锑', '孤独之歌'],
  'zh-TW': ['維爾汀', '暴雨', '小徑', '芝加哥', '星銻', '孤獨之歌'],
  en: ['Vertin', 'Storm', 'Trail', 'Chicago', 'APPLe', 'Sonetto'],
  ja: ['ヴェルティン', '嵐', '小径', 'シカゴ', 'APPLe', 'ソネット'],
  ko: ['버틴', '폭풍', '트레일', '시카고', 'APPLe', '소네트'],
};

const FIELD_LABEL: Record<SearchHit['matchField'], string> = {
  title: '标题',
  episode: '幕名',
  content: '正文',
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightSnippet({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(trimmed)})`, 'gi'));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="search-hit__mark">{part}</mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { packs, activeLang } = useArchive();
  const installed = useMemo(() => LANGS.filter((lang) => Boolean(packs[lang])), [packs]);
  const [scopeLang, setScopeLang] = useState<Lang>(
    packs[activeLang] ? activeLang : installed[0] ?? activeLang,
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [langOpen, setLangOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const sessionRef = useRef<SearchSession | null>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (packs[activeLang]) setScopeLang(activeLang);
  }, [activeLang, packs]);

  useEffect(() => {
    const session = openSearch(scopeLang);
    sessionRef.current = session;
    return () => session.close();
    // One session per dialog; it follows the language of each query by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(event.target as Node)) setLangOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const pack = packs[scopeLang];
  const trimmed = query.trim();

  useEffect(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (!trimmed || !pack) {
      setHits([]);
      setSearching(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setError(null);
    timerRef.current = window.setTimeout(async () => {
      try {
        const results = (await sessionRef.current?.find(scopeLang, trimmed)) ?? [];
        if (cancelled) return;
        setHits(results);
        setSelected(0);
      } catch (err) {
        if (!cancelled) {
          setHits([]);
          setError(err instanceof Error ? err.message : '检索失败');
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 170);
    return () => {
      cancelled = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [trimmed, scopeLang, pack]);

  const filtered = useMemo(
    () => (category === 'all' ? hits : hits.filter((hit) => hit.record.category === category)),
    [hits, category],
  );

  useEffect(() => {
    setSelected(0);
  }, [category, filtered.length, scopeLang]);

  const openHit = (hit: SearchHit) => {
    if (!trimmed) return;
    navigate(
      readRoute(scopeLang, hit.record.chapterId, {
        ep: hit.episodeId,
        q: trimmed,
      }),
    );
    onClose();
  };

  /** Keep the arrow-key choice in view; the mouse never needs this. */
  const revealSelected = () => {
    requestAnimationFrame(() => selectedRef.current?.scrollIntoView({ block: 'nearest' }));
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((value) => Math.min(Math.min(filtered.length, 60) - 1, value + 1));
      revealSelected();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((value) => Math.max(0, value - 1));
      revealSelected();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filtered[selected];
      if (target) openHit(target);
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Partial<Record<CategoryId, number>> = {};
    for (const hit of hits) {
      map[hit.record.category] = (map[hit.record.category] ?? 0) + 1;
    }
    return map;
  }, [hits]);

  const chapterById = useMemo(
    () => new Map(pack?.chapters.map((chapter) => [chapter.id, chapter])),
    [pack],
  );

  return (
    <Modal onClose={onClose} className="sheet search-modal" labelledBy="search-title">
      <CloseButton onClick={onClose} label="关闭检索" />
      <header className="sheet__head">
        <h2 id="search-title" className="sheet__name">检索</h2>
        <div className="search-modal__query">
          <input
            data-autofocus
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="一句台词，一个名字，或者标题"
            spellCheck={false}
            autoComplete="off"
            aria-label="检索关键词"
          />
          {query && (
            <button className="plain-btn" onClick={() => setQuery('')} aria-label="清空关键词" type="button">
              清空
            </button>
          )}
        </div>
        <div className="sheet__tools">
          <div className="category-tabs" role="group" aria-label="按分类筛选">
            <button
              className={`category-tab ${category === 'all' ? 'is-active' : ''}`}
              onClick={() => setCategory('all')}
              aria-pressed={category === 'all'}
              type="button"
            >
              全部{hits.length > 0 && <i>{hits.length}</i>}
            </button>
            {CATEGORY_IDS.map((id) => (
              <button
                key={id}
                className={`category-tab ${category === id ? 'is-active' : ''}`}
                onClick={() => setCategory(id)}
                aria-pressed={category === id}
                type="button"
              >
                {CATEGORY_INFO[id].label}{categoryCounts[id] ? <i>{categoryCounts[id]}</i> : null}
              </button>
            ))}
          </div>
          <div className="lang-menu" ref={langRef}>
            <button
              className="lang-menu__trigger"
              onClick={() => setLangOpen((value) => !value)}
              aria-expanded={langOpen}
              type="button"
            >
              {LANGUAGE_INFO[scopeLang].native}
              <IconChevronDown size={14} />
            </button>
            {langOpen && (
              <div className="lang-menu__panel">
                {installed.map((lang) => (
                  <button
                    key={lang}
                    className={`lang-menu__item ${lang === scopeLang ? 'is-active' : ''}`}
                    onClick={() => {
                      setScopeLang(lang);
                      setCategory('all');
                      setLangOpen(false);
                    }}
                    type="button"
                  >
                    <strong>{LANGUAGE_INFO[lang].native}</strong>
                    <span className="lang-menu__item-side">{packs[lang]?.chapters.length} 卷</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="sheet__body">
        {!trimmed && (
          <div className="sheet-blank">
            <h3>记得的那句话，在哪一幕？</h3>
            <p>标题、幕名、对白、旁白、选项和小径都能搜到，不需要联网。</p>
            <div className="search-suggestions">
              <span>试试</span>
              {SUGGESTIONS[scopeLang].map((word) => (
                <button key={word} onClick={() => setQuery(word)} type="button">
                  {word}
                </button>
              ))}
            </div>
          </div>
        )}

        {trimmed && searching && hits.length === 0 && (
          <p className="search-searching" role="status">正在查找……</p>
        )}

        {trimmed && !searching && error && (
          <div className="sheet-blank">
            <h3>检索出了错。</h3>
            <p>{error}</p>
          </div>
        )}

        {trimmed && !searching && !error && filtered.length === 0 && (
          <div className="sheet-blank">
            <h3>没有找到“{trimmed}”。</h3>
            {category === 'all' ? (
              <p>换一个词，或者换一个语种再试。</p>
            ) : (
              <button className="plain-btn" onClick={() => setCategory('all')} type="button">
                在全部分类里找
              </button>
            )}
          </div>
        )}

        {trimmed && filtered.length > 0 && (
          <ul className="search-results">
            {filtered.slice(0, 60).map((hit, index) => {
              const chapter = chapterById.get(hit.record.chapterId);
              const era = chapter && eraOf(chapter);
              return (
                <li key={hit.record.key}>
                  <button
                    className={`search-hit ${index === selected ? 'is-selected' : ''}`}
                    ref={index === selected ? selectedRef : undefined}
                    onClick={() => openHit(hit)}
                    onMouseEnter={() => setSelected(index)}
                    type="button"
                  >
                    <span className="search-hit__cat">
                      {era ? <i>{era.year}</i> : CATEGORY_INFO[hit.record.category].label}
                    </span>
                    <span className="search-hit__main">
                      <span className="search-hit__title">{hit.record.title}</span>
                      {hit.episodeTitle && <span className="search-hit__episode">{hit.episodeTitle}</span>}
                      <span className="search-hit__snippet">
                        <HighlightSnippet text={hit.snippet} query={trimmed} />
                      </span>
                    </span>
                    <span className="search-hit__field">{FIELD_LABEL[hit.matchField]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <footer className="sheet__foot">
        <span>
          {trimmed && filtered.length > 0
            ? `${filtered.length} 卷里有它${filtered.length > 60 ? '，先列出前 60 卷' : ''}`
            : pack
              ? `${pack.chapters.length} 卷，约 ${formatCompactNumber(pack.chapters.reduce((sum, chapter) => sum + chapter.charCount, 0))} 字`
              : '还没有取回任何语种'}
        </span>
        <span className="for-keys">↑ ↓ 选择，Enter 打开，Esc 关闭</span>
      </footer>
    </Modal>
  );
}
