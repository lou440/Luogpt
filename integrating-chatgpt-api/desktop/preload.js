const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("luoaiDesktop", {
  getServerUrl: () => ipcRenderer.invoke("get-server-url"),
  setServerUrl: (url) => ipcRenderer.invoke("set-server-url", url),
  openApp: () => ipcRenderer.invoke("open-app"),
});
