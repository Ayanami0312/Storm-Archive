const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stormDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: process.env.STORM_APP_VERSION || process.versions.electron || '1.0.0',
  customTitlebar: process.platform !== 'linux',
  openExternal: (url) => ipcRenderer.invoke('open-external', String(url)),
});
