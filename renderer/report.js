'use strict';
// Report editor: editable tables / normal ranges, light + dark preview, PDF export, white print.
Object.assign(ICON, {
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
  report: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
  printer: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
  pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 15h6M9 18h4"/>',
  save: '<path d="M5 3h12l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
});

const TONE_NAMES = { teal: 'تركوازي', sky: 'أزرق', violet: 'بنفسجي', rose: 'وردي', amber: 'عنبري', slate: 'رمادي' };
const TYPE_LABEL = { overview: 'ملخص أول التقرير + QR + توقيع', xray: 'صور الأشعة', analysis: 'جدول قياسات', summary: 'ملخص الحالة', photos: 'صور فوتوغرافية' };
const numOf = (v) => { const n = parseFloat(String(v).replace(',', '.')); return String(v).trim() !== '' && Number.isFinite(n) ? n : null; };
function cmpState(r) {
  const v = numOf(r.value), lo = numOf(r.min), hi = numOf(r.max);
  if (v === null || (lo === null && hi === null)) return '';
  return lo !== null && v < lo ? 'low' : hi !== null && v > hi ? 'high' : 'ok';
}
const CMP_TXT = { low: 'أقل', ok: 'طبيعي', high: 'أعلى', '': '' };

async function openReport(p) {
  let rep;
  try {
    rep = p.report && p.report.v === 3 ? JSON.parse(JSON.stringify(p.report)) : await window.api.defaultReport();
  } catch (e) { return fail(e); }
  if (!rep.pages.some((x) => x.type === 'overview')) rep.pages.unshift({ id: 'p-overview', type: 'overview', on: true, kicker: 'CASE OVERVIEW', title: 'Case Overview', subtitle: 'Summary of the measured values', slots: [] });
  let theme = 'light';
  let timer = null, saveTimer = null;
  const open = new Set([rep.pages[0] && rep.pages[0].id]);
  const root = $('#modalRoot');
  const imgFiles = [...p.files, ...(p.photo ? [p.photo] : [])].filter((f) => f.kind !== 'DICOM');
  const uidT = () => 'x' + Math.random().toString(36).slice(2, 7);
  const blankRow = () => ({ name: '', unit: '', value: '', min: '', max: '', range: '', comment: '' });

  root.innerHTML = `<div class="rview">
    <div class="rtop">
      <div class="rtitle">${svg('report', 18)}<div><div class="t1">تقرير: ${esc(p.name)}</div><div class="t2">كل حاجة قابلة للتعديل، والتعديلات بتتحفظ تلقائي</div></div></div>
      <div class="rtools">
        <div class="seg thseg" id="thseg"><div class="o" data-t="light">${svg('sun', 14)}فاتح</div><div class="o" data-t="dark">${svg('moon', 14)}غامق</div></div>
        <div class="menuwrap"><button class="btn primary" id="rPdf">${svg('pdf', 14)}تصدير PDF</button>
          <div class="menu" id="pdfMenu"><button data-m="light">نسخة فاتحة</button><button data-m="dark">نسخة غامقة</button><button data-m="both">النسختين مع بعض</button></div></div>
        <div class="menuwrap"><button class="btn ghost" id="rSend">${svg('send', 14)}إرسال للدكتور</button>
          <div class="menu" id="sendMenu"><button data-v="whatsapp">واتساب</button><button data-v="email">إيميل</button><button data-v="file">حفظ الملف بس</button></div></div>
        <button class="btn ghost" id="rPrint" title="الطباعة دايمًا على خلفية بيضاء">${svg('printer', 14)}طباعة (أبيض)</button>
        <button class="btn ghost" id="rImport">${svg('upload', 14)}استيراد قياسات</button>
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
    clearTimeout(timer); timer = setTimeout(preview, 250);
    clearTimeout(saveTimer); saveTimer = setTimeout(() => window.api.saveReport(p.id, rep).then((r) => { p.report = r; }).catch(fail), 600);
  };
  const imgOpts = (sel) => '<option value="">بدون صورة</option>' + imgFiles.map((f) => `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  const analysisPages = () => rep.pages.filter((x) => x.type === 'analysis');

  const pageBody = (pg, pi) => {
    let h = `<div class="g3"><div class="field"><label>العنوان الصغير</label><input class="inp ltr" data-p="${pi}" data-k="kicker" value="${esc(pg.kicker)}"></div>
      <div class="field"><label>العنوان</label><input class="inp ltr" data-p="${pi}" data-k="title" value="${esc(pg.title)}"></div>
      <div class="field"><label>العنوان الفرعي</label><input class="inp ltr" data-p="${pi}" data-k="subtitle" value="${esc(pg.subtitle)}"></div></div>`;
    if (pg.slots && pg.type !== 'overview') {
      h += `<div class="eh2">الصور (${pg.slots.length})</div>` + pg.slots.map((s, si) => `<div class="slrow"><input class="inp ltr" data-p="${pi}" data-sl="${si}" data-k="label" value="${esc(s.label)}"><select class="inp" data-p="${pi}" data-sl="${si}" data-k="fileId">${imgOpts(s.fileId)}</select><button class="ib" data-sdel="${pi}:${si}" title="حذف">${svg('x', 13)}</button></div>`).join('') +
        `<button class="btn ghost sm" data-sadd="${pi}">${svg('plus', 13)}إضافة خانة صورة</button>` + (imgFiles.length ? '' : '<div class="hint">مفيش صور JPG أو PNG للمريض. ارفعها من "رفع صور" وهتظهر هنا.</div>');
    }
    if (pg.type === 'analysis') {
      h += `<div class="eh2">جداول القياسات <span class="hint">القيمة تتقارن تلقائي بالمدى (من / إلى). التعليق اختياري.</span></div>` + pg.groups.map((g, gi) => `<div class="tcard">
        <div class="thead"><input class="inp" data-p="${pi}" data-g="${gi}" data-k="title" value="${esc(g.title)}"><select class="inp tone" data-p="${pi}" data-g="${gi}" data-k="tone">${Object.keys(TONE_NAMES).map((t) => `<option value="${t}" ${g.tone === t ? 'selected' : ''}>${TONE_NAMES[t]}</option>`).join('')}</select><button class="ib" data-gdel="${pi}:${gi}" title="حذف المجموعة">${svg('trash', 14)}</button></div>
        <div class="rhead"><span>القياس</span><span>القيمة</span><span>من</span><span>إلى</span><span>الوحدة</span><span>المقارنة</span><span></span></div>
        ${g.rows.map((r, ri) => `<div class="rrow2" data-pi="${pi}" data-gi="${gi}" data-ri="${ri}"><div class="rrow"><input class="inp ltr" data-f="name" value="${esc(r.name)}"><input class="inp ltr val" data-f="value" value="${esc(r.value)}" placeholder="—"><input class="inp ltr" data-f="min" value="${esc(r.min)}"><input class="inp ltr" data-f="max" value="${esc(r.max)}"><input class="inp ltr" data-f="unit" value="${esc(r.unit)}"><span class="cmp ${cmpState(r)}">${CMP_TXT[cmpState(r)]}</span><button class="ib" data-rdel="${pi}:${gi}:${ri}">${svg('x', 13)}</button></div>
          <div class="rsub"><input class="inp ltr" data-f="range" value="${esc(r.range)}" placeholder="نص المدى كما يظهر (اختياري)"><input class="inp" data-f="comment" value="${esc(r.comment)}" placeholder="تعليق (اختياري)"></div></div>`).join('')}
        <button class="btn ghost sm" data-radd="${pi}:${gi}">${svg('plus', 13)}إضافة قياس</button></div>`).join('') +
        `<button class="btn ghost sm" data-gadd="${pi}">${svg('plus', 13)}إضافة مجموعة</button>`;
    }
    if (pg.type === 'summary') {
      const src = analysisPages().find((x) => x.id === pg.source);
      h += `<div class="field"><label>مبني على</label><select class="inp" data-p="${pi}" data-k="source"><option value="">اختار صفحة</option>${analysisPages().map((x) => `<option value="${x.id}" ${x.id === pg.source ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div>
        <div class="field"><label>مقدمة (اختياري)</label><textarea class="inp" rows="2" data-p="${pi}" data-k="intro">${esc(pg.intro)}</textarea></div>` +
        (src ? `<div class="eh2">ملاحظات الدكتور لكل مجموعة</div>` + src.groups.map((g) => `<div class="field"><label>${esc(g.title)}</label><textarea class="inp" rows="2" data-p="${pi}" data-note="${g.id}">${esc((pg.notes || {})[g.id] || '')}</textarea></div>`).join('') : '') +
        '<div class="hint">النتائج هنا بتتحسب من الجداول: أي قياس خارج المدى بيظهر لوحده. ده مقارنة بالأرقام مش تشخيص.</div>';
    }
    return h;
  };

  const editor = () => {
    const ed = $('#redit');
    const scroll = ed.scrollTop;
    ed.innerHTML = `<div class="eb"><div class="eh">صفحات التقرير <span class="hint">رتّب، فعّل أو عطّل، واضغط للتعديل</span></div>
      ${rep.pages.map((pg, pi) => `<div class="pcard ${open.has(pg.id) ? 'open' : ''} ${pg.on ? '' : 'off'}">
        <div class="phead" data-tg="${pg.id}"><label class="chk" onclick="event.stopPropagation()"><input type="checkbox" data-on="${pi}" ${pg.on ? 'checked' : ''}><span></span></label><div class="pt1"><b class="ltr">${esc(pg.title)}</b><small>${TYPE_LABEL[pg.type]}</small></div>
          <span class="mv" onclick="event.stopPropagation()"><button class="ib" data-up="${pi}" ${pi === 0 ? 'disabled' : ''}>${svg('up', 14)}</button><button class="ib" data-dn="${pi}" ${pi === rep.pages.length - 1 ? 'disabled' : ''}>${svg('down', 14)}</button><button class="ib" data-pdel="${pi}" title="حذف الصفحة">${svg('trash', 13)}</button></span></div>
        ${open.has(pg.id) ? `<div class="pbody">${pageBody(pg, pi)}</div>` : ''}</div>`).join('')}
      <div class="tfoot"><button class="btn ghost sm" data-padd="analysis">${svg('plus', 13)}صفحة قياسات</button><button class="btn ghost sm" data-padd="photos">${svg('plus', 13)}صفحة صور</button><button class="btn ghost sm" data-padd="summary">${svg('plus', 13)}ملخص حالة</button><button class="btn ghost sm danger" id="tReset">رجوع للقالب الأصلي</button></div></div>
    <div class="eb"><label>تنبيه أسفل ملخص الحالة</label><textarea class="inp ltr" id="eDisc" rows="3">${esc(rep.disclaimer)}</textarea></div>`;
    ed.scrollTop = scroll;

    $('#eDisc').oninput = (e) => { rep.disclaimer = e.target.value; changed(); };
    $$('[data-tg]', ed).forEach((h) => (h.onclick = () => { const id = h.dataset.tg; open.has(id) ? open.delete(id) : open.add(id); editor(); }));
    $$('[data-on]', ed).forEach((c) => (c.onchange = () => { rep.pages[+c.dataset.on].on = c.checked; editor(); changed(); }));
    const swap = (i, j) => { [rep.pages[i], rep.pages[j]] = [rep.pages[j], rep.pages[i]]; editor(); changed(); };
    $$('[data-up]', ed).forEach((b) => (b.onclick = () => swap(+b.dataset.up, +b.dataset.up - 1)));
    $$('[data-dn]', ed).forEach((b) => (b.onclick = () => swap(+b.dataset.dn, +b.dataset.dn + 1)));
    $$('[data-pdel]', ed).forEach((b) => (b.onclick = () => confirmBox('حذف الصفحة؟', esc(rep.pages[+b.dataset.pdel].title), 'حذف', () => { rep.pages.splice(+b.dataset.pdel, 1); editor(); changed(); })));
    $$('[data-padd]', ed).forEach((b) => (b.onclick = () => {
      const t = b.dataset.padd, id = uidT();
      const pg = { id, type: t, on: true, kicker: t === 'summary' ? 'CASE SUMMARY' : 'NEW PAGE', title: t === 'summary' ? 'Case Summary' : 'New Page', subtitle: '' };
      if (t === 'analysis') Object.assign(pg, { slots: [], groups: [{ id: 'g1', title: 'Group', tone: 'teal', rows: [blankRow()] }] });
      if (t === 'photos') Object.assign(pg, { slots: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 's' + n, label: 'Photo ' + n, fileId: '' })) });
      if (t === 'summary') Object.assign(pg, { source: (analysisPages()[0] || {}).id || '', intro: '', notes: {} });
      rep.pages.push(pg); open.add(id); editor(); changed();
    }));
    $('#tReset').onclick = () => confirmBox('رجوع للقالب الأصلي؟', 'هتتمسح القيم والتعديلات اللي عملتها في التقرير ده.', 'رجوع', async () => { try { rep = await window.api.defaultReport(); open.clear(); open.add(rep.pages[0].id); editor(); changed(); } catch (e) { fail(e); } });

    // page-level fields
    $$('[data-p][data-k]', ed).forEach((el) => {
      const pg = rep.pages[+el.dataset.p], k = el.dataset.k;
      const ev = el.tagName === 'SELECT' ? 'onchange' : 'oninput';
      el[ev] = () => {
        if (el.dataset.sl !== undefined) pg.slots[+el.dataset.sl][k] = el.value;
        else if (el.dataset.g !== undefined) pg.groups[+el.dataset.g][k] = el.value;
        else pg[k] = el.value;
        if (k === 'source') editor();
        changed();
      };
    });
    $$('[data-note]', ed).forEach((el) => (el.oninput = () => { const pg = rep.pages[+el.dataset.p]; pg.notes = pg.notes || {}; pg.notes[el.dataset.note] = el.value; changed(); }));
    $$('.rrow2', ed).forEach((box) => {
      const r = rep.pages[+box.dataset.pi].groups[+box.dataset.gi].rows[+box.dataset.ri];
      $$('input', box).forEach((inp) => (inp.oninput = () => {
        r[inp.dataset.f] = inp.value;
        const c = $('.cmp', box), st = cmpState(r);
        c.className = 'cmp ' + st; c.textContent = CMP_TXT[st];
        changed();
      }));
    });
    $$('[data-rdel]', ed).forEach((b) => (b.onclick = () => { const [a, g, r] = b.dataset.rdel.split(':').map(Number); rep.pages[a].groups[g].rows.splice(r, 1); editor(); changed(); }));
    $$('[data-radd]', ed).forEach((b) => (b.onclick = () => { const [a, g] = b.dataset.radd.split(':').map(Number); rep.pages[a].groups[g].rows.push(blankRow()); editor(); changed(); }));
    $$('[data-gdel]', ed).forEach((b) => (b.onclick = () => { const [a, g] = b.dataset.gdel.split(':').map(Number); confirmBox('حذف المجموعة؟', esc(rep.pages[a].groups[g].title), 'حذف', () => { rep.pages[a].groups.splice(g, 1); editor(); changed(); }); }));
    $$('[data-gadd]', ed).forEach((b) => (b.onclick = () => { rep.pages[+b.dataset.gadd].groups.push({ id: uidT(), title: 'Group', tone: 'teal', rows: [blankRow()] }); editor(); changed(); }));
    $$('[data-sdel]', ed).forEach((b) => (b.onclick = () => { const [a, s] = b.dataset.sdel.split(':').map(Number); rep.pages[a].slots.splice(s, 1); editor(); changed(); }));
    $$('[data-sadd]', ed).forEach((b) => (b.onclick = () => { rep.pages[+b.dataset.sadd].slots.push({ id: uidT(), label: 'Image', fileId: '' }); editor(); changed(); }));
  };

  const syncTheme = () => $$('#thseg .o').forEach((o) => o.classList.toggle('on', o.dataset.t === theme));
  $$('#thseg .o').forEach((o) => (o.onclick = () => { theme = o.dataset.t; syncTheme(); preview(); }));
  const flush = () => { clearTimeout(saveTimer); return window.api.saveReport(p.id, rep).then((r) => { p.report = r; }); };
  $('#rClose').onclick = async () => { try { await flush(); } catch (e) {} clearTimeout(timer); root.innerHTML = ''; refresh().then(() => { if (window.afterReportClose) window.afterReportClose(); }); };
  const menu = $('#pdfMenu');
  $('#rPdf').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
  root.addEventListener('click', () => menu.classList.remove('open'));
  $$('#pdfMenu button').forEach((b) => (b.onclick = async () => {
    menu.classList.remove('open');
    try {
      await flush();
      const files = await withBusy('جاري إنشاء ملف PDF…', () => window.api.exportPdf(p.id, rep, b.dataset.m));
      if (files && files.length) { toast(files.length > 1 ? 'تم حفظ النسختين (فاتح وغامق)' : 'تم حفظ ملف PDF'); window.api.showFile(files[0]).catch(() => {}); }
    } catch (er) { fail(er); }
  }));
  const smenu = $('#sendMenu');
  $('#rSend').onclick = (e) => { e.stopPropagation(); smenu.classList.toggle('open'); };
  root.addEventListener('click', () => smenu.classList.remove('open'));
  $$('#sendMenu button').forEach((b) => (b.onclick = async () => {
    smenu.classList.remove('open');
    try {
      await flush();
      const r = await withBusy('جاري تجهيز ملف PDF…', () => window.api.sendReport(p.id, rep, b.dataset.v));
      toast(r.opened ? 'اتفتح ' + (r.opened === 'whatsapp' ? 'واتساب' : 'الإيميل') + '. اسحب ملف الـ PDF من المجلد اللي اتفتح وحطه في الرسالة (مش بيتّرفق تلقائي).' : 'تم حفظ الملف في: ' + r.file);
    } catch (er) { fail(er); }
  }));
  $('#rPrint').onclick = async () => { try { await flush(); const r = await window.api.printReport(p.id, rep); if (r && r.ok === false && r.why && r.why !== 'cancelled') toast('فشلت الطباعة: ' + r.why, true); } catch (er) { fail(er); } };

  $('#rImport').onclick = () => openImport(() => rep, () => { editor(); changed(); });
  syncTheme(); editor(); preview();
}

// ---------------------------------------------------------------- measurement import
// Three separate tabs, one per source type. The type is never guessed. Nothing enters the report before staff confirm.
function openImport(getRep, onApply) {
  const rep = getRep();
  const host = document.createElement('div');
  host.className = 'imodal';
  document.querySelector('.rview').appendChild(host);
  const TABS = {
    excel: { label: 'Excel', icon: 'doc', btn: 'اختيار ملف Excel', hint: 'اسم القياس وجنبه أو تحته القيمة (مثلا صف أسماء وتحته صف قيم). لو الشيت فيه أعمدة Min و Max أو Normal أو Mean و SD أو مدى جنب القيمة، بنقراه ونطبقه لحالة المريض.' },
    pdf: { label: 'PDF فيه نص', icon: 'pdf', btn: 'اختيار ملف PDF', hint: 'بندور على اسم القياس (مثلا SNA) ونقرا الرقم اللي بعده. لو الـ PDF فيه مدى طبيعي (مثلا 79-85 أو 82 ± 3 أو 135 (125-145)) بنقراه ونطبقه على حالة المريض دي. لو الـ PDF صورة ممسوحة بنقراه تلقائي بالـ OCR (أبطأ شوية).' },
    image: { label: 'صورة (OCR)', icon: 'img', btn: 'اختيار صورة', hint: 'اختياري وأبطأ وأقل دقة من التاني. بيشتغل في الخلفية، ممكن توقفه في أي وقت وتكتب القيم يدوي.' },
  };
  let tab = 'excel', props = null, busy = false, file = '';
  const draw = () => {
    const T = TABS[tab];
    host.innerHTML = `<div class="ibox"><div class="ihead"><b>${svg('upload', 16)} استيراد قياسات للتقرير</b><button class="ib" id="iClose">${svg('x', 14)}</button></div>
    <div class="itabs">${Object.keys(TABS).map((k) => `<div class="itab ${k === tab ? 'on' : ''}" data-k="${k}">${svg(TABS[k].icon, 14)}${TABS[k].label}</div>`).join('')}</div>
    <div class="ihint">${T.hint}</div>
    <div class="irow"><button class="btn primary" id="iPick" ${busy ? 'disabled' : ''}>${svg('upload', 14)}${T.btn}</button>${busy && tab === 'image' ? `<button class="btn ghost danger" id="iStop">${svg('x', 13)}إيقاف</button>` : ''}<span class="istat">${busy ? '<span class="spin"></span> جاري القراءة... التطبيق شغال عادي' : (file ? esc(file) : '')}</span></div>
    <div class="ires" id="iRes">${props === null ? '' : resultHtml()}</div>
    <details class="ial"><summary>الأسماء البديلة (Aliases)</summary><div id="iAl" class="ialb"></div></details></div>`;
    $('#iClose').onclick = () => host.remove();
    $$('.itab', host).forEach((t) => (t.onclick = () => { if (busy) return; tab = t.dataset.k; props = null; file = ''; draw(); }));
    $('#iPick').onclick = run;
    if ($('#iStop')) $('#iStop').onclick = () => window.api.importCancel().catch(() => {});
    wireResults();
    aliasUi();
  };
  const resultHtml = () => {
    if (!props.length) return '<div class="hint" style="padding:10px">ملقيناش أي قياس معروف في الملف. جرّب تضيف اسم بديل من "الأسماء البديلة" تحت، أو اكتب القيم يدوي.</div>';
    return `<div class="hint" style="margin:4px 0">لقينا ${props.length} قياس${props.some((p) => p.check) ? ` (${props.filter((p) => p.check).length} متعلّم عليهم "راجع القيمة" لأن قراءة الصورة مكانتش ثابتة)` : ''}. راجع القيم، عدّل أو شيل علامة اللي مش عايزه، وبعدين أكّد.</div>
    <table class="itbl"><thead><tr><th></th><th>القياس في التقرير</th><th>الصفحة</th><th>لقيناه كـ</th><th>القيمة</th><th>المدى الطبيعي من الملف</th></tr></thead><tbody>${props.map((p, i) => `<tr data-i="${i}" ${p.check ? 'style="background:rgba(245,166,35,.13)"' : ''}><td><input type="checkbox" data-on ${p.on ? 'checked' : ''}></td><td class="ltr"><b>${esc(p.name)}</b></td><td class="ltr">${esc(p.pageTitle)}</td><td class="ltr" title="${esc(p.where)}">${esc(p.label)}${p.check ? ' <b style="color:#F5A623;font-size:11px">راجع القيمة</b>' : ''}</td><td><input class="inp ltr" data-v value="${esc(p.value)}"></td><td>${p.min !== '' || p.max !== '' ? `<label class="chk sm" dir="ltr"><input type="checkbox" data-rg ${p.useRange ? 'checked' : ''}><input class="inp ltr" data-mn value="${esc(p.min)}" style="width:62px"><span>–</span><input class="inp ltr" data-mx value="${esc(p.max)}" style="width:62px"></label>` : '<span class="hint">-</span>'}</td></tr>`).join('')}</tbody></table>
    <div class="irow" style="margin-top:8px"><button class="btn primary" id="iApply">${svg('save', 14)}تأكيد وإضافة للتقرير</button><span class="hint">المدى الطبيعي بيتاخد من الملف لحالة المريض ده بس، وتقدر تشيل العلامة أو تعدّله بعدين.</span></div>`;
  };
  const wireResults = () => {
    $$('#iRes tbody tr', host).forEach((tr) => {
      const p = props[+tr.dataset.i];
      $('[data-on]', tr).onchange = (e) => { p.on = e.target.checked; };
      $('[data-v]', tr).oninput = (e) => { p.value = e.target.value; };
      if ($('[data-mn]', tr)) { $('[data-mn]', tr).oninput = (e) => { p.min = e.target.value.trim(); }; $('[data-mx]', tr).oninput = (e) => { p.max = e.target.value.trim(); }; }
      const rg = $('[data-rg]', tr); if (rg) rg.onchange = (e) => { p.useRange = e.target.checked; };
    });
    const ap = $('#iApply', host);
    if (ap) ap.onclick = () => {
      const r = getRep(); let n = 0;
      props.filter((p) => p.on && (String(p.value).trim() !== '' || (p.useRange && (p.min !== '' || p.max !== '')))).forEach((p) => {
        const pg = r.pages.find((x) => x.id === p.pageId); const row = pg && pg.groups && pg.groups[p.gi] && pg.groups[p.gi].rows[p.ri];
        if (!row || row.name !== p.name) return;
        if (String(p.value).trim() !== '') row.value = String(p.value).trim(); n++;
        if (p.useRange) { row.min = p.min; row.max = p.max; row.range = ''; }
      });
      host.remove(); onApply(); toast(n ? `تمت إضافة ${n} قيمة للتقرير` : 'مفيش قيم اتضافت');
    };
  };
  const run = async () => {
    busy = true; props = null; draw();
    try {
      const r = await window.api.importRun(tab, getRep());
      busy = false;
      if (r) { file = r.file; props = r.proposals.map((p) => Object.assign({}, p)); }
    } catch (e) { busy = false; props = null; toast(e.message || 'فشل الاستيراد', true); }
    draw();
  };
  const aliasUi = async () => {
    const box = $('#iAl', host); if (!box) return;
    let saved = {}; try { saved = await window.api.importAliases(); } catch (e) {}
    const names = [...new Set(getRep().pages.flatMap((pg) => (pg.groups || []).flatMap((g) => g.rows.map((r) => r.name)).filter(Boolean)))];
    box.innerHTML = '<div class="hint">اكتب أسماء بديلة للقياس مفصولة بفاصلة (مثلا: SN-MP, S-N-MP). الاسم نفسه بيتعرف تلقائي.</div>' + names.map((n) => `<div class="alrow"><span class="ltr">${esc(n)}</span><input class="inp ltr" data-al="${esc(n)}" value="${esc((saved[n] || []).join(', '))}" placeholder="aliases"></div>`).join('') + `<button class="btn ghost sm" id="alSave">${svg('save', 13)}حفظ الأسماء</button>`;
    $('#alSave', host).onclick = async () => {
      const o = {}; $$('[data-al]', box).forEach((i) => { if (i.value.trim()) o[i.dataset.al] = i.value.split(/[,;\n\u060c]/).map((x) => x.trim()).filter(Boolean); });
      try { await window.api.importSaveAliases(o); toast('تم حفظ الأسماء البديلة'); } catch (e) { fail(e); }
    };
  };
  draw();
}
window.openImport = openImport;
window.openReport = openReport;
