// luoai desktop shell: a dedicated window for the luoai web app.
const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const configFile = () => path.join(app.getPath("userData"), "config.json");

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile(), "utf8"));
  } catch {
    return {};
  }
}

function writeConfig(cfg) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify(cfg, null, 2));
}

function normalizeUrl(input) {
  let url = String(input || "").trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  try {
    const parsed = new URL(url);
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 480,
    minHeight: 480,
    title: "luoai",
    backgroundColor: "#ffffff",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const serverUrl = readConfig().serverUrl;
  if (serverUrl) mainWindow.loadURL(serverUrl);
  else mainWindow.loadFile(path.join(__dirname, "setup.html"));

  // Links to other sites open in the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const current = readConfig().serverUrl;
    if (!current || !/^https?:\/\//i.test(url)) return;
    try {
      if (new URL(url).origin !== new URL(current).origin) {
        event.preventDefault();
        shell.openExternal(url);
      }
    } catch {
      /* keep navigating */
    }
  });
}

ipcMain.handle("get-server-url", () => readConfig().serverUrl || "");
ipcMain.handle("set-server-url", (_event, url) => {
  const normalized = normalizeUrl(url);
  if (!normalized) return false;
  writeConfig({ ...readConfig(), serverUrl: normalized });
  return true;
});
ipcMain.handle("open-app", (event) => {
  const url = readConfig().serverUrl;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (url && win) win.loadURL(url);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "luoai",
        submenu: [
          {
            label: "變更伺服器網址…",
            click: () => mainWindow && mainWindow.loadFile(path.join(__dirname, "setup.html")),
          },
          { role: "reload", label: "重新載入" },
          { role: "toggleDevTools", label: "開發者工具" },
          { type: "separator" },
          { role: "quit", label: "結束" },
        ],
      },
      { label: "編輯", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    ])
  );
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
