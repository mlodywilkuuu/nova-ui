const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nova', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  setConfig: c => ipcRenderer.invoke('set-config', c),
  getIcon: p => ipcRenderer.invoke('get-icon', p),
  launch: p => ipcRenderer.invoke('launch', p),
  pickApp: () => ipcRenderer.invoke('pick-app'),
  openSettings: () => ipcRenderer.invoke('open-settings'),
  reset: () => ipcRenderer.invoke('reset-config'),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  toggleMenu: () => ipcRenderer.invoke('toggle-menu'),
  hideMenu: () => ipcRenderer.invoke('hide-menu'),
  pickCss: () => ipcRenderer.invoke('pick-css'),
  exportTheme: () => ipcRenderer.invoke('export-theme'),
  importTheme: () => ipcRenderer.invoke('import-theme'),
  onConfig: fn => ipcRenderer.on('config', (_e,c)=>fn(c))
});
