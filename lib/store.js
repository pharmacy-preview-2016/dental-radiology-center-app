// JSON file database + archive folder. No native modules, so the exe builds anywhere.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readDicomInfo } = require('./dicom');
const { sanitizeReport } = require('./report');

const EXAM_TYPES = ['بانوراما', 'سيفالو', 'تريسينج', 'فوتو'];
const KIND_BY_EXT = { '.dcm': 'DICOM', '.dicom': 'DICOM', '.jpg': 'JPG', '.jpeg': 'JPG', '.png': 'PNG' };

function uid() { return crypto.randomBytes(6).toString('hex'); }

class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'database.json');
    this.filesDir = path.join(dir, 'archive');
    fs.mkdirSync(this.filesDir, { recursive: true });
    this.data = this._load();
  }

  _load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      d.patients = d.patients || [];
      d.doctors = d.doctors || [];
      d.settings = Object.assign({ centerName: 'مركز أشعة الأسنان', theme: 'dark' }, d.settings || {});
      return d;
    } catch (e) {
      return { patients: [], doctors: [], settings: { centerName: 'مركز أشعة الأسنان' } };
    }
  }

  _save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    fs.renameSync(tmp, this.file);
  }

  snapshot() { return JSON.parse(JSON.stringify(this.data)); }

  // ---- doctors
  _ensureDoctor(name) {
    name = (name || '').trim();
    if (!name) return '';
    if (!this.data.doctors.some((d) => d.name === name)) {
      this.data.doctors.push({ id: uid(), name, phone: '', clinic: '' });
    }
    return name;
  }
  saveDoctor(doc) {
    const name = (doc.name || '').trim();
    if (!name) throw new Error('اسم الدكتور مطلوب');
    if (doc.id) {
      const d = this.data.doctors.find((x) => x.id === doc.id);
      if (!d) throw new Error('الدكتور غير موجود');
      const old = d.name;
      Object.assign(d, { name, phone: doc.phone || '', clinic: doc.clinic || '', email: (doc.email || '').trim() });
      if (old !== name) this.data.patients.forEach((p) => { if (p.doctor === old) p.doctor = name; });
    } else {
      if (this.data.doctors.some((x) => x.name === name)) throw new Error('الدكتور موجود بالفعل');
      this.data.doctors.push({ id: uid(), name, phone: doc.phone || '', clinic: doc.clinic || '', email: (doc.email || '').trim() });
    }
    this._save();
    return this.snapshot();
  }
  deleteDoctor(id) {
    const d = this.data.doctors.find((x) => x.id === id);
    if (!d) return this.snapshot();
    if (this.data.patients.some((p) => p.doctor === d.name)) throw new Error('الدكتور عنده مرضى، مينفعش يتحذف');
    this.data.doctors = this.data.doctors.filter((x) => x.id !== id);
    this._save();
    return this.snapshot();
  }

  // ---- patients
  savePatient(p) {
    const name = (p.name || '').trim();
    if (!name) throw new Error('اسم المريض مطلوب');
    const examTypes = (p.examTypes || []).filter((e) => EXAM_TYPES.includes(e));
    if (!examTypes.length) throw new Error('اختار نوع فحص واحد على الأقل');
    if (p.gender !== 'ذكر' && p.gender !== 'أنثى') throw new Error('اختار الجنس');
    const doctor = this._ensureDoctor(p.doctor);
    if (!doctor) throw new Error('اسم الدكتور مطلوب');
    const fields = {
      name, birthDate: p.birthDate || '', phone: (p.phone || '').trim(), doctor,
      gender: p.gender, examTypes, status: p.status || 'auto', notes: p.notes || '',
    };
    let rec;
    if (p.id) {
      rec = this.data.patients.find((x) => x.id === p.id);
      if (!rec) throw new Error('المريض غير موجود');
      Object.assign(rec, fields);
    } else {
      rec = Object.assign({ id: uid(), createdAt: new Date().toISOString(), archived: false, files: [], photo: null }, fields);
      this.data.patients.push(rec);
    }
    if (!examTypes.includes('فوتو') && rec.photo) {
      this._removeFile(rec.photo.stored);
      rec.photo = null;
    }
    this._save();
    return { id: rec.id, data: this.snapshot() };
  }

  setArchived(ids, archived) {
    this.data.patients.forEach((p) => { if (ids.includes(p.id)) p.archived = !!archived; });
    this._save();
    return this.snapshot();
  }

  deletePatients(ids) {
    for (const p of this.data.patients.filter((x) => ids.includes(x.id))) {
      try { fs.rmSync(path.join(this.filesDir, p.id), { recursive: true, force: true }); } catch (e) {}
    }
    this.data.patients = this.data.patients.filter((p) => !ids.includes(p.id));
    this._save();
    return this.snapshot();
  }

  // ---- files
  _removeFile(stored) {
    if (!stored) return;
    try { fs.rmSync(path.join(this.filesDir, stored), { force: true }); } catch (e) {}
  }

  classify(file) {
    const ext = path.extname(file).toLowerCase();
    return KIND_BY_EXT[ext] || null;
  }

  addFiles(patientId, paths, asPhoto, types) {
    const p = this.data.patients.find((x) => x.id === patientId);
    if (!p) throw new Error('المريض غير موجود');
    const rejected = [];
    const added = [];
    const dir = path.join(this.filesDir, p.id);
    fs.mkdirSync(dir, { recursive: true });
    for (const src of paths) {
      const kind = this.classify(src);
      if (!kind || (asPhoto && kind === 'DICOM')) { rejected.push(path.basename(src)); continue; }
      const id = uid();
      const stored = path.join(p.id, id + path.extname(src).toLowerCase());
      fs.copyFileSync(src, path.join(this.filesDir, stored));
      const size = fs.statSync(src).size;
      const rec = { id, name: path.basename(src), kind, size, stored, addedAt: new Date().toISOString() };
      if (types && types[src]) rec.scanType = String(types[src]).slice(0, 40);
      if (kind === 'DICOM') {
        const info = readDicomInfo(src);
        rec.dicom = info; // null when the file has no DICM preamble
        rec.validDicom = !!info;
      }
      if (asPhoto) {
        if (p.photo) this._removeFile(p.photo.stored);
        p.photo = rec;
      } else {
        p.files.push(rec);
      }
      added.push(rec.name);
    }
    this._save();
    return { added, rejected, data: this.snapshot() };
  }

  removeFile(patientId, fileId) {
    const p = this.data.patients.find((x) => x.id === patientId);
    if (!p) return this.snapshot();
    const f = p.files.find((x) => x.id === fileId);
    if (f) this._removeFile(f.stored);
    p.files = p.files.filter((x) => x.id !== fileId);
    this._save();
    return this.snapshot();
  }

  fullPath(stored) {
    const full = path.resolve(this.filesDir, stored);
    if (!full.startsWith(path.resolve(this.filesDir) + path.sep)) throw new Error('مسار غير صالح');
    return full;
  }

  setFileType(patientId, fileId, type) {
    const p = this.data.patients.find((x) => x.id === patientId);
    if (!p) throw new Error('المريض غير موجود');
    const f = [...p.files, p.photo].filter(Boolean).find((x) => x.id === fileId);
    if (!f) throw new Error('الملف غير موجود');
    f.scanType = String(type || '').slice(0, 40);
    this._save();
    return this.snapshot();
  }

  saveReport(patientId, report) {
    const p = this.data.patients.find((x) => x.id === patientId);
    if (!p) throw new Error('المريض غير موجود');
    p.report = sanitizeReport(report);
    this._save();
    return p.report;
  }

  saveAliases(a) {
    const out = {};
    Object.keys(a || {}).slice(0, 300).forEach((k) => {
      const list = (Array.isArray(a[k]) ? a[k] : String(a[k]).split(/[,\n;\u060c]/)).map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 30);
      if (list.length) out[String(k).slice(0, 80)] = list;
    });
    this.data.settings.aliases = out;
    this._save();
    return out;
  }

  getPatient(id) { return this.data.patients.find((x) => x.id === id); }

  saveSettings(s) {
    this.data.settings = Object.assign(this.data.settings, { centerName: (s.centerName || '').trim() || 'مركز أشعة الأسنان', theme: s.theme === 'light' ? 'light' : 'dark' });
    ['logo', 'signature'].forEach((k) => { if (s[k] === null) delete this.data.settings[k]; else if (typeof s[k] === 'string' && s[k].startsWith('data:image/') && s[k].length < 2000000) this.data.settings[k] = s[k]; });
    if (typeof s.signerName === 'string') this.data.settings.signerName = s.signerName.trim().slice(0, 80);
    this._save();
    return this.snapshot();
  }

  loadDemo() {
    const docs = ['د. محمد عبد العزيز', 'د. سارة الشاذلي', 'د. أحمد رضوان'];
    docs.forEach((d) => this._ensureDoctor(d));
    const rows = [
      ['أحمد محمد السيد', 'ذكر', '1992-03-14', '01055523410', docs[0], ['بانوراما']],
      ['منى خالد إبراهيم', 'أنثى', '1998-07-02', '01144288900', docs[1], ['سيفالو', 'تريسينج']],
      ['يوسف عادل حلمي', 'ذكر', '1985-11-21', '01277014560', docs[0], ['بانوراما']],
      ['سلمى مصطفى كامل', 'أنثى', '2004-01-30', '01022977340', docs[2], ['فوتو']],
    ];
    rows.forEach(([name, gender, birthDate, phone, doctor, examTypes]) => {
      this.data.patients.push({ id: uid(), createdAt: new Date().toISOString(), archived: false, files: [], photo: null,
        name, gender, birthDate, phone, doctor, examTypes, status: 'auto', notes: '' });
    });
    this._save();
    return this.snapshot();
  }

  exportBackup(dest) {
    fs.writeFileSync(dest, JSON.stringify(this.data, null, 1));
  }
}

module.exports = { Store, EXAM_TYPES };
