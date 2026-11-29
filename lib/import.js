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
  const parts = cleanText(alias).trim().split(/[\s\-_/]+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp('(?<![A-Za-z0-9])' + parts.join('[\\s\\-_/]*') + '(?![A-Za-z0-9])', 'i');
}

function defaults(report, saved) { return BUILTIN; }

// ---- Range reader: understands what lab/analysis reports print as the normal range of one measurement.
// Returns { min, max, note, ref, rest } where rest is the text after the consumed range cell, or null.
const N = '[-+]?\\d+(?:\\.\\d+)?';
function cleanText(s) {
  return String(s == null ? '' : s).replace(/[\u2212\u2012\u2013\u2014\u2015]/g, '-').replace(/\u00b1/g, '\u00b1').replace(/,(?=\d)/g, '.').replace(/[|\u00a6]/g, ' ');
}
function consumeRange(text, anchored) {
  const t = cleanText(text);
  const U = '[\\s\\u00b0%a-zA-Z*\'"]*'; // units / OCR noise between numbers
  const pats = [
    // 135 (125-145)  or  135deg (125 to 145deg)
    { rx: new RegExp('(' + N + ')' + U + '\\(\\s*(' + N + ')' + U + '(?:-|to)\\s*(' + N + ')' + U + '\\)'), f: (m) => ({ min: +m[2], max: +m[3], note: `${m[1]} (${m[2]}-${m[3]})` }) },
    // 82 +/- 3 , ~1.00 (+/-0.15)
    { rx: new RegExp('~?(' + N + ')' + U + '\\(?\\s*(?:\\u00b1|\\+/-|\\+-)\\s*(\\d+(?:\\.\\d+)?)\\s*\\)?'), f: (m) => ({ min: +m[1] - +m[2], max: +m[1] + +m[2], note: `${m[1]} \u00b1 ${m[2]}` }) },
    // < 2  /  <= 2
    { rx: new RegExp('<\\s*=?\\s*(' + N + ')'), f: (m) => ({ min: null, max: +m[1], note: `< ${m[1]}` }) },
    { rx: new RegExp('>\\s*=?\\s*(' + N + ')'), f: (m) => ({ min: +m[1], max: null, note: `> ${m[1]}` }) },
    // 79-85 , -4 to +2 , -3--1
    { rx: new RegExp('(' + N + ')' + U + '(?:\\s-\\s|-|to)\\s*(' + N + ')'), f: (m) => (+m[1] <= +m[2] ? { min: +m[1], max: +m[2], note: `${m[1]} - ${m[2]}` } : null) },
    // single reference number with a remark: 1.00 (ref) , 0.50 (1:2 rule)
    { rx: new RegExp('(' + N + ')' + U + '\\([^)]{1,25}\\)'), f: (m) => ({ min: null, max: null, ref: +m[1], note: m[0].trim() }) },
  ];
  for (const P of pats) {
    const re = anchored ? new RegExp('^\\W{0,3}?(?:' + P.rx.source + ')') : P.rx;
    const m = re.exec(t);
    if (!m) continue;
    const r = P.f(m);
    if (!r) continue;
    return Object.assign(r, { rest: t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length), tail: t.slice(m.index + m[0].length) });
  }
  return null;
}

// ---- Excel (rows: array of arrays). Name cell, then value to the right (or below). Ranges are read when the sheet has
// Min / Max / Normal / Mean+SD columns, or a range printed next to the value.
function parseRows(rows, tg) {
  const found = new Map();
  const isNum = (c) => c !== '' && c != null && /\d/.test(String(c)) && !/[A-Za-z]{2,}/.test(String(c)) && Number.isFinite(val(c));
  const val = (c) => (typeof c === 'number' ? c : toNum(String(c).replace(/[^\d.,+\-\u2212]/g, '')));
  const ROLE = [[/^(value|measured|measurement value|result|patient|actual|القيمة|النتيجة)/i, 'value'], [/^(min|minimum|lower|low|from|الحد الأدنى)/i, 'min'], [/^(max|maximum|upper|high|to|الحد الأقصى)/i, 'max'],
    [/(normal|range|reference|norm|المدى|الطبيعي)/i, 'norm'], [/^(mean|norm mean|average)/i, 'mean'], [/^(sd|std|s\.d\.?|std\.? dev|stdev|deviation)/i, 'sd']];
  // header roles per row index (nearest header above)
  let hdr = null; const hdrAt = [];
  for (let r = 0; r < rows.length; r++) {
    const cells = rows[r] || []; const roles = {};
    cells.forEach((c, ci) => { if (typeof c === 'string' && c.trim() && c.trim().length < 40) { const hit = ROLE.find(([rx]) => rx.test(c.trim())); if (hit && !roles[hit[1]]) roles[hit[1]] = ci; } });
    if (Object.keys(roles).length >= 2) hdr = roles;
    hdrAt[r] = hdr;
  }
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < (rows[r] || []).length; c++) {
      const cell = rows[r][c];
      if (typeof cell !== 'string' || !cell.trim()) continue;
      const n = norm(cell);
      for (const t of tg) {
        const key = t.pageId + ':' + t.gi + ':' + t.ri;
        if (found.has(key)) continue;
        if (!t.aliases.some((a) => norm(a) === n)) continue;
        const row = rows[r] || [];
        const H = hdrAt[r];
        let v = null, min = null, max = null, note = '', where = `R${r + 1}C${c + 1}`;
        if (H && H.value !== undefined && H.value !== c && isNum(row[H.value])) {
          v = val(row[H.value]);
          if (H.min !== undefined && isNum(row[H.min])) min = val(row[H.min]);
          if (H.max !== undefined && isNum(row[H.max])) max = val(row[H.max]);
          if (H.mean !== undefined && H.sd !== undefined && isNum(row[H.mean]) && isNum(row[H.sd]) && min === null && max === null) { min = val(row[H.mean]) - val(row[H.sd]); max = val(row[H.mean]) + val(row[H.sd]); note = `${row[H.mean]} \u00b1 ${row[H.sd]}`; }
          if (H.norm !== undefined && min === null && max === null && row[H.norm] !== '' && row[H.norm] != null) { const g = consumeRange(String(row[H.norm]), false); if (g && (g.min != null || g.max != null)) { min = g.min; max = g.max; note = g.note; } }
          if (min !== null || max !== null) note = note || `${min == null ? '' : min} - ${max == null ? '' : max}`;
        } else {
          const right = row[c + 1], below = (rows[r + 1] || [])[c];
          if (isNum(right)) {
            v = val(right);
            // range printed after the value: "82 +/- 2", "79-85" (text cell) or two numeric cells min,max
            const nx = row[c + 2], nx2 = row[c + 3];
            if (typeof nx === 'string' && nx.trim()) { const g = consumeRange(nx, false); if (g && (g.min != null || g.max != null)) { min = g.min; max = g.max; note = g.note; } }
            else if (isNum(nx) && isNum(nx2) && val(nx) <= val(nx2)) { min = val(nx); max = val(nx2); note = `${min} - ${max}`; }
          } else if (typeof right === 'string' && right.trim()) {
            // name | normal range (text) | value
            const g = consumeRange(right, false); const nv = row[c + 2];
            if (g && (g.min != null || g.max != null) && isNum(nv)) { v = val(nv); min = g.min; max = g.max; note = g.note; }
          }
          if (v === null && isNum(below)) {
            v = val(below);
            // table turned sideways: names in a row, values in the next row, normal range in the row after (text "79-85" or "mean" / "sd" rows)
            const b2 = (rows[r + 2] || [])[c];
            if (typeof b2 === 'string' && b2.trim()) { const g = consumeRange(b2, false); if (g && (g.min != null || g.max != null)) { min = g.min; max = g.max; note = g.note; } }
          }
        }
        if (v !== null) found.set(key, { target: t, value: v, min, max, note, label: String(cell).trim(), where });
      }
    }
  }
  return [...found.values()];
}

// ---- Text (PDF text layer or OCR). Name found, then the normal-range cell and the value that follow on the same line.
// Works for "name  range  value" (the usual table) and "name  value  range". If the text has a header saying
// "range ... value" the first bare number after the name is the reference, not the value.
function parseText(text, tg) {
  const lines = String(text || '').split(/\r?\n/);
  const found = new Map();
  const allAliasRx = [];
  tg.forEach((t) => t.aliases.forEach((a) => allAliasRx.push(aliasRegex(a))));
  const rangeFirst = lines.some((l) => /(normal|range|reference)[^\n]{0,40}(value|measured|result)/i.test(l));
  for (const rawLine of lines) {
    const line = cleanText(rawLine);
    for (const t of tg) {
      const key = t.pageId + ':' + t.gi + ':' + t.ri;
      if (found.has(key)) continue;
      let hit = null;
      for (const a of t.aliases.slice().sort((x, y) => y.length - x.length)) {
        const m = aliasRegex(a).exec(line);
        if (m) { hit = { a, end: m.index + m[0].length }; break; }
      }
      if (!hit) continue;
      let seg = cleanText(line.slice(hit.end));
      // stop at the next known name on the same line
      let cut = seg.length;
      for (const rx of allAliasRx) { const m = rx.exec(seg); if (m && m.index < cut && m.index > 0) cut = m.index; }
      seg = seg.slice(0, cut);
      let min = null, max = null, note = '', v = null;
      const g = consumeRange(seg, rangeFirst);
      let rest = seg;
      if (g) { min = g.min; max = g.max; note = g.note; rest = g.rest; }
      // in range-first tables a bare first number is a reference: drop it
      let nums = [...rest.matchAll(new RegExp(N, 'g'))].map((x) => toNum(x[0]));
      if (rangeFirst && !g && nums.length >= 2) nums = nums.slice(1);
      v = nums.length ? nums[0] : null;
      if (v === null && min === null && max === null) continue;
      found.set(key, { target: t, value: v, min, max, note, label: hit.a, where: line.trim().slice(0, 90) });
    }
  }
  return [...found.values()];
}

// OCR reads the degree sign as a digit now and then, and a different way at different sizes. So the same image is read at
// several sizes and each measurement takes the value most runs agree on. When they disagree it is marked "check".
function voteParse(texts, tg) {
  const runs = texts.map((t) => parseText(t, tg));
  const keys = new Map();
  runs.forEach((list) => list.forEach((f) => { const k = f.target.pageId + ':' + f.target.gi + ':' + f.target.ri; if (!keys.has(k)) keys.set(k, []); keys.get(k).push(f); }));
  const out = [];
  const pick = (arr, keyFn) => {
    const cnt = new Map(); arr.forEach((x) => { const k = keyFn(x); cnt.set(k, (cnt.get(k) || 0) + 1); });
    let best = null, bc = 0; for (const [k, c] of cnt) if (c > bc) { best = k; bc = c; }
    return { item: arr.find((x) => keyFn(x) === best), count: bc, total: arr.length };
  };
  for (const list of keys.values()) {
    const withV = list.filter((f) => f.value !== null);
    const vv = withV.length ? pick(withV, (f) => String(f.value)) : null;
    const withR = list.filter((f) => f.min != null || f.max != null);
    const rv = withR.length ? pick(withR, (f) => f.min + '|' + f.max) : null;
    const base = Object.assign({}, (vv ? vv.item : list[0]));
    base.value = vv ? vv.item.value : null;
    if (rv) { base.min = rv.item.min; base.max = rv.item.max; base.note = rv.item.note; }
    const need = Math.min(2, texts.length);
    base.check = (vv && vv.count < need) || (rv && rv.count < need) || (texts.length > 1 && list.length < need);
    out.push(base);
  }
  return out;
}

function toProposal(list) {
  const seenName = new Set();
  return list.map((f) => {
    const first = !seenName.has(f.target.name);
    seenName.add(f.target.name);
    return {
      pageId: f.target.pageId, gi: f.target.gi, ri: f.target.ri, pageTitle: f.target.pageTitle, name: f.target.name,
      label: f.label, value: f.value === null ? '' : String(Math.round(f.value * 1000) / 1000), min: f.min == null ? '' : String(Math.round(f.min * 1000) / 1000), max: f.max == null ? '' : String(Math.round(f.max * 1000) / 1000),
      note: f.note || '', check: !!f.check, where: f.where || '', on: (f.value !== null || f.min != null || f.max != null) && first && !f.check, useRange: f.min != null || f.max != null,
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

module.exports = { voteParse, consumeRange, BUILTIN, targets, parseRows, parseText, toProposal, readExcel, readPdfText, norm };
