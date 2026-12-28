const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..', 'local-speech');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'model-manifest.json')));
for (const [file, expected] of Object.entries(manifest.files)) {
  const bytes = fs.readFileSync(path.join(root, 'models', manifest.model, file));
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error(`Speech model integrity mismatch: ${file}`);
}
console.log(`Verified ${Object.keys(manifest.files).length} bundled speech model files`);
