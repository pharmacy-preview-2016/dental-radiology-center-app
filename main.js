const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store } = require('./lib/store');

let store;
let win;

function wrap(fn) {
  return async (_e, ...args) => {
    try { return { ok: true, value: await fn(...args) }; }
    catch (err) { return { ok: false, error: err.message || String(err) }; }
  };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0A111F',
    title: 'نظام مركز أشعة الأسنان',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  const dir = process.env.DRC_DATA_DIR || path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dir, { recursive: true });
  store = new Store(dir);

  ipcMain.handle('db:get', wrap(() => store.snapshot()));
  ipcMain.handle('db:dataDir', wrap(() => store.dir));
  ipcMain.handle('patient:save', wrap((p) => store.savePatient(p)));
  ipcMain.handle('patient:archive', wrap((ids, v) => store.setArchived(ids, v)));
  ipcMain.handle('patient:delete', wrap((ids) => store.deletePatients(ids)));
  ipcMain.handle('doctor:save', wrap((d) => store.saveDoctor(d)));
  ipcMain.handle('doctor:delete', wrap((id) => store.deleteDoctor(id)));
  ipcMain.handle('settings:save', wrap((s) => store.saveSettings(s)));
  ipcMain.handle('demo:load', wrap(() => store.loadDemo()));

  ipcMain.handle('files:pick', wrap(async (kind) => {
    const filters = kind === 'photo'
      ? [{ name: 'صور', extensions: ['jpg', 'jpeg', 'png'] }]
      : [{ name: 'DICOM / JPG / PNG', extensions: ['dcm', 'dicom', 'jpg', 'jpeg', 'png'] }];
    const r = await dialog.showOpenDialog(win, { properties: kind === 'photo' ? ['openFile'] : ['openFile', 'multiSelections'], filters });
    return r.canceled ? [] : r.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size, kind: store.classify(p) }));
  }));
  ipcMain.handle('files:describe', wrap((paths) => paths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size, kind: store.classify(p) }))));
  ipcMain.handle('files:add', wrap((pid, paths, asPhoto) => store.addFiles(pid, paths, asPhoto)));
  ipcMain.handle('files:remove', wrap((pid, fid) => store.removeFile(pid, fid)));
  ipcMain.handle('files:open', wrap(async (stored) => { const e = await shell.openPath(store.fullPath(stored)); if (e) throw new Error(e); }));
  ipcMain.handle('files:reveal', wrap((stored) => shell.showItemInFolder(store.fullPath(stored))));
  ipcMain.handle('files:dataUrl', wrap((stored) => {
    const full = store.fullPath(stored);
    const ext = path.extname(full).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    return `data:${mime};base64,` + fs.readFileSync(full).toString('base64');
  }));
  ipcMain.handle('folder:open', wrap(() => shell.openPath(store.dir)));
  ipcMain.handle('backup:export', wrap(async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'radiology-backup.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled) return null;
    store.exportBackup(r.filePath);
    return r.filePath;
  }));

  createWindow();
  if (process.env.DRC_SHOT) { // developer screenshot hook
    win.webContents.on('did-finish-load', async () => {
      const js = process.env.DRC_SCRIPT || '';
      setTimeout(async () => {
        if (js) { try { await win.webContents.executeJavaScript(js); } catch (e) { console.log('script err', e.message); } }
        setTimeout(async () => { const img = await win.webContents.capturePage(); fs.writeFileSync(process.env.DRC_SHOT, img.toPNG()); app.quit(); }, 700);
      }, 600);
    });
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
