const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store } = require('./lib/store');
const { defaultReport, sanitizeReport, buildHtml } = require('./lib/report');
const imp = require('./lib/import');
const { spawn } = require('child_process');
const os = require('os');

let store;
let win;

function wrap(fn) {
  return async (_e, ...args) => {
    try { return { ok: true, value: await fn(...args) }; }
    catch (err) { return { ok: false, error: err.message || String(err) }; }
  };
}

let fontsCss = null;
function getFontsCss() {
  if (fontsCss) return fontsCss;
  const rd = path.join(__dirname, 'renderer', 'fonts');
  const css = fs.readFileSync(path.join(rd, 'fonts.css'), 'utf8');
  fontsCss = css.replace(/url\(([^)]+\.woff2)\)/g, (_m, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(rd, f)).toString('base64') + ')');
  return fontsCss;
}

function qrSvg(text) {
  const q = require('qrcode').create(text, { errorCorrectionLevel: 'M' });
  const n = q.modules.size, d = q.modules.data;
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[y * n + x]) path += `M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#000" d="${path}"/></svg>`;
}
const caseCode = (p) => 'DRC-' + String(p.id).toUpperCase();

function reportHtml(pid, report, theme) {
  const p = store.getPatient(pid);
  if (!p) throw new Error('المريض غير موجود');
  const rep = sanitizeReport(report || p.report || defaultReport());
  const used = new Set();
  rep.pages.forEach((pg) => { if (pg.on) (pg.slots || []).forEach((s) => s.fileId && used.add(s.fileId)); });
  const toUrl = (f) => `data:${f.kind === 'PNG' ? 'image/png' : 'image/jpeg'};base64,` + fs.readFileSync(store.fullPath(f.stored)).toString('base64');
  const images = {};
  for (const f of [...p.files, ...(p.photo ? [p.photo] : [])]) {
    if (!used.has(f.id) || f.kind === 'DICOM') continue;
    try { images[f.id] = toUrl(f); } catch (e) {}
  }
  let photo = '';
  if (p.photo && p.photo.kind !== 'DICOM') { try { photo = images[p.photo.id] || toUrl(p.photo); } catch (e) {} }
  return buildHtml({ patient: p, report: rep, center: store.data.settings.centerName, theme, fontsCss: getFontsCss(), images, photo, logo: store.data.settings.logo || '', signature: store.data.settings.signature || '', signerName: store.data.settings.signerName || '', qr: qrSvg(caseCode(p)), caseCode: caseCode(p) });
}

async function withHiddenWindow(html, fn) {
  const tmp = path.join(os.tmpdir(), 'drc-report-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(tmp, html);
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await w.loadFile(tmp);
    return await fn(w);
  } finally {
    w.destroy();
    try { fs.unlinkSync(tmp); } catch (e) {}
  }
}

const safeName = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 60) || 'report';

async function exportPdf(pid, report, mode) {
  const p = store.getPatient(pid);
  if (!p) throw new Error('المريض غير موجود');
  const themes = mode === 'both' ? ['light', 'dark'] : [mode === 'dark' ? 'dark' : 'light'];
  const base = safeName(p.name) + '-report';
  const r = await dialog.showSaveDialog(win, {
    defaultPath: mode === 'both' ? base : `${base}-${themes[0]}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const stem = r.filePath.replace(/\.pdf$/i, '');
  const out = [];
  for (const t of themes) {
    const dest = mode === 'both' ? `${stem}-${t}.pdf` : (r.filePath.toLowerCase().endsWith('.pdf') ? r.filePath : r.filePath + '.pdf');
    const buf = await withHiddenWindow(reportHtml(pid, report, t), (w) => w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }));
    fs.writeFileSync(dest, buf);
    out.push(dest);
  }
  return out;
}

// Printing is always the light (white) version, to save ink.
function printReport(pid, report) {
  return withHiddenWindow(reportHtml(pid, report, 'light'), (w) => new Promise((resolve) => {
    w.webContents.print({ silent: false, printBackground: true }, (ok, why) => resolve({ ok, why }));
  }));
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
  ipcMain.handle('report:default', wrap(() => defaultReport()));
  ipcMain.handle('report:save', wrap((pid, rep) => store.saveReport(pid, rep)));
  ipcMain.handle('report:html', wrap((pid, rep, theme) => reportHtml(pid, rep, theme)));
  ipcMain.handle('report:pdf', wrap((pid, rep, mode) => exportPdf(pid, rep, mode)));
  ipcMain.handle('report:print', wrap((pid, rep) => printReport(pid, rep)));
  ipcMain.handle('file:show', wrap((p) => shell.showItemInFolder(p)));
  ipcMain.handle('demo:load', wrap(() => store.loadDemo()));

  ipcMain.handle('files:pick', wrap(async (kind) => {
    const filters = kind === 'photo'
      ? [{ name: 'صور', extensions: ['jpg', 'jpeg', 'png'] }]
      : [{ name: 'DICOM / JPG / PNG', extensions: ['dcm', 'dicom', 'jpg', 'jpeg', 'png'] }];
    const r = await dialog.showOpenDialog(win, { properties: kind === 'photo' ? ['openFile'] : ['openFile', 'multiSelections'], filters });
    return r.canceled ? [] : r.filePaths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size, kind: store.classify(p) }));
  }));
  ipcMain.handle('files:describe', wrap((paths) => paths.map((p) => ({ path: p, name: path.basename(p), size: fs.statSync(p).size, kind: store.classify(p) }))));
  ipcMain.handle('files:add', wrap((pid, paths, asPhoto, types) => store.addFiles(pid, paths, asPhoto, types)));
  ipcMain.handle('files:setType', wrap((pid, fid, t) => store.setFileType(pid, fid, t)));
  ipcMain.handle('files:pixels', wrap((stored) => require('./lib/dicom').readDicomPixels(store.fullPath(stored))));
  ipcMain.handle('files:thumb', wrap((p) => {
    const img = nativeImage.createFromPath(p);
    if (img.isEmpty()) return null;
    const sz = img.getSize(), w = Math.min(260, sz.width);
    return 'data:image/png;base64,' + img.resize({ width: w, quality: 'good' }).toPNG().toString('base64');
  }));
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



  ipcMain.handle('brand:pick', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    let img = nativeImage.createFromPath(r.filePaths[0]);
    if (img.isEmpty()) throw new Error('مش قادر أقرا الصورة');
    const sz = img.getSize();
    if (sz.width > 600) img = img.resize({ width: 600 });
    return 'data:image/png;base64,' + img.toPNG().toString('base64');
  }));
  // One-click send: saves the white PDF, then opens WhatsApp / mail. A desktop app without a server cannot attach files
  // to WhatsApp Web or mailto, so the PDF is revealed in its folder for drag and drop.
  ipcMain.handle('report:send', wrap(async (pid, rep, via) => {
    const p = store.getPatient(pid);
    if (!p) throw new Error('المريض غير موجود');
    const doc = store.data.doctors.find((d) => d.name === p.doctor) || {};
    const dir = path.join(app.getPath('documents'), 'Dental Radiology Reports');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 10);
    const file = path.join(dir, `${safeName(p.name)}-report-${stamp}.pdf`);
    const buf = await withHiddenWindow(reportHtml(pid, rep, 'light'), (w) => w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }));
    fs.writeFileSync(file, buf);
    const subject = `Radiology report: ${p.name}`;
    const body = `Dear ${p.doctor},\n\nPlease find the radiology report for ${p.name} attached.\n\n${store.data.settings.centerName}`;
    let opened = '';
    if (via === 'whatsapp') {
      let ph = String(doc.phone || '').replace(/[^\d]/g, '');
      if (ph.startsWith('00')) ph = ph.slice(2); else if (ph.startsWith('0')) ph = '20' + ph.slice(1);
      if (!ph) throw new Error('رقم تليفون الدكتور مش مسجل. ضيفه من تبويب الأطباء.');
      await shell.openExternal(`https://wa.me/${ph}?text=${encodeURIComponent(body)}`); opened = 'whatsapp';
    } else if (via === 'email') {
      if (!doc.email) throw new Error('إيميل الدكتور مش مسجل. ضيفه من تبويب الأطباء.');
      await shell.openExternal(`mailto:${encodeURIComponent(doc.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`); opened = 'email';
    }
    shell.showItemInFolder(file);
    return { file, opened };
  }));

  // ---- measurement import (one entry per source type; the type is chosen by the user's tab, never guessed)
  let ocrChild = null;
  const runOcr = (files, limitMs) => new Promise((resolve, reject) => {
    files = [].concat(files);
    let out = '', done = false;
    const child = spawn(process.execPath, [path.join(__dirname, 'lib', 'ocr-worker.js'), ...files], { env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' }), windowsHide: true });
    ocrChild = child;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(timer); ocrChild = null; fn(v); };
    const timer = setTimeout(() => { try { child.kill(); } catch (e) {} finish(reject, new Error('القراءة من الصورة أخدت وقت طويل وتم إيقافها. اكتب القيم يدوي أو جرّب صورة أوضح.')); }, limitMs || 120000);
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', (e) => finish(reject, e));
    child.on('close', () => { try { const j = JSON.parse(out); j.error ? finish(reject, new Error(j.error)) : finish(resolve, j.text); } catch (e) { finish(reject, new Error('تم إلغاء القراءة')); } });
  });
  // Draw the pages of an image-only PDF to PNG files (hidden window, no network, nothing leaves the computer).
  const renderPdfPages = async (file, width) => {
    const root = path.join(__dirname, 'node_modules', 'pdfjs-dist', 'legacy', 'build');
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: false, nodeIntegration: false, contextIsolation: true, webSecurity: true } });
    try {
      const html = path.join(os.tmpdir(), 'drc-pdf-' + Date.now() + '.html');
      fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><script src="' + require('url').pathToFileURL(path.join(root, 'pdf.js')).href + '"></script>');
      await w.loadFile(html);
      try { fs.unlinkSync(html); } catch (e) {}
      const b64 = fs.readFileSync(file).toString('base64');
      const workerUrl = require('url').pathToFileURL(path.join(root, 'pdf.worker.js')).href;
      const urls = await w.webContents.executeJavaScript(`(async () => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = ${JSON.stringify(workerUrl)};
        const bin = atob(${JSON.stringify(b64)}); const data = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
        const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
        const out = [];
        for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
          const pg = await doc.getPage(i); const v0 = pg.getViewport({ scale: 1 }); const sc = Math.max(1.5, Math.min(4, ${width} / v0.width));
          const vp = pg.getViewport({ scale: sc }); const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: ctx, viewport: vp }).promise;
          { const im = ctx.getImageData(0, 0, c.width, c.height), px = im.data; for (let k = 0; k < px.length; k += 4) { const l = 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2]; const b = l < 175 ? 0 : 255; px[k] = px[k + 1] = px[k + 2] = b; } ctx.putImageData(im, 0, 0); }
          out.push(c.toDataURL('image/png'));
        }
        return out; })()`);
      return urls.map((u, i) => { const f = path.join(os.tmpdir(), 'drc-pg-' + Date.now() + '-' + i + '.png'); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); return f; });
    } finally { w.destroy(); }
  };
  ipcMain.handle('import:cancel', wrap(() => { if (ocrChild) { try { ocrChild.kill(); } catch (e) {} } return true; }));
  ipcMain.handle('import:aliases', wrap(() => store.data.settings.aliases || {}));
  ipcMain.handle('import:saveAliases', wrap((a) => store.saveAliases(a)));
  ipcMain.handle('import:run', wrap(async (kind, report) => {
    const rep = sanitizeReport(report);
    const tg = imp.targets(rep, store.data.settings.aliases);
    const FILTERS = { excel: [{ name: 'Excel', extensions: ['xlsx', 'xls', 'csv'] }], pdf: [{ name: 'PDF', extensions: ['pdf'] }], image: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'tif', 'tiff'] }] };
    if (!FILTERS[kind]) throw new Error('نوع غير معروف');
    let file = process.env.DRC_IMPORT_FILE;
    if (!file) {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: FILTERS[kind] });
      if (r.canceled || !r.filePaths[0]) return null;
      file = r.filePaths[0];
    }
    let found, chars = 0;
    if (kind === 'excel') found = imp.parseRows(imp.readExcel(file), tg);
    else {
      let text, via = 'text';
      if (kind === 'pdf') {
        text = await imp.readPdfText(file);
        if (text.replace(/\s+/g, '').length < 20) { // image-only PDF: draw each page, then read it with OCR
          const texts = [];
          for (const w of [1400, 1900, 2400]) {
            const pages = await renderPdfPages(file, w);
            try { texts.push(await runOcr(pages, 300000)); } finally { pages.forEach((f) => { try { fs.unlinkSync(f); } catch (e) {} }); }
          }
          via = 'ocr'; chars = texts[0].length;
          return { file: path.basename(file), proposals: imp.toProposal(imp.voteParse(texts, tg)), chars, via };
        }
      } else {
        const texts = [];
        for (const w of [1400, 1900, 2400]) {
          const img = nativeImage.createFromPath(file); if (img.isEmpty()) throw new Error('الصورة مش مقروءة');
          const f2 = path.join(os.tmpdir(), 'drc-img-' + Date.now() + '-' + w + '.png');
          fs.writeFileSync(f2, img.resize({ width: w, quality: 'best' }).toPNG());
          try { texts.push(await runOcr(f2, 200000)); } finally { try { fs.unlinkSync(f2); } catch (e) {} }
        }
        return { file: path.basename(file), proposals: imp.toProposal(imp.voteParse(texts, tg)), chars: texts[0].length, via: 'ocr' };
      }
      chars = text.length;
      found = imp.parseText(text, tg);
      return { file: path.basename(file), proposals: imp.toProposal(found), chars, via };
    }
    return { file: path.basename(file), proposals: imp.toProposal(found), chars };
  }));

  createWindow();
  if (process.env.DRC_PDF_TEST) { // developer hook: render PDFs without dialogs
    (async () => {
      const p = store.data.patients[0];
      for (const t of ['light', 'dark']) {
        const buf = await withHiddenWindow(reportHtml(p.id, p.report, t), (w) => w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }));
        fs.writeFileSync(path.join(process.env.DRC_PDF_TEST, `r-${t}.pdf`), buf);
      }
      app.quit();
    })().catch((e) => { console.log('pdf test failed', e); app.exit(1); });
  }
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
