import { useArchive } from '../state/ArchiveContext';
import { navigate } from '../state/useHashRoute';

interface RailProps {
  active: 'library' | 'log';
  onSearch: () => void;
  onSync: () => void;
  onPrefs: () => void;
}

export function Rail({ active, onSearch, onSync, onPrefs }: RailProps) {
  const { updates, activeLang } = useArchive();
  const hasUpdate = Boolean(updates[activeLang]?.hasUpdate);

  return (
    <header className="rail">
      <button className="rail__brand" onClick={() => navigate('#/')} type="button">
        暴雨档案
      </button>
      <nav className="rail__nav" aria-label="主导航">
        <button
          className={`rail__item ${active === 'library' ? 'is-active' : ''}`}
          onClick={() => navigate('#/')}
          aria-current={active === 'library' ? 'page' : undefined}
          type="button"
        >
          档案室
        </button>
        <button className="rail__item" onClick={onSearch} title="检索（Ctrl K）" type="button">
          检索
        </button>
        <button
          className={`rail__item ${active === 'log' ? 'is-active' : ''}`}
          onClick={() => navigate('#/log')}
          aria-current={active === 'log' ? 'page' : undefined}
          type="button"
        >
          记录
        </button>
        <button className="rail__item" onClick={onSync} type="button">
          同步
          {hasUpdate && <span className="rail__badge" role="img" aria-label="有更新" />}
        </button>
        <button className="rail__item" onClick={onPrefs} type="button">
          设置
        </button>
      </nav>
    </header>
  );
}
