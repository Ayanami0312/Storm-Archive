import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BootScreen } from './components/BootScreen';
import { Library } from './components/Library';
import { Rail } from './components/Rail';
import { StormLayer } from './components/Storm';
import { ToastHost } from './components/ToastHost';
import { WindowTitleBar } from './components/WindowTitleBar';
import { ArchiveProvider, useArchive } from './state/ArchiveContext';
import { ToastProvider } from './state/ToastContext';
import { useHashRoute } from './state/useHashRoute';

// The shelf comes first; everything behind it is fetched as soon as the shelf stands.
const loadReader = () => import('./components/Reader');
const loadPages = () => import('./components/pages');
const Reader = lazy(() => loadReader().then((module) => ({ default: module.Reader })));
const ReadingLog = lazy(() => loadPages().then((module) => ({ default: module.ReadingLog })));
const SearchDialog = lazy(() => loadPages().then((module) => ({ default: module.SearchDialog })));
const SyncDialog = lazy(() => loadPages().then((module) => ({ default: module.SyncDialog })));
const PrefsDialog = lazy(() => loadPages().then((module) => ({ default: module.PrefsDialog })));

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
    if (!ready) return;
    const timer = window.setTimeout(() => {
      void loadReader().then(loadPages).catch(() => undefined);
    }, 600);
    return () => window.clearTimeout(timer);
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
        <Suspense fallback={null}>
          {route.page === 'read' ? (
            <Reader route={route} />
          ) : route.page === 'log' ? (
            <ReadingLog />
          ) : (
            <Library onOpenSync={() => openDialog('sync')} onOpenPrefs={() => openDialog('prefs')} />
          )}
        </Suspense>
      </main>

      <Suspense fallback={null}>
        {dialog === 'search' && <SearchDialog onClose={closeDialog} />}
        {dialog === 'sync' && (
          <SyncDialog
            onClose={closeDialog}
            initialLang={route.page === 'read' ? route.lang : undefined}
            onOpenPrefs={() => openDialog('prefs')}
          />
        )}
        {dialog === 'prefs' && <PrefsDialog onClose={closeDialog} />}
      </Suspense>
      <ToastHost />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ArchiveProvider>
        <AppInner />
        <StormLayer />
      </ArchiveProvider>
    </ToastProvider>
  );
}
