// Report model + HTML builder (v3). Same HTML feeds the in-app preview, PDF export (light/dark) and print.
// Page order and measurement tables follow the center's sample analysis report. Layout and look are our own.
// Every title, label, value, range and comment is editable; nothing here is a diagnosis.

const TONES = {
  teal: '#0D9488', sky: '#0284C7', violet: '#7C3AED', rose: '#E11D48', amber: '#D97706', slate: '#475569',
};
const PAGE_TYPES = ['overview', 'xray', 'analysis', 'summary', 'photos'];

const row = (name, unit, min, max, range) => ({ name, unit, value: '', min: min === null ? '' : String(min), max: max === null ? '' : String(max), range: range || '', comment: '' });
const slot = (id, label) => ({ id, label, fileId: '' });

function defaultReport() {
  return {
    v: 3,
    disclaimer: 'Measurements are entered by the center staff and compared with the ranges listed in each table. This report supports, and does not replace, a full clinical examination and professional judgment.',
    pages: [
      { id: 'p-overview', type: 'overview', on: true, kicker: 'CASE OVERVIEW', title: 'Case Overview', subtitle: 'Summary of the measured values', slots: [] },
      { id: 'p-xray', type: 'xray', on: true, kicker: 'X-RAY RECORDS', title: 'X-ray Records', subtitle: '',
        slots: [slot('s1', 'Cephalometric X-Ray'), slot('s2', 'Panoramic X-Ray')] },
      { id: 'p-eastman', type: 'analysis', on: true, kicker: 'CEPHALOMETRIC ANALYSIS · EASTMAN NORMS', title: 'Eastman Analysis', subtitle: 'Lateral skull tracing · 15 measurements',
        slots: [slot('s1', 'Lateral Cephalogram'), slot('s2', 'Cephalometric Tracing')],
        groups: [
          { id: 'g1', title: 'Skeletal · Sagittal', tone: 'amber', rows: [
            row('SNA', '°', 79, 85), row('SNB', '°', 76, 82), row('ANB', '°', 2, 4), row('SN to Max Plane', '°', 5, 11), row('Wits Appraisal', 'mm', -2, 3)] },
          { id: 'g2', title: 'Skeletal · Vertical', tone: 'sky', rows: [
            row('MMPA (Max/Mand Plane)', '°', 22, 32), row('Upper Anterior Face Height', 'mm', 49, 59), row('Lower Anterior Face Height', 'mm', 60, 70), row('LAFH %', '%', 53, 57)] },
          { id: 'g3', title: 'Dental', tone: 'violet', rows: [
            row('UI to Max Plane', '°', 103, 113), row('LI to Mand Plane', '°', 87, 97), row('Interincisal Angle', '°', 123, 143), row('L1 to A-Pog (Eastman)', 'mm', 0, 2)] },
          { id: 'g4', title: 'Soft Tissue', tone: 'rose', rows: [
            row('E-Line Lower Lip', 'mm', -3, -1), row('Nasolabial Angle', '°', 90, 100)] },
        ] },
      { id: 'p-frontal', type: 'analysis', on: true, kicker: 'FACE ANALYSIS · FRONTAL', title: 'Frontal Face Analysis', subtitle: 'Symmetry · Proportions · Vertical thirds · Facial fifths',
        slots: [slot('s1', 'Asymmetry'), slot('s2', 'Facial Proportions'), slot('s3', 'Vertical Thirds'), slot('s4', 'Facial Fifths')],
        groups: [
          { id: 'g1', title: 'Asymmetry', tone: 'amber', rows: [
            row('Eye Canting Angle', '°', null, 2, '< 2°'), row('Lip Canting Angle', '°', null, 2, '< 2°'), row('Chin Deviation', '%', null, 2, '< 2% of facial width')] },
          { id: 'g2', title: 'Facial Proportions', tone: 'sky', rows: [
            row('Facial Height/Width Ratio', '', 1.1, 1.5, '1.3 (1.1–1.5)'), row('Bigonial / Bizygomatic', '', 0.65, 0.8, '0.7 (0.65–0.80)')] },
          { id: 'g3', title: 'Vertical Thirds', tone: 'teal', rows: [
            row('Upper Third (Tr–Gl)', '', 0.85, 1.15, '1.00 (ref)'), row('Middle Third (Gl–Sn)', '', 0.85, 1.15, '~1.00 (±0.15)'),
            row('Lower Third (Sn–Me)', '', 0.85, 1.15, '~1.00 (±0.15)'), row('Sn–Sto : Sto–Me', '', 0.45, 0.55, '0.50 (1:2 rule)')] },
          { id: 'g4', title: 'Facial Fifths', tone: 'violet', rows: [
            row('Lateral R Fifth', '', 0.85, 1.15, '1.00'), row('Canthal R Fifth', '', 0.85, 1.15, '1.00'), row('Nasal Fifth (ref)', '', 0.85, 1.15, '1.00'),
            row('Canthal L Fifth', '', 0.85, 1.15, '1.00'), row('Lateral L Fifth', '', 0.85, 1.15, '1.00')] },
        ] },
      { id: 'p-lateral', type: 'analysis', on: true, kicker: 'FACE ANALYSIS · LATERAL', title: 'Lateral Face Analysis', subtitle: 'Nasal angles · Chin projection · E-line',
        slots: [slot('s1', 'Nasal Analysis'), slot('s2', 'Lip & Chin'), slot('s3', 'E-Line')],
        groups: [
          { id: 'g1', title: 'Nasal Analysis', tone: 'amber', rows: [
            row("Nasofrontal Angle", '°', 125, 145, '135° (125–145°)'), row('Nasofacial Angle', '°', 28, 35, '31.5° (28–35°)'),
            row('Nasal Dorsal Angle', '°', 30, 50, '30–50° below horizontal'), row('Nasal Tip Rotation', '°', 90, 110, '90–110° (100° mean)'),
            row('Nasolabial Angle', '°', 90, 110, '95° (90–110°)'), row("Tip Projection (Goode's)", '', 0.55, 0.6, '0.55–0.60')] },
          { id: 'g2', title: 'Lip & Chin', tone: 'rose', rows: [
            row('Mentolabial Angle', '°', 120, 145, '130.5° (120–145°)'), row("FH to A'B' Angle", '°', 70, 90, '80° (70–90°)'), row('Chin Projection Angle', '°', 80, 100, '91° (80–100°)')] },
          { id: 'g3', title: 'E-Line', tone: 'sky', rows: [
            row('Upper Lip to E-Line', 'mm', -4, 2, '-4 to +2 mm'), row('Lower Lip to E-Line', 'mm', -2, 3, '-2 to +3 mm')] },
        ] },
      { id: 'p-sum-ceph', type: 'summary', on: true, kicker: 'CASE SUMMARY', title: 'Case Summary', subtitle: 'Cephalometric findings', source: 'p-eastman', intro: '', notes: {} },
      { id: 'p-sum-front', type: 'summary', on: true, kicker: 'CASE SUMMARY', title: 'Case Summary', subtitle: 'Frontal face findings', source: 'p-frontal', intro: '', notes: {} },
      { id: 'p-sum-lat', type: 'summary', on: true, kicker: 'CASE SUMMARY', title: 'Case Summary', subtitle: 'Lateral face findings', source: 'p-lateral', intro: '', notes: {} },
      { id: 'p-extra', type: 'photos', on: true, kicker: 'EXTRAORAL PHOTO DOCUMENTATION', title: 'ExtraOral Photo Records', subtitle: '8-view standard protocol',
        slots: [slot('s1', 'Frontal Repose'), slot('s2', 'Frontal Smile'), slot('s3', '45° Repose'), slot('s4', '45° Smile'), slot('s5', 'Dead Lateral Repose'), slot('s6', 'Dead Lateral Smile'), slot('s7', "12 O'clock Forward"), slot('s8', "12 O'clock Backward")] },
      { id: 'p-intra', type: 'photos', on: true, kicker: 'INTRAORAL PHOTO DOCUMENTATION', title: 'IntraOral Photo Records', subtitle: 'Standard 8-view protocol',
        slots: [slot('s1', 'Frontal Smile'), slot('s2', 'Overjet'), slot('s3', 'Frontal Retracted Occluded'), slot('s4', 'Frontal Retracted Disoccluded'), slot('s5', 'Right Dead Lateral'), slot('s6', 'Left Dead Lateral'), slot('s7', 'Upper Occlusal'), slot('s8', 'Lower Occlusal')] },
    ],
  };
}

const str = (v, max) => String(v == null ? '' : v).slice(0, max);
const idOf = (v, fb) => str(v, 40).replace(/[^\w-]/g, '') || fb;

function sanitizeReport(rep) {
  if (!rep || rep.v !== 3 || !Array.isArray(rep.pages)) return defaultReport();
  const out = { v: 3, disclaimer: str(rep.disclaimer, 1000), pages: [] };
  const seen = new Set();
  for (const p of rep.pages.slice(0, 40)) {
    if (!PAGE_TYPES.includes(p.type)) continue;
    let id = idOf(p.id, 'p' + out.pages.length);
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const page = { id, type: p.type, on: p.on !== false, kicker: str(p.kicker, 80), title: str(p.title, 120), subtitle: str(p.subtitle, 160) };
    if (p.type !== 'summary') {
      page.slots = (Array.isArray(p.slots) ? p.slots : []).slice(0, 16).map((s, i) => ({ id: idOf(s.id, 's' + i), label: str(s.label, 80), fileId: str(s.fileId, 40) }));
    }
    if (p.type === 'analysis') {
      page.groups = (Array.isArray(p.groups) ? p.groups : []).slice(0, 12).map((g, gi) => ({
        id: idOf(g.id, 'g' + gi), title: str(g.title, 80), tone: TONES[g.tone] ? g.tone : 'teal',
        rows: (Array.isArray(g.rows) ? g.rows : []).slice(0, 60).map((r) => ({
          name: str(r.name, 80), unit: str(r.unit, 12), value: str(r.value, 20), min: str(r.min, 20), max: str(r.max, 20), range: str(r.range, 60), comment: str(r.comment, 200),
        })),
      }));
    }
    if (p.type === 'summary') {
      page.source = str(p.source, 40);
      page.intro = str(p.intro, 2000);
      page.notes = {};
      if (p.notes && typeof p.notes === 'object') for (const k of Object.keys(p.notes).slice(0, 40)) page.notes[idOf(k, 'g')] = str(p.notes[k], 3000);
    }
    out.pages.push(page);
  }
  if (!out.pages.length) return defaultReport();
  if (!out.pages.some((p) => p.type === 'overview')) out.pages.unshift({ id: 'p-overview', type: 'overview', on: true, kicker: 'CASE OVERVIEW', title: 'Case Overview', subtitle: 'Summary of the measured values', slots: [] });
  return out;
}

function num(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  const n = parseFloat(s.replace(',', '.').replace(/[^\d.+-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

// Computed comparison with the listed range (not a diagnosis).
// level: ok | mild | far ; dir: low | high | ''
function evaluate(r) {
  const v = num(r.value), lo = num(r.min), hi = num(r.max);
  if (v === null || (lo === null && hi === null)) return null;
  let dist = 0, dir = '';
  if (lo !== null && v < lo) { dist = lo - v; dir = 'low'; }
  else if (hi !== null && v > hi) { dist = v - hi; dir = 'high'; }
  const span = lo !== null && hi !== null ? hi - lo : Math.abs(lo !== null ? lo : hi) || 1;
  const level = dist === 0 ? 'ok' : dist <= 0.5 * (span || 1) ? 'mild' : 'far';
  // gauge geometry
  let dmin, dmax, zlo, zhi;
  if (lo !== null && hi !== null) { const sp = span || Math.max(Math.abs(hi) * 0.1, 1); dmin = lo - sp; dmax = hi + sp; zlo = lo; zhi = hi; }
  else if (hi !== null) { dmin = hi > 0 ? 0 : hi * 2; dmax = hi > 0 ? hi * 2 : 0; zlo = dmin; zhi = hi; }
  else { dmin = lo > 0 ? 0 : lo * 2; dmax = lo > 0 ? lo * 2 : 0; zlo = lo; zhi = dmax; }
  const dm = dmax - dmin || 1;
  const pct = (x) => Math.max(0, Math.min(100, ((x - dmin) / dm) * 100));
  return { level, dir, score: dist / (span || 1), dist: Math.round(dist * 100) / 100, zoneL: pct(zlo), zoneW: Math.max(2, pct(zhi) - pct(zlo)), pos: Math.max(2.5, Math.min(97.5, pct(v))) };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function rangeText(r) {
  if (r.range && r.range.trim()) return r.range.trim();
  const lo = String(r.min).trim(), hi = String(r.max).trim(), u = r.unit ? (r.unit === 'mm' || r.unit === '%' ? ' ' + r.unit : r.unit) : '';
  if (lo && hi) return (/^-/.test(lo) || /^-/.test(hi) ? `${lo} to ${hi}` : `${lo}–${hi}`) + u;
  if (hi) return `< ${hi}${u}`;
  if (lo) return `> ${lo}${u}`;
  return '—';
}

const ICONS = {
  up: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  ok: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  img: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3 17l5-4 4 3 4-4 5 5"/></svg>',
  warn: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
};

const THEMES = {
  light: { bg: '#FFFFFF', paper: '#FFFFFF', ink: '#0B1B33', muted: '#55657D', faint: '#8795AA', line: '#E3E9F1', card: '#F6F9FC', card2: '#EDF2F8',
    hero1: '#0B2A4A', hero2: '#0F5560', heroInk: '#FFFFFF', heroMuted: 'rgba(255,255,255,.72)', accent: '#0D9488', img: '#0B1220', zebra: '#F8FAFD', track: '#E9EEF5',
    ok: ['#DCF5EA', '#0F7A4E', '#10B981'], mild: ['#FDEFD3', '#9A5B04', '#F59E0B'], far: ['#FDE1E4', '#B4162F', '#EF4444'], zone: 'rgba(16,185,129,.28)', warnBg: '#FFF1F2', warnInk: '#9F1239' },
  dark: { bg: '#070D18', paper: '#070D18', ink: '#E7EEF9', muted: '#9DB0CB', faint: '#6B7E9B', line: '#1F2F4A', card: '#0E1829', card2: '#13213A',
    hero1: '#0E2742', hero2: '#0C4A52', heroInk: '#FFFFFF', heroMuted: 'rgba(255,255,255,.7)', accent: '#2DD4BF', img: '#02060D', zebra: '#0B1424', track: '#1A2A44',
    ok: ['rgba(16,185,129,.16)', '#34D399', '#10B981'], mild: ['rgba(245,158,11,.16)', '#FBBF24', '#F59E0B'], far: ['rgba(239,68,68,.17)', '#F87171', '#EF4444'], zone: 'rgba(16,185,129,.30)', warnBg: 'rgba(244,63,94,.12)', warnInk: '#FDA4AF' },
};

function fmtDate(d) {
  try { return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; }
}

// ctx: { patient, report, center, theme, fontsCss, images:{fileId:dataUrl}, photo:dataUrl|'', logo:dataUrl|'', now }
function buildHtml(ctx) {
  const T = THEMES[ctx.theme === 'dark' ? 'dark' : 'light'];
  const rep = sanitizeReport(ctx.report);
  const P = ctx.patient;
  const images = ctx.images || {};
  const on = rep.pages.filter((p) => p.on);
  const total = on.length;
  const gen = fmtDate(ctx.now || new Date());
  const initials = esc((P.name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());

  const header = (p) => `<header class="hd"><div class="avatar">${ctx.photo ? `<img src="${ctx.photo}">` : `<span>${initials}</span>`}</div>
    <div class="tt"><div class="kick">${esc(p.kicker)}</div><h1>${esc(p.title)}</h1>${p.subtitle ? `<div class="sub">${esc(p.subtitle)}</div>` : ''}</div>
    <div class="lg">${ctx.logo ? `<img src="${ctx.logo}">` : `<span>${esc(ctx.center)}</span>`}</div></header>
    <div class="pt"><div><span>Patient</span><b dir="auto">${esc(P.name)}</b></div><div><span>Date of birth</span><b>${esc(P.birthDate) || '—'}</b></div><div><span>Referred by</span><b dir="auto">${esc(P.doctor)}</b></div></div>`;

  const frame = (s, cls) => {
    const src = images[s.fileId];
    return `<figure class="fr ${cls || ''}"><figcaption>${esc(s.label)}</figcaption><div class="im">${src ? `<img src="${src}">` : `<div class="ph">${ICONS.img}<span>No image selected</span></div>`}</div></figure>`;
  };

  const valueCell = (r, ev) => {
    if (!String(r.value).trim()) return '<span class="val none">—</span>';
    const lvl = ev ? ev.level : 'ok';
    return `<span class="val ${ev ? lvl : 'plain'}" dir="ltr">${esc(r.value)}<small>${esc(r.unit)}</small></span>`;
  };
  const commentCell = (r, ev) => {
    if (r.comment.trim()) return `<span class="cm ${ev ? ev.level : ''}">${esc(r.comment)}</span>`;
    if (!ev) return '';
    if (ev.level === 'ok') return `<span class="cm ok">${ICONS.ok}Within range</span>`;
    return `<span class="cm ${ev.level}">${ev.dir === 'high' ? ICONS.up : ICONS.down}${ev.dir === 'high' ? 'Above' : 'Below'} range by ${ev.dist}${esc(r.unit)}</span>`;
  };

  const analysisTable = (p) => {
    let abn = 0, all = 0;
    const body = p.groups.map((g) => {
      const rows = g.rows.map((r, i) => {
        const ev = evaluate(r);
        if (ev) { all++; if (ev.level !== 'ok') abn++; }
        const gauge = ev ? `<div class="gauge"><i class="zone" style="left:${ev.zoneL.toFixed(1)}%;width:${ev.zoneW.toFixed(1)}%"></i><i class="mk ${ev.level}" style="left:${ev.pos.toFixed(1)}%"></i></div>` : '<div class="gauge empty"></div>';
        return `<tr class="${i % 2 ? 'alt' : ''}"><td class="nm" dir="auto">${esc(r.name)}</td><td class="rg" dir="ltr">${esc(rangeText(r))}</td><td class="vl">${valueCell(r, ev)}</td><td class="gc">${gauge}</td><td class="cc">${commentCell(r, ev)}</td></tr>`;
      }).join('');
      const bad = g.rows.filter((r) => { const e = evaluate(r); return e && e.level !== 'ok'; }).length;
      return `<tr class="gh" style="--tone:${TONES[g.tone]}"><td colspan="5"><span class="dot"></span>${esc(g.title)}${bad ? `<em>${bad} out of range</em>` : ''}</td></tr>${rows}`;
    }).join('');
    return { abn, all, html: `<table class="mt"><thead><tr><th>Measurement</th><th>Normal range</th><th>Value</th><th>Position in range</th><th>Comment</th></tr></thead><tbody>${body}</tbody></table>` };
  };

  const sigHtml = () => (ctx.signature || ctx.signerName ? `<div class="sig">${ctx.signature ? `<img src="${ctx.signature}">` : '<div class="sline"></div>'}<div class="sname" dir="auto">${esc(ctx.signerName || '')}</div><div class="slab">Doctor signature</div></div>` : '');
  const overviewHtml = () => {
    const items = [];
    let total = 0;
    rep.pages.filter((x) => x.on && x.type === 'analysis').forEach((pg) => pg.groups.forEach((g) => g.rows.forEach((r) => {
      const ev = evaluate(r);
      if (!ev) return;
      total++;
      if (ev.level !== 'ok') items.push({ r, ev, page: pg.title, g: g.title });
    })));
    items.sort((a, b) => b.ev.score - a.ev.score);
    const top = items.slice(0, 6);
    const code = ctx.caseCode ? esc(ctx.caseCode) : '';
    return `<div class="ovrow"><div class="ovstat"><div class="big ${items.length ? 'bad' : 'good'}">${items.length}</div><div class="bl">out of range</div><div class="bs">of ${total} measured</div></div>
      <div class="ovtxt"><h2>Key points</h2>${total ? (items.length ? `<p>${items.length} of ${total} entered measurements are outside the listed normal ranges. The largest differences from range are listed below, ordered by distance relative to the width of the range.</p>` : `<p>All ${total} entered measurements are within the listed ranges.</p>`) : '<p>No measurement values have been entered yet.</p>'}</div>
      ${ctx.qr ? `<div class="qr"><div class="qrimg">${ctx.qr}</div><div class="qrc">${code}</div><div class="qrs">Case ID. Type it in the app search to open the case.</div></div>` : ''}</div>
      ${top.length ? `<table class="mt top"><thead><tr><th>Measurement</th><th>Section</th><th>Value</th><th>Normal range</th><th>Difference</th></tr></thead><tbody>${top.map((x, i) => `<tr class="${i % 2 ? 'alt' : ''}"><td class="nm" dir="auto">${esc(x.r.name)}</td><td class="rg">${esc(x.page)} / ${esc(x.g)}</td><td>${valueCell(x.r, x.ev)}</td><td class="rg" dir="ltr">${esc(rangeText(x.r))}</td><td class="cc"><span class="cm ${x.ev.level}">${x.ev.dir === 'high' ? ICONS.up : ICONS.down}${x.ev.dir === 'high' ? 'Above' : 'Below'} by ${x.ev.dist}${esc(x.r.unit)}</span></td></tr>`).join('')}</tbody></table>` : ''}
      <div class="ovsp"></div>${sigHtml()}
      ${rep.disclaimer.trim() ? `<div class="disc">${ICONS.warn}<span dir="auto">${esc(rep.disclaimer)}</span></div>` : ''}`;
  };

  const pageHtml = (p, idx) => {
    let inner = '';
    let cls = p.type;
    if (p.type === 'overview') {
      inner = overviewHtml();
    } else if (p.type === 'xray') {
      inner = `<div class="stack">${p.slots.map((s) => frame(s, 'big')).join('')}</div>`;
    } else if (p.type === 'photos') {
      inner = `<div class="pgrid">${p.slots.map((s) => frame(s, 'cell')).join('')}</div>`;
    } else if (p.type === 'analysis') {
      const t = analysisTable(p);
      const n = Math.max(1, p.slots.length);
      inner = `<div class="slotrow n${n}">${p.slots.map((s) => frame(s, 'sm')).join('')}</div>
        <div class="tblhead"><h2>Measurements</h2>${t.all ? `<div class="ring"><b>${t.all - t.abn}</b>/${t.all} in range</div>` : ''}</div>${t.html}`;
    } else {
      const src = rep.pages.find((x) => x.id === p.source && x.type === 'analysis');
      if (!src) {
        inner = '<div class="empty">Choose the analysis page this summary is based on.</div>';
      } else {
        let abn = 0;
        const cards = src.groups.map((g) => {
          const bad = g.rows.map((r) => ({ r, ev: evaluate(r) })).filter((x) => x.ev && x.ev.level !== 'ok');
          abn += bad.length;
          const note = (p.notes && p.notes[g.id] || '').trim();
          const hasVals = g.rows.some((r) => evaluate(r));
          return `<section class="sg" style="--tone:${TONES[g.tone]}"><h3><span class="dot"></span>${esc(g.title)}<em>${hasVals ? (bad.length ? bad.length + ' out of range' : 'all in range') : 'no values yet'}</em></h3>
            ${bad.map(({ r, ev }) => `<div class="fi ${ev.level}"><span class="ic">${ev.dir === 'high' ? ICONS.up : ICONS.down}</span><div><b dir="auto">${esc(r.name)}</b> <span class="fv" dir="ltr">${esc(r.value)}${esc(r.unit)} (normal ${esc(rangeText(r))})</span><div class="fd">${ev.dir === 'high' ? 'Above' : 'Below'} the listed range by ${ev.dist}${esc(r.unit)}.</div>${r.comment.trim() ? `<div class="fn" dir="auto">${esc(r.comment)}</div>` : ''}</div></div>`).join('')}
            ${hasVals && !bad.length ? `<div class="fi ok"><span class="ic">${ICONS.ok}</span><div><b>All measurements are within the listed ranges.</b></div></div>` : ''}
            ${note ? `<div class="gn" dir="auto">${esc(note).replace(/\n/g, '<br>')}</div>` : ''}</section>`;
        }).join('');
        inner = `<div class="tblhead"><h2>Case findings</h2><div class="ring ${abn ? 'bad' : ''}"><b>${abn}</b> out of range</div></div>${p.intro.trim() ? `<div class="gn intro" dir="auto">${esc(p.intro).replace(/\n/g, '<br>')}</div>` : ''}<div class="sgs">${cards}</div>
          ${rep.disclaimer.trim() ? `<div class="sgap"></div>${sigHtml()}<div class="disc">${ICONS.warn}<span dir="auto">${esc(rep.disclaimer)}</span></div>` : ''}`;
      }
    }
    return `<div class="page ${cls}">${header(p)}<main>${inner}</main><footer><span>${esc(ctx.center)} · Generated ${gen}</span><span>Page ${idx + 1} / ${total}</span></footer></div>`;
  };

  const pages = on.map(pageHtml).join('');
  const css = `
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0;font-family:'Cairo','Segoe UI',Tahoma,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{background:${T.bg}}
body{background:${T.bg};color:${T.ink};font-size:11.5px;line-height:1.5}
.bg{display:none}
.page{width:210mm;height:296mm;overflow:hidden;margin:0 auto;padding:11mm 11mm 8mm;background:${T.paper};display:flex;flex-direction:column;gap:3.2mm;break-after:page;page-break-after:always;position:relative}
.page:last-child{break-after:auto;page-break-after:auto}

@media screen{body{background:#C9D3E0;padding:18px 0}.page{margin-bottom:18px;box-shadow:0 6px 30px rgba(0,0,0,.25);border-radius:3px}}
@media print{.bg{display:block;position:fixed;inset:0;background:${T.bg};z-index:-1}}
.hd{display:flex;align-items:center;gap:14px;padding:12px 16px;border-radius:14px;background:linear-gradient(120deg,${T.hero1},${T.hero2});color:${T.heroInk};flex-shrink:0;position:relative;overflow:hidden}
.hd::after{content:'';position:absolute;right:-30px;top:-40px;width:150px;height:150px;border-radius:50%;border:26px solid rgba(255,255,255,.06)}
.avatar{width:54px;height:54px;border-radius:14px;overflow:hidden;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.35);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-weight:800;font-size:18px}
.avatar img{width:100%;height:100%;object-fit:cover}
.tt{flex:1;min-width:0}.kick{font-size:8.5px;letter-spacing:1.6px;font-weight:700;color:${T.heroMuted}}
h1{font-size:21px;font-weight:800;line-height:1.15;margin-top:1px}.sub{font-size:10.5px;color:${T.heroMuted};margin-top:2px}
.lg{width:92px;height:46px;border-radius:9px;background:#fff;display:flex;align-items:center;justify-content:center;padding:4px;flex-shrink:0;color:#0B2A4A;font-weight:800;font-size:9px;text-align:center;line-height:1.2;z-index:1}
.lg img{max-width:100%;max-height:100%;object-fit:contain}
.pt{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;flex-shrink:0}
.pt>div{background:${T.card};border:1px solid ${T.line};border-radius:10px;padding:5px 12px;text-align:center}
.pt span{display:block;font-size:8px;letter-spacing:1.2px;text-transform:uppercase;color:${T.faint};font-weight:700}
.pt b{font-size:12px;font-weight:800}
main{flex:1;display:flex;flex-direction:column;gap:3mm;min-height:0}
footer{display:flex;justify-content:space-between;font-size:8.5px;color:${T.faint};padding-top:5px;border-top:1px solid ${T.line};flex-shrink:0;margin-top:auto}
.fr{display:flex;flex-direction:column;background:${T.card};border:1px solid ${T.line};border-radius:12px;overflow:hidden;min-height:0}
.fr figcaption{font-size:10px;font-weight:800;padding:5px 12px;color:${T.ink};display:flex;align-items:center;gap:7px;flex-shrink:0}
.fr figcaption::before{content:'';width:3px;height:11px;border-radius:2px;background:${T.accent}}
.fr .im{flex:1;background:${T.img};display:flex;align-items:center;justify-content:center;min-height:0;overflow:hidden}
.fr .im img{width:100%;height:100%;object-fit:contain;display:block}
.ph{display:flex;flex-direction:column;align-items:center;gap:5px;color:${T.faint};font-size:9px}
.stack{flex:1;display:flex;flex-direction:column;gap:3mm;min-height:0}.stack .fr.big{flex:1}
.pgrid{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(4,1fr);gap:2.6mm;min-height:0}
.slotrow{display:grid;gap:2.6mm;height:70mm;flex-shrink:0}.slotrow.n1{grid-template-columns:1fr}.slotrow.n2{grid-template-columns:1fr 1fr}.slotrow.n3{grid-template-columns:repeat(3,1fr)}.slotrow.n4{grid-template-columns:repeat(4,1fr)}
.slotrow .im{background:${T.img}}
.page.analysis .slotrow{height:56mm}
.tblhead{display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
h2{font-size:12.5px;font-weight:800;display:flex;align-items:center;gap:7px}h2::before{content:'';width:4px;height:14px;border-radius:2px;background:${T.accent}}
.ring{font-size:9.5px;font-weight:700;color:${T.ok[1]};background:${T.ok[0]};padding:3px 11px;border-radius:20px}.ring b{font-size:12px}
.ring.bad{color:${T.far[1]};background:${T.far[0]}}
table.mt{width:100%;border-collapse:separate;border-spacing:0;border:1px solid ${T.line};border-radius:11px;overflow:hidden;font-size:10.5px}
.mt th{background:${T.card2};color:${T.muted};font-size:8px;letter-spacing:.9px;text-transform:uppercase;text-align:left;padding:6px 9px;font-weight:700}
.mt td{padding:4px 9px;border-top:1px solid ${T.line};vertical-align:middle}
.mt tr.alt td{background:${T.zebra}}
.mt .gh td{background:${T.card};font-weight:800;font-size:10.5px;padding:5px 9px;color:${T.ink}}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--tone,${T.accent});margin-right:7px}
.gh em{font-style:normal;font-weight:700;font-size:8.5px;float:right;color:${T.far[1]};background:${T.far[0]};padding:1px 8px;border-radius:12px}
.nm{font-weight:700;width:27%}.rg{color:${T.muted};width:19%;font-size:10px}.vl{width:13%}.gc{width:19%}.cc{width:22%}
.val{display:inline-block;min-width:54px;text-align:center;padding:2px 8px;border-radius:7px;font-weight:800;font-size:11.5px;font-variant-numeric:tabular-nums}
.val small{font-size:8.5px;font-weight:700;margin-left:1px;opacity:.8}
.val.ok{background:${T.ok[0]};color:${T.ok[1]}}.val.mild{background:${T.mild[0]};color:${T.mild[1]}}.val.far{background:${T.far[0]};color:${T.far[1]}}
.val.plain{background:${T.card2};color:${T.ink}}.val.none{color:${T.faint}}
.gauge{position:relative;height:7px;border-radius:5px;background:${T.track}}
.gauge .zone{position:absolute;top:0;bottom:0;border-radius:5px;background:${T.zone}}
.gauge .mk{position:absolute;top:50%;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;border:2px solid ${T.paper}}
.mk.ok{background:${T.ok[2]}}.mk.mild{background:${T.mild[2]}}.mk.far{background:${T.far[2]}}
.cm{display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:700}
.cm.ok{color:${T.ok[1]}}.cm.mild{color:${T.mild[1]}}.cm.far{color:${T.far[1]}}
.sgs{display:flex;flex-direction:column;gap:2.6mm}
.sg{border:1px solid ${T.line};border-left:4px solid var(--tone);border-radius:11px;padding:8px 12px;background:${T.card};break-inside:avoid}
.sg h3{font-size:11.5px;font-weight:800;display:flex;align-items:center;margin-bottom:4px}.sg h3 em{font-style:normal;margin-left:auto;font-size:9px;color:${T.muted};font-weight:700}
.fi{display:flex;gap:8px;padding:4px 0;align-items:flex-start;border-top:1px dashed ${T.line}}.fi:first-of-type{border-top:none}
.fi .ic{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:1px}
.fi.ok .ic{background:${T.ok[0]};color:${T.ok[1]}}.fi.mild .ic{background:${T.mild[0]};color:${T.mild[1]}}.fi.far .ic{background:${T.far[0]};color:${T.far[1]}}
.fi b{font-size:11px;font-weight:800}.fv{color:${T.muted};font-size:10px;font-weight:600}.fd{font-size:10px;color:${T.muted}}.fn{font-size:10.5px;margin-top:2px}
.gn{margin-top:5px;padding:7px 10px;border-radius:8px;background:${T.card2};font-size:10.5px}.gn.intro{margin:0}
.disc{display:flex;gap:7px;align-items:flex-start;background:${T.warnBg};color:${T.warnInk};border-radius:9px;padding:7px 11px;font-size:9px;font-weight:600;margin-top:auto}
.disc svg{flex-shrink:0;margin-top:1px}
.ovrow{display:flex;gap:14px;align-items:stretch}
.ovstat{width:120px;border-radius:14px;background:${T.card};border:1px solid ${T.line};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px}
.ovstat .big{font-size:44px;font-weight:800;line-height:1}.big.bad{color:${T.far[1]}}.big.good{color:${T.ok[1]}}.bl{font-weight:800;font-size:11px}.bs{font-size:9px;color:${T.muted}}
.ovtxt{flex:1;display:flex;flex-direction:column;gap:6px;justify-content:center}.ovtxt p{font-size:11px;color:${T.muted}}
.qr{width:112px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center}.qrimg{width:92px;height:92px;padding:6px;background:#fff;border-radius:10px;border:1px solid ${T.line}}.qrimg svg{width:100%;height:100%;display:block}
.qrc{font-size:9px;font-weight:800;letter-spacing:.5px}.qrs{font-size:7.5px;color:${T.faint};line-height:1.3}
.ovsp,.sgap{flex:1}.sig{align-self:flex-end;width:200px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:2px}
.sig img{max-height:54px;max-width:180px;object-fit:contain;background:#fff;border-radius:6px;padding:2px}.sline{width:170px;height:40px;border-bottom:1px solid ${T.faint}}
.sname{font-weight:800;font-size:11px}.slab{font-size:8px;color:${T.faint};letter-spacing:1px;text-transform:uppercase}
.empty{color:${T.faint};padding:20px;text-align:center}
`;
  return `<!DOCTYPE html><html lang="en" dir="ltr"><head><meta charset="utf-8"><title>${esc(P.name)}</title><style>${ctx.fontsCss || ''}${css}</style></head><body><div class="bg"></div>${pages}</body></html>`;
}

module.exports = { defaultReport, sanitizeReport, buildHtml, evaluate, rangeText, TONES };
