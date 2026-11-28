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

module.exports = { readDicomInfo, parseBuffer };
