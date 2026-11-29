const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = async (ch, ...args) => {
  const r = await ipcRenderer.invoke(ch, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

contextBridge.exposeInMainWorld('api', {
  getDb: () => call('db:get'),
  dataDir: () => call('db:dataDir'),
  savePatient: (p) => call('patient:save', p),
  archivePatients: (ids, v) => call('patient:archive', ids, v),
  deletePatients: (ids) => call('patient:delete', ids),
  saveDoctor: (d) => call('doctor:save', d),
  deleteDoctor: (id) => call('doctor:delete', id),
  saveSettings: (s) => call('settings:save', s),
  defaultReport: () => call('report:default'),
  saveReport: (pid, rep) => call('report:save', pid, rep),
  reportHtml: (pid, rep, theme) => call('report:html', pid, rep, theme),
  exportPdf: (pid, rep, mode) => call('report:pdf', pid, rep, mode),
  printReport: (pid, rep) => call('report:print', pid, rep),
  importRun: (kind, rep) => call('import:run', kind, rep),
  importCancel: () => call('import:cancel'),
  importAliases: () => call('import:aliases'),
  importSaveAliases: (a) => call('import:saveAliases', a),
  brandPick: () => call('brand:pick'),
  sendReport: (pid, rep, via) => call('report:send', pid, rep, via),
  showFile: (p) => call('file:show', p),
  loadDemo: () => call('demo:load'),
  pickFiles: (kind) => call('files:pick', kind),
  describeFiles: (paths) => call('files:describe', paths),
  pathOf: (file) => webUtils.getPathForFile(file),
  addFiles: (pid, paths, asPhoto, types) => call('files:add', pid, paths, asPhoto, types),
  setFileType: (pid, fid, t) => call('files:setType', pid, fid, t),
  pixels: (stored) => call('files:pixels', stored),
  thumb: (p) => call('files:thumb', p),
  removeFile: (pid, fid) => call('files:remove', pid, fid),
  openFile: (stored) => call('files:open', stored),
  revealFile: (stored) => call('files:reveal', stored),
  dataUrl: (stored) => call('files:dataUrl', stored),
  openDataFolder: () => call('folder:open'),
  exportBackup: () => call('backup:export'),
});
