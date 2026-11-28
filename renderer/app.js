'use strict';
const EXAMS = ['بانوراما', 'سيفالو', 'تريسينج', 'فوتو'];
const ICON = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>',
  box: '<path d="M4 8l8-4 8 4v11l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v11"/>',
  doc: '<path d="M12 3v4M12 17v4M5 8l3 2M16 14l3 2M19 8l-3 2M8 14l-3 2"/><circle cx="12" cy="12" r="3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M17 3l4 4L8 20l-5 1 1-5z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3 17l5-4 4 3 4-4 5 5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/>',
};
const svg = (n, s = 15, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${ICON[n]}</svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = { db: null, tab: 'patients', sel: null, q: '', fExam: '', fDoc: '', fDate: 'all', multi: new Set(), previewFile: null };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = 'toast'), 3200);
}
const fail = (e) => toast(e.message.replace(/^Error invoking remote method '[^']+': Error: /, ''), true);

function ageOf(b) {
  if (!b) return '';
  const d = new Date(b); if (isNaN(d)) return '';
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a >= 0 ? a : '';
}
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); };
const fmtTime = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
const kindClass = (k) => ({ DICOM: 'b-dcm', JPG: 'b-jpg', PNG: 'b-png' }[k] || 'b-jpg');

function statusOf(p) {
  if (p.status && p.status !== 'auto') return p.status;
  return p.files.length || (p.photo && p.examTypes.length === 1 && p.examTypes[0] === 'فوتو') ? 'done' : 'wait';
}
const STATUS = { done: ['مكتمل', 'c-ok'], wait: ['بانتظار الصور', 'c-wait'], prog: ['قيد المعالجة', 'c-prog'] };
const chip = (p) => { const [t, c] = STATUS[statusOf(p)]; return `<span class="chip ${c}"><span class="dot"></span>${t}</span>`; };

async function refresh(data) {
  S.db = data || (await window.api.getDb());
  if (S.sel && !S.db.patients.some((p) => p.id === S.sel)) S.sel = null;
  render();
}

// ------------------------------------------------------------ layout
function render() {
  document.body.classList.toggle('light', S.db.settings.theme === 'light');
  $('#centerName').textContent = S.db.settings.centerName;
  const tabs = [['patients', 'المرضى', 'user'], ['archive', 'الأرشيف', 'box'], ['doctors', 'الأطباء', 'doc'], ['settings', 'الإعدادات', 'gear']];
  $('#tabs').innerHTML = tabs.map(([k, l, i]) => `<div class="tab ${S.tab === k ? 'active' : ''}" data-tab="${k}">${svg(i)}${l}</div>`).join('');
  $$('#tabs .tab').forEach((t) => (t.onclick = () => { S.tab = t.dataset.tab; S.sel = null; S.multi.clear(); S.previewFile = null; render(); }));
  const active = S.db.patients.filter((p) => !p.archived).length;
  $('#sbInfo').textContent = `${active} مريض نشط · ${S.db.patients.length - active} في الأرشيف`;
  if (S.tab === 'patients' || S.tab === 'archive') renderPatients(S.tab === 'archive');
  else if (S.tab === 'doctors') renderDoctors();
  else renderSettings();
}

function filtered(archived) {
  const q = S.q.trim().toLowerCase();
  const now = Date.now();
  const days = { d7: 7, d30: 30, d365: 365 }[S.fDate];
  return S.db.patients.filter((p) => {
    if (!!p.archived !== archived) return false;
    if (q && !matchQ(p, q)) return false;
    if (S.fExam && !p.examTypes.includes(S.fExam)) return false;
    if (S.fDoc && p.doctor !== S.fDoc) return false;
    if (days && now - new Date(p.createdAt).getTime() > days * 864e5) return false;
    return true;
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function matchQ(p, q) {
  if (p.name.toLowerCase().includes(q) || (p.phone || '').includes(q) || (p.doctor || '').toLowerCase().includes(q)) return true;
  if (q.startsWith('drc-')) return ('drc-' + p.id).toLowerCase() === q || ('drc-' + p.id).toLowerCase().startsWith(q);
  // dates: 2026-11-28, 28/11/2026, 28-11-2026, 11/2026, 2026
  const d = new Date(p.createdAt); const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), yy = d.getFullYear();
  const forms = [`${yy}-${mm}-${dd}`, `${dd}/${mm}/${yy}`, `${dd}-${mm}-${yy}`, `${mm}/${yy}`, `${yy}-${mm}`, String(yy)];
  return /^[\d\/\-]+$/.test(q) && forms.some((f) => f.startsWith(q) || f === q || (q.length >= 4 && f.includes(q)));
}

function statsHtml() {
  const P = S.db.patients.filter((p) => !p.archived);
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const m0 = new Date(t0.getFullYear(), t0.getMonth(), 1);
  const today = P.filter((p) => new Date(p.createdAt) >= t0).length;
  const month = P.filter((p) => new Date(p.createdAt) >= m0).length;
  const dcm = S.db.patients.reduce((n, p) => n + p.files.filter((f) => f.kind === 'DICOM').length, 0);
  const card = (ic, col, bg, n, l) => `<div class="stat"><div class="ic" style="background:${bg};color:${col}">${svg(ic, 19)}</div><div><div class="num">${n.toLocaleString('en-US')}</div><div class="lbl">${l}</div></div></div>`;
  return `<div class="stats">${card('user', '#2DD4BF', 'rgba(45,212,191,.12)', today, 'حالات اليوم')}${card('cal', '#38BDF8', 'rgba(56,189,248,.12)', month, 'حالات هذا الشهر')}${card('doc', '#FBBF24', 'rgba(251,191,36,.12)', S.db.doctors.length, 'طبيب محيل')}${card('img', '#34D399', 'rgba(52,211,153,.12)', dcm, 'ملف DICOM محفوظ')}</div>`;
}

function renderPatients(archive) {
  const rows = filtered(archive);
  const sel = S.db.patients.find((p) => p.id === S.sel);
  const docOpts = ['<option value="">الكل</option>'].concat(S.db.doctors.map((d) => `<option ${S.fDoc === d.name ? 'selected' : ''}>${esc(d.name)}</option>`)).join('');
  const examOpts = ['<option value="">الكل</option>'].concat(EXAMS.map((e) => `<option ${S.fExam === e ? 'selected' : ''}>${e}</option>`)).join('');
  const dateOpts = [['all', 'الكل'], ['d7', 'آخر 7 أيام'], ['d30', 'آخر 30 يوم'], ['d365', 'آخر سنة']].map(([v, l]) => `<option value="${v}" ${S.fDate === v ? 'selected' : ''}>${l}</option>`).join('');
  const toolbar = archive
    ? `<button class="btn ghost" id="bRestore">${svg('restore', 14)}استرجاع من الأرشيف</button><button class="btn ghost" id="bDel">${svg('trash', 14)}حذف نهائي</button>`
    : `<button class="btn primary" id="bAdd">${svg('plus', 14)}إضافة مريض</button><button class="btn ghost" id="bEdit">${svg('edit', 14)}تعديل</button><button class="btn ghost" id="bImport">${svg('upload', 14)}رفع صور</button><button class="btn ghost" id="bReport">${svg('report', 14)}تقرير</button><button class="btn ghost" id="bDel">${svg('trash', 14)}حذف</button><button class="btn ghost" id="bArch">${svg('box', 14)}أرشفة</button>`;
  $('#content').innerHTML = `
  <div class="toolbar">${toolbar}<div class="search">${svg('search', 14)}<input id="q" placeholder="بحث: الاسم، التليفون، التاريخ (28/11/2026)، أو كود الحالة DRC-…" value="${esc(S.q)}"></div></div>
  ${archive ? '' : statsHtml()}
  <div class="main">
    <div class="tablewrap">
      <div class="filters">
        <label class="filt">نوع الفحص: <select id="fExam">${examOpts}</select></label>
        <label class="filt">الدكتور: <select id="fDoc">${docOpts}</select></label>
        <label class="filt">التاريخ: <select id="fDate">${dateOpts}</select></label>
        <span class="hint">${rows.length} حالة${S.multi.size > 1 ? ` · ${S.multi.size} محددة` : ''}</span>
      </div>
      <div class="tscroll"><table><thead><tr><th>المريض</th><th>الدكتور المحيل</th><th>نوع الفحص</th><th>التليفون</th><th>التاريخ</th><th>الملفات</th><th>الحالة</th></tr></thead><tbody>
      ${rows.map((p) => `<tr data-id="${p.id}" class="${S.sel === p.id ? 'sel' : ''} ${S.multi.has(p.id) ? 'multi' : ''}">
        <td><div class="pname">${esc(p.name)}</div><div class="psub">${p.gender}${ageOf(p.birthDate) !== '' ? ' · ' + ageOf(p.birthDate) + ' سنة' : ''}</div></td>
        <td>${esc(p.doctor)}</td><td>${p.examTypes.join(' + ')}</td>
        <td style="direction:ltr;text-align:right">${esc(p.phone)}</td><td>${fmtTime(p.createdAt)}</td>
        <td>${[...new Set(p.files.map((f) => f.kind))].map((k) => `<span class="badge ${kindClass(k)}">${k}</span>`).join(' ') || '<span class="psub">لا يوجد</span>'}</td>
        <td>${chip(p)}</td></tr>`).join('') || `<tr><td colspan="7" class="empty">${archive ? 'الأرشيف فاضي' : 'مفيش مرضى لسه. دوس "إضافة مريض" عشان تبدأ.'}</td></tr>`}
      </tbody></table></div>
    </div>
    <div class="side" id="side"></div>
  </div>`;
  let qt = null;
  $('#q').oninput = (e) => { S.q = e.target.value; const pos = e.target.selectionStart; clearTimeout(qt); qt = setTimeout(() => { renderPatients(archive); const i = $('#q'); i.focus(); i.setSelectionRange(pos, pos); }, 120); };
  $('#fExam').onchange = (e) => { S.fExam = e.target.value; renderPatients(archive); };
  $('#fDoc').onchange = (e) => { S.fDoc = e.target.value; renderPatients(archive); };
  $('#fDate').onchange = (e) => { S.fDate = e.target.value; renderPatients(archive); };
  $$('tbody tr[data-id]').forEach((tr) => {
    tr.onclick = (ev) => {
      const id = tr.dataset.id;
      if (ev.ctrlKey || ev.metaKey) { S.multi.has(id) ? S.multi.delete(id) : S.multi.add(id); S.sel = id; }
      else { S.multi.clear(); S.sel = id; }
      S.previewFile = null; renderPatients(archive);
    };
    tr.ondblclick = () => { if (!archive) openPatientForm(S.db.patients.find((p) => p.id === tr.dataset.id)); };
  });
  const ids = () => (S.multi.size ? [...S.multi] : S.sel ? [S.sel] : []);
  const need = () => { if (!ids().length) { toast('اختار مريض الأول', true); return false; } return true; };
  if ($('#bAdd')) $('#bAdd').onclick = () => openPatientForm(null);
  if ($('#bEdit')) $('#bEdit').onclick = () => { if (S.sel) openPatientForm(sel); else toast('اختار مريض الأول', true); };
  if ($('#bImport')) $('#bImport').onclick = () => { if (S.sel) openImport(sel); else toast('اختار مريض الأول', true); };
  if ($('#bReport')) $('#bReport').onclick = () => { if (S.sel) openReport(sel); else toast('اختار مريض الأول', true); };
  if ($('#bArch')) $('#bArch').onclick = async () => { if (!need()) return; try { const n = ids().length; await refresh(await window.api.archivePatients(ids(), true)); S.multi.clear(); toast(`تمت الأرشفة (${n})`); } catch (e) { fail(e); } };
  if ($('#bRestore')) $('#bRestore').onclick = async () => { if (!need()) return; try { await refresh(await window.api.archivePatients(ids(), false)); S.multi.clear(); toast('تم الاسترجاع'); } catch (e) { fail(e); } };
  $('#bDel').onclick = () => {
    if (!need()) return;
    const n = ids().length;
    confirmBox(`حذف ${n} مريض نهائيًا؟`, 'هيتحذفوا كل ملفاتهم كمان ومينفعش ترجعهم. لو عايز تحتفظ بيهم استخدم الأرشفة.', 'حذف', async () => {
      try { await refresh(await window.api.deletePatients(ids())); S.multi.clear(); S.sel = null; toast('تم الحذف'); } catch (e) { fail(e); }
    });
  };
  renderSide(sel, archive);
}

function renderSide(p, archive) {
  const side = $('#side');
  if (!p) { side.innerHTML = `<div class="ph">${svg('img', 15)}معاينة الحالة</div><div class="empty big">اختار مريض من القايمة عشان تشوف تفاصيله وصوره</div>`; return; }
  const pf = S.previewFile ? [...p.files, p.photo].filter(Boolean).find((f) => f.id === S.previewFile) : null;
  side.innerHTML = `<div class="ph">${svg('img', 15)}معاينة الحالة</div>
  <div class="preview" id="pv">${pf ? '' : '<div class="pvhint">اختار ملف من القايمة تحت للمعاينة</div>'}${pf ? `<span class="tag badge ${kindClass(pf.kind)}">${pf.kind}</span><span class="cap">${esc(pf.name)}</span>` : ''}</div>
  <div class="scroll">
  <div class="kv"><span class="k">المريض</span><span class="v">${esc(p.name)}</span></div>
  <div class="kv"><span class="k">الدكتور المحيل</span><span class="v">${esc(p.doctor)}</span></div>
  <div class="kv"><span class="k">نوع الفحص</span><span class="v">${p.examTypes.join(' + ')}</span></div>
  <div class="kv"><span class="k">التليفون</span><span class="v" style="direction:ltr">${esc(p.phone) || '—'}</span></div>
  <div class="kv"><span class="k">تاريخ التسجيل</span><span class="v">${fmtDate(p.createdAt)}</span></div>
  <div style="border-top:1px solid var(--border);margin:8px 4px 4px"></div>
  <div class="files">
    ${[...p.files, ...(p.photo ? [p.photo] : [])].map((f) => `<div class="frow ${S.previewFile === f.id ? 'on' : ''}" data-f="${f.id}"><span class="badge ${kindClass(f.kind)}">${f.photoOnly ? 'صورة' : f.kind}</span><span class="fname">${esc(f.name)}</span><span class="sz">${fmtSize(f.size)}</span></div>`).join('') || '<div class="psub" style="padding:4px 4px">لا توجد ملفات لسه</div>'}
  </div>
  ${pf ? `<div class="factions"><button class="btn ghost sm" id="fOpen">فتح</button><button class="btn ghost sm" id="fReveal">إظهار في المجلد</button>${pf === p.photo || archive ? '' : '<button class="btn ghost sm danger" id="fDel">حذف الملف</button>'}</div>` : ''}
  </div>`;
  $$('.frow', side).forEach((r) => (r.onclick = () => { S.previewFile = r.dataset.f; renderSide(p, archive); }));
  if (pf) {
    const pv = $('#pv');
    if (pf.kind === 'DICOM') {
      const d = pf.dicom;
      pv.insertAdjacentHTML('afterbegin', `<div class="dcm"><div class="dcmt">${pf.validDicom ? 'ملف DICOM سليم' : 'الملف امتداده DICOM بس مفيش ترويسة DICOM صحيحة'}</div>${d ? [['الاسم داخل الملف', d.patientName], ['نوع الفحص', d.modality], ['تاريخ الفحص', d.studyDate], ['الأبعاد', d.rows && d.columns ? `${d.columns}×${d.rows}` : ''], ['الجهاز', d.manufacturer]].filter((x) => x[1]).map(([k, v]) => `<div class="dk"><span>${k}</span><b>${esc(v)}</b></div>`).join('') : ''}<div class="dnote">العرض جوه البرنامج مش متاح لـ DICOM، استخدم "فتح" وهيفتح ببرنامج الأشعة عندك.</div></div>`);
    } else {
      window.api.dataUrl(pf.stored).then((u) => { const im = new Image(); im.src = u; pv.insertAdjacentElement('afterbegin', im); }).catch(fail);
    }
    $('#fOpen').onclick = () => window.api.openFile(pf.stored).catch(fail);
    $('#fReveal').onclick = () => window.api.revealFile(pf.stored).catch(fail);
    if ($('#fDel')) $('#fDel').onclick = () => confirmBox('حذف الملف؟', esc(pf.name), 'حذف', async () => { try { S.previewFile = null; await refresh(await window.api.removeFile(p.id, pf.id)); } catch (e) { fail(e); } });
  }
}

// ------------------------------------------------------------ modals
function modal(html, cls = '') {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="overlay"><div class="card ${cls}">${html}</div></div>`;
  const close = () => (root.innerHTML = '');
  $('.overlay', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('overlay')) close(); });
  return close;
}
function confirmBox(title, body, okLabel, onOk) {
  const close = modal(`<div class="ch"><div><div class="t1">${title}</div><div class="t2">${body}</div></div></div><div class="cf"><button class="btn danger" id="ok">${okLabel}</button><button class="btn ghost" id="no">إلغاء</button></div>`, 'small');
  $('#no').onclick = close; $('#ok').onclick = () => { close(); onOk(); };
}

function openPatientForm(p) {
  const st = { exam: new Set(p ? p.examTypes : []), gender: p ? p.gender : '' };
  const docList = S.db.doctors.map((d) => `<option value="${esc(d.name)}">`).join('');
  const close = modal(`
  <div class="ch"><div class="avatar sm">${svg(p ? 'edit' : 'plus', 16)}</div><div><div class="t1">${p ? 'تعديل بيانات مريض' : 'إضافة مريض'}</div><div class="t2">البيانات الأساسية للحالة</div></div></div>
  <div class="cb">
    <div class="field full"><label>اسم المريض <span class="req">*</span></label><input class="inp" id="fName" value="${esc(p?.name)}" placeholder="الاسم ثلاثي"></div>
    <div class="field"><label>تاريخ الميلاد</label><input class="inp" type="date" id="fBirth" value="${esc(p?.birthDate)}"></div>
    <div class="field"><label>التليفون</label><input class="inp" id="fPhone" style="direction:ltr;text-align:right" value="${esc(p?.phone)}" placeholder="01xxxxxxxxx"></div>
    <div class="field"><label>الدكتور المحيل <span class="req">*</span></label><input class="inp" id="fDoctor" list="docs" value="${esc(p?.doctor)}" placeholder="اختار أو اكتب اسم جديد"><datalist id="docs">${docList}</datalist></div>
    <div class="field"><label>الجنس <span class="req">*</span></label><div class="seg" id="gseg"><div class="o" data-g="ذكر">ذكر</div><div class="o" data-g="أنثى">أنثى</div></div></div>
    <div class="field full"><label>نوع الفحص <span class="req">*</span> <span class="hint">(ممكن أكتر من اختيار)</span></label><div class="chips" id="exams">${EXAMS.map((e) => `<div class="xchip" data-e="${e}"><span class="bx">${svg('check', 11, 'stroke-width="3.4" stroke="#052b26"')}</span>${e}</div>`).join('')}</div></div>
    <div id="photoBox" class="camb" style="display:none"><div class="ci">${svg('cam', 22)}</div><div><div class="ct1">إضافة صورة المريض</div><div class="ct2" id="photoName">الفحص فوتو: اختار صورة JPG أو PNG للمريض</div></div><button class="btn ghost cb2" id="photoBtn" type="button">اختيار صورة</button></div>
    <div class="field"><label>الحالة</label><select class="inp" id="fStatus"><option value="auto">تلقائي (حسب وجود الصور)</option><option value="prog">قيد المعالجة</option><option value="wait">بانتظار الصور</option><option value="done">مكتمل</option></select></div>
    <div class="field"><label>ملاحظات</label><input class="inp" id="fNotes" value="${esc(p?.notes)}"></div>
  </div>
  <div class="cf"><button class="btn primary" id="save">حفظ المريض</button>${p ? '' : '<button class="btn ghost" id="saveImp">حفظ ورفع الصور</button>'}<button class="btn ghost" id="cancel">إلغاء</button></div>`);
  $('#fStatus').value = p?.status || 'auto';
  let photoPath = null;
  const sync = () => {
    $$('#gseg .o').forEach((o) => o.classList.toggle('on', o.dataset.g === st.gender));
    $$('#exams .xchip').forEach((x) => x.classList.toggle('on', st.exam.has(x.dataset.e)));
    $('#photoBox').style.display = st.exam.has('فوتو') ? 'flex' : 'none';
    if (p?.photo && !photoPath) $('#photoName').textContent = 'الصورة الحالية: ' + p.photo.name;
  };
  $$('#gseg .o').forEach((o) => (o.onclick = () => { st.gender = o.dataset.g; sync(); }));
  $$('#exams .xchip').forEach((x) => (x.onclick = () => { st.exam.has(x.dataset.e) ? st.exam.delete(x.dataset.e) : st.exam.add(x.dataset.e); sync(); }));
  $('#photoBtn').onclick = async () => { try { const r = await window.api.pickFiles('photo'); if (r[0]) { photoPath = r[0].path; $('#photoName').textContent = r[0].name; } } catch (e) { fail(e); } };
  $('#cancel').onclick = close;
  const submit = async (thenImport) => {
    try {
      const res = await window.api.savePatient({ id: p?.id, name: $('#fName').value, birthDate: $('#fBirth').value, phone: $('#fPhone').value, doctor: $('#fDoctor').value, gender: st.gender, examTypes: [...st.exam], status: $('#fStatus').value, notes: $('#fNotes').value });
      let data = res.data;
      if (photoPath && st.exam.has('فوتو')) { const r = await window.api.addFiles(res.id, [photoPath], true); data = r.data; }
      close(); S.sel = res.id; S.tab = 'patients'; await refresh(data); toast(p ? 'تم حفظ التعديل' : 'تمت إضافة المريض');
      if (thenImport) openImport(S.db.patients.find((x) => x.id === res.id));
    } catch (e) { fail(e); }
  };
  $('#save').onclick = () => submit(false);
  if ($('#saveImp')) $('#saveImp').onclick = () => submit(true);
  sync();
  $('#fName').focus();
}

function openImport(p) {
  let staged = []; // {path,name,size,kind}
  const close = modal(`
  <div class="ch"><div class="avatar">${esc(p.name.trim()[0] || '؟')}</div><div style="flex:1"><div class="t1">${esc(p.name)}</div><div class="t2">${esc(p.doctor)} · ${p.examTypes.join(' + ')}</div></div><span class="stepchip">رفع الصور</span></div>
  <div class="cb1">
    <div class="drop" id="drop"><div class="di">${svg('upload', 26)}</div><div class="dt1">اسحب الملفات هنا أو دوس للاختيار</div><div class="dt2">الصيغة الأساسية للأشعة</div><span class="dt3">DICOM (.dcm) · الأساسي</span><div class="dt2" style="margin-top:2px">JPG و PNG مقبولين كاحتياطي</div></div>
    <div class="flist"><div class="fh">الملفات اللي هتترفع <span id="cnt"></span></div><div class="fbody" id="fbody"></div></div>
    <div id="pngNote"></div>
  </div>
  <div class="cf"><button class="btn primary" id="go">حفظ في الأرشيف</button><button class="btn ghost" id="cancel">إلغاء</button></div>`, 'wide');
  const draw = () => {
    $('#cnt').textContent = staged.length ? `${staged.length} ملف` : '';
    $('#fbody').innerHTML = staged.map((f, i) => `<div class="irow"><span class="badge ${kindClass(f.kind)}">${f.kind || '؟'}</span><div><div class="fn">${esc(f.name)}</div><div class="fm">${fmtSize(f.size)}${f.kind ? '' : ' · صيغة غير مدعومة، هتتتجاهل'}</div></div><span class="st">${f.kind === 'PNG' ? '<span class="chip c-wait">احتياطي</span>' : ''}<button class="x" data-i="${i}">${svg('x', 14)}</button></span></div>`).join('') || '<div class="empty">لسه ماتحددش ملفات</div>';
    $$('#fbody .x').forEach((b) => (b.onclick = () => { staged.splice(+b.dataset.i, 1); draw(); }));
    $('#pngNote').innerHTML = staged.some((f) => f.kind === 'PNG') ? `<div class="note">${svg('doc', 14)}PNG بيتحفظ كنسخة احتياطية بس. لو عندك نسخة DICOM من نفس الأشعة ارفعها لأنها بتحفظ التفاصيل الأصلية.</div>` : '';
  };
  const add = (list) => { list.forEach((f) => { if (!staged.some((s) => s.path === f.path)) staged.push(f); }); draw(); };
  $('#drop').onclick = async () => { try { add(await window.api.pickFiles('images')); } catch (e) { fail(e); } };
  const drop = $('#drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = async (e) => { e.preventDefault(); drop.classList.remove('over'); try { add(await window.api.describeFiles([...e.dataTransfer.files].map((f) => window.api.pathOf(f)))); } catch (er) { fail(er); } };
  $('#cancel').onclick = close;
  $('#go').onclick = async () => {
    const ok = staged.filter((f) => f.kind);
    if (!ok.length) return toast('اختار ملف DICOM أو JPG أو PNG الأول', true);
    try {
      const r = await window.api.addFiles(p.id, ok.map((f) => f.path), false);
      close(); S.sel = p.id; await refresh(r.data);
      toast(`تم حفظ ${r.added.length} ملف في الأرشيف${r.rejected.length ? ` · اتجاهل ${r.rejected.length}` : ''}`);
    } catch (e) { fail(e); }
  };
  draw();
}

// ------------------------------------------------------------ doctors
function renderDoctors() {
  const count = (n) => S.db.patients.filter((p) => p.doctor === n);
  $('#content').innerHTML = `<div class="toolbar"><button class="btn primary" id="dAdd">${svg('plus', 14)}إضافة دكتور</button></div>
  <div class="tablewrap" style="flex:1"><div class="tscroll"><table><thead><tr><th>الدكتور</th><th>العيادة</th><th>التليفون</th><th>عدد الحالات</th><th>آخر حالة</th><th></th></tr></thead><tbody>
  ${S.db.doctors.map((d) => { const ps = count(d.name); const last = ps.map((p) => p.createdAt).sort().pop(); return `<tr><td><div class="pname">${esc(d.name)}</div></td><td>${esc(d.clinic) || '—'}</td><td style="direction:ltr;text-align:right">${esc(d.phone) || '—'}</td><td><b>${ps.length}</b> <span class="psub">(${ps.filter((p) => !p.archived).length} نشطة)</span></td><td>${last ? fmtTime(last) : '—'}</td><td class="act"><button class="btn ghost sm" data-e="${d.id}">${svg('edit', 13)}تعديل</button><button class="btn ghost sm danger" data-d="${d.id}">${svg('trash', 13)}</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">مفيش أطباء لسه. بيتضافوا تلقائي لما تسجل مريض، أو دوس "إضافة دكتور".</td></tr>'}
  </tbody></table></div></div>`;
  $('#dAdd').onclick = () => openDoctorForm(null);
  $$('[data-e]').forEach((b) => (b.onclick = () => openDoctorForm(S.db.doctors.find((d) => d.id === b.dataset.e))));
  $$('[data-d]').forEach((b) => (b.onclick = () => { const d = S.db.doctors.find((x) => x.id === b.dataset.d); confirmBox('حذف الدكتور؟', esc(d.name), 'حذف', async () => { try { await refresh(await window.api.deleteDoctor(d.id)); } catch (e) { fail(e); } }); }));
}
function openDoctorForm(d) {
  const close = modal(`<div class="ch"><div><div class="t1">${d ? 'تعديل دكتور' : 'إضافة دكتور'}</div></div></div>
  <div class="cb"><div class="field full"><label>الاسم <span class="req">*</span></label><input class="inp" id="dName" value="${esc(d?.name)}"></div>
  <div class="field"><label>العيادة</label><input class="inp" id="dClinic" value="${esc(d?.clinic)}"></div>
  <div class="field"><label>التليفون (واتساب)</label><input class="inp" id="dPhone" style="direction:ltr;text-align:right" value="${esc(d?.phone)}"></div>
  <div class="field full"><label>الإيميل</label><input class="inp" id="dEmail" style="direction:ltr;text-align:right" value="${esc(d?.email)}"></div></div>
  <div class="cf"><button class="btn primary" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>`, 'small');
  $('#no').onclick = close;
  $('#ok').onclick = async () => { try { const data = await window.api.saveDoctor({ id: d?.id, name: $('#dName').value, clinic: $('#dClinic').value, phone: $('#dPhone').value, email: $('#dEmail').value }); close(); await refresh(data); toast('تم الحفظ'); } catch (e) { fail(e); } };
}

// ------------------------------------------------------------ settings
async function renderSettings() {
  const dir = await window.api.dataDir().catch(() => '');
  $('#content').innerHTML = `<div class="formwrap"><div class="card" style="width:640px">
  <div class="ch"><div><div class="t1">الإعدادات</div><div class="t2">كل البيانات بتتحفظ على الجهاز ده</div></div></div>
  <div class="cb"><div class="field full"><label>اسم المركز</label><input class="inp" id="sName" value="${esc(S.db.settings.centerName)}"></div>
  <div class="field full"><label>شكل البرنامج</label><div class="seg" id="thm"><div class="o" data-t="dark">${svg('moon', 14)}غامق</div><div class="o" data-t="light">${svg('sun', 14)}فاتح</div></div></div>
  <div class="field full"><label>لوجو المركز وتوقيع الدكتور (بيظهروا في التقرير)</label><div class="brand">
    <div class="bcell"><div class="bprev" id="lgPrev"></div><div class="brow"><button class="btn ghost sm" id="lgPick">${svg('upload', 13)}اللوجو</button><button class="btn ghost sm danger" id="lgDel">${svg('x', 13)}</button></div></div>
    <div class="bcell"><div class="bprev" id="sgPrev"></div><div class="brow"><button class="btn ghost sm" id="sgPick">${svg('upload', 13)}التوقيع</button><button class="btn ghost sm danger" id="sgDel">${svg('x', 13)}</button></div></div></div></div>
  <div class="field full"><label>اسم الدكتور تحت التوقيع</label><input class="inp" id="sSigner" value="${esc(S.db.settings.signerName)}"></div>
  <div class="field full"><label>مكان حفظ البيانات والصور</label><div class="pathbox">${esc(dir)}</div></div></div>
  <div class="cf wrapbtn"><button class="btn primary" id="sSave">حفظ</button><button class="btn ghost" id="sOpen">فتح مجلد البيانات</button><button class="btn ghost" id="sBackup">نسخة احتياطية للبيانات</button><button class="btn ghost" id="sDemo">تحميل بيانات تجريبية</button></div></div></div>`;
  let th = S.db.settings.theme || 'dark';
  const syncTh = () => $$('#thm .o').forEach((o) => o.classList.toggle('on', o.dataset.t === th));
  $$('#thm .o').forEach((o) => (o.onclick = () => { th = o.dataset.t; document.body.classList.toggle('light', th === 'light'); syncTh(); }));
  syncTh();
  let logo, sig; // undefined = unchanged, null = remove
  const showB = () => { const l = logo === undefined ? S.db.settings.logo : logo, g = sig === undefined ? S.db.settings.signature : sig; $('#lgPrev').innerHTML = l ? `<img src="${l}">` : '<span>مفيش لوجو</span>'; $('#sgPrev').innerHTML = g ? `<img src="${g}">` : '<span>مفيش توقيع</span>'; };
  showB();
  $('#lgPick').onclick = async () => { try { const r = await window.api.brandPick(); if (r) { logo = r; showB(); } } catch (e) { fail(e); } };
  $('#sgPick').onclick = async () => { try { const r = await window.api.brandPick(); if (r) { sig = r; showB(); } } catch (e) { fail(e); } };
  $('#lgDel').onclick = () => { logo = null; showB(); };
  $('#sgDel').onclick = () => { sig = null; showB(); };
  $('#sSave').onclick = async () => { try { const s = { centerName: $('#sName').value, theme: th, signerName: $('#sSigner').value }; if (logo !== undefined) s.logo = logo; if (sig !== undefined) s.signature = sig; await refresh(await window.api.saveSettings(s)); logo = sig = undefined; toast('تم الحفظ'); } catch (e) { fail(e); } };
  $('#sOpen').onclick = () => window.api.openDataFolder().catch(fail);
  $('#sBackup').onclick = async () => { try { const f = await window.api.exportBackup(); if (f) toast('تم حفظ النسخة: ' + f); } catch (e) { fail(e); } };
  $('#sDemo').onclick = () => confirmBox('تحميل بيانات تجريبية؟', 'هتتضاف 4 حالات تجريبية جنب بياناتك الحالية.', 'تحميل', async () => { try { await refresh(await window.api.loadDemo()); toast('تمت إضافة البيانات التجريبية'); } catch (e) { fail(e); } });
}

window.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#modalRoot').innerHTML = ''; });
refresh().catch(fail);

// busy overlay for long actions (PDF export, send, import)
async function withBusy(msg, fn) {
  const el = document.createElement('div');
  el.className = 'busyov'; el.innerHTML = `<div class="busybox"><span class="spin"></span>${msg}</div>`;
  document.body.appendChild(el);
  try { return await fn(); } finally { el.remove(); }
}
window.withBusy = withBusy;
