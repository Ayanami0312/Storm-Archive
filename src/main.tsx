import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-serif-sc/index.css';
import '@fontsource-variable/noto-sans-sc/index.css';
import '@fontsource-variable/cormorant-garamond/index.css';
import '@fontsource-variable/cormorant-garamond/wght-italic.css';
import '@fontsource/bodoni-moda/400.css';
import '@fontsource/bodoni-moda/400-italic.css';
import '@fontsource/bodoni-moda/500.css';
import '@fontsource/bodoni-moda/700.css';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/zcool-xiaowei/400.css';
import './styles/base.css';
import './styles/library.css';
import './styles/reader.css';
import './styles/overlays.css';
import './styles/settings.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);

// Progressive web app: cache the shell for offline reading. Desktop and Android
// shells already bundle the files, so they must not register a service worker.
const isNativeShell =
  Boolean(window.Capacitor?.isNativePlatform?.()) ||
  (location.protocol === 'https:' && location.hostname === 'localhost');
if (
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  !window.stormDesktop?.isDesktop &&
  !isNativeShell
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(new URL('sw.js', document.baseURI), { scope: './' })
      .catch(() => undefined);
  });
}
