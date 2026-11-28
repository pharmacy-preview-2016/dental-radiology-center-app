'use strict';
// Report editor: editable tables / normal ranges, light + dark preview, PDF export, white print.
Object.assign(ICON, {
  report: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
  printer: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
  pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 15h6M9 18h4"/>',
  save: '<path d="M5 3h12l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
});

const SEC_LABEL = { info: 'بيانات المريض', images: 'الصور', tables: 'جداول القياسات', notes: 'ملاحظات' };
const numOf = (v) => { const n = parseFloat(String(v).replace(',', '.')); return String(v).trim() !== '' && Number.isFinite(n) ? n : null; };
function cmpState(r) {
  const v = numOf(r.value), lo = numOf(r.min), hi = numOf(r.max);
  if (v === null || (lo === null && hi === null)) return '';
  return lo !== null && v < lo ? 'low' : hi !== null && v > hi ? 'high' : 'ok';
}
const CMP_TXT = { low: 'أقل', ok: 'طبيعي', high: 'أعلى', '': '' };

async function openReport(p) {
  let rep;
  try { rep = JSON.parse(JSON.stringify(p.report || (await window.api.defaultReport()))); } catch (e) { return fail(e); }
  let theme = 'light';
  let timer = null, saveTimer = null;
  const root = $('#modalRoot');
  const imgFiles = [...p.files, ...(p.photo ? [p.photo] : [])].filter((f) => f.kind !== 'DICOM');
  const uidT = () => 't' + Math.random().toString(36).slice(2, 8);

  root.innerHTML = `<div class="rview">
    <div class="rtop">
      <div class="rtitle">${svg('report', 18)}<div><div class="t1">تقرير: ${esc(p.name)}</div><div class="t2">كل حاجة قابلة للتعديل، والتعديلات بتتحفظ تلقائي</div></div></div>
      <div class="rtools">
        <div class="seg thseg" id="thseg"><div class="o" data-t="light">${svg('sun', 14)}فاتح</div><div class="o" data-t="dark">${svg('moon', 14)}غامق</div></div>
        <div class="menuwrap"><button class="btn primary" id="rPdf">${svg('pdf', 14)}تصدير PDF</button>
          <div class="menu" id="pdfMenu"><button data-m="light">نسخة فاتحة</button><button data-m="dark">نسخة غامقة</button><button data-m="both">النسختين مع بعض</button></div></div>
        <button class="btn ghost" id="rPrint" title="الطباعة دايمًا على خلفية بيضاء">${svg('printer', 14)}طباعة (أبيض)</button>
        <button class="btn ghost" id="rClose">${svg('x', 14)}إغلاق</button>
      </div></div>
    <div class="rbody"><div class="redit" id="redit"></div><div class="rprev"><iframe id="rframe" title="معاينة التقرير"></iframe></div></div></div>`;

  const frame = $('#rframe');
  const preview = async () => {
    try {
      const html = await window.api.reportHtml(p.id, rep, theme);
      frame.srcdoc = html;
      frame.onload = () => { try { frame.style.height = frame.contentDocument.documentElement.scrollHeight + 'px'; } catch (e) {} };
    } catch (e) { fail(e); }
  };
  const changed = () => {
    clearTimeout(timer); timer = setTimeout(preview, 200);
    clearTimeout(saveTimer); saveTimer = setTimeout(() => window.api.saveReport(p.id, rep).then((r) => { p.report = r; }).catch(fail), 500);
  };

  const editor = () => {
    const ed = $('#redit');
    ed.innerHTML = `
    <div class="eb"><label>عنوان التقرير</label><input class="inp" id="eTitle" value="${esc(rep.title)}"></div>
    <div class="eb"><div class="eh">الأقسام وترتيبها</div>${rep.sections.map((s, i) => `<div class="srow"><label class="chk"><input type="checkbox" data-s="${i}" ${s.on ? 'checked' : ''}><span>${SEC_LABEL[s.id]}</span></label><span class="mv"><button class="ib" data-up="${i}" ${i === 0 ? 'disabled' : ''}>${svg('up', 14)}</button><button class="ib" data-dn="${i}" ${i === rep.sections.length - 1 ? 'disabled' : ''}>${svg('down', 14)}</button></span></div>`).join('')}</div>
    <div class="eb"><div class="eh">الصور في التقرير <span class="hint">(JPG / PNG فقط)</span></div>${imgFiles.map((f) => `<label class="chk"><input type="checkbox" data-img="${f.id}" ${rep.imageIds.includes(f.id) ? 'checked' : ''}><span class="ltr">${esc(f.name)}</span></label>`).join('') || '<div class="hint">مفيش صور JPG أو PNG للمريض ده. ارفعها من "رفع صور".</div>'}</div>
    <div class="eb"><div class="eh">جداول القياسات <label class="chk sm"><input type="checkbox" id="eStatus" ${rep.showStatus ? 'checked' : ''}><span>عمود المقارنة</span></label></div>
      ${rep.tables.map((t, ti) => `<div class="tcard" data-ti="${ti}">
        <div class="thead"><input class="inp" data-tt="${ti}" value="${esc(t.title)}" placeholder="اسم الجدول"><button class="ib" data-tdel="${ti}" title="حذف الجدول">${svg('trash', 14)}</button></div>
        <div class="rhead"><span>القياس</span><span>القيمة</span><span>من</span><span>إلى</span><span>الوحدة</span><span>المقارنة</span><span></span></div>
        ${t.rows.map((r, ri) => `<div class="rrow" data-ri="${ri}"><input class="inp ltr" data-f="name" value="${esc(r.name)}"><input class="inp ltr val" data-f="value" value="${esc(r.value)}" placeholder="—"><input class="inp ltr" data-f="min" value="${esc(r.min)}"><input class="inp ltr" data-f="max" value="${esc(r.max)}"><input class="inp ltr" data-f="unit" value="${esc(r.unit)}"><span class="cmp ${cmpState(r)}">${CMP_TXT[cmpState(r)]}</span><button class="ib" data-rdel="${ti}:${ri}">${svg('x', 13)}</button></div>`).join('')}
        <button class="btn ghost sm" data-radd="${ti}">${svg('plus', 13)}إضافة قياس</button></div>`).join('')}
      <div class="tfoot"><button class="btn ghost sm" id="tAdd">${svg('plus', 13)}إضافة جدول</button><button class="btn ghost sm danger" id="tReset">رجوع للقالب الافتراضي</button></div>
      <div class="hint" style="margin-top:6px">القيم والمدى الطبيعي في القالب الافتراضي بداية فقط، راجعها مع الدكتور وعدّلها زي ما تحب. المقارنة محسوبة تلقائي مقابل المدى.</div></div>
    <div class="eb"><label>ملاحظات</label><textarea class="inp" id="eNotes" rows="4">${esc(rep.notes)}</textarea></div>`;
    $('#eTitle').oninput = (e) => { rep.title = e.target.value; changed(); };
    $('#eNotes').oninput = (e) => { rep.notes = e.target.value; changed(); };
    $('#eStatus').onchange = (e) => { rep.showStatus = e.target.checked; changed(); };
    $$('[data-s]', ed).forEach((c) => (c.onchange = () => { rep.sections[+c.dataset.s].on = c.checked; changed(); }));
    const swap = (i, j) => { [rep.sections[i], rep.sections[j]] = [rep.sections[j], rep.sections[i]]; editor(); changed(); };
    $$('[data-up]', ed).forEach((b) => (b.onclick = () => swap(+b.dataset.up, +b.dataset.up - 1)));
    $$('[data-dn]', ed).forEach((b) => (b.onclick = () => swap(+b.dataset.dn, +b.dataset.dn + 1)));
    $$('[data-img]', ed).forEach((c) => (c.onchange = () => { rep.imageIds = c.checked ? [...new Set([...rep.imageIds, c.dataset.img])] : rep.imageIds.filter((x) => x !== c.dataset.img); changed(); }));
    $$('[data-tt]', ed).forEach((i) => (i.oninput = () => { rep.tables[+i.dataset.tt].title = i.value; changed(); }));
    $$('.rrow', ed).forEach((row) => {
      const ti = +row.closest('.tcard').dataset.ti, ri = +row.dataset.ri;
      $$('input', row).forEach((inp) => (inp.oninput = () => {
        rep.tables[ti].rows[ri][inp.dataset.f] = inp.value;
        const c = $('.cmp', row), st = cmpState(rep.tables[ti].rows[ri]);
        c.className = 'cmp ' + st; c.textContent = CMP_TXT[st];
        changed();
      }));
    });
    $$('[data-rdel]', ed).forEach((b) => (b.onclick = () => { const [a, c] = b.dataset.rdel.split(':').map(Number); rep.tables[a].rows.splice(c, 1); editor(); changed(); }));
    $$('[data-radd]', ed).forEach((b) => (b.onclick = () => { rep.tables[+b.dataset.radd].rows.push({ name: '', unit: '', value: '', min: '', max: '' }); editor(); changed(); const rows = $$('.tcard', ed)[+b.dataset.radd].querySelectorAll('.rrow'); rows[rows.length - 1].querySelector('input').focus(); }));
    $$('[data-tdel]', ed).forEach((b) => (b.onclick = () => confirmBox('حذف الجدول؟', esc(rep.tables[+b.dataset.tdel].title || 'جدول'), 'حذف', () => { rep.tables.splice(+b.dataset.tdel, 1); editor(); changed(); })));
    $('#tAdd').onclick = () => { rep.tables.push({ id: uidT(), title: 'جدول جديد', rows: [{ name: '', unit: '', value: '', min: '', max: '' }] }); editor(); changed(); };
    $('#tReset').onclick = () => confirmBox('رجوع للقالب الافتراضي؟', 'هتتمسح الجداول والقيم اللي كتبتها.', 'رجوع', async () => { try { const keep = { notes: rep.notes, imageIds: rep.imageIds }; rep = Object.assign(await window.api.defaultReport(), keep); editor(); changed(); } catch (e) { fail(e); } });
  };

  const syncTheme = () => $$('#thseg .o').forEach((o) => o.classList.toggle('on', o.dataset.t === theme));
  $$('#thseg .o').forEach((o) => (o.onclick = () => { theme = o.dataset.t; syncTheme(); preview(); }));
  const flush = () => { clearTimeout(saveTimer); return window.api.saveReport(p.id, rep).then((r) => { p.report = r; }); };
  $('#rClose').onclick = async () => { try { await flush(); } catch (e) {} clearTimeout(timer); root.innerHTML = ''; refresh(); };
  const menu = $('#pdfMenu');
  $('#rPdf').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
  root.addEventListener('click', () => menu.classList.remove('open'));
  $$('#pdfMenu button').forEach((b) => (b.onclick = async () => {
    menu.classList.remove('open');
    try {
      await flush();
      const files = await window.api.exportPdf(p.id, rep, b.dataset.m);
      if (files && files.length) { toast(files.length > 1 ? 'تم حفظ النسختين (فاتح وغامق)' : 'تم حفظ ملف PDF'); window.api.showFile(files[0]).catch(() => {}); }
    } catch (er) { fail(er); }
  }));
  $('#rPrint').onclick = async () => { try { await flush(); const r = await window.api.printReport(p.id, rep); if (r && r.ok === false && r.why && r.why !== 'cancelled') toast('فشلت الطباعة: ' + r.why, true); } catch (er) { fail(er); } };

  syncTheme(); editor(); preview();
}
window.openReport = openReport;
