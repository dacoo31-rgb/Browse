const { app, BaseWindow, WebContentsView, ipcMain, Menu, session } = require('electron');
const path = require('path');

const BAR = 84; // height of tabs + address bar
const HOME = 'https://duckduckgo.com';
let win, ui, active = null, nextId = 1;
const tabs = new Map();

// Turn address bar text into a URL or a search
function toURL(text) {
  const t = text.trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (/^(localhost(:\d+)?|[^\s\/]+\.[a-z]{2,}(:\d+)?)(\/\S*)?$/i.test(t)) return 'https://' + t;
  return HOME + '/?q=' + encodeURIComponent(t);
}

function send() {
  if (!win || ui.webContents.isDestroyed()) return;
  ui.webContents.send('state', [...tabs].map(([id, v]) => {
    const wc = v.webContents;
    return { id, active: id === active, title: wc.getTitle() || 'New tab', url: wc.getURL(),
      loading: wc.isLoading(), back: wc.navigationHistory.canGoBack(),
      forward: wc.navigationHistory.canGoForward() };
  }));
}

function layout() {
  const { width, height } = win.getContentBounds();
  ui.setBounds({ x: 0, y: 0, width, height: BAR });
  for (const [id, v] of tabs) {
    v.setBounds({ x: 0, y: BAR, width, height: height - BAR });
    v.setVisible(id === active);
  }
}

function newTab(url = HOME) {
  const id = nextId++;
  const view = new WebContentsView({ webPreferences: { sandbox: true } });
  const wc = view.webContents;
  tabs.set(id, view);
  win.contentView.addChildView(view);
  for (const e of ['page-title-updated', 'did-navigate', 'did-navigate-in-page',
    'did-start-loading', 'did-stop-loading']) wc.on(e, send);
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) newTab(url);
    return { action: 'deny' };
  });
  wc.loadURL(url).catch(() => {});
  select(id);
}

function select(id) { active = id; layout(); send(); }

function closeTab(id) {
  const view = tabs.get(id);
  if (!view) return;
  const ids = [...tabs.keys()];
  const i = ids.indexOf(id);
  tabs.delete(id);
  win.contentView.removeChildView(view);
  view.webContents.close();
  if (!tabs.size) return win.close();
  if (id === active) select(ids[i + 1] ?? ids[i - 1]); else send();
}

const current = () => tabs.get(active)?.webContents;
const focusAddress = () => { ui.webContents.focus(); ui.webContents.send('focus-address'); };

ipcMain.on('cmd', (event, cmd, arg) => {
  if (event.sender !== ui.webContents) return; // only our toolbar may control tabs
  const wc = current();
  if (cmd === 'new') { newTab(); focusAddress(); }
  if (cmd === 'select') select(arg);
  if (cmd === 'close') closeTab(arg);
  if (cmd === 'go' && arg.trim()) { wc?.loadURL(toURL(arg)).catch(() => {}); wc?.focus(); }
  if (cmd === 'back') wc?.navigationHistory.goBack();
  if (cmd === 'forward') wc?.navigationHistory.goForward();
  if (cmd === 'reload') wc?.reload();
});

function createWindow() {
  win = new BaseWindow({ width: 1200, height: 800, title: 'Mini Browser' });
  ui = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.contentView.addChildView(ui);
  ui.webContents.loadFile('ui.html').then(() => newTab());
  win.on('resize', layout);
  win.on('closed', () => {
    for (const v of tabs.values()) v.webContents.close();
    tabs.clear();
    ui.webContents.close();
    win = null;
  });
}

app.whenReady().then(() => {
  // Deny camera, mic, location, notifications etc. requested by sites
  session.defaultSession.setPermissionRequestHandler((_wc, _p, done) => done(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const item = (label, accelerator, click) => ({ label, accelerator, click });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { label: 'Tabs', submenu: [
      item('New tab', 'CmdOrCtrl+T', () => { newTab(); focusAddress(); }),
      item('Close tab', 'CmdOrCtrl+W', () => closeTab(active)),
      item('Address bar', 'CmdOrCtrl+L', focusAddress),
      item('Reload', 'CmdOrCtrl+R', () => current()?.reload()),
    ] },
  ]));
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
