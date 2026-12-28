const modeEl = document.getElementById("mode");
const detailEl = document.getElementById("detail");
const dotEl = document.getElementById("dot");
const lastEl = document.getElementById("last");
const transcriptEl = document.getElementById("transcript");
const settingsEls = { localLanguage: document.getElementById("local-language"), language: document.getElementById("language"), processing: document.getElementById("processing"), micId: document.getElementById("microphone"), echoCancellation: document.getElementById("echo"), noiseSuppression: document.getElementById("noise"), autoGainControl: document.getElementById("gain") };
const autoStartEl = document.getElementById("autoStart");
const inspectEl = document.getElementById("inspect");
let activeTabId;
let extensionSpeech = false;
let pdfSpeech = false;
let isBrave = false;
const browserReady = (async () => {
  const brave = await navigator.brave?.isBrave?.().catch(() => false);
  isBrave = brave === true;
  const { revaaSettings = {}, revaaChromeEngineRestored } = await chrome.storage.local.get(["revaaSettings", "revaaChromeEngineRestored"]);
  // Older PDF sessions saved the temporary local engine as the Chrome default.
  // Restore browser speech once; future explicit settings remain user-controlled.
  if (!isBrave && !revaaChromeEngineRestored) {
    if (revaaSettings.processing === "extension") revaaSettings.processing = "browser";
    await chrome.storage.local.set({ revaaSettings, revaaChromeEngineRestored: true });
  }
  const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  pdfSpeech = currentTab?.url === chrome.runtime.getURL('pdf/viewer.html') || (/^file:/i.test(currentTab?.url || '') && /\.pdf(?:[?#]|$)/i.test(currentTab?.url || ''));
  extensionSpeech = isBrave || revaaSettings.processing === "extension" || pdfSpeech;
  if (extensionSpeech) {
    await chrome.storage.local.set({ revaaDesktopEnabled: false });
    document.getElementById("local-note").hidden = false;
  }
})();
function renderInspect(entries = []) {
  if (!inspectEl) return;
  inspectEl.replaceChildren();
  for (const entry of entries.slice(-30).reverse()) {
    const row = document.createElement("div"); row.className = `inspect-row ${entry.level === "error" ? "error" : ""}`;
    const time = document.createElement("time"); time.textContent = new Date(entry.at).toLocaleTimeString();
    const message = document.createElement("span"); message.textContent = `${entry.command ? `${entry.command} → ` : ""}${entry.message}`;
    row.append(time, message); inspectEl.append(row);
  }
  if (!entries.length) inspectEl.textContent = "Command results and errors will appear here.";
}
async function appendInspect(level, message, command = "") {
  const { revaaInspect = [] } = await chrome.storage.local.get("revaaInspect");
  const entries = [...revaaInspect, { at: Date.now(), level, message: String(message), command }].slice(-100);
  await chrome.storage.local.set({ revaaInspect: entries }); renderInspect(entries);
}
function render(state = {}) {
  modeEl.textContent = ({ idle: "Ready", starting: "Preparing microphone", commands: "Listening for commands", error: "Microphone error" })[state.mode] || "Ready";
  dotEl.classList.toggle("on", state.mode === "commands");
  detailEl.textContent = state.mode === "commands" ? (state.message || "Listening") : (state.message || "Microphone is off");
  if (state.engine) detailEl.textContent += ` · ${state.engine}`;
  if (state.recognitionMs != null) detailEl.textContent += ` · recognition ${(state.recognitionMs / 1000).toFixed(1)}s`;
  if (state.queueMs != null) detailEl.textContent += ` · queue ${state.queueMs}ms`;
  if (state.actionQueueMs != null) detailEl.textContent += ` · action queue ${state.actionQueueMs}ms`;
  if (state.actionMs != null) detailEl.textContent += ` · action ${state.actionMs}ms`;
  if (state.postSpeechMs != null) detailEl.textContent += ` · estimated response ${(state.postSpeechMs / 1000).toFixed(1)}s`;
  if (state.audioSettings) {
    const format = (value) => value === true ? "on" : value === false ? "off" : value === "all" ? "all system audio" : "not reported";
    detailEl.textContent += ` · AEC ${format(state.audioSettings.echoCancellation)} · noise ${format(state.audioSettings.noiseSuppression)} · AGC ${format(state.audioSettings.autoGainControl)} · ${state.audioSettings.channelCount}ch`;
  }
  detailEl.classList.toggle("error", state.mode === "error" || !!state.error);
  transcriptEl.textContent = state.interimTranscript || state.lastCommand || (state.mode === "commands" ? "Listening…" : "Waiting for a session");
  transcriptEl.classList.toggle("interim", !!state.interimTranscript || !state.lastCommand);
  const confidenceLabel = state.confidence == null ? "confidence unavailable" : `${Math.round(state.confidence * 100)}% confidence`;
  if (state.lastCommand && !state.interimTranscript) transcriptEl.textContent = `${state.lastCommand} · ${confidenceLabel}`;
  if (state.correctedTranscript) transcriptEl.textContent += ` → ${state.correctedTranscript}`;
  if (state.lastCommand) lastEl.textContent = `Last command: “${state.lastCommand}” · ${state.message}`;
}
async function getTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^(https?:\/\/|file:\/\/)/i.test(tab.url || "")) throw new Error("Open a regular web page first. Chrome settings pages cannot be controlled.");
  activeTabId = tab.id;
  return tab;
}
async function message(type) {
  try {
    await browserReady;
    if (extensionSpeech && ["REVA_START", "REVA_STOP", "REVA_GET_STATE"].includes(type)) {
      const response = await chrome.runtime.sendMessage({ type: ({ REVA_START: "REVA_LOCAL_START", REVA_STOP: "REVA_LOCAL_STOP", REVA_GET_STATE: "REVA_LOCAL_STATUS" })[type] });
      if (response?.ok === false) throw new Error(response.message);
      if (response?.state) render(response.state);
      else await message("REVA_GET_STATE");
      return;
    }
    const tab = await getTab();
    const currentSettings = {};
    for (const [key, control] of Object.entries(settingsEls)) currentSettings[key] = control.type === "checkbox" ? control.checked : control.value;
    const payload = { type, settings: currentSettings, tabId: tab.id };
    const response = await sendToContent(tab.id, payload);
    if (response?.state) render(response.state);
  } catch (error) {
    console.error("[Revaa popup] Could not start command session:", error);
    await appendInspect("error", error.message || "Could not reach this page.");
    modeEl.textContent = "Unavailable";
    detailEl.textContent = error.message || "Could not reach the YouTube tab.";
  }
}
async function setVoiceEnabled(enabled) {
  await browserReady;
  if (extensionSpeech) { await message(enabled ? "REVA_START" : "REVA_STOP"); return; }
  if (enabled) await chrome.runtime.sendMessage({ type: "REVA_LOCAL_STOP" });
  const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
  const updated = { ...revaaSettings, autoStart: enabled };
  await chrome.storage.local.set({ revaaSettings: updated });
  autoStartEl.checked = enabled;
  await message(enabled ? "REVA_START" : "REVA_STOP");
}
async function sendToContent(tabId, payload) {
  try { return await chrome.tabs.sendMessage(tabId, payload); }
  catch (firstError) {
    return injectAndSend(tabId, payload);
  }
}
async function injectAndSend(tabId, payload) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["command-parser.js", "video-indexer.js", "ad-skipper.js", "playback-history.js", "player-dom.js", "player-engine.js", "youtube-adapter.js", "generic-media.js", "gestures/overlay.js", "audio-capture.js", "page-interaction.js", "browser-actions.js", "session-manager.js", "feedback-widget.js"]
  });
  // executeScript resolves after evaluation, but allow Chrome's runtime listener registration
  // to complete before sending the first request.
  await new Promise((resolve) => setTimeout(resolve, 50));
  try { return await chrome.tabs.sendMessage(tabId, payload); }
  catch (retryError) {
    throw new Error(`Revaa could not connect to this page: ${retryError.message}. Reload Revaa in chrome://extensions, then refresh this page.`);
  }
}
async function loadSettings() {
  await browserReady;
  const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
  for (const [key, control] of Object.entries(settingsEls)) {
    if (control.type === "checkbox") control.checked = revaaSettings[key] ?? true;
    else if (key !== "micId") control.value = revaaSettings[key] || control.value;
  }
  autoStartEl.checked = revaaSettings.autoStart === true;
  autoStartEl.disabled = extensionSpeech;
  try {
    const tab = await getTab();
    const result = await sendToContent(tab.id, { type: "REVA_DEVICES" });
    const select = settingsEls.micId;
    for (const device of result?.devices || []) {
      const option = document.createElement("option"); option.value = device.deviceId; option.textContent = device.label; select.append(option);
    }
    select.value = revaaSettings.micId || "default";
  } catch (error) { if (error.message !== "Open a regular web page first. Chrome settings pages cannot be controlled.") await appendInspect("error", `Could not load microphone devices: ${error.message}`); }
}
autoStartEl.addEventListener("change", async () => {
  await setVoiceEnabled(autoStartEl.checked);
});
document.getElementById("save-settings").addEventListener("click", async () => {
  const settings = {};
  for (const [key, control] of Object.entries(settingsEls)) settings[key] = control.type === "checkbox" ? control.checked : control.value;
  const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
  settings.autoStart = revaaSettings.autoStart === true;
  extensionSpeech = isBrave || pdfSpeech || settings.processing === "extension";
  if (extensionSpeech) settings.autoStart = false;
  await chrome.storage.local.set({ revaaSettings: settings });
  try { const tab = await getTab(); await sendToContent(tab.id, { type: "REVA_SETTINGS", settings }); detailEl.textContent = "Advanced settings saved."; }
  catch (error) { detailEl.textContent = "Settings saved. Refresh this page to apply them."; await appendInspect("error", `Could not apply settings: ${error.message}`); }
});
document.getElementById("start").addEventListener("click", () => setVoiceEnabled(true));
document.getElementById("stop").addEventListener("click", () => setVoiceEnabled(false));
document.getElementById("clear-inspect")?.addEventListener("click", async () => { await chrome.storage.local.set({ revaaInspect: [] }); renderInspect([]); });
chrome.storage.local.get("revaaInspect").then(({ revaaInspect = [] }) => renderInspect(revaaInspect));
chrome.runtime.onMessage.addListener((message) => {
  if (!extensionSpeech && message.type === "REVA_STATE" && message.tabId === activeTabId) render(message.state);
  if (message.type === "REVA_CLOSE_POPUP") window.close();
});
browserReady.then(async () => {
  if (extensionSpeech) { await loadSettings(); await message("REVA_GET_STATE"); return; }
  const tab = await getTab();
  const settingsPromise = loadSettings();
  let currentState;
  try { const result = await sendToContent(tab.id, { type: "REVA_GET_STATE" }); currentState = result?.state; render(currentState); }
  catch (error) { modeEl.textContent = "Unavailable"; detailEl.textContent = error.message || "Reload Revaa and refresh YouTube."; }
  await settingsPromise;
  const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
  if (revaaSettings.autoStart === true && !["commands", "starting"].includes(currentState?.mode)) await message("REVA_START");
}).catch((error) => { modeEl.textContent = "Unavailable"; detailEl.textContent = error.message; document.getElementById("start").disabled = true; void appendInspect("error", error.message); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && extensionSpeech && changes.revaaLocalState) render(changes.revaaLocalState.newValue);
});

// An action popup can own focus while Brave reports its parent window unfocused.
const focusPort = chrome.runtime.connect({ name: 'revaa-popup-focus' });
async function reportPopupFocus() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.windowId != null) focusPort.postMessage({ focused: document.hasFocus(), windowId: tab.windowId });
  } catch { /* popup or worker closed */ }
}
const focusHeartbeat = setInterval(reportPopupFocus, 500);
window.addEventListener('focus', reportPopupFocus);
window.addEventListener('blur', reportPopupFocus);
window.addEventListener('pagehide', () => { clearInterval(focusHeartbeat); focusPort.disconnect(); });
void reportPopupFocus();

const trustedPlayerToggle = document.getElementById('trusted-player-input');
chrome.storage.local.get('revaaTrustedPlayerInput').then(v => { trustedPlayerToggle.checked = v.revaaTrustedPlayerInput === true; });
trustedPlayerToggle.addEventListener('change', async () => {
  await chrome.storage.local.set({ revaaTrustedPlayerInput: trustedPlayerToggle.checked });
});

// Explicit feedback and reset use the same serialized worker as automatic outcomes.
const learningSelect = document.getElementById('learning-command');
for (const command of RevaaCommands.learningCommands) {
  const option = document.createElement('option'); option.value = command; option.textContent = command; learningSelect.append(option);
}
let feedbackBusy = false;
async function saveLearning(reward) {
  if (feedbackBusy) return;
  feedbackBusy = true;
  const status = document.getElementById('learning-status');
  try {
    const response = await chrome.runtime.sendMessage({ type: 'REVA_LEARNING_FEEDBACK', reset: reward === 0,
      phrase: document.getElementById('learning-phrase').value, command: learningSelect.value, reward });
    if (!response?.ok) throw new Error(response?.message || 'Learning feedback could not be saved.');
    status.textContent = reward === 0 ? 'Learned commands deleted.' : 'Feedback saved. Positive feedback enables an eligible match; negative feedback lowers its score.';
  } catch (error) { status.textContent = error.message; }
  finally { feedbackBusy = false; }
}
document.getElementById('learning-good').addEventListener('click', () => saveLearning(1));
document.getElementById('learning-bad').addEventListener('click', () => saveLearning(-1));
document.getElementById('learning-reset').addEventListener('click', () => saveLearning(0));

const automaticLearningToggle = document.getElementById('automatic-learning');
chrome.storage.local.get('revaaAutomaticLearning').then(v => { automaticLearningToggle.checked = v.revaaAutomaticLearning !== false; });
automaticLearningToggle.addEventListener('change', () => chrome.storage.local.set({ revaaAutomaticLearning: automaticLearningToggle.checked }));

document.getElementById("gesture-panel").addEventListener("click", async () => {
  try {
    const tab = await getTab();
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["gestures/overlay.js"] });
    const result = await chrome.tabs.sendMessage(tab.id, { type: "REVA_OPEN_GESTURE_PANEL" });
    if (!result?.ok) throw new Error(result?.message || "Could not open gesture camera.");
    window.close();
  } catch (error) { detailEl.textContent = error.message; detailEl.classList.add("error"); }
});
