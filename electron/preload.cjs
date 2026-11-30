const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronStage', {
  isElectron: true,
  platform: process.platform,
  getState: () => ipcRenderer.invoke('stage:get-state'),
  refreshDisplays: () => ipcRenderer.invoke('stage:refresh-displays'),
  openStage: (options = {}) => ipcRenderer.invoke('stage:open', options),
  closeStage: () => ipcRenderer.invoke('stage:close'),
  moveStageToDisplay: (displayId, options = {}) =>
    ipcRenderer.invoke('stage:move-display', { displayId, ...options }),
  moveAdminToDisplay: (displayId) =>
    ipcRenderer.invoke('stage:move-admin-display', { displayId }),
  swapDisplays: () => ipcRenderer.invoke('stage:swap-displays'),
  setStageFullscreen: (fullscreen) => ipcRenderer.invoke('stage:set-fullscreen', Boolean(fullscreen)),
  toggleStageFullscreen: () => ipcRenderer.invoke('stage:toggle-fullscreen'),
  setPptAltTabSync: (enabled) => ipcRenderer.invoke('stage:set-ppt-sync', Boolean(enabled)),
  setConnectionMode: (mode, customUrl = '') =>
    ipcRenderer.invoke('stage:set-connection-mode', { mode, customUrl }),
  openExternal: (url) => ipcRenderer.invoke('stage:open-external', url),
  onStateChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('stage:state-changed', listener);
    return () => {
      ipcRenderer.removeListener('stage:state-changed', listener);
    };
  },
});
