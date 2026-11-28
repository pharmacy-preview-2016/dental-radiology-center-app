// Report model + HTML builder. The same HTML is used for the in-app preview, PDF export (light/dark) and print.
const SECTION_LABELS = { info: 'بيانات المريض', images: 'الصور', tables: 'جداول القياسات', notes: 'ملاحظات' };

// Starting template only. Every name, unit, range and table is editable in the report screen.
// Values are common textbook cephalometric norms and must be confirmed by the center's doctor.
function defaultReport() {
  const r = (name, unit, min, max) => ({ name, unit, value: '', min: String(min), max: String(max) });
  return {
    title: 'تقرير تحليل سيفالومتري',
    sections: [
      { id: 'info', on: true }, { id: 'images', on: true }, { id: 'tables', on: true }, { id: 'notes', on: true },
    ],
    showStatus: true,
    imageIds: [],
    notes: '',
    tables: [
      { id: 't1', title: 'القياسات الهيكلية', rows: [
        r('SNA', '°', 80, 84), r('SNB', '°', 78, 82), r('ANB', '°', 0, 4), r('SN-MP', '°', 27, 37), r('FMA', '°', 22, 28),
      ] },
      { id: 't2', title: 'القياسات السنية', rows: [
        r('U1-SN', '°', 100, 104), r('IMPA', '°', 85, 95), r('Interincisal angle', '°', 125, 137), r('U1-NA', 'mm', 2, 6), r('L1-NB', 'mm', 2, 6),
      ] },
      { id: 't3', title: 'الأنسجة الرخوة', rows: [
        r('Upper lip to E-line', 'mm', -6, -2), r('Lower lip to E-line', 'mm', -4, 0), r('Nasolabial angle', '°', 94, 110),
      ] },
    ],
  };
}

const str = (v, max) => String(v == null ? '' : v).slice(0, max);

// Keep only the shape we know, so a bad file or UI bug can't store junk.
function sanitizeReport(rep) {
  const base = defaultReport();
  const out = {
    title: str(rep.title, 200) || base.title,
    showStatus: rep.showStatus !== false,
    notes: str(rep.notes, 8000),
    imageIds: Array.isArray(rep.imageIds) ? rep.imageIds.map((x) => str(x, 40)).slice(0, 12) : [],
    sections: [],
    tables: [],
  };
  const seen = new Set();
  for (const s of Array.isArray(rep.sections) ? rep.sections : []) {
    if (SECTION_LABELS[s.id] && !seen.has(s.id)) { seen.add(s.id); out.sections.push({ id: s.id, on: s.on !== false }); }
  }
  for (const id of Object.keys(SECTION_LABELS)) if (!seen.has(id)) out.sections.push({ id, on: true });
  for (const t of (Array.isArray(rep.tables) ? rep.tables : []).slice(0, 30)) {
    out.tables.push({
      id: str(t.id, 40) || 't' + out.tables.length,
      title: str(t.title, 120),
      rows: (Array.isArray(t.rows) ? t.rows : []).slice(0, 80).map((x) => ({
        name: str(x.name, 80), unit: str(x.unit, 12), value: str(x.value, 20), min: str(x.min, 20), max: str(x.max, 20),
      })),
    });
  }
  return out;
}

function num(v) {
  const n = parseFloat(String(v).replace(',', '.').replace(/[^\d.+-]/g, ''));
  return Number.isFinite(n) && String(v).trim() !== '' ? n : null;
}

// Computed comparison against the printed range. Not a diagnosis.
function rowStatus(row) {
  const v = num(row.value), lo = num(row.min), hi = num(row.max);
  if (v === null || (lo === null && hi === null)) return '';
  if (lo !== null && v < lo) return 'low';
  if (hi !== null && v > hi) return 'high';
  return 'ok';
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STATUS_LABEL = { low: 'أقل من الطبيعي', ok: 'ضمن الطبيعي', high: 'أعلى من الطبيعي' };

function rangeText(r) {
  const lo = String(r.min).trim(), hi = String(r.max).trim();
  if (lo && hi) return `${lo} – ${hi}`;
  if (lo) return `≥ ${lo}`;
  if (hi) return `≤ ${hi}`;
  return '—';
}

const THEMES = {
  light: { bg: '#FFFFFF', page: '#EEF2F7', text: '#10223A', muted: '#5B6B82', faint: '#8A97AA', line: '#DCE3EC', card: '#F6F9FC', head: '#0F766E', headText: '#FFFFFF', accent: '#0F766E', zebra: '#F3F7FB',
    low: ['#FEF3C7', '#92400E'], ok: ['#DCFCE7', '#166534'], high: ['#FEE2E2', '#991B1B'], imgBg: '#F1F5F9' },
  dark: { bg: '#0A111F', page: '#0A111F', text: '#E8EFFA', muted: '#9FB0C8', faint: '#6B7C97', line: '#23334F', card: '#111B2E', head: '#0E9F8E', headText: '#052B26', accent: '#2DD4BF', zebra: '#0F182A',
    low: ['rgba(251,191,36,.16)', '#FBBF24'], ok: ['rgba(52,211,153,.15)', '#34D399'], high: ['rgba(248,113,113,.16)', '#F87171'], imgBg: '#131E33' },
};

function fmtDate(d) {
  try { return new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; }
}
function ageOf(b) {
  const d = new Date(b); if (!b || isNaN(d)) return '';
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a >= 0 ? a : '';
}

// images: [{ id, name, dataUrl }]
function buildHtml({ patient, report, center, theme, fontsCss, images, now }) {
  const T = THEMES[theme === 'dark' ? 'dark' : 'light'];
  const rep = sanitizeReport(report || defaultReport());
  const imgs = (images || []).filter((i) => rep.imageIds.includes(i.id));
  const date = fmtDate(now || new Date());

  const blocks = {
    info: () => `<section><h2>${SECTION_LABELS.info}</h2><div class="grid">
      <div><span>الاسم</span><b>${esc(patient.name)}</b></div>
      <div><span>الدكتور المحيل</span><b>${esc(patient.doctor)}</b></div>
      <div><span>الجنس</span><b>${esc(patient.gender)}</b></div>
      <div><span>العمر</span><b>${ageOf(patient.birthDate) !== '' ? ageOf(patient.birthDate) + ' سنة' : '—'}</b></div>
      <div><span>تاريخ الميلاد</span><b>${esc(patient.birthDate) || '—'}</b></div>
      <div><span>التليفون</span><b style="direction:ltr;display:inline-block">${esc(patient.phone) || '—'}</b></div>
      <div class="wide"><span>نوع الفحص</span><b>${esc((patient.examTypes || []).join(' + '))}</b></div></div></section>`,
    images: () => (imgs.length ? `<section><h2>${SECTION_LABELS.images}</h2><div class="imgs">${imgs.map((i) => `<figure><img src="${i.dataUrl}"><figcaption>${esc(i.name)}</figcaption></figure>`).join('')}</div></section>` : ''),
    tables: () => rep.tables.map((t) => `<section class="tbl"><h2>${esc(t.title) || 'جدول'}</h2><table><thead><tr><th>القياس</th><th>القيمة</th><th>الطبيعي</th>${rep.showStatus ? '<th>المقارنة</th>' : ''}</tr></thead><tbody>${t.rows.map((r) => {
      const st = rowStatus(r);
      const unit = r.unit ? `<small>${esc(r.unit)}</small>` : '';
      return `<tr><td class="nm">${esc(r.name)}</td><td class="val">${r.value ? esc(r.value) + unit : '—'}</td><td class="rg">${esc(rangeText(r))}${r.min || r.max ? unit : ''}</td>${rep.showStatus ? `<td>${st ? `<span class="chip ${st}">${STATUS_LABEL[st]}</span>` : ''}</td>` : ''}</tr>`;
    }).join('')}</tbody></table></section>`).join('') + (rep.showStatus && rep.tables.length ? '<p class="foot">المقارنة محسوبة تلقائيًا مقابل المدى المكتوب في الجدول، وليست تشخيصًا.</p>' : ''),
    notes: () => (rep.notes.trim() ? `<section><h2>${SECTION_LABELS.notes}</h2><div class="notes">${esc(rep.notes).replace(/\n/g, '<br>')}</div></section>` : ''),
  };
  const body = rep.sections.filter((s) => s.on).map((s) => blocks[s.id]()).join('');

  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(patient.name)}</title><style>
${fontsCss || ''}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0;font-family:'Cairo','Segoe UI',Tahoma,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{background:${T.bg}}
body{background:${T.bg};color:${T.text};font-size:12.5px;line-height:1.6}
.sheet{max-width:794px;margin:0 auto;padding:36px 40px 40px;background:${T.bg}}
table.frame{width:100%;border:none;border-radius:0;border-collapse:collapse;overflow:visible}
table.frame>thead>tr>td,table.frame>tfoot>tr>td{height:0;padding:0;border:none;background:none}
table.frame>tbody>tr>td{padding:0;border:none;background:none !important}
.bg{display:none}
@media print{.sheet{max-width:none;padding:0 14mm}table.frame>thead>tr>td,table.frame>tfoot>tr>td{height:14mm}.bg{display:block;position:fixed;top:0;left:0;right:0;bottom:0;background:${T.bg};z-index:-1}}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 22px;border-radius:14px;background:${T.card};border:1px solid ${T.line};border-inline-start:6px solid ${T.accent};margin-bottom:18px}
header .c{font-size:11.5px;color:${T.muted};font-weight:600}
header h1{font-size:21px;font-weight:800;color:${T.text};margin-top:2px}
header .d{text-align:left;font-size:11px;color:${T.muted};direction:rtl}
header .d b{display:block;color:${T.accent};font-size:12px}
section{margin-bottom:16px;break-inside:avoid-page}
section.tbl{break-inside:avoid}
h2{font-size:13px;font-weight:800;color:${T.accent};margin-bottom:8px;display:flex;align-items:center;gap:8px}
h2::before{content:'';width:4px;height:14px;border-radius:2px;background:${T.accent}}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.grid>div{background:${T.card};border:1px solid ${T.line};border-radius:10px;padding:8px 12px}
.grid .wide{grid-column:1/-1}
.grid span{display:block;font-size:10.5px;color:${T.faint};font-weight:600}
.grid b{font-size:13px;font-weight:700}
.imgs{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
figure{background:${T.imgBg};border:1px solid ${T.line};border-radius:10px;overflow:hidden;break-inside:avoid}
figure img{display:block;width:100%;max-height:300px;object-fit:contain}
figcaption{font-size:10px;color:${T.faint};padding:5px 10px;direction:ltr;text-align:left}
table.data,table:not(.frame){width:100%;border-collapse:separate;border-spacing:0;border:1px solid ${T.line};border-radius:10px;overflow:hidden}
th{background:${T.head};color:${T.headText};font-size:11px;font-weight:800;padding:8px 12px;text-align:right}
td{padding:7px 12px;border-top:1px solid ${T.line};font-size:12px}
table.frame td{font-size:inherit}
tbody tr:nth-child(even) td{background:${T.zebra}}
td.nm{font-weight:700;direction:ltr;text-align:right}
td.val{font-weight:800;font-size:13px;direction:ltr;text-align:right}
td.rg{color:${T.muted};direction:ltr;text-align:right}
small{font-size:10px;color:${T.faint};margin-inline-start:2px;font-weight:600}
.chip{display:inline-block;padding:2px 10px;border-radius:20px;font-size:10px;font-weight:700}
.chip.low{background:${T.low[0]};color:${T.low[1]}}.chip.ok{background:${T.ok[0]};color:${T.ok[1]}}.chip.high{background:${T.high[0]};color:${T.high[1]}}
.notes{background:${T.card};border:1px solid ${T.line};border-radius:10px;padding:12px 14px;font-size:12.5px}
.foot{font-size:10px;color:${T.faint};margin-top:-8px;margin-bottom:12px}
footer{margin-top:22px;padding-top:10px;border-top:1px solid ${T.line};font-size:10px;color:${T.faint};display:flex;justify-content:space-between}
</style></head><body><div class="bg"></div><div class="sheet"><table class="frame"><thead><tr><td></td></tr></thead><tbody><tr><td>
<header><div><div class="c">${esc(center)}</div><h1>${esc(rep.title)}</h1></div><div class="d"><b>${esc(patient.name)}</b>${date}</div></header>
${body}
<footer><span>${esc(center)}</span><span>${date}</span></footer>
</td></tr></tbody><tfoot><tr><td></td></tr></tfoot></table></div></body></html>`;
}

module.exports = { defaultReport, sanitizeReport, buildHtml, rowStatus, rangeText, SECTION_LABELS };
