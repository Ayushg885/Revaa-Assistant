import '../command-parser.js';
import { hasAudibleSignal, tokenProbability } from './speech-guards.mjs';
import { pipeline, env, Tensor } from './vendor/transformers.js';
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.localModelPath = new URL('./models/', import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
env.backends.onnx.wasm.numThreads = threads;
env.backends.onnx.wasm.proxy = false;
let model;
async function transcribe(transcriber, audio, requestedLanguage) {
  const options = { task: 'transcribe', return_timestamps: false, max_new_tokens: 48, do_sample: false };
  if (!hasAudibleSignal(audio)) return { text: '', ignoredReason: 'silent-audio' };
  // Transformers.js 3.8.1's unset language means English, not automatic detection.
  // Reuse one encoder result for the language-token pass and actual transcription.
  const features = await transcriber.processor(audio);
  const prepared = await transcriber.model._prepare_encoder_decoder_kwargs_for_generation({
    inputs_tensor: features.input_features, model_inputs: features, model_input_name: 'input_features', generation_config: { guidance_scale: null }
  });
  const config = transcriber.model.generation_config;
  const detection = await transcriber.model({ encoder_outputs: prepared.encoder_outputs,
    decoder_input_ids: new Tensor('int64', [BigInt(config.decoder_start_token_id)], [1, 1]) });
  const scores = detection.logits.data;
  // Token 50362 is <|nocaptions|> in the bundled multilingual Whisper tokenizer.
  const noSpeechProbability = tokenProbability(scores, 50362);
  if (noSpeechProbability >= 0.75) return { text: '', ignoredReason: 'no-speech', noSpeechProbability };
  const language = ['english', 'hindi'].includes(requestedLanguage) ? requestedLanguage
    : scores[config.lang_to_id['<|hi|>']] > scores[config.lang_to_id['<|en|>']] ? 'hindi' : 'english';
  const output = await transcriber.model.generate({ ...prepared, ...options, language });
  const text = transcriber.tokenizer.batch_decode(output, { skip_special_tokens: true })[0];
  return RevaaCommands.isNonSpeechTranscript(text)
    ? { text: '', ignoredReason: 'non-speech-label', noSpeechProbability, language }
    : { text, noSpeechProbability, language };
}
self.onmessage = async ({ data }) => {
  try {
    model ||= pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', {
      device: 'wasm', dtype: 'q8',
      progress_callback: p => self.postMessage({ type: 'progress', progress: p })
    }).then(transcriber => {
      // Pinned runtime accepts encoder_outputs, but omits it from Whisper's input list.
      if (!transcriber.model.forward_params.includes('encoder_outputs')) transcriber.model.forward_params.push('encoder_outputs');
      return transcriber;
    });
    const transcriber = await model;
    if (data.type === 'load') { self.postMessage({ type: 'ready', threads }); return; }
    const started = performance.now();
    const result = await transcribe(transcriber, data.audio, data.language);
    self.postMessage({ type: 'text', ...result, threads,
      inferenceMs: Math.round(performance.now() - started), queueMs: data.queueMs, token: data.token, tabId: data.tabId, epoch: data.epoch });
  } catch (error) {
    model = null;
    self.postMessage({ type: 'error', message: error.message });
  }
};
