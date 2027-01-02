const { app, BrowserWindow, Menu, shell, session, desktopCapturer } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// Keep WebGL hardware acceleration enabled for Three.js 3D viewport
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');

function getAppIconPath() {
  const candidates = [
    path.join(__dirname, '..', 'public', 'logo', 'app.ico'),
    path.join(__dirname, '..', 'dist', 'logo', 'app.ico'),
    path.join(__dirname, '..', 'public', 'logo', 'mazyhome-logo.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'MazyHome — 3D Home Space Design & Export',
    backgroundColor: '#0f172a',
    icon: getAppIconPath(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webgl: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Open external http/https/mailto links in the default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('mailto:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);

  // Support in-app ScreenRecorderPill & screenshot capture inside Electron
  if (session.defaultSession && typeof session.defaultSession.setDisplayMediaRequestHandler === 'function') {
    session.defaultSession.setDisplayMediaRequestHandler(
      async (_request, callback) => {
        try {
          const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
          const mazySource =
            sources.find((s) => s.name && s.name.toLowerCase().includes('mazyhome')) || sources[0];
          callback(mazySource ? { video: mazySource } : {});
        } catch {
          callback({});
        }
      },
      { useSystemPicker: false }
    );
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
