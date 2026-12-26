import { useEffect, useMemo, useRef, useState } from 'react';
import { searchLanguage, type SearchHit } from '../core/db';
import { categoryClass, formatCompactNumber } from '../core/format';
import type { CategoryId, Lang } from '../core/types';
import { CATEGORY_IDS, CATEGORY_INFO, LANGS, LANGUAGE_INFO } from '../core/types';
import { useArchive } from '../state/ArchiveContext';
import { navigate, readRoute } from '../state/useHashRoute';
import { IconArrowRight, IconChevronDown, IconClose, IconSearch } from './Icons';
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
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (packs[activeLang]) setScopeLang(activeLang);
  }, [activeLang, packs]);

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
        const results = await searchLanguage(scopeLang, trimmed);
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

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((value) => Math.min(filtered.length - 1, value + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((value) => Math.max(0, value - 1));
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

  return (
    <Modal onClose={onClose} className="search-modal" labelledBy="search-title">
      <div className="search-modal__head">
        <div>
          <span className="modal-kicker">CARD CATALOGUE · 档案检索</span>
          <h2 id="search-title">检索档案</h2>
        </div>
        <CloseButton onClick={onClose} label="关闭检索" />
      </div>

      <div className="search-modal__query">
        <IconSearch size={22} />
        <input
          data-autofocus
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onInputKeyDown}
          placeholder="输入角色名、对白、旁白、标题或小径……"
          spellCheck={false}
          autoComplete="off"
          aria-label="检索关键词"
        />
        {query && (
          <button
            className="search-modal__clear"
            onClick={() => setQuery('')}
            aria-label="清空关键词"
            type="button"
          >
            <IconClose size={15} />
          </button>
        )}
        <span className="search-modal__rule" aria-hidden="true" />
      </div>

      <div className="search-modal__scope">
        <div className="search-modal__scope-group">
          <span className="search-modal__scope-label">语种</span>
          <div className="search-lang" ref={langRef}>
            <button
              className="search-lang__trigger"
              onClick={() => setLangOpen((value) => !value)}
              aria-expanded={langOpen}
              type="button"
            >
              <span>{LANGUAGE_INFO[scopeLang].native}</span>
              <small>{pack ? `${pack.chapters.length} 卷` : '未安装'}</small>
              <IconChevronDown size={13} />
            </button>
            {langOpen && (
              <div className="search-lang__menu">
                {installed.map((lang) => (
                  <button
                    key={lang}
                    className={lang === scopeLang ? 'is-active' : ''}
                    onClick={() => {
                      setScopeLang(lang);
                      setCategory('all');
                      setLangOpen(false);
                    }}
                    type="button"
                  >
                    <span>{LANGUAGE_INFO[lang].native}</span>
                    <small>{packs[lang]?.chapters.length} 卷</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="search-filters" role="group" aria-label="按分类筛选">
          <button
            className={`search-filter ${category === 'all' ? 'is-active' : ''}`}
            onClick={() => setCategory('all')}
            type="button"
          >
            全部
            {hits.length > 0 && <span>{hits.length}</span>}
          </button>
          {CATEGORY_IDS.map((id) => (
            <button
              key={id}
              className={`search-filter ${categoryClass(id)} ${category === id ? 'is-active' : ''}`}
              onClick={() => setCategory(id)}
              type="button"
            >
              {CATEGORY_INFO[id].label}
              {categoryCounts[id] ? <span>{categoryCounts[id]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="search-modal__body">
        {!trimmed && (
          <div className="search-idle">
            <div className="search-idle__ornament" aria-hidden="true">
              <span />
              <i />
              <span />
            </div>
            <h3>从十七万行故事里，找一句话</h3>
            <p>
              可以检索章节标题、幕名、对白、旁白、选项与小径。数据库完全保存在本机，检索时不会请求网络。
            </p>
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

        {trimmed && searching && (
          <div className="search-searching" role="status">
            <span className="search-searching__dots" aria-hidden="true"><i /><i /><i /></span>
            正在翻找卡片目录……
          </div>
        )}

        {trimmed && !searching && error && (
          <div className="search-empty">
            <h3>检索时出了点问题</h3>
            <p>{error}</p>
          </div>
        )}

        {trimmed && !searching && !error && filtered.length === 0 && (
          <div className="search-empty">
            <h3>目录里没有找到「{trimmed}」</h3>
            <p>换一个词试试，或者检查左上角的语种筛选。</p>
            {category !== 'all' && (
              <button className="btn btn--small btn--ghost-dark" onClick={() => setCategory('all')} type="button">
                在全部类别中检索
              </button>
            )}
          </div>
        )}

        {trimmed && !searching && filtered.length > 0 && (
          <>
            <div className="search-results-head">
              <span>找到 {filtered.length} 卷相关档案</span>
              <small>↑ ↓ 选择 · Enter 打开</small>
            </div>
            <ul className="search-results">
              {filtered.slice(0, 60).map((hit, index) => (
                <li key={hit.record.key}>
                  <button
                    className={`search-hit ${index === selected ? 'is-selected' : ''} ${categoryClass(hit.record.category)}`}
                    onClick={() => openHit(hit)}
                    onMouseEnter={() => setSelected(index)}
                    type="button"
                  >
                    <span className="search-hit__top">
                      <span className="search-hit__cat">
                        <i aria-hidden="true" />
                        {CATEGORY_INFO[hit.record.category].label}
                      </span>
                      <span className="search-hit__field">{FIELD_LABEL[hit.matchField]}</span>
                    </span>
                    <span className="search-hit__title">{hit.record.title}</span>
                    {hit.episodeTitle && (
                      <span className="search-hit__episode">
                        {hit.episodeTitle}
                      </span>
                    )}
                    <span className="search-hit__snippet">
                      <HighlightSnippet text={hit.snippet} query={trimmed} />
                    </span>
                    <span className="search-hit__arrow" aria-hidden="true">
                      <IconArrowRight size={16} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <footer className="search-modal__foot">
        <span>
          {pack
            ? `${LANGUAGE_INFO[scopeLang].native} · ${pack.chapters.length} 卷 · 约 ${formatCompactNumber(pack.chapters.reduce((sum, chapter) => sum + chapter.charCount, 0))} 字`
            : '尚未安装语种档案'}
        </span>
        <span className="search-modal__foot-keys">
          <kbd>Esc</kbd> 关闭
        </span>
      </footer>
    </Modal>
  );
}
