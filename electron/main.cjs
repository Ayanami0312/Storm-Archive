const { app, BrowserWindow, Menu, ipcMain, net, protocol, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_NAME = '暴雨档案';
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const distDir = path.resolve(__dirname, '..', 'dist');
const buildIcon = path.resolve(__dirname, '..', 'build', 'icon.ico');
const debugLogPath = process.env.STORM_DEBUG_LOG;
function debugLog(...parts) {
  if (!debugLogPath) return;
  try {
    fs.appendFileSync(debugLogPath, `[${new Date().toISOString()}] ${parts.join(' ')}\n`);
  } catch {
    /* diagnostics must never break startup */
  }
}

debugLog('boot', process.versions.electron, process.argv.slice(1).join(' '));
process.on('uncaughtException', (error) => debugLog('uncaughtException', error.stack || String(error)));
process.on('unhandledRejection', (error) => debugLog('unhandledRejection', error?.stack || String(error)));

app.setName('StormArchive');
process.env.STORM_APP_VERSION = app.getVersion();
if (process.env.STORM_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', String(process.env.STORM_DEBUG_PORT));
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'storm',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      // Compiled scripts are kept between starts, as they are for https pages.
      codeCache: true,
    },
  },
]);

const gotLock = app.requestSingleInstanceLock();
debugLog('single-instance-lock', gotLock);
if (!gotLock) {
  app.quit();
}

let mainWindow = null;

function createWindow() {
  debugLog('createWindow');
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const windowOptions = {
    width: 1440,
    height: 920,
    minWidth: 1040,
    minHeight: 700,
    show: false,
    backgroundColor: '#151412',
    title: `${APP_NAME} · STORM ARCHIVE`,
    autoHideMenuBar: true,
    icon: fs.existsSync(buildIcon) ? buildIcon : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  };

  if (isWin) {
    windowOptions.titleBarStyle = 'hidden';
    windowOptions.titleBarOverlay = { color: '#151412', symbolColor: '#ded8ca', height: 38 };
  } else if (isMac) {
    windowOptions.titleBarStyle = 'hiddenInset';
    windowOptions.trafficLightPosition = { x: 16, y: 12 };
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    debugLog('did-fail-load', code, description, url);
    console.error('Failed to load', code, description, url);
  });
  mainWindow.webContents.on('did-finish-load', () => debugLog('did-finish-load'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadURL('storm://bundle/index.html');
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith('storm://bundle/');
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
    if (input.key === 'F12' && !app.isPackaged) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });
}

function registerAppProtocol() {
  protocol.handle('storm', async (request) => {
    try {
      const url = new URL(request.url);
      let pathname = decodeURIComponent(url.pathname || '/');
      if (!pathname || pathname === '/') pathname = '/index.html';
      const relative = pathname.replace(/^[/\\]+/, '');
      const resolved = path.resolve(distDir, relative);
      const normalizedDist = distDir.endsWith(path.sep) ? distDir : `${distDir}${path.sep}`;
      if (resolved !== distDir && !resolved.startsWith(normalizedDist)) {
        return new Response('Forbidden', { status: 403 });
      }
      // Cold launches request many font subsets. Avoid two synchronous disk
      // probes on the main process for every asset.
      const stat = await fs.promises.stat(resolved).catch(() => null);
      if (!stat?.isFile()) {
        // Single-page app: unknown paths fall back to the shell; other missing files stay 404.
        const accept = request.headers.get('accept') || '';
        if (accept.includes('text/html')) {
          return net.fetch(pathToFileURL(path.join(distDir, 'index.html')).toString());
        }
        return new Response('Not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(resolved).toString());
    } catch {
      return new Response('Bad request', { status: 400 });
    }
  });
}

app.whenReady().then(() => {
  debugLog('app-ready');
  registerAppProtocol();
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

ipcMain.handle('open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
  }
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
