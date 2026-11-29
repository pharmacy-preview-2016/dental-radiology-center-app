// Minimal DICOM header reader (explicit/implicit VR little endian). Reads only a few tags.
// Not a viewer: it only extracts metadata so staff can see the file is a real DICOM.
const fs = require('fs');

const WANTED = {
  '00100010': 'patientName',
  '00100020': 'patientId',
  '00080020': 'studyDate',
  '00080060': 'modality',
  '00081030': 'studyDescription',
  '00080070': 'manufacturer',
  '00280010': 'rows',
  '00280011': 'columns',
};
const LONG_VR = new Set(['OB', 'OW', 'OF', 'SQ', 'UT', 'UN', 'OD', 'OL', 'UC', 'UR']);

function readDicomInfo(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, 256 * 1024);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    return parseBuffer(buf);
  } catch (e) {
    return null;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {}
  }
}

function parseBuffer(buf) {
  let pos = 0;
  if (buf.length > 132 && buf.toString('latin1', 128, 132) === 'DICM') pos = 132;
  else return null; // not a Part-10 DICOM file
  const out = {};
  let explicit = true;
  let guard = 0;
  while (pos + 8 <= buf.length && guard++ < 4000) {
    const group = buf.readUInt16LE(pos);
    const elem = buf.readUInt16LE(pos + 2);
    const tag = group.toString(16).padStart(4, '0') + elem.toString(16).padStart(4, '0');
    let vr = buf.toString('latin1', pos + 4, pos + 6);
    let vl, hdr;
    const looksExplicit = /^[A-Z]{2}$/.test(vr);
    if (group === 2 || (explicit && looksExplicit)) {
      if (LONG_VR.has(vr)) { vl = buf.readUInt32LE(pos + 8); hdr = 12; }
      else { vl = buf.readUInt16LE(pos + 6); hdr = 8; }
    } else {
      vr = null; vl = buf.readUInt32LE(pos + 4); hdr = 8;
    }
    if (tag === '00020010') {
      const ts = buf.toString('latin1', pos + hdr, pos + hdr + Math.min(vl, 64)).replace(/\0/g, '').trim();
      out.transferSyntax = ts;
      if (ts === '1.2.840.10008.1.2') explicit = false;
    }
    if (vl === 0xffffffff) { // undefined length (sequence / pixel data): stop
      break;
    }
    if (group === 0x7fe0) { out.hasPixelData = true; break; }
    if (WANTED[tag] && pos + hdr + vl <= buf.length) {
      const key = WANTED[tag];
      if (tag === '00280010' || tag === '00280011') out[key] = buf.readUInt16LE(pos + hdr);
      else out[key] = buf.toString('latin1', pos + hdr, pos + hdr + vl).replace(/\0/g, '').replace(/\^/g, ' ').trim();
    }
    pos += hdr + vl;
  }
  return out;
}


// Full read of an uncompressed DICOM image (for the viewer). Returns {unsupported} for compressed data.
const TAGS2 = { '00280002': 'spp', '00280004': 'photo', '00280010': 'rows', '00280011': 'cols', '00280100': 'bitsAlloc', '00280101': 'bitsStored', '00280103': 'pixRep', '00281050': 'wc', '00281051': 'ww', '00281052': 'intercept', '00281053': 'slope', '00020010': 'ts' };
function readDicomPixels(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 140 || buf.toString('latin1', 128, 132) !== 'DICM') return { unsupported: 'not-dicom' };
  let pos = 132, explicit = true;
  const m = {};
  let guard = 0;
  while (pos + 8 <= buf.length && guard++ < 20000) {
    const group = buf.readUInt16LE(pos), elem = buf.readUInt16LE(pos + 2);
    const tag = group.toString(16).padStart(4, '0') + elem.toString(16).padStart(4, '0');
    let vr = buf.toString('latin1', pos + 4, pos + 6), vl, hdr;
    const looksExplicit = /^[A-Z]{2}$/.test(vr);
    if (group === 2 || (explicit && looksExplicit)) {
      if (LONG_VR.has(vr)) { vl = buf.readUInt32LE(pos + 8); hdr = 12; } else { vl = buf.readUInt16LE(pos + 6); hdr = 8; }
    } else { vr = null; vl = buf.readUInt32LE(pos + 4); hdr = 8; }
    if (tag === '00020010') { m.ts = buf.toString('latin1', pos + hdr, pos + hdr + vl).replace(/\0/g, '').trim(); if (m.ts === '1.2.840.10008.1.2') explicit = false; }
    if (group === 0x7fe0 && elem === 0x0010) {
      if (vl === 0xffffffff) return { unsupported: 'compressed', ts: m.ts };
      m.start = pos + hdr; m.len = vl; break;
    }
    if (vl === 0xffffffff) { // undefined-length sequence: skip to its delimiter
      const d = buf.indexOf(Buffer.from([0xfe, 0xff, 0xdd, 0xe0]), pos + hdr);
      if (d < 0) break; pos = d + 8; continue;
    }
    if (TAGS2[tag]) {
      const k = TAGS2[tag];
      if (['spp', 'rows', 'cols', 'bitsAlloc', 'bitsStored', 'pixRep'].includes(k)) m[k] = buf.readUInt16LE(pos + hdr);
      else m[k] = buf.toString('latin1', pos + hdr, pos + hdr + vl).replace(/\0/g, '').split('\\')[0].trim();
    }
    pos += hdr + vl;
  }
  if (m.start === undefined) return { unsupported: 'no-pixels' };
  if (m.ts && !['1.2.840.10008.1.2', '1.2.840.10008.1.2.1'].includes(m.ts)) return { unsupported: 'compressed', ts: m.ts };
  if ((m.spp || 1) !== 1 || ![8, 16].includes(m.bitsAlloc)) return { unsupported: 'format', ts: m.ts };
  const n = m.rows * m.cols, bytes = m.bitsAlloc / 8;
  if (m.start + n * bytes > buf.length) return { unsupported: 'truncated' };
  // build 8-bit grayscale (window/level), so the renderer only needs to paint it
  const slope = parseFloat(m.slope) || 1, icpt = parseFloat(m.intercept) || 0, signed = m.pixRep === 1;
  const get = (i) => {
    const o = m.start + i * bytes;
    let v = bytes === 2 ? (signed ? buf.readInt16LE(o) : buf.readUInt16LE(o)) : (signed ? buf.readInt8(o) : buf[o]);
    return v * slope + icpt;
  };
  let lo = Infinity, hi = -Infinity;
  const step = Math.max(1, Math.floor(n / 200000)), samples = [];
  for (let i = 0; i < n; i += step) { const v = get(i); samples.push(v); if (v < lo) lo = v; if (v > hi) hi = v; }
  samples.sort((a, b) => a - b);
  let wmin, wmax;
  const wc = parseFloat(m.wc), ww = parseFloat(m.ww);
  if (Number.isFinite(wc) && Number.isFinite(ww) && ww > 1) { wmin = wc - ww / 2; wmax = wc + ww / 2; }
  else { wmin = samples[Math.floor(samples.length * 0.005)]; wmax = samples[Math.floor(samples.length * 0.995)]; if (wmax <= wmin) { wmin = lo; wmax = hi > lo ? hi : lo + 1; } }
  const out = Buffer.alloc(n), inv = m.photo === 'MONOCHROME1';
  const span = wmax - wmin || 1;
  for (let i = 0; i < n; i++) { let g = Math.round(((get(i) - wmin) / span) * 255); g = g < 0 ? 0 : g > 255 ? 255 : g; out[i] = inv ? 255 - g : g; }
  return { rows: m.rows, cols: m.cols, gray: out.toString('base64'), window: [Math.round(wmin), Math.round(wmax)] };
}

module.exports = { readDicomInfo, parseBuffer, readDicomPixels };
