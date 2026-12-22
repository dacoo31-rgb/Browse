const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('browser', {
  cmd: (name, arg) => ipcRenderer.send('cmd', name, arg),
  onState: (fn) => ipcRenderer.on('state', (_e, tabs) => fn(tabs)),
  onFocusAddress: (fn) => ipcRenderer.on('focus-address', () => fn()),
});
