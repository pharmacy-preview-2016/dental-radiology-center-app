'use strict';
// Measurement import: pure parsing helpers (no guessing of file type; each source has its own entry point).
// Matching is by editable aliases per report row. Everything found is only a proposal until staff confirm it.

const BUILTIN = {
  'SNA': ['SNA', 'S-N-A'], 'SNB': ['SNB', 'S-N-B'], 'ANB': ['ANB', 'A-N-B'],
  'SN to Max Plane': ['SN-MP', 'SN to Maxillary Plane', 'SN/PP', 'SN-PP', 'SN to Palatal Plane'],
  'Wits Appraisal': ['Wits', 'Wits appraisal'],
  'MMPA (Max/Mand Plane)': ['MMPA', 'Max/Mand Plane', 'Maxillary-Mandibular Plane Angle'],
  'Upper Anterior Face Height': ['UAFH', 'Upper Anterior Face Height', 'Upper Anterior Face He'],
  'Lower Anterior Face Height': ['LAFH', 'Lower Anterior Face Height', 'Lower Anterior Face He'],
  'LAFH %': ['LAFH%', 'LAFH percent'],
  'UI to Max Plane': ['U1-MP', 'U1 to Max Plane', 'UI-MP', 'U1 to PP'],
  'LI to Mand Plane': ['IMPA', 'L1-MP', 'L1 to Mand Plane', 'LI-MP'],
  'Interincisal Angle': ['Interincisal', 'IIA', 'U1-L1', 'Inter-incisal angle'],
  'L1 to A-Pog (Eastman)': ['L1-APog', 'L1 to A-Pog', 'LI to A-Pog', 'L1 to APog'],
  'E-Line Lower Lip': ['LL to E-Line', 'Lower Lip E-Line', 'LL-E'],
  'Nasolabial Angle': ['NLA', 'Nasolabial'],
  'Eye Canting Angle': ['Eye Canting'], 'Lip Canting Angle': ['Lip Canting'], 'Chin Deviation': ['Chin Dev'],
  'Facial Height/Width Ratio': ['Face H/W', 'Facial Index'], 'Bigonial / Bizygomatic': ['Bigonial/Bizygomatic', 'Bigonial Bizygomatic'],
  'Nasofrontal Angle': ['Nasofrontal'], 'Nasofacial Angle': ['Nasofacial'], 'Nasal Dorsal Angle': ['Nasal Dorsal'],
  'Nasal Tip Rotation': ['Tip Rotation'], "Tip Projection (Goode's)": ["Goode", "Tip Projection"],
  'Mentolabial Angle': ['Mentolabial'], "FH to A'B' Angle": ["FH-A'B'", 'FH to AB'], 'Chin Projection Angle': ['Chin Projection'],
  'Upper Lip to E-Line': ['UL to E-Line', 'Upper Lip E-Line', 'UL-E'], 'Lower Lip to E-Line': ['LL to E-Line (lateral)'],
};

const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9%]+/g, '');
const NUM = '[-+\u2212]?\\d+(?:[.,]\\d+)?';
const toNum = (s) => parseFloat(String(s).replace('\u2212', '-').replace(',', '.'));

function rowKeyList(report) {
  const out = [];
  (report.pages || []).forEach((pg) => (pg.groups || []).forEach((g, gi) => g.rows.forEach((r, ri) => { if (r.name.trim()) out.push({ pageId: pg.id, pageTitle: pg.title, gi, ri, row: r }); })));
  return out;
}

// aliases: user-saved { rowName: [alias,...] }. Returns list of targets with all their aliases.
function targets(report, saved) {
  saved = saved || {};
  return rowKeyList(report).map((t) => {
    const al = new Set([t.row.name, ...(BUILTIN[t.row.name] || []), ...(saved[t.row.name] || [])].map((a) => String(a).trim()).filter(Boolean));
    return { pageId: t.pageId, pageTitle: t.pageTitle, gi: t.gi, ri: t.ri, name: t.row.name, aliases: [...al] };
  });
}

function aliasRegex(alias) {
  const parts = alias.trim().split(/[\s\-_/]+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('(?<![A-Za-z0-9])' + parts.join('[\\s\\-_/]*') + '(?![A-Za-z0-9])', 'i');
}

function defaults(report, saved) { return BUILTIN; }

// ---- Excel (rows: array of arrays). Name cell, then number to the right, else number below.
function parseRows(rows, tg) {
  const found = new Map();
  const isNum = (c) => c !== '' && c != null && Number.isFinite(typeof c === 'number' ? c : toNum(String(c).replace(/[^\d.,+\-\u2212]/g, '')) ) && /\d/.test(String(c)) && !/[A-Za-z]{2,}/.test(String(c));
  const val = (c) => (typeof c === 'number' ? c : toNum(String(c).replace(/[^\d.,+\-\u2212]/g, '')));
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < (rows[r] || []).length; c++) {
      const cell = rows[r][c];
      if (typeof cell !== 'string' || !cell.trim()) continue;
      const n = norm(cell);
      for (const t of tg) {
        if (found.has(t.pageId + ':' + t.gi + ':' + t.ri)) continue;
        if (!t.aliases.some((a) => norm(a) === n)) continue;
        const right = (rows[r] || [])[c + 1], below = (rows[r + 1] || [])[c];
        let v = null, how = '';
        if (isNum(right)) { v = val(right); how = 'right'; } else if (isNum(below)) { v = val(below); how = 'below'; }
        if (v !== null) found.set(t.pageId + ':' + t.gi + ':' + t.ri, { target: t, value: v, label: String(cell).trim(), where: `R${r + 1}C${c + 1}` });
      }
    }
  }
  return [...found.values()];
}

// ---- Text (PDF text layer or OCR). Name found, then the numbers that follow on the same line.
function parseText(text, tg) {
  const lines = String(text || '').split(/\r?\n/);
  const found = new Map();
  const allAliasRx = [];
  tg.forEach((t) => t.aliases.forEach((a) => allAliasRx.push(aliasRegex(a))));
  for (const line of lines) {
    for (const t of tg) {
      const key = t.pageId + ':' + t.gi + ':' + t.ri;
      if (found.has(key)) continue;
      let hit = null;
      for (const a of t.aliases.slice().sort((x, y) => y.length - x.length)) {
        const m = aliasRegex(a).exec(line);
        if (m) { hit = { a, end: m.index + m[0].length }; break; }
      }
      if (!hit) continue;
      let seg = line.slice(hit.end);
      // stop at the next known name on the same line
      let cut = seg.length;
      for (const rx of allAliasRx) { const m = rx.exec(seg); if (m && m.index < cut && m.index > 0) cut = m.index; }
      seg = seg.slice(0, cut);
      let min = null, max = null, note = '';
      const tol = new RegExp('(' + NUM + ')\\s*(?:\u00b1|\\+/-|\\+-)\\s*(\\d+(?:[.,]\\d+)?)').exec(seg);
      const rng = new RegExp('(' + NUM + ')\\s*(?:-|\u2013|\u2014|to)\\s*(' + NUM + ')').exec(seg);
      if (tol) { const c0 = toNum(tol[1]), d = toNum(tol[2]); min = c0 - d; max = c0 + d; note = `${tol[1]} \u00b1 ${tol[2]}`; seg = seg.replace(tol[0], ' '); }
      else if (rng) { const a1 = toNum(rng[1]), b1 = toNum(rng[2]); if (a1 <= b1) { min = a1; max = b1; note = rng[0].trim(); seg = seg.replace(rng[0], ' '); } }
      const nm = new RegExp(NUM).exec(seg);
      const v = nm ? toNum(nm[0]) : null;
      found.set(key, { target: t, value: v, min, max, note, label: hit.a, where: line.trim().slice(0, 90) });
    }
  }
  return [...found.values()];
}

function toProposal(list) {
  const seenName = new Set();
  return list.map((f) => {
    const first = !seenName.has(f.target.name);
    seenName.add(f.target.name);
    return {
      pageId: f.target.pageId, gi: f.target.gi, ri: f.target.ri, pageTitle: f.target.pageTitle, name: f.target.name,
      label: f.label, value: f.value === null ? '' : String(Math.round(f.value * 1000) / 1000), min: f.min == null ? '' : String(Math.round(f.min * 1000) / 1000), max: f.max == null ? '' : String(Math.round(f.max * 1000) / 1000),
      note: f.note || '', where: f.where || '', on: f.value !== null && first,
    };
  });
}

// ---- file readers (main process)
function readExcel(file) {
  const XLSX = require('xlsx');
  const wb = XLSX.readFile(file, { cellDates: false });
  const out = [];
  wb.SheetNames.slice(0, 20).forEach((n) => out.push(...XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: true })));
  return out;
}

async function readPdfText(file) {
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
  const fs = require('fs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: false, disableFontFace: true, isEvalSupported: false }).promise;
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    // group by y so a table row becomes one line
    const rows = new Map();
    for (const it of c.items) {
      const y = Math.round(it.transform[5] / 3);
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push(it);
    }
    [...rows.keys()].sort((a, b) => b - a).forEach((y) => { text += rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(' ') + '\n'; });
  }
  return text;
}

module.exports = { BUILTIN, targets, parseRows, parseText, toProposal, readExcel, readPdfText, norm };
