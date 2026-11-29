'use strict';
// Case screen (large viewer + scan data + results) and the full upload screen.
Object.assign(ICON, {
  back: '<path d="M9 6l6 6-6 6"/>', zin: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6M11 8v6"/>', zout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', rot: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
  inv: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', prev: '<path d="M15 6l-6 6 6 6"/>', next: '<path d="M9 6l6 6-6 6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>', chart: '<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-3"/>',
});
const SCAN_TYPES = ['بانوراما', 'سيفالو', 'تريسينج', 'فوتو', 'أخرى'];
const guessType = (name, p) => { const n = String(name).toLowerCase(); if (/pano|opg/.test(n)) return 'بانوراما'; if (/ceph|lat/.test(n)) return 'سيفالو'; if (/photo|face|intra|extra/.test(n)) return 'فوتو'; return (p && p.examTypes && p.examTypes[0]) || 'أخرى'; };
const caseRoot = () => document.getElementById('caseRoot');
const CS = { id: null, tab: 'images', fid: null, rpage: null, v: null };
const patientById = (id) => S.db.patients.find((x) => x.id === id);
window.afterReportClose = () => { if (CS.id && patientById(CS.id)) openCase(CS.id, CS.tab); };

function closeCase() { CS.id = null; CS.v = null; caseRoot().innerHTML = ''; render(); }

function caseHeader(p, active) {
  return `<div class="ctop">
    <button class="btn ghost" id="cBack">${svg('back', 14)}رجوع للقايمة</button>
    <div class="cwho"><div class="avatar">${esc(p.name.trim()[0] || '؟')}</div><div><div class="t1">${esc(p.name)}</div><div class="t2">${esc(p.doctor || '')} · ${p.examTypes.join(' + ')} · ${fmtDate(p.createdAt)}</div></div></div>
    <div class="seg cseg" id="cTabs"><div class="o ${active === 'images' ? 'on' : ''}" data-t="images">${svg('img', 14)}صور الأشعة والبيانات</div><div class="o ${active === 'results' ? 'on' : ''}" data-t="results">${svg('chart', 14)}النتائج والقياسات</div></div>
    <div class="cact"><button class="btn ghost" id="cUp">${svg('upload', 14)}رفع صور</button><button class="btn primary" id="cRep">${svg('report', 14)}التقرير</button></div>
  </div>`;
}
function bindHeader(p) {
  $('#cBack').onclick = closeCase;
  $('#cUp').onclick = () => openUpload(p);
  $('#cRep').onclick = () => openReport(p);
  $$('#cTabs .o').forEach((o) => (o.onclick = () => openCase(p.id, o.dataset.t)));
}

async function openCase(id, tab) {
  const p = patientById(id); if (!p) return;
  CS.id = id; CS.tab = tab || 'images';
  const root = caseRoot();
  root.innerHTML = `<div class="cview">${caseHeader(p, CS.tab)}<div class="cbody" id="cBody"></div></div>`;
  bindHeader(p);
  if (CS.tab === 'results') renderResults(p); else renderImages(p);
}

// ------------------------------------------------------------ images tab
function renderImages(p) {
  const files = [...p.files, ...(p.photo ? [p.photo] : [])];
  const body = $('#cBody');
  if (!files.length) {
    body.innerHTML = `<div class="cempty"><div class="di">${svg('img', 34)}</div><div class="t1">مفيش صور أشعة للحالة دي لسه</div><div class="t2">ارفع ملفات DICOM أو JPG أو PNG عشان تظهر هنا في عارض كبير.</div><button class="btn primary" id="cUp2">${svg('upload', 14)}رفع صور الأشعة</button></div>`;
    $('#cUp2').onclick = () => openUpload(p); return;
  }
  if (!files.some((f) => f.id === CS.fid)) CS.fid = files[0].id;
  const f = files.find((x) => x.id === CS.fid);
  const idx = files.indexOf(f);
  body.innerHTML = `
  <div class="cthumbs">${files.map((x) => `<div class="cth ${x.id === f.id ? 'on' : ''}" data-f="${x.id}"><div class="tb" data-tb="${x.id}">${svg(x.kind === 'DICOM' ? 'doc' : 'img', 22)}</div><span class="badge ${kindClass(x.kind)}">${x.photoOnly ? 'صورة' : x.kind}</span><div class="tn">${esc(x.scanType || '')}</div><div class="tn2">${esc(x.name)}</div></div>`).join('')}</div>
  <div class="cviewer">
    <div class="vtool">
      <button class="vb" id="vPrev" title="السابق">${svg('next', 15)}</button><span class="vcount">${idx + 1} / ${files.length}</span><button class="vb" id="vNext" title="التالي">${svg('prev', 15)}</button>
      <i class="sep"></i>
      <button class="vb" id="vIn" title="تكبير">${svg('zin', 15)}</button><button class="vb" id="vOut" title="تصغير">${svg('zout', 15)}</button><button class="vb" id="vFit" title="مناسب للشاشة">${svg('fit', 15)}</button><span class="vzoom" id="vZoom">100%</span>
      <i class="sep"></i>
      <button class="vb" id="vRot" title="تدوير">${svg('rot', 15)}</button><button class="vb" id="vInv" title="عكس الألوان">${svg('inv', 15)}</button>
      <label class="vsl">${svg('sun', 14)}<input type="range" id="vBr" min="40" max="220" value="100"></label>
      <label class="vsl">${svg('chart', 14)}<input type="range" id="vCo" min="40" max="260" value="100"></label>
      <button class="vb txt" id="vReset">إعادة ضبط</button><button class="vb" id="vFull" title="ملء الشاشة">${svg('full', 15)}</button>
    </div>
    <div class="vstage" id="vStage"><div class="vmsg" id="vMsg">جاري التحميل...</div></div>
    <div class="vhint">عجلة الماوس للتكبير، اسحب للتحريك، دوس مرتين للتبديل بين الحجم الكامل والمناسب</div>
  </div>
  <div class="cinfo" id="cInfo"></div>`;
  $$('.cth').forEach((c) => (c.onclick = () => { CS.fid = c.dataset.f; renderImages(p); }));
  files.forEach((x) => { if (x.kind !== 'DICOM') window.api.dataUrl(x.stored).then((u) => { const t = body.querySelector(`[data-tb="${x.id}"]`); if (t) t.innerHTML = `<img src="${u}">`; }).catch(() => {}); });
  const go = (d) => { CS.fid = files[(idx + d + files.length) % files.length].id; renderImages(p); };
  $('#vPrev').onclick = () => go(-1); $('#vNext').onclick = () => go(1);
  renderInfo(p, f);
  mountViewer(f);
}

function renderInfo(p, f) {
  const d = f.dicom;
  const kv = (k, v) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  $('#cInfo').innerHTML = `
  <div class="ih">${svg('doc', 15)}بيانات الأشعة</div>
  ${kv('الملف', `<span dir="ltr">${esc(f.name)}</span>`)}${kv('الصيغة', `<span class="badge ${kindClass(f.kind)}">${f.photoOnly ? 'صورة' : f.kind}</span>`)}
  ${kv('الحجم', fmtSize(f.size))}${kv('اتضاف في', fmtDate(f.addedAt))}
  <div class="field"><label>نوع الأشعة</label><select class="inp" id="iType">${['', ...SCAN_TYPES].map((t) => `<option value="${t}" ${t === (f.scanType || '') ? 'selected' : ''}>${t || 'غير محدد'}</option>`).join('')}</select></div>
  ${d ? `<div class="ih sub">ترويسة DICOM</div>${[['الاسم داخل الملف', d.patientName], ['رقم المريض', d.patientId], ['تاريخ الفحص', d.studyDate], ['الجهاز', d.modality], ['الوصف', d.studyDescription], ['الأبعاد', d.rows && d.columns ? `${d.columns} × ${d.rows}` : '']].filter((x) => x[1]).map((x) => kv(x[0], `<span dir="ltr">${esc(String(x[1]))}</span>`)).join('')}` : ''}
  <div class="ih sub">المريض</div>
  ${kv('الاسم', esc(p.name))}${kv('الدكتور المحيل', esc(p.doctor || '—'))}${kv('التليفون', `<span dir="ltr">${esc(p.phone || '—')}</span>`)}${kv('كود الحالة', `<span dir="ltr">DRC-${esc(String(p.id).toUpperCase())}</span>`)}
  <div class="factions"><button class="btn ghost sm" id="iOpen">${svg('ext', 13)}فتح في برنامج خارجي</button><button class="btn ghost sm" id="iReveal">${svg('folder', 13)}إظهار في المجلد</button>${f === p.photo ? '' : `<button class="btn ghost sm danger" id="iDel">${svg('trash', 13)}حذف</button>`}</div>`;
  $('#iType').onchange = async (e) => { try { await refresh(await window.api.setFileType(p.id, f.id, e.target.value)); openCase(p.id, 'images'); toast('اتحفظ نوع الأشعة'); } catch (er) { fail(er); } };
  $('#iOpen').onclick = () => window.api.openFile(f.stored).catch(fail);
  $('#iReveal').onclick = () => window.api.revealFile(f.stored).catch(fail);
  if ($('#iDel')) $('#iDel').onclick = () => confirmBox('حذف الملف؟', esc(f.name), 'حذف', async () => { try { CS.fid = null; await refresh(await window.api.removeFile(p.id, f.id)); openCase(p.id, 'images'); } catch (er) { fail(er); } });
}

async function mountViewer(f) {
  const stage = $('#vStage');
  let el, nw, nh;
  try {
    if (f.kind === 'DICOM') {
      const r = await window.api.pixels(f.stored);
      if (r.unsupported) {
        const why = r.unsupported === 'compressed' ? 'ملف DICOM مضغوط (JPEG/JPEG2000) والعارض الداخلي لسه مبيفتحوش.' : 'الملف مش قابل للعرض جوه البرنامج.';
        stage.innerHTML = `<div class="vmsg">${why}<br>تقدر تفتحه في برنامج الأشعة بزرار "فتح في برنامج خارجي".</div>`; return;
      }
      const c = document.createElement('canvas'); c.width = r.cols; c.height = r.rows;
      const bin = atob(r.gray), id = c.getContext('2d').createImageData(r.cols, r.rows);
      for (let i = 0; i < bin.length; i++) { const g = bin.charCodeAt(i), o = i * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = g; id.data[o + 3] = 255; }
      c.getContext('2d').putImageData(id, 0, 0); el = c; nw = r.cols; nh = r.rows;
    } else {
      const u = await window.api.dataUrl(f.stored);
      el = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('تعذر فتح الصورة')); im.src = u; });
      nw = el.naturalWidth; nh = el.naturalHeight;
    }
  } catch (e) { stage.innerHTML = `<div class="vmsg">${esc(e.message)}</div>`; return; }
  stage.innerHTML = ''; el.className = 'vimg'; el.draggable = false; stage.appendChild(el);
  el.style.width = nw + 'px'; el.style.height = nh + 'px';
  const V = { s: 1, tx: 0, ty: 0, rot: 0, br: 100, co: 100, inv: false };
  CS.v = V;
  const fitScale = () => { const sw = stage.clientWidth, sh = stage.clientHeight, q = V.rot % 180 ? [nh, nw] : [nw, nh]; return Math.min(sw / q[0], sh / q[1]) * 0.96; };
  const apply = () => {
    el.style.transform = `translate(calc(-50% + ${V.tx}px), calc(-50% + ${V.ty}px)) rotate(${V.rot}deg) scale(${V.s})`;
    el.style.filter = `brightness(${V.br}%) contrast(${V.co}%)${V.inv ? ' invert(1)' : ''}`;
    $('#vZoom').textContent = Math.round(V.s * 100) + '%';
  };
  const fit = () => { V.s = fitScale(); V.tx = 0; V.ty = 0; apply(); };
  const zoomAt = (k, mx, my) => { const ns = Math.max(0.05, Math.min(16, V.s * k)); const r = ns / V.s; V.tx = mx - (mx - V.tx) * r; V.ty = my - (my - V.ty) * r; V.s = ns; apply(); };
  const center = () => [0, 0];
  stage.onwheel = (e) => { e.preventDefault(); const b = stage.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2); };
  let drag = null;
  stage.onmousedown = (e) => { drag = { x: e.clientX, y: e.clientY, tx: V.tx, ty: V.ty }; stage.classList.add('grab'); };
  window.onmousemove = (e) => { if (!drag) return; V.tx = drag.tx + (e.clientX - drag.x); V.ty = drag.ty + (e.clientY - drag.y); apply(); };
  window.onmouseup = () => { drag = null; stage.classList.remove('grab'); };
  stage.ondblclick = () => { if (Math.abs(V.s - 1) < 0.01) fit(); else { V.s = 1; V.tx = 0; V.ty = 0; apply(); } };
  $('#vIn').onclick = () => zoomAt(1.25, ...center()); $('#vOut').onclick = () => zoomAt(1 / 1.25, ...center());
  $('#vFit').onclick = fit;
  $('#vRot').onclick = () => { V.rot = (V.rot + 90) % 360; fit(); };
  $('#vInv').onclick = () => { V.inv = !V.inv; $('#vInv').classList.toggle('on', V.inv); apply(); };
  $('#vBr').oninput = (e) => { V.br = +e.target.value; apply(); };
  $('#vCo').oninput = (e) => { V.co = +e.target.value; apply(); };
  $('#vReset').onclick = () => { V.br = 100; V.co = 100; V.inv = false; $('#vBr').value = 100; $('#vCo').value = 100; $('#vInv').classList.remove('on'); V.rot = 0; fit(); };
  $('#vFull').onclick = () => { const c = stage.parentElement; if (document.fullscreenElement) document.exitFullscreen(); else c.requestFullscreen().then(() => setTimeout(fit, 150)).catch(() => {}); };
  document.onfullscreenchange = () => setTimeout(fit, 150);
  fit();
}

// ------------------------------------------------------------ results tab
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return String(v).trim() !== '' && Number.isFinite(n) ? n : null; };
function rowEval(r) {
  const v = num(r.value), lo = num(r.min), hi = num(r.max);
  if (v === null || (lo === null && hi === null)) return null;
  const level = lo !== null && v < lo ? 'low' : hi !== null && v > hi ? 'high' : 'ok';
  const a = lo !== null ? lo : hi, b = hi !== null ? hi : lo, w = Math.max(b - a, Math.abs(a) * 0.1, 1);
  const dist = level === 'low' ? lo - v : level === 'high' ? v - hi : 0;
  const from = a - w * 0.6, to = b + w * 0.6;
  return { level, dist: dist / w, pos: Math.max(2, Math.min(98, ((v - from) / (to - from)) * 100)), zl: ((a - from) / (to - from)) * 100, zw: ((b - a) / (to - from)) * 100 };
}
const rTxt = (r) => (r.range && r.range.trim()) || (String(r.min).trim() && String(r.max).trim() ? `${r.min} - ${r.max}` : String(r.max).trim() ? `< ${r.max}` : String(r.min).trim() ? `> ${r.min}` : '—');
const LV = { low: ['أقل من المدى', 'c-low'], high: ['أعلى من المدى', 'c-high'], ok: ['طبيعي', 'c-ok'] };

async function renderResults(p) {
  const body = $('#cBody');
  let rep;
  try { rep = p.report && p.report.v === 3 ? p.report : await window.api.defaultReport(); } catch (e) { return fail(e); }
  const pages = rep.pages.filter((pg) => pg.type === 'analysis');
  const all = pages.flatMap((pg) => pg.groups.flatMap((g) => g.rows.map((r) => ({ r, pg, g, ev: rowEval(r) }))));
  const measured = all.filter((x) => x.ev), out = measured.filter((x) => x.ev.level !== 'ok').sort((a, b) => b.ev.dist - a.ev.dist);
  const filled = all.filter((x) => num(x.r.value) !== null).length;
  if (!CS.rpage || !pages.some((x) => x.id === CS.rpage)) CS.rpage = 'all';
  const show = CS.rpage === 'all' ? pages : pages.filter((x) => x.id === CS.rpage);
  body.innerHTML = `<div class="cres">
    <div class="rsum">
      <div class="sc"><div class="num">${filled}</div><div class="lb">قياس مدخل</div></div>
      <div class="sc ok"><div class="num">${measured.length - out.length}</div><div class="lb">داخل المدى</div></div>
      <div class="sc bad"><div class="num">${out.length}</div><div class="lb">خارج المدى</div></div>
      <div class="rtop6"><div class="h">${svg('warn', 14)}أكتر القياسات ابتعادًا عن المدى</div>${out.length ? out.slice(0, 5).map((x) => `<div class="tr"><span class="n" dir="auto">${esc(x.r.name)}</span><span class="vv" dir="ltr">${esc(String(x.r.value))}${x.r.unit ? ' ' + esc(x.r.unit) : ''}</span><span class="chip ${LV[x.ev.level][1]}">${LV[x.ev.level][0]}</span></div>`).join('') : '<div class="none">مفيش قياسات خارج المدى (أو لسه القيم متدخلتش).</div>'}<div class="disc">الترتيب محسوب من الأرقام ومش تشخيص.</div></div>
      <div class="ract"><button class="btn primary" id="rEdit">${svg('edit', 14)}تعديل القياسات / استيراد</button><button class="btn ghost" id="rGoImg">${svg('img', 14)}صور الأشعة</button></div>
    </div>
    <div class="rchips"><span class="rc ${CS.rpage === 'all' ? 'on' : ''}" data-p="all">الكل</span>${pages.map((pg) => `<span class="rc ${CS.rpage === pg.id ? 'on' : ''}" data-p="${pg.id}">${esc(pg.title)}</span>`).join('')}</div>
    <div class="rtables">${show.map((pg) => `<div class="rcard"><div class="rch">${esc(pg.title)}<span>${esc(pg.subtitle || '')}</span></div>${pg.groups.map((g) => `<table class="rtab"><thead><tr><th colspan="5" class="gh">${esc(g.title)}</th></tr><tr><th>القياس</th><th>القيمة</th><th>المدى الطبيعي</th><th>الموضع</th><th>الحالة</th></tr></thead><tbody>${g.rows.filter((r) => r.name.trim()).map((r) => { const ev = rowEval(r); return `<tr><td class="nm" dir="auto">${esc(r.name)}</td><td class="vl" dir="ltr">${num(r.value) !== null ? esc(String(r.value)) + (r.unit ? ' <small>' + esc(r.unit) + '</small>' : '') : '—'}</td><td class="rg" dir="ltr">${esc(rTxt(r))}</td><td class="gc">${ev ? `<div class="gauge"><i class="zone" style="left:${ev.zl.toFixed(1)}%;width:${ev.zw.toFixed(1)}%"></i><i class="mk ${ev.level}" style="left:${ev.pos.toFixed(1)}%"></i></div>` : ''}</td><td>${ev ? `<span class="chip ${LV[ev.level][1]}">${LV[ev.level][0]}</span>` : '<span class="muted">لم يُدخل</span>'}</td></tr>`; }).join('')}</tbody></table>`).join('')}</div>`).join('')}</div>
  </div>`;
  $('#rEdit').onclick = () => openReport(p);
  $('#rGoImg').onclick = () => openCase(p.id, 'images');
  $$('.rc').forEach((c) => (c.onclick = () => { CS.rpage = c.dataset.p; renderResults(p); }));
}

// ------------------------------------------------------------ full upload screen
function openUpload(p) {
  let staged = []; // {path,name,size,kind,type,thumb}
  const root = caseRoot();
  root.innerHTML = `<div class="cview upl">
    <div class="ctop"><button class="btn ghost" id="uBack">${svg('back', 14)}رجوع</button>
      <div class="cwho"><div class="avatar">${esc(p.name.trim()[0] || '؟')}</div><div><div class="t1">رفع صور الأشعة: ${esc(p.name)}</div><div class="t2">${esc(p.doctor || '')} · ${p.examTypes.join(' + ')}</div></div></div>
      <div class="cact"><span class="stepchip" id="uCnt"></span></div></div>
    <div class="ubody">
      <div class="drop big" id="uDrop"><div class="di">${svg('upload', 28)}</div><div class="dt1">اسحب ملفات الأشعة هنا أو دوس للاختيار</div><div class="dt2">DICOM (.dcm) هو الأساسي. JPG و PNG مقبولين كاحتياطي.</div></div>
      <div class="ugrid" id="uGrid"></div>
      <div class="note" id="uNote" style="display:none"></div>
    </div>
    <div class="ufoot"><div class="uprog" id="uProg"><i id="uBar"></i></div><span class="ust" id="uSt"></span>
      <button class="btn primary" id="uGo">${svg('save', 14)}حفظ في الأرشيف</button><button class="btn ghost" id="uCancel">إلغاء</button></div>
  </div>`;
  const back = () => { if (patientById(p.id) && CS.id) openCase(p.id, 'images'); else closeCase(); };
  $('#uBack').onclick = back; $('#uCancel').onclick = back;
  const draw = () => {
    const okN = staged.filter((f) => f.kind).length;
    $('#uCnt').textContent = staged.length ? `${okN} جاهز من ${staged.length}` : '';
    $('#uGrid').innerHTML = staged.map((f, i) => `<div class="ucard ${f.kind ? '' : 'bad'} ${f.state || ''}">
      <div class="uth">${f.thumb ? `<img src="${f.thumb}">` : svg(f.kind === 'DICOM' ? 'doc' : 'warn', 26)}<button class="x" data-i="${i}" title="شيل">${svg('x', 13)}</button></div>
      <div class="un" dir="ltr">${esc(f.name)}</div><div class="um">${fmtSize(f.size)} <span class="badge ${kindClass(f.kind)}">${f.kind || 'غير مدعوم'}</span></div>
      ${f.kind ? `<select class="inp" data-i="${i}">${SCAN_TYPES.map((t) => `<option ${t === f.type ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '<div class="uerr">الصيغة دي مش مدعومة وهتتتجاهل</div>'}
      ${f.state === 'done' ? `<div class="ustate ok">${svg('check', 13)}اتحفظ</div>` : f.state === 'err' ? `<div class="ustate er">${esc(f.err || 'فشل الحفظ')}</div>` : ''}</div>`).join('');
    $$('#uGrid .x').forEach((b) => (b.onclick = () => { staged.splice(+b.dataset.i, 1); draw(); }));
    $$('#uGrid select').forEach((s) => (s.onchange = () => { staged[+s.dataset.i].type = s.value; }));
    const png = staged.some((f) => f.kind === 'PNG');
    $('#uNote').style.display = png ? '' : 'none';
    $('#uNote').innerHTML = png ? `${svg('doc', 14)}PNG بيتحفظ كنسخة احتياطية بس. لو عندك DICOM من نفس الأشعة ارفعها لأنها بتحفظ التفاصيل الأصلية.` : '';
  };
  const add = async (list) => {
    for (const f of list) {
      if (staged.some((s) => s.path === f.path)) continue;
      const o = { ...f, type: guessType(f.name, p) };
      if (o.kind === 'JPG' || o.kind === 'PNG') { try { o.thumb = await window.api.thumb(o.path); } catch (e) {} }
      staged.push(o);
    }
    draw();
  };
  window._uploadAdd = add;
  const drop = $('#uDrop');
  drop.onclick = async () => { try { await add(await window.api.pickFiles('images')); } catch (e) { fail(e); } };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = async (e) => { e.preventDefault(); drop.classList.remove('over'); try { await add(await window.api.describeFiles([...e.dataTransfer.files].map((f) => window.api.pathOf(f)))); } catch (er) { fail(er); } };
  $('#uGo').onclick = async () => {
    const todo = staged.filter((f) => f.kind && f.state !== 'done');
    if (!todo.length) return toast('اختار ملف DICOM أو JPG أو PNG الأول', true);
    $('#uGo').disabled = true; let done = 0, bad = 0, last = null;
    for (const f of todo) {
      $('#uSt').textContent = `جاري حفظ ${done + bad + 1} من ${todo.length}`;
      try { const r = await window.api.addFiles(p.id, [f.path], false, { [f.path]: f.type }); last = r.data; if (r.added.length) { f.state = 'done'; done++; } else { f.state = 'err'; f.err = 'الملف اتجاهل'; bad++; } }
      catch (e) { f.state = 'err'; f.err = String(e.message || e).replace(/^Error invoking remote method '[^']+': Error: /, ''); bad++; }
      $('#uBar').style.width = Math.round(((done + bad) / todo.length) * 100) + '%'; draw();
    }
    $('#uGo').disabled = false;
    if (last) { S.sel = p.id; await refresh(last); }
    $('#uSt').textContent = `تم حفظ ${done}${bad ? ` · فشل ${bad}` : ''}`;
    if (done) { toast(`تم حفظ ${done} ملف في الأرشيف`); if (!bad) setTimeout(() => openCase(p.id, 'images'), 700); }
    else toast('محصلش حفظ لأي ملف', true);
  };
  draw();
}
window.openCase = openCase;
