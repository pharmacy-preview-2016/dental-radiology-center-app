// Logic smoke test (no Electron needed): store + DICOM header parsing.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { Store } = require('../lib/store');
const { parseBuffer } = require('../lib/dicom');

function fakeDicom() {
  const el = (g, e, vr, val) => { const v = Buffer.from(val.length % 2 ? val + ' ' : val, 'latin1'); const h = Buffer.alloc(8); h.writeUInt16LE(g, 0); h.writeUInt16LE(e, 2); h.write(vr, 4, 'latin1'); h.writeUInt16LE(v.length, 6); return Buffer.concat([h, v]); };
  return Buffer.concat([Buffer.alloc(128), Buffer.from('DICM'),
    el(2, 0x10, 'UI', '1.2.840.10008.1.2.1'), el(8, 0x20, 'DA', '20261128'), el(8, 0x60, 'CS', 'PX'), el(0x10, 0x10, 'PN', 'Ahmed^Test')]);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drc-'));
const info = parseBuffer(fakeDicom());
assert.strictEqual(info.modality, 'PX'); assert.strictEqual(info.patientName, 'Ahmed Test'); assert.strictEqual(info.studyDate, '20261128');
const s = new Store(path.join(tmp, 'db'));
assert.throws(() => s.savePatient({ name: '', gender: 'ذكر', examTypes: ['بانوراما'], doctor: 'د. س' }));
assert.throws(() => s.savePatient({ name: 'x', gender: 'ذكر', examTypes: [], doctor: 'د. س' }));
const { id } = s.savePatient({ name: 'مريض تجريبي', gender: 'ذكر', examTypes: ['بانوراما', 'فوتو'], doctor: 'د. سارة', phone: '010' });
assert.strictEqual(s.snapshot().doctors.length, 1);
const dcm = path.join(tmp, 'a.dcm'); fs.writeFileSync(dcm, fakeDicom());
const png = path.join(tmp, 'b.png'); fs.writeFileSync(png, 'x');
const txt = path.join(tmp, 'c.txt'); fs.writeFileSync(txt, 'x');
const r = s.addFiles(id, [dcm, png, txt], false);
assert.deepStrictEqual(r.added, ['a.dcm', 'b.png']); assert.deepStrictEqual(r.rejected, ['c.txt']);
const p = r.data.patients[0]; assert.ok(p.files[0].validDicom); assert.strictEqual(p.files[0].dicom.modality, 'PX');
assert.ok(fs.existsSync(s.fullPath(p.files[0].stored)));
assert.throws(() => s.fullPath('../../etc/passwd'));
s.setArchived([id], true); assert.ok(s.snapshot().patients[0].archived);
assert.throws(() => s.deleteDoctor(s.snapshot().doctors[0].id));
const s2 = new Store(path.join(tmp, 'db')); assert.strictEqual(s2.snapshot().patients.length, 1); // persisted
s.deletePatients([id]); assert.strictEqual(s.snapshot().patients.length, 0);
// report
const { defaultReport, sanitizeReport, rowStatus, buildHtml } = require('../lib/report');
const dr = defaultReport();
assert.ok(dr.tables.length >= 3);
const row = { value: '85', min: '80', max: '84' };
assert.strictEqual(rowStatus(row), 'high'); assert.strictEqual(rowStatus({ value: '79', min: '80', max: '84' }), 'low');
assert.strictEqual(rowStatus({ value: '82', min: '80', max: '84' }), 'ok'); assert.strictEqual(rowStatus({ value: '', min: '80', max: '84' }), '');
const bad = sanitizeReport({ title: 'x', tables: [{ title: '<b>', rows: [{ name: 'a', value: 1 }] }], sections: [{ id: 'evil' }] });
assert.strictEqual(bad.sections.length, 4);
const s3 = new Store(path.join(tmp, 'db3')); const pid = s3.savePatient({ name: 'س', gender: 'ذكر', examTypes: ['بانوراما'], doctor: 'د' }).id;
const saved = s3.saveReport(pid, Object.assign(defaultReport(), { notes: 'ملاحظة <script>' })); assert.strictEqual(new Store(path.join(tmp, 'db3')).getPatient(pid).report.notes, saved.notes);
const light = buildHtml({ patient: s3.getPatient(pid), report: saved, center: 'مركز', theme: 'light', fontsCss: '', images: [] });
const dark = buildHtml({ patient: s3.getPatient(pid), report: saved, center: 'مركز', theme: 'dark', fontsCss: '', images: [] });
assert.ok(light.includes('#FFFFFF') && dark.includes('#0A111F') && !light.includes('<script>') && !/\p{Extended_Pictographic}/u.test(light));
console.log('smoke ok');
