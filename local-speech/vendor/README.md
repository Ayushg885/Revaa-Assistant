Bundled runtime: @huggingface/transformers 3.8.1, including its ONNX Runtime Web WASM build.

Reproduce these assets with `bash scripts/vendor-speech.sh`. The full transformers.min.js bundle is required; transformers.web.min.js has bare external imports and cannot be loaded directly by the extension.

Licenses: TRANSFORMERS-LICENSE (Apache-2.0), ONNX-RUNTIME-LICENSE (MIT, Microsoft Corporation; https://github.com/microsoft/onnxruntime/blob/main/LICENSE).

The model is onnx-community/whisper-base, bundled under local-speech/models with SHA-256 hashes in local-speech/model-manifest.json. No remote JavaScript or WASM is loaded.
