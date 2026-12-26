import { useCallback, useEffect, useState } from 'react';
import { BootScreen } from './components/BootScreen';
import { Library } from './components/Library';
import { PrefsDialog } from './components/PrefsDialog';
import { Rail } from './components/Rail';
import { Reader } from './components/Reader';
import { ReadingLog } from './components/ReadingLog';
import { SearchDialog } from './components/SearchDialog';
import { SyncDialog } from './components/SyncDialog';
import { ToastHost } from './components/ToastHost';
import { WindowTitleBar } from './components/WindowTitleBar';
import { ArchiveProvider, useArchive } from './state/ArchiveContext';
import { ToastProvider } from './state/ToastContext';
import { useHashRoute } from './state/useHashRoute';

type DialogKind = 'search' | 'sync' | 'prefs' | null;

function AppInner() {
  const { ready, bootLabel, bootDetail } = useArchive();
  const route = useHashRoute();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const hasCustomTitlebar = Boolean(window.stormDesktop?.isDesktop && window.stormDesktop.customTitlebar);
  const isReader = route.page === 'read';

  const openDialog = useCallback((kind: Exclude<DialogKind, null>) => {
    setDialog(kind);
  }, []);
  const closeDialog = useCallback(() => setDialog(null), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (ready) setDialog('search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready]);

  useEffect(() => {
    if (route.page !== 'read') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [route.page]);

  if (!ready) {
    return (
      <div className={`app-shell boot-shell ${hasCustomTitlebar ? 'has-titlebar' : ''}`}>
        <WindowTitleBar />
        <BootScreen label={bootLabel} detail={bootDetail} />
      </div>
    );
  }

  return (
    <div
      className={`app-shell ${hasCustomTitlebar ? 'has-titlebar' : ''} ${isReader ? 'is-reader' : 'is-browsing'}`}
    >
      <WindowTitleBar />
      {!isReader && (
        <Rail
          active={route.page === 'log' ? 'log' : 'library'}
          onSearch={() => openDialog('search')}
          onSync={() => openDialog('sync')}
          onPrefs={() => openDialog('prefs')}
        />
      )}
      <main className="app-main">
        {route.page === 'read' ? (
          <Reader route={route} />
        ) : route.page === 'log' ? (
          <ReadingLog />
        ) : (
          <Library
            onOpenSearch={() => openDialog('search')}
            onOpenSync={() => openDialog('sync')}
            onOpenPrefs={() => openDialog('prefs')}
          />
        )}
      </main>

      {dialog === 'search' && <SearchDialog onClose={closeDialog} />}
      {dialog === 'sync' && (
        <SyncDialog
          onClose={closeDialog}
          initialLang={route.page === 'read' ? route.lang : undefined}
          onOpenPrefs={() => openDialog('prefs')}
        />
      )}
      {dialog === 'prefs' && <PrefsDialog onClose={closeDialog} />}
      <ToastHost />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ArchiveProvider>
        <AppInner />
      </ArchiveProvider>
    </ToastProvider>
  );
}
