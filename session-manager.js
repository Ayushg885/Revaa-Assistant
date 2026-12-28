(() => {
  if (globalThis.__revaaSessionManagerLoaded) return;
  globalThis.__revaaSessionManagerLoaded = true;
  console.info("[Revaa] YouTube voice control ready");
  let recognition = null;
  let timer = null;
  let generation = 0;
  let state = { mode: "idle", message: "Voice control is off", secondsLeft: 0, lastCommand: "", interimTranscript: "", confidence: null, error: "", audioSettings: null, inspect: [] };
  globalThis.RevaaSessionState = Object.freeze({ getState: () => ({ ...state }) });
  const MIN_COMMAND_CONFIDENCE = 0.45;
  const MIN_CONFIRMATION_CONFIDENCE = 0.65;
  let restartTimer = null;
  let restartAttempts = 0;
  let settings = { language: "en-IN", processing: "browser", micId: "default", noiseSuppression: true, echoCancellation: true, autoGainControl: true };
  let stream = null;
  let microphoneTrack = null;
  let lastInterimTranscript = "";
  let lastFinalTranscript = "";
  let lastFinalAt = 0;
  let transcriptSequence = 0;
  let pendingConfirmation = null;
  const recentCommands = new Map();
  let actionChain = Promise.resolve();
  const emit = (patch) => {
    state = { ...state, ...patch };
    try {
      const pending = chrome.runtime.sendMessage({ type: "REVA_STATE", tabId: globalThis.__revaaTabId, state });
      // No popup/background page may be listening when state changes. Chrome rejects the
      // returned promise in that case; consume it so it does not spam the YouTube console.
      if (pending && typeof pending.catch === "function") pending.catch(() => {});
    } catch { /* extension context may be shutting down */ }
    window.dispatchEvent(new CustomEvent("revaa-state", { detail: state }));
  };
  function inspect(level, message, command = "") {
    const entry = { at: Date.now(), level, message: String(message), command };
    emit({ inspect: [...(state.inspect || []), entry].slice(-100) });
    void chrome.storage.local.get("revaaInspect").then(({ revaaInspect = [] }) =>
      chrome.storage.local.set({ revaaInspect: [...revaaInspect, entry].slice(-100) }),
    ).catch((error) => console.error("[Revaa inspect] Could not save diagnostic:", error));
  }
  function stopRecognition() {
    clearTimeout(restartTimer); restartTimer = null;
    const old = recognition;
    recognition = null;
    if (old) { old.onend = null; try { old.stop(); } catch { /* already stopped */ } }
  }
  function releaseAudio() {
    if (microphoneTrack) microphoneTrack.onended = null;
    if (stream) { for (const track of stream.getTracks()) track.stop(); stream = null; }
    microphoneTrack = null;
  }
  function endSession(message = "Session ended", closePopup = false) {
    generation++;
    actionChain = Promise.resolve();
    recentCommands.clear();
    lastFinalTranscript = ""; lastFinalAt = 0; lastInterimTranscript = "";
    clearInterval(timer); timer = null;
    stopRecognition();
    releaseAudio();
    if (globalThis.RevaaPageInteraction) void globalThis.RevaaPageInteraction.execute({ action: "stopScrolling" });
    emit({ mode: "idle", message, secondsLeft: 0, error: "", audioSettings: null });
    pendingConfirmation = null;
    if (closePopup) {
      try {
        const pending = chrome.runtime.sendMessage({ type: "REVA_CLOSE_POPUP" });
        if (pending?.catch) pending.catch(() => {});
      } catch { /* popup may already be closed */ }
    }
  }
  function armTimer(token) {
    clearInterval(timer);
    timer = null;
    emit({ secondsLeft: 0 });
  }
  async function handleTranscript(result, token) {
    const sequence = ++transcriptSequence;
    const transcript = result[0].transcript.trim();
    if (transcript && !RevaaCommands.isNonSpeechTranscript?.(transcript)) globalThis.RevaaPageInteraction?.stopContinuousScroll?.();
    const rawConfidence = Number(result[0].confidence);
    const confidence = Number.isFinite(rawConfidence) && rawConfidence > 0 ? rawConfidence : null;
    try { void chrome.runtime.sendMessage?.({ type: "REVA_FEEDBACK_RECORD", phrase: transcript })?.catch?.(() => {}); } catch {}
    let parsed = RevaaCommands.parseCommand(transcript);
    emit({ interimTranscript: "", lastCommand: transcript, confidence });
    if (parsed.action === "cancel") {
      void chrome.storage.local.get("revaaSettings").then(({ revaaSettings = {} }) =>
        chrome.storage.local.set({ revaaSettings: { ...revaaSettings, autoStart: false } }),
      ).catch(() => {});
      endSession("Stopped listening · microphone released", true);
      return;
    }
    if (parsed.action === "decline") {
      pendingConfirmation = null;
      emit({ message: "Cancelled the pending action." });
      return;
    }
    if (parsed.action === "confirm") {
      if (!pendingConfirmation) { emit({ message: "There is no action waiting for confirmation." }); return; }
      if (confidence !== null && confidence < MIN_CONFIRMATION_CONFIDENCE) { emit({ message: "Confirmation confidence is below 65%. Please say confirm again." }); void inspect("error", `Confirmation ignored: confidence ${Math.round(confidence * 100)}% is below 65%.`, transcript); return; }
      parsed = { ...pendingConfirmation, confirmed: true, requiresConfirmation: false };
      pendingConfirmation = null;
    } else if (parsed.requiresConfirmation) {
      pendingConfirmation = parsed;
      emit({ message: parsed.confirmationText || "Say confirm to proceed, or cancel to discard this action." });
      return;
    } else if (pendingConfirmation) {
      pendingConfirmation = null;
      emit({ message: "The pending confirmation was cancelled because a different command was given." });
    }
    if (parsed.action === "unknown") { emit({ message: `Didn't recognize: “${transcript}”` }); return; }
    if (confidence !== null && confidence < MIN_COMMAND_CONFIDENCE) {
      const message = `Command ignored: confidence ${Math.round(confidence * 100)}% is below 45%. Say it again.`;
      emit({ message, error: message });
      void inspect("error", message, transcript);
      return;
    }
    const commandKey = `${parsed.domain}:${parsed.action}:${JSON.stringify(parsed.parameters || {})}`;
    const now = Date.now();
    if (now - (recentCommands.get(commandKey) || 0) < 250) {
      emit({ message: "Duplicate voice result ignored." });
      return;
    }
    recentCommands.set(commandKey, now);
    for (const [key, time] of recentCommands) if (now - time > 5000) recentCommands.delete(key);
    const execute = async () => {
      if (token !== generation) return null;
      try { return await RevaaBrowserActions.dispatch(parsed); }
      catch (error) { return { ok: false, message: error?.message || "Command execution failed." }; }
    };
    const pendingAction = actionChain.then(execute, execute);
    actionChain = pendingAction.then(() => {}, () => {});
    const response = await pendingAction;
    if (!response) return;
    if (token !== generation) return;
    const completedAt = Date.now();
    if (sequence === transcriptSequence) emit({ message: response.userMessage || response.message, lastCommand: transcript, confidence, error: response.ok ? "" : response.message, lastActionLatencyMs: completedAt - (result.__revaaReceivedAt || completedAt) });
    inspect(response.ok ? "info" : "error", `${response.message} · action ${completedAt - (result.__revaaReceivedAt || completedAt)} ms`, transcript);
    // Keep the interaction feeling conversational: every recognized request earns a fresh window.
    armTimer(token);
  }
  async function loadSettings() {
    try { const saved = await chrome.storage.local.get(["revaaSettings"]); settings = { ...settings, ...(saved.revaaSettings || {}) }; } catch { /* defaults are usable */ }
  }
  async function prepareLocalRecognition(SpeechRecognition, instance) {
    if (settings.processing !== "local") { instance.processLocally = false; return "Browser service"; }
    if (typeof SpeechRecognition.available !== "function") throw new Error("On-device recognition is not supported by this Chrome version.");
    const availability = await SpeechRecognition.available({ langs: [settings.language], processLocally: true, quality: "dictation" });
    if (availability !== "available") throw new Error(availability === "downloadable" ? `Install the ${settings.language} speech pack in Chrome first.` : `On-device speech recognition unavailable (${availability}).`);
    instance.processLocally = true;
    return "On-device";
  }
  function startRecognition(instance) {
    if (!microphoneTrack || microphoneTrack.readyState !== "live") throw new Error("Microphone track is no longer available.");
    instance.start(microphoneTrack);
  }
  function getAudioStatus(capture) {
    const actual = capture.settings;
    return {
      echoCancellation: actual.echoCancellation ?? "unreported",
      noiseSuppression: actual.noiseSuppression ?? "unreported",
      autoGainControl: actual.autoGainControl ?? "unreported",
      channelCount: actual.channelCount ?? "unreported",
      requestedEchoCancellation: capture.requestedEchoCancellation,
      microphoneFallback: capture.microphoneFallback
    };
  }
  function configureRecognition(instance, token, localFallbackAttempted = false) {
    instance.lang = settings.language;
    instance.continuous = true;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    instance.onstart = () => {
      if (token !== generation) return;
      restartAttempts = 0;
      emit({ mode: "commands", message: `Listening · ${state.engine || "speech recognition"}`, error: "" });
      armTimer(token);
    };
    instance.onresult = (event) => {
      if (token !== generation) return;
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal && !result.__revaaHandled) {
          try { Object.defineProperty(result, "__revaaReceivedAt", { value: Date.now() }); } catch { /* immutable result */ }
          try { Object.defineProperty(result, "__revaaHandled", { value: true }); } catch { /* immutable result */ }
          const finalText = String(result[0]?.transcript || "").trim();
          const finalKey = finalText.toLowerCase().replace(/\s+/g, " ");
          const finalNow = Date.now();
          if (finalKey && finalKey === lastFinalTranscript && finalNow - lastFinalAt < 300) continue;
          if (finalKey) { lastFinalTranscript = finalKey; lastFinalAt = finalNow; }
          if (finalText) console.info("[Revaa] Transcript:", finalText);
          void handleTranscript(result, token);
        } else if (!result.isFinal) {
          const interim = String(result[0]?.transcript || "").trim();
          if (interim && interim !== lastInterimTranscript) {
            lastInterimTranscript = interim;
            console.info("[Revaa] Live transcript:", interim);
          }
          if (interim) { try { void chrome.runtime.sendMessage?.({ type: "REVA_FEEDBACK_RECORD", phrase: interim })?.catch?.(() => {}); } catch {} }
          emit({ interimTranscript: interim });
        }
      }
    };
    instance.onerror = async (event) => {
      if (token !== generation) return;
      const reason = event.error || "unknown error";
      if (reason === "no-speech" || reason === "aborted") {
        emit({ mode: "commands", message: "Listening · restarting recognition…", error: "" });
        return;
      }
      console.error("[Revaa] Microphone recognition error:", reason, event.message || "");
      void inspect("error", `Microphone recognition error: ${reason}${event.message ? ` (${event.message})` : ""}`);
      if (reason === "network" && settings.processing !== "local" && !localFallbackAttempted) {
        stopRecognition();
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        emit({ mode: "starting", message: "Browser speech service unavailable · checking on-device speech…" });
        try {
          const availability = await Promise.race([
            SpeechRecognition.available?.({ langs: [settings.language], processLocally: true }),
            new Promise(resolve => setTimeout(() => resolve("unavailable"), 3000))
          ]);
          if (token !== generation) return;
          if (availability === "available") {
            const local = new SpeechRecognition();
            local.processLocally = true;
            recognition = local;
            configureRecognition(local, token, true);
            emit({ engine: "On-device", error: "", message: "Starting on-device speech…" });
            startRecognition(local);
            return;
          }
        } catch { /* Report the speech service failure below. */ }
        if (token !== generation) return;
      }
      generation++;
      clearInterval(timer); timer = null;
      stopRecognition(); releaseAudio();
      emit({ mode: "error", message: reason === "network" ? "Browser speech service unavailable. Select the extension voice engine in settings and start listening again." : `Speech recognition error: ${reason}. ${["not-allowed", "service-not-allowed"].includes(reason) ? "Check browser site microphone and system permissions." : "Restart the voice session."}`, secondsLeft: 0, error: reason, audioSettings: null });
    };
    instance.onend = () => {
      if (token !== generation || recognition !== instance) return;
      if (restartTimer) return;
      const retry = () => {
        restartTimer = null;
        if (token !== generation || recognition !== instance) return;
        if (!microphoneTrack || microphoneTrack.readyState !== "live") { endSession("Microphone disconnected. Start listening again."); return; }
        try { startRecognition(instance); }
        catch (error) {
          restartAttempts++;
          if (restartAttempts === 1 || restartAttempts % 10 === 0) {
            emit({ mode: "commands", message: "Listening · waiting for speech recognition to restart…", error: "" });
          }
          restartTimer = setTimeout(retry, Math.min(1000, 100 * restartAttempts));
        }
      };
      retry();
    };
  }
  async function start(seconds = 10) {
    if (recognition && ["starting", "commands"].includes(state.mode)) return;
    if (settings.processing === "extension") { emit({ mode: "idle", message: "Use the extension popup Start button for local speech." }); return; }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { emit({ mode: "error", message: "Speech recognition is not supported in this browser.", error: "Use desktop Chrome." }); return; }
    if (!globalThis.RevaaAudioCapture || !navigator.mediaDevices?.getUserMedia) {
      emit({ mode: "error", message: "Processed microphone capture is unavailable in this browser.", error: "Microphone capture unsupported." });
      return;
    }
    endSession("Starting microphone…");
    const token = ++generation;
    let instance = new SpeechRecognition(); recognition = instance;
    configureRecognition(instance, token);
    emit({ mode: "starting", message: "Preparing microphone and speech recognition…", secondsLeft: 0, interimTranscript: "", confidence: null, error: "" });
    let engine = settings.processing === "local" ? "On-device" : "Browser service";
    try {
      if (settings.processing === "local") engine = await prepareLocalRecognition(SpeechRecognition, instance);
      if (token !== generation) return;
      const capture = await RevaaAudioCapture.open(navigator.mediaDevices, settings);
      if (token !== generation) {
        for (const track of capture.stream.getTracks()) track.stop();
        return;
      }
      stream = capture.stream;
      microphoneTrack = capture.track;
      if (capture.microphoneFallback) {
        console.info("[Revaa] Saved microphone is unavailable; switching to system default.");
        settings.micId = "default";
        void chrome.storage.local.set({ revaaSettings: settings }).catch(() => {});
      }
      const audioSettings = getAudioStatus(capture);
      microphoneTrack.onended = () => {
        if (token === generation) endSession("Microphone disconnected. Start listening again.");
      };
      emit({ mode: "starting", engine, audioSettings, message: "Microphone ready · starting recognition…", secondsLeft: 0 });
      startRecognition(instance);
    } catch (error) {
      if (token === generation) {
        console.error("[Revaa] Could not start microphone:", error);
        void inspect("error", `Could not start microphone: ${error.message || error}`);
        generation++;
        stopRecognition();
        releaseAudio();
        const reason = error.message || "check Chrome microphone permission";
        const detail = error.name === "TypeError" || error.name === "NotSupportedError"
          ? "This browser cannot recognize a processed microphone track. Use current desktop Chrome (135+) to keep echo processing enabled."
          : `Could not start microphone: ${reason}`;
        emit({ mode: "error", message: detail, secondsLeft: 0, error: reason, audioSettings: null });
      }
    }
  }
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    globalThis.__revaaTabId = message.tabId ?? sender?.tab?.id ?? globalThis.__revaaTabId;
    if (message.type === "REVA_AD_STATUS" && message.entry) {
      const entry = message.entry;
      emit({ inspect: [...(state.inspect || []), entry].slice(-100), message: entry.message, error: entry.level === "error" ? entry.message : "" });
      void chrome.storage.local.get("revaaInspect").then(({ revaaInspect = [] }) =>
        chrome.storage.local.set({ revaaInspect: [...revaaInspect, entry].slice(-100) }),
      ).catch((error) => console.error("[Revaa inspect] Could not save ad diagnostic:", error));
      sendResponse({ ok: true });
      return true;
    }
    if (message.type === "REVA_DESKTOP_CANCEL") {
      endSession("Desktop command cancelled"); sendResponse({ ok: true }); return false;
    }
    if (message.type === "REVA_DESKTOP_COMMAND") {
      if (document.visibilityState === "hidden" || (document.hasFocus && !document.hasFocus())) {
        sendResponse({ ok: false, message: "The browser page lost focus; repeat the command." }); return false;
      }
      if (!Number.isFinite(message.expiresAt) || Date.now() > message.expiresAt) {
        sendResponse({ ok: false, message: "Desktop command expired" }); return false;
      }
      Promise.resolve(RevaaBrowserActions.dispatch(message.command)).then(sendResponse)
        .catch(error => sendResponse({ ok: false, message: error.message }));
      return true;
    }
    if (message.type === "REVA_LOCAL_TRANSCRIPT") {
      if (document.visibilityState === "hidden" || typeof message.text !== "string") {
        sendResponse({ ok: false, message: "Page is not visible" }); return false;
      }
      const result = [{ transcript: message.text, confidence: 0 }];
      handleTranscript(result, generation).then(() => sendResponse({ ok: true, state }))
        .catch(error => sendResponse({ ok: false, message: error.message }));
      return true;
    }
    if (message.type === "REVA_START") {
      if (message.settings) settings = { ...settings, ...message.settings };
      void start(); sendResponse({ ok: true, state });
      return true;
    }
    if (message.type === "REVA_STOP") { endSession("Stopped listening"); sendResponse({ ok: true, state }); }
    if (message.type === "REVA_GET_STATE") sendResponse({ ok: true, state });
    if (message.type === "REVA_SETTINGS") { settings = { ...settings, ...(message.settings || {}) }; void chrome.storage.local.set({ revaaSettings: settings }); sendResponse({ ok: true }); }
    if (message.type === "REVA_DEVICES") {
      navigator.mediaDevices?.enumerateDevices().then((devices) => sendResponse({ ok: true, devices: devices.filter((item) => item.kind === "audioinput").map(({ deviceId, label }) => ({ deviceId, label: label || "Microphone" })) })).catch(() => sendResponse({ ok: false, devices: [] }));
      return true;
    }
    return true;
  });
  void chrome.storage.local.get("revaaInspect").then(({ revaaInspect = [] }) => emit({ inspect: revaaInspect })).catch(() => {});
  emit(state);
})();
