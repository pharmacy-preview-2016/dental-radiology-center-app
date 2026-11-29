'use strict';
// Runs in a separate process (never in the UI). Prints JSON {text} or {error}. Accepts one or more image files.
const path = require('path');
(async () => {
  try {
    const { createWorker } = require('tesseract.js');
    const w = await createWorker('eng', 1, { langPath: path.dirname(require.resolve('@tesseract.js-data/eng/package.json')) + '/4.0.0_best_int', gzip: true, cachePath: require('os').tmpdir() });
    let text = '';
    for (const f of process.argv.slice(2)) { const r = await w.recognize(f); text += r.data.text + '\n'; }
    await w.terminate();
    process.stdout.write(JSON.stringify({ text }));
    process.exit(0);
  } catch (e) { process.stdout.write(JSON.stringify({ error: String(e && e.message || e) })); process.exit(0); }
})();
