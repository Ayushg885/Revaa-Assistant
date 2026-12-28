import { Segmenter, END_SILENCE_MS } from './segmenter.mjs';
import { UtteranceQueue } from './utterance-queue.mjs';
const status = document.getElementById('status');
let worker, ready = false, running = false, starting = false, busy = false, token = 0;
let context, stream, capture, source, language = 'en-IN';
const segmenter = new Segmenter();
let targetId = null;
let targetEpoch = 0;
let targetRequest = 0;
let transcriptSequence = 0;
const queue = new UtteranceQueue();
let commandChain = Promise.resolve();
function clearPendingAudio() { targetEpoch++; queue.clear(); segmenter.reset(); }
function pumpAudio() {
  if (!running || busy || !worker) return;
  const next = queue.take(Date.now(), token, targetId, targetEpoch);
  if (!next) return;
  busy = true; armWorkerDeadline('Local transcription timed out', 30000);
  worker.postMessage({ type: 'transcribe', ...next, language, queueMs: Math.max(0, Date.now() - next.at) }, [next.audio.buffer]);
}
let workerDeadline;
function clearWorkerDeadline() { clearTimeout(workerDeadline); workerDeadline = null; }
function failWorker(message) {
  clearWorkerDeadline();
  const old = worker; worker = null;
  if (old) { old.onmessage = null; old.onerror = null; old.terminate(); }
  ready = false; busy = false;
  stop();
  void publish('error', `${message}. Press Start listening to retry.`);
}
function armWorkerDeadline(message, milliseconds) {
  clearWorkerDeadline();
  workerDeadline = setTimeout(() => failWorker(message), milliseconds);
}
async function publish(mode, message, extra = {}) {
  status.textContent = message;
  await chrome.storage.local.set({ revaaLocalState: { mode, message, engine: 'Extension · Whisper Base', ...extra } });
}
function stop(message = 'Microphone stopped') {
  clearWorkerDeadline();
  if (!ready || busy) {
    const old = worker; worker = null;
    if (old) { old.onmessage = null; old.onerror = null; old.terminate(); }
    ready = false; busy = false;
  }
  queue.clear();
  token++; running = false; starting = false;
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  capture?.disconnect(); source?.disconnect(); void context?.close(); context = null;
  segmenter.reset(); void publish('idle', message);
  return chrome.runtime.sendMessage({ type: 'REVA_LOCAL_SESSION_END' }).catch(() => {});
}
function createWorker() {
  worker = new Worker('worker.js', { type: 'module' });
  worker.onerror = event => failWorker(event.message || 'Local engine failed to load');
  worker.onmessage = async ({ data }) => {
    if (data.type === 'progress' && starting) {
      const p = data.progress;
      void publish('starting', p.status === 'progress' ? `Loading bundled speech model · ${p.file} ${Math.round(p.progress || 0)}%` : 'Loading local speech model…');
    }
    if (data.type === 'ready') { clearWorkerDeadline(); ready = true; if (starting) void start(); }
    if (data.type === 'error') { failWorker(`Local speech engine: ${data.message}`); return; }
    if (data.type !== 'text') return;
    clearWorkerDeadline();
    // Recognition is free as soon as text arrives, even while the page acts.
    busy = false;
    pumpAudio();
    const sequence = ++transcriptSequence;
    if (running && data.token === token && data.epoch === targetEpoch && data.text?.trim()) {
      document.getElementById('transcript').textContent = data.text.trim();
      void chrome.runtime.sendMessage({ type: 'REVA_FEEDBACK_RECORD', phrase: data.text.trim(), tabId: data.tabId }).catch(() => {});
      void publish('commands', 'Listening · command recognized', {
        lastCommand: data.text.trim(), recognitionMs: data.inferenceMs, queueMs: data.queueMs
      });
    }
    const actionQueuedAt = Date.now();
    const executeTranscript = async () => {
    try {
      if (!running || data.token !== token || data.epoch !== targetEpoch) return;
      if (data.ignoredReason) {
        void publish('commands', 'Listening · non-speech audio ignored', { ignoredReason: data.ignoredReason });
        return;
      }
      const text = data.text.trim();
      if (!text) return;
      const dispatchStarted = Date.now();
      const result = await chrome.runtime.sendMessage({ type: 'REVA_LOCAL_TRANSCRIPT', text, tabId: data.tabId, token: data.token });
      if (result?.cancel) { stop(); return; }
      if (!result || typeof result.ok !== 'boolean') throw new Error('No command acknowledgement. Reload Revaa in brave://extensions.');
      if (running && data.token === token && sequence === transcriptSequence) void publish('commands', result.userMessage || result.message || result.state?.message || 'Listening…', {
        lastCommand: text, error: result.ok ? '' : result.message,
        recognitionMs: data.inferenceMs, queueMs: data.queueMs, actionMs: Date.now() - dispatchStarted,
        actionQueueMs: dispatchStarted - actionQueuedAt,
        postSpeechMs: END_SILENCE_MS + (data.queueMs || 0) + (data.inferenceMs || 0) + Date.now() - actionQueuedAt, language: data.language, threads: data.threads,
        lastAction: result.action, correctedTranscript: result.correctedTranscript
      });
    } catch (error) { if (running && sequence === transcriptSequence) void publish('commands', error.message, { error: error.message, lastCommand: data.text }); }
    };
    commandChain = commandChain.then(executeTranscript, executeTranscript);
    await commandChain;
  };
}
async function refreshTarget() {
  const request = ++targetRequest;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (request !== targetRequest) return;
  const next = /^(https?:|file:|chrome:|brave:)/.test(tab?.url || '') || tab?.url === chrome.runtime.getURL('pdf/viewer.html') ? tab.id : null;
  if (next !== targetId) clearPendingAudio();
  targetId = next;
}
chrome.tabs.onActivated.addListener(() => { void refreshTarget(); });
chrome.windows.onFocusChanged.addListener(() => { void refreshTarget(); });
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === targetId && change.status === 'loading') clearPendingAudio();
  if (change.url || change.status === 'complete') void refreshTarget();
});
async function start() {
  if (running) return;
  starting = true;
  if (!worker) createWorker();
  if (!ready) {
    armWorkerDeadline('Local model loading timed out', 45000);
    worker.postMessage({ type: 'load' });
    await publish('starting', 'Loading bundled speech model · no download required…'); return;
  }
  const current = ++token;
  try {
    const { revaaSettings = {} } = await chrome.storage.local.get('revaaSettings');
    language = revaaSettings.localLanguage || (revaaSettings.language === 'hi-IN' ? 'hindi' : 'auto');
    await publish('starting', 'Allow microphone access in Brave to start listening…');
    const { stream: opened, settings: audioSettings } = await globalThis.RevaaAudioCapture.open(navigator.mediaDevices, revaaSettings);
    if (current !== token) { opened.getTracks().forEach(t => t.stop()); return; }
    stream = opened;
    context = new AudioContext({ sampleRate: 16000 });
    await context.audioWorklet.addModule('capture.js');
    if (current !== token) return;
    await publish('starting', 'Starting microphone audio capture…');
    await context.resume();
    source = context.createMediaStreamSource(stream);
    capture = new AudioWorkletNode(context, 'revaa-capture');
    source.connect(capture); capture.connect(context.destination);
    capture.port.onmessage = ({ data }) => {
      if (!running || !targetId) { segmenter.reset(); return; }
      const audio = segmenter.push(data);
      if (audio) {
        const dropped = queue.push({ audio, token, tabId: targetId, epoch: targetEpoch, at: Date.now() });
        if (dropped) void publish('commands', 'Speech is arriving faster than recognition; repeat the missed command.');
        pumpAudio();
      }
    };
    stream.getAudioTracks()[0].onended = () => stop('Microphone disconnected');
    running = true; starting = false;
    await refreshTarget();
    await publish('commands', `Listening locally · echo cancellation ${audioSettings.echoCancellation === false ? 'off' : audioSettings.echoCancellation || 'not reported'} · switch to your website and say a command`);
  } catch (error) { if (current === token) { stop(); await publish('error', `${error.message}. Allow microphone for this extension, then press Start listening.`); } }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message.type !== 'REVA_LOCAL_CONTROL') return false;
  if (message.action === 'stop') { stop().then(() => reply({ ok: true })); return true; }
  if (message.action === 'start' && !starting) void start();
  reply({ ok: true }); return false;
});
document.getElementById('start').onclick = () => {
  if (context?.state === 'suspended') void context.resume();
  if (!starting) void start();
};
document.getElementById('stop').onclick = () => stop();
window.addEventListener('pagehide', () => stop());
void start();
