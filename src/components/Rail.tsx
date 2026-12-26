import { useArchive } from '../state/ArchiveContext';
import { navigate } from '../state/useHashRoute';
import { Emblem } from './Emblem';
import {
  IconArchive,
  IconHistory,
  IconSearch,
  IconSliders,
  IconSync,
} from './Icons';

interface RailProps {
  active: 'library' | 'log';
  onSearch: () => void;
  onSync: () => void;
  onPrefs: () => void;
}

export function Rail({ active, onSearch, onSync, onPrefs }: RailProps) {
  const { updates, activeLang, autoChecking, packs } = useArchive();
  const hasUpdate = Boolean(updates[activeLang]?.hasUpdate);
  const packCount = Object.keys(packs).length;

  return (
    <aside className="rail" aria-label="主导航">
      <button
        className="rail__brand"
        onClick={() => navigate('#/')}
        aria-label="暴雨档案 · 返回档案室"
        title="暴雨档案 · STORM ARCHIVE"
        type="button"
      >
        <Emblem size={42} />
        <span className="rail__brand-cn">暴雨档案</span>
        <span className="rail__brand-en">STORM<br />ARCHIVE</span>
      </button>

      <nav className="rail__nav">
        <button
          className={`rail__item ${active === 'library' ? 'is-active' : ''}`}
          onClick={() => navigate('#/')}
          aria-current={active === 'library' ? 'page' : undefined}
          type="button"
        >
          <IconArchive size={21} />
          <span>档案室</span>
        </button>
        <button className="rail__item" onClick={onSearch} type="button">
          <IconSearch size={21} />
          <span>检索</span>
        </button>
        <button
          className={`rail__item ${active === 'log' ? 'is-active' : ''}`}
          onClick={() => navigate('#/log')}
          aria-current={active === 'log' ? 'page' : undefined}
          type="button"
        >
          <IconHistory size={21} />
          <span>记录</span>
        </button>
        <button className={`rail__item ${hasUpdate ? 'has-update' : ''}`} onClick={onSync} type="button">
          <span className="rail__icon-wrap">
            <IconSync size={21} className={autoChecking ? 'is-spinning' : undefined} />
            {hasUpdate && <span className="rail__badge" aria-label="发现更新" />}
          </span>
          <span>同步</span>
        </button>
        <button className="rail__item" onClick={onPrefs} type="button">
          <IconSliders size={21} />
          <span>设置</span>
        </button>
      </nav>

      <div className="rail__foot">
        <span className="rail__edition">VOL. 04</span>
        <span className="rail__dot" />
        <span className="rail__edition">1999</span>
        <span className="rail__foot-note">{packCount > 0 ? `${packCount} 语种已入档` : '尚未接档'}</span>
      </div>
    </aside>
  );
}
