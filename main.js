const { app, BrowserWindow, ipcMain, dialog, session, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('lang', 'zh-CN');

const CONFIG_FILE = path.join(app.getPath('userData'), 'config.json');
const APP_ICON = path.join(__dirname, 'assets', 'icon.ico');
const AUTO_LOGIN_MS = 3 * 24 * 60 * 60 * 1000;

let mainWindow;

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('Failed to load config:', e);
  }
  return null;
}

function hasConfiguredServer() {
  const config = loadConfig();
  return !!(config && typeof config.serverUrl === 'string' && config.serverUrl.trim());
}

function getSavedServerUrl() {
  const config = loadConfig();
  return config && config.serverUrl ? config.serverUrl.trim() : '';
}

function showConfigPage(options = {}) {
  const previousUrl = options.previousUrl ?? getSavedServerUrl();
  const query = {
    mode: options.mode || (previousUrl ? 'change' : 'first')
  };
  if (previousUrl) {
    query.previousUrl = previousUrl;
  }
  mainWindow.loadFile('config.html', { query });
}

function openServerConfig(options = {}) {
  showConfigPage({
    mode: options.mode || 'change',
    previousUrl: options.previousUrl ?? getSavedServerUrl()
  });
}

function isRemoteUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));
}

function setupServerNavigationGuard(win) {
  let handlingFailure = false;
  let loadTimer = null;

  function clearLoadTimer() {
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = null;
    }
  }

  win.webContents.on('did-start-loading', () => {
    clearLoadTimer();
    const url = win.webContents.getURL();
    if (!isRemoteUrl(url)) {
      return;
    }
    loadTimer = setTimeout(() => {
      if (!win.webContents.isLoading()) {
        return;
      }
      handlingFailure = true;
      win.webContents.stop();
      openServerConfig({ mode: 'unreachable' });
      handlingFailure = false;
    }, 15000);
  });

  win.webContents.on('did-stop-loading', clearLoadTimer);

  win.webContents.on('did-fail-load', (event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || !isRemoteUrl(validatedURL) || handlingFailure) {
      return;
    }
    if (errorCode === -3) {
      return;
    }
    handlingFailure = true;
    openServerConfig({ mode: 'unreachable' });
    handlingFailure = false;
  });
}

function registerGlobalShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+S', () => {
    if (mainWindow) {
      openServerConfig({ mode: 'change' });
    }
  });
}

function saveConfig(config) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
    return true;
  } catch (e) {
    console.error('Failed to save config:', e);
    return false;
  }
}

function isCredentialsExpired(savedAt) {
  return typeof savedAt === 'number' && Date.now() - savedAt >= AUTO_LOGIN_MS;
}

async function clearStoredCredentials() {
  const keytar = require('keytar');
  const credentials = await keytar.findCredentials('xuanjun-task');
  for (const cred of credentials) {
    await keytar.deletePassword('xuanjun-task', cred.account);
  }
  const config = loadConfig();
  if (config && config.credentialsSavedAt) {
    delete config.credentialsSavedAt;
    saveConfig(config);
  }
}

function isDownloadUrl(url) {
  return url.includes('/submission/download')
    || url.includes('/submission/reject/download')
    || url.includes('/asset/art/download');
}

function uniquePath(dir, fileName) {
  const ext = path.extname(fileName);
  const stem = path.basename(fileName, ext);
  let candidate = path.join(dir, fileName);
  let index = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${stem} (${index})${ext}`);
    index++;
  }
  return candidate;
}

function setupDownloadManager(win) {
  let pendingUrls = [];
  let flushTimer = null;
  let isProcessing = false;
  let batchDir = null;
  let batchRemaining = 0;

  function resetBatch() {
    batchDir = null;
    batchRemaining = 0;
  }

  async function flushPendingDownloads() {
    flushTimer = null;
    if (isProcessing || !pendingUrls.length || batchDir) {
      return;
    }

    const urls = Array.from(new Set(pendingUrls));
    pendingUrls = [];
    isProcessing = true;

    try {
      const result = await dialog.showOpenDialog(win, {
        title: '选择保存位置',
        defaultPath: app.getPath('downloads'),
        properties: ['openDirectory', 'createDirectory']
      });

      if (result.canceled || !result.filePaths.length) {
        return;
      }

      batchDir = result.filePaths[0];
      batchRemaining = urls.length;

      urls.forEach((url) => {
        win.webContents.downloadURL(url);
      });
    } finally {
      isProcessing = false;
      if (pendingUrls.length) {
        scheduleFlush();
      }
    }
  }

  function scheduleFlush() {
    if (flushTimer) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(flushPendingDownloads, 0);
  }

  function enqueueDownloadUrl(url) {
    if (!url || !isDownloadUrl(url)) {
      return;
    }
    pendingUrls.push(url);
    scheduleFlush();
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isDownloadUrl(url)) {
      enqueueDownloadUrl(url);
      return { action: 'deny' };
    }
    win.loadURL(url);
    return { action: 'deny' };
  });

  win.webContents.session.on('will-download', (event, item) => {
    if (batchDir) {
      const savePath = uniquePath(batchDir, item.getFilename());
      item.setSavePath(savePath);

      item.once('done', (_event, state) => {
        if (state !== 'completed') {
          try {
            if (fs.existsSync(savePath)) {
              fs.unlinkSync(savePath);
            }
          } catch (e) {
            console.error('Failed to remove incomplete download:', e);
          }
        }

        batchRemaining = Math.max(0, batchRemaining - 1);
        if (batchRemaining === 0) {
          resetBatch();
          if (pendingUrls.length) {
            scheduleFlush();
          }
        }
      });
      return;
    }

    const url = item.getURL();
    item.cancel();
    if (isDownloadUrl(url)) {
      enqueueDownloadUrl(url);
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: '玄钧任务系统',
    icon: APP_ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.setMenu(null);
  setupDownloadManager(mainWindow);
  setupServerNavigationGuard(mainWindow);

  const config = loadConfig();
  if (hasConfiguredServer()) {
    loadServer(config.serverUrl);
  } else {
    showConfigPage({ mode: 'first' });
  }

  mainWindow.on('close', () => {
    mainWindow.webContents.session.clearStorageData({ storages: ['cookies'] });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function getServerBaseUrl(serverUrl) {
  let url = serverUrl.trim().replace(/\/+$/, '');
  url = url.replace(/\/xuanjun(\/.*)?$/, '');
  url = url.replace(/\/login$/, '');
  return url + '/xuanjun';
}

function loadServer(serverUrl) {
  const loginUrl = `${getServerBaseUrl(serverUrl)}/login`;
  mainWindow.webContents.session.clearCache().finally(() => {
    mainWindow.webContents.session.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] }).finally(() => {
      mainWindow.loadURL(loginUrl, {
        extraHeaders: 'Cache-Control: no-cache\nPragma: no-cache\n'
      });
    });
  });
}

function setupRemoteCachePolicy() {
  const filter = { urls: ['http://*/*', 'https://*/*'] };
  session.defaultSession.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    details.requestHeaders['Cache-Control'] = 'no-cache';
    details.requestHeaders['Pragma'] = 'no-cache';
    callback({ requestHeaders: details.requestHeaders });
  });
}

ipcMain.handle('get-config', () => {
  return loadConfig();
});

ipcMain.handle('save-config', (event, config) => {
  return saveConfig(config);
});

ipcMain.handle('load-server', (event, serverUrl) => {
  saveConfig({ serverUrl });
  loadServer(serverUrl);
  return true;
});

ipcMain.handle('get-credentials', async () => {
  try {
    const config = loadConfig() || {};
    if (isCredentialsExpired(config.credentialsSavedAt)) {
      await clearStoredCredentials();
      return null;
    }

    const keytar = require('keytar');
    const credentials = await keytar.findCredentials('xuanjun-task');
    if (credentials && credentials.length > 0) {
      return {
        mobile: credentials[0].account,
        password: credentials[0].password
      };
    }
  } catch (e) {
    console.error('Failed to get credentials:', e);
  }
  return null;
});

ipcMain.handle('save-credentials', async (event, mobile, password) => {
  try {
    const keytar = require('keytar');
    const existing = await keytar.findCredentials('xuanjun-task');
    for (const cred of existing) {
      await keytar.deletePassword('xuanjun-task', cred.account);
    }
    await keytar.setPassword('xuanjun-task', mobile, password);

    const config = loadConfig() || {};
    config.credentialsSavedAt = Date.now();
    saveConfig(config);
    return true;
  } catch (e) {
    console.error('Failed to save credentials:', e);
    return false;
  }
});

ipcMain.handle('clear-credentials', async () => {
  try {
    await clearStoredCredentials();
    return true;
  } catch (e) {
    console.error('Failed to clear credentials:', e);
    return false;
  }
});

ipcMain.handle('reset-server', () => {
  try {
    openServerConfig({ mode: 'change' });
    return true;
  } catch (e) {
    console.error('Failed to reset server:', e);
    return false;
  }
});

app.whenReady().then(() => {
  setupRemoteCachePolicy();
  registerGlobalShortcuts();
  createWindow();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
