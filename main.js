'use strict';
// Main process: one transparent, always-on-top, click-through window that covers
// the work area of the primary screen (everything except the taskbar), plus a tray icon.

const {
  app, BrowserWindow, screen, ipcMain, Tray, Menu, globalShortcut, nativeImage, dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');

if (process.argv.includes('--no-gpu')) app.disableHardwareAcceleration();

let win = null;
let tray = null;
let ignoring = null;
let autoUpdater = null;
let updateReady = null;   // version string once an update has been downloaded
let updateTimer = null;
let manualCheck = false;

const stateFile = () => path.join(app.getPath('userData'), 'pet-state.json');
const isWin = process.platform === 'win32';

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send('cmd', { type: channel, payload });
}

function setIgnore(v) {
  if (!win || win.isDestroyed() || ignoring === v) return;
  ignoring = v;
  // forward:true keeps mousemove events flowing while clicks pass through to the desktop
  win.setIgnoreMouseEvents(v, { forward: true });
}

function fitToScreen() {
  if (!win) return;
  const { workArea } = screen.getPrimaryDisplay();
  win.setBounds(workArea);
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  setIgnore(true);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  if (process.env.PET_DEBUG) {
    win.webContents.on('console-message', (...args) => {
      const e = args[0];
      const msg = (e && e.message) || args[2];
      console.log('[renderer]', msg);
    });
  }
}

function toggleVisible(force) {
  if (!win) return;
  const show = typeof force === 'boolean' ? force : !win.isVisible();
  if (show) win.showInactive(); else win.hide();
  buildTrayMenu();
}

// ---------------------------------------------------------------- auto-update
// Releases are published to GitHub; electron-updater downloads new versions in the
// background and the app restarts itself to install them.

function notify(title, content) {
  if (tray && isWin) tray.displayBalloon({ iconType: 'info', title, content });
}

function applyUpdate() {
  if (!autoUpdater || !updateReady) return;
  clearTimeout(updateTimer);
  send('save-now');
  // give the renderer a moment to write its state, then install silently and relaunch
  setTimeout(() => autoUpdater.quitAndInstall(true, true), 800);
}

function checkForUpdates(manual = false) {
  if (!autoUpdater) {
    if (manual) notify('Pet Overlay', 'Updates only work in the installed app.');
    return;
  }
  manualCheck = manual;
  autoUpdater.checkForUpdates().catch((err) => {
    console.error('Update check failed', err);
    if (manual) notify('Pet Overlay', 'Could not check for updates. Are you online?');
  });
}

function setupAutoUpdate() {
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (err) {
    console.error('electron-updater missing', err);
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => {
    if (manualCheck) notify('Pet Overlay', `Downloading version ${info.version}…`);
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) notify('Pet Overlay', `You have the latest version (${app.getVersion()}).`);
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateReady = info.version;
    buildTrayMenu();
    notify('Pet Overlay update', `Version ${info.version} is ready. The pet will restart in a minute to install it.`);
    send('update-ready', info.version);
    clearTimeout(updateTimer);
    updateTimer = setTimeout(applyUpdate, 60 * 1000);
  });
  autoUpdater.on('error', (err) => console.error('Updater error', err));

  setTimeout(() => checkForUpdates(false), 15 * 1000);
  setInterval(() => { if (!updateReady) checkForUpdates(false); }, 4 * 60 * 60 * 1000);
}

function buildTrayMenu() {
  if (!tray) return;
  const visible = win && win.isVisible();
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(updateReady ? [
      { label: `✨ Restart to update to ${updateReady}`, click: () => applyUpdate() },
      { type: 'separator' },
    ] : []),
    { label: visible ? 'Hide pet' : 'Show pet', click: () => toggleVisible() },
    { label: 'Open pet menu   (Ctrl+Shift+P)', click: () => { toggleVisible(true); send('panel', true); } },
    { label: 'Feed a fish', click: () => { toggleVisible(true); send('feed'); } },
    { type: 'separator' },
    {
      label: isWin ? 'Start with Windows' : 'Start at login',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
    },
    { label: 'Check for updates', enabled: !updateReady, click: () => checkForUpdates(true) },
    { label: `Version ${app.getVersion()}`, enabled: false },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png'))
    .resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('Pet Overlay');
  tray.on('click', () => { toggleVisible(true); send('panel'); });
  buildTrayMenu();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { toggleVisible(true); send('panel', true); });

  app.whenReady().then(() => {
    if (isWin) app.setAppUserModelId('com.petoverlay.app');
    if (process.platform === 'darwin' && app.dock) app.dock.hide();

    createWindow();
    createTray();
    setupAutoUpdate();

    globalShortcut.register('CommandOrControl+Shift+P', () => { toggleVisible(true); send('panel'); });
    globalShortcut.register('CommandOrControl+Shift+H', () => toggleVisible());

    screen.on('display-metrics-changed', fitToScreen);
    screen.on('display-added', fitToScreen);
    screen.on('display-removed', fitToScreen);
  });

  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());

  // ---- IPC from the renderer ----
  ipcMain.on('set-ignore-mouse', (_e, ignore) => setIgnore(!!ignore));

  ipcMain.handle('state:load', () => {
    try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return null; }
  });

  ipcMain.on('state:save', (_e, data) => {
    try {
      const f = stateFile();
      fs.writeFileSync(f + '.tmp', JSON.stringify(data));
      fs.renameSync(f + '.tmp', f);
    } catch (err) {
      console.error('Could not save pet state', err);
    }
  });

  ipcMain.handle('pick-image', async () => {
    // Drop always-on-top while the dialog is open so it never hides behind the overlay.
    win.setAlwaysOnTop(false);
    setIgnore(false);
    try {
      const res = await dialog.showOpenDialog(win, {
        title: 'Choose an image for your pet\'s room',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
      });
      if (res.canceled || !res.filePaths[0]) return null;
      const file = res.filePaths[0];
      const ext = path.extname(file).slice(1).toLowerCase();
      const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
    } finally {
      win.setAlwaysOnTop(true, 'screen-saver');
    }
  });

  ipcMain.on('app:hide', () => toggleVisible(false));
  ipcMain.on('app:quit', () => app.quit());
}
