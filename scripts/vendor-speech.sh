#!/bin/bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
stage="$(mktemp -d "${TMPDIR:-/tmp}/revaa-vendor.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
npm pack @huggingface/transformers@3.8.1 --ignore-scripts --pack-destination "$stage" --silent
python3 - "$stage/huggingface-transformers-3.8.1.tgz" "$root/local-speech/vendor" <<'PY'
import tarfile, sys, os, hashlib, base64
archive, dest = sys.argv[1:]
expected = 'tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA=='
assert base64.b64encode(hashlib.sha512(open(archive, 'rb').read()).digest()).decode() == expected, 'Package integrity mismatch'
os.makedirs(dest, exist_ok=True)
with tarfile.open(archive) as t:
    for source, target in [('dist/transformers.min.js','transformers.js'), ('dist/ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.mjs'), ('dist/ort-wasm-simd-threaded.jsep.wasm','ort-wasm-simd-threaded.jsep.wasm'), ('LICENSE','TRANSFORMERS-LICENSE')]:
        with open(os.path.join(dest, target), 'wb') as f: f.write(t.extractfile('package/' + source).read())
PY
