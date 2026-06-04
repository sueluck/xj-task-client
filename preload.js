const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  loadServer: (serverUrl) => ipcRenderer.invoke('load-server', serverUrl),

  getCredentials: () => ipcRenderer.invoke('get-credentials'),
  saveCredentials: (mobile, password) => ipcRenderer.invoke('save-credentials', mobile, password),
  clearCredentials: () => ipcRenderer.invoke('clear-credentials'),

  resetServer: () => ipcRenderer.invoke('reset-server'),

  isElectron: true
});
