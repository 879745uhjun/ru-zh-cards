const { app, BrowserWindow, Menu, dialog, protocol, net, shell } = require('electron');
const path = require('node:path');
const https = require('node:https');
const { pathToFileURL } = require('node:url');

// 桌面壳把网页资源挂在 app://ruzh/ 下：这样页面里的相对链接（book.html、data/*.js）
// 都能正常工作，localStorage 也有稳定的 origin。
const WWW = path.join(__dirname, 'www');
let mainWindow = null;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
]);

function serve(request) {
  const url = new URL(request.url);
  let rel = decodeURIComponent(url.pathname || '/');
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(WWW, rel));
  if (!file.startsWith(WWW)) {
    return new Response('forbidden', { status: 403 });
  }
  return net.fetch(pathToFileURL(file).toString());
}

// ---------- 自动更新（electron-updater，走 GitHub Releases） ----------
let updater = null;

function getUpdater() {
  if (updater !== null) return updater;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (info) => {
      const answer = dialog.showMessageBoxSync(mainWindow, {
        type: 'info',
        title: '有可用更新',
        message: `发现新版本 v${info.version}`,
        detail: `当前版本 v${app.getVersion()}。现在下载并安装吗？`,
        buttons: ['下载并安装', '以后再说'],
        defaultId: 0,
        cancelId: 1
      });
      if (answer === 0) autoUpdater.downloadUpdate();
    });
    autoUpdater.on('update-not-available', () => {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: '检查更新',
        message: '已是最新版本',
        detail: `当前版本 v${app.getVersion()}。`
      });
    });
    autoUpdater.on('download-progress', (p) => {
      if (mainWindow && mainWindow.setProgressBar) mainWindow.setProgressBar(p.percent / 100);
    });
    autoUpdater.on('update-downloaded', (info) => {
      if (mainWindow && mainWindow.setProgressBar) mainWindow.setProgressBar(-1);
      const answer = dialog.showMessageBoxSync(mainWindow, {
        type: 'info',
        title: '更新已下载',
        message: `v${info.version} 已下载完成`,
        detail: '现在重启应用完成安装吗？',
        buttons: ['立即重启', '稍后'],
        defaultId: 0,
        cancelId: 1
      });
      if (answer === 0) autoUpdater.quitAndInstall();
    });
    autoUpdater.on('error', (err) => {
      console.error('update error', err);
    });
    updater = autoUpdater;
  } catch (err) {
    console.error('electron-updater 不可用', err);
    updater = false;
  }
  return updater;
}

// 未签名包不能自己替换自己（会破坏签名、下次启动被判「已损坏」），
// 所以默认走「只检测 + 提示去下载页」这条路。
// 用站点根目录的 update.json 判版本：和 Windows 端同一份，不依赖 github.com 下载域
const VERSION_FEED = 'https://879745uhjun.github.io/ru-zh-cards/update.json';
const DOWNLOAD_PAGE = 'https://879745uhjun.github.io/ru-zh-cards/download.html';

function fetchText(url, redirects) {
  const left = redirects === undefined ? 3 : redirects;
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'Cache-Control': 'no-cache' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && left > 0) {
        res.resume();
        fetchText(res.headers.location, left - 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve(body));
    }).on('error', reject);
  });
}

function compareVersion(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

async function checkLatestRelease(manual) {
  const current = app.getVersion();
  try {
    const json = await fetchText(VERSION_FEED);
    const m = json.match(/"version"\s*:\s*"([0-9.]+)"/);
    if (!m) throw new Error('清单里没有版本号');
    const latest = m[1];
    if (compareVersion(latest, current) <= 0) {
      if (manual) {
        dialog.showMessageBox(mainWindow, {
          type: 'info', title: '检查更新', message: '已是最新版本', detail: '当前版本 v' + current + '。'
        });
      }
      return;
    }
    const answer = dialog.showMessageBoxSync(mainWindow, {
      type: 'info',
      title: '有新版本',
      message: '发现新版本 v' + latest + '（当前 v' + current + '）',
      detail: 'macOS 版暂未签名，不能自动替换安装。点「打开下载页」下载新的 dmg，覆盖安装即可。',
      buttons: ['打开下载页', '以后再说'],
      defaultId: 0,
      cancelId: 1
    });
    if (answer === 0) shell.openExternal(DOWNLOAD_PAGE);
  } catch (err) {
    if (manual) {
      dialog.showMessageBox(mainWindow, {
        type: 'error', title: '检查更新失败',
        message: String(err && err.message ? err.message : err),
        detail: '没联网时会失败，不影响使用。也可以直接打开下载页。'
      });
    }
  }
}

function checkForUpdates(manual) {
  const up = getUpdater();
  if (!up) {
    // 没有 electron-updater（或未启用）→ 只检测版本并引导去下载页
    checkLatestRelease(manual);
    return;
  }
  up.checkForUpdates().catch((err) => {
    if (manual) {
      dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: '检查更新失败',
        message: String(err && err.message ? err.message : err),
        detail: '没联网时会失败，不影响使用。也可以到 GitHub Releases 手动下载。'
      });
    }
  });
}

function buildMenu() {
  const template = [
    { role: 'appMenu' },
    {
      label: '文件',
      submenu: [
        { label: '检查更新…', click: () => checkForUpdates(true) },
        { type: 'separator' },
        { role: 'close' }
      ]
    },
    { role: 'editMenu' },
    {
      label: '视图',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#eee7db',
    title: '俄汉记忆卡',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  mainWindow = win;

  // ?ui=v3 → 和 Windows 应用端同一套界面（左快捷栏 / 专注模式 / 固定一屏）
  win.loadURL('app://ruzh/index.html?ui=v3');

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // F11 = 全屏（和 Windows 版一致）
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  return win;
}

app.whenReady().then(() => {
  protocol.handle('app', serve);
  buildMenu();
  createWindow();

  // 启动后静默检查一次（只在打包版里做，开发时跳过）
  if (app.isPackaged) {
    // 未签名/未公证的构建默认关闭自动更新：下载替换会破坏 app 的签名，
    // 下次启动会被 Gatekeeper 判为「已损坏」。需要时用 RUZH_UPDATER=1 打开。
    if (process.env.RUZH_UPDATER === '1') {
      setTimeout(() => checkForUpdates(false), 4000);
    } else {
      // 未签名包：只检测有没有新版本，发现就提示去下载页（不替换自己）
      setTimeout(() => checkLatestRelease(false), 4000);
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
