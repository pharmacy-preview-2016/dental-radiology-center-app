'use strict';
// Runs in a separate process (never in the UI). Prints JSON {text} or {error}.
const path = require('path');
(async () => {
  try {
    const { createWorker } = require('tesseract.js');
    const w = await createWorker('eng', 1, { langPath: path.dirname(require.resolve('@tesseract.js-data/eng/package.json')) + '/4.0.0_best_int', gzip: true, cachePath: require('os').tmpdir() });
    const r = await w.recognize(process.argv[2]);
    await w.terminate();
    process.stdout.write(JSON.stringify({ text: r.data.text }));
    process.exit(0);
  } catch (e) { process.stdout.write(JSON.stringify({ error: String(e && e.message || e) })); process.exit(0); }
})();
