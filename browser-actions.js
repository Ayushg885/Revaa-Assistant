(() => {
  if (globalThis.RevaaBrowserActions) return;

  const browserApiActions = new Set([
    "nextSlide", "previousSlide", "openTab", "openGestureCamera", "closeGestureCamera", "closeTab", "closeAllTabs", "nextTab", "previousTab", "switchTab",
    "reopenClosedTab", "reloadPage", "openUrl", "searchWeb", "zoomIn", "zoomOut",
    "resetZoom", "navigateToBrowserPage", "browserFullscreen", "exitBrowserFullscreen"
  ]);
  const youtubeActions = new Set(["scrollPage", "scrollTo", "scrollTarget", "slideDown", "slideUp"]);
  const mediaActions = new Set([
    "play", "pause", "mute", "unmute", "setVolume", "volumeUp", "volumeDown",
    "forward", "rewind", "seekTo", "seekPercent", "restart", "faster", "slower",
    "normalSpeed", "setPlaybackSpeed", "nextVideo", "previousVideo", "setCaptions", "setCaptionLanguage",
    "fullscreen", "exitFullscreen", "toggleFullscreen", "miniPlayer", "skipAd",
  ]);
  const pageActions = new Set([
    "clickElement", "openLinkInNewTab", "unsupportedPointer", "focusElement", "focusNamedInput",
    "focusNextInteractive", "focusPreviousInteractive", "focusNextInput", "focusPreviousInput",
    "focusSearchBox", "typeText", "deletePreviousWord", "pressKey", "keyboardShortcut", "scrollPage",
    "scrollTo", "scrollTarget", "slideDown", "slideUp", "scrollContinuously", "scrollContainer", "stopScrolling", "findInPage"
  ]);

  function isYouTube() {
    return /^(?:(?:www|m)\.)?youtube\.com$/.test(location.hostname);
  }

  function send(command) {
    return chrome.runtime.sendMessage({ type: "REVA_BROWSER_ACTION", command });
  }

  async function execute(command) {
    if (command.action === 'openGestureCamera' && globalThis.RevaaGestureOverlay) return globalThis.RevaaGestureOverlay.open();
    if (command.action === 'toggleGestureMute') {
      const media = globalThis.RevaaMedia?.current();
      if (!media) return { ok: false, message: 'No visible media player was found.' };
      return dispatchRaw({ domain: 'youtube', action: media.muted ? 'unmute' : 'mute' });
    }
    if (browserApiActions.has(command.action)) return send(command);
    if (mediaActions.has(command.action) && !isYouTube() && globalThis.RevaaMedia) {
      const result = await globalThis.RevaaMedia.execute(command);
      if (result?.ok === false && /No visible audio or video player was found/.test(result.message || "")) {
        try { return await chrome.runtime.sendMessage({ type: "REVA_FRAME_MEDIA", command }); } catch { return result; }
      }
      return result;
    }
    // Continuous scrolling is owned by PageInteraction even on YouTube. Route
    // its stop command to the same module that owns the animation frame.
    if (command.action === "stopScrolling" && globalThis.RevaaPageInteraction) {
      return globalThis.RevaaPageInteraction.execute(command);
    }
    if (command.action === "browserBack" || command.action === "browserForward") {
      if (command.action === "browserBack") history.back();
      else history.forward();
      return { ok: true, verified: false, message: `Browser ${command.action === "browserBack" ? "back" : "forward"} navigation requested.` };
    }
    if (youtubeActions.has(command.action) && isYouTube() && globalThis.RevaaYouTube) {
      return globalThis.RevaaYouTube.execute(command);
    }
    if (pageActions.has(command.action) && globalThis.RevaaPageInteraction) {
      return globalThis.RevaaPageInteraction.execute(command);
    }
    if (youtubeActions.has(command.action) || pageActions.has(command.action)) {
      return { ok: false, message: "The page interaction module is unavailable. Reopen Revaa and reload the page." };
    }
    return { ok: false, message: "This browser command is not supported." };
  }

  function dispatchRaw(command) {
    if (command.domain === "browser") return execute(command);
    if (command.domain === "mouse" || command.domain === "keyboard") return globalThis.RevaaPageInteraction.execute(command);
    if (command.domain === "youtube") {
      if (isYouTube()) return globalThis.RevaaYouTube.execute(command);
      if (["selectVideo", "openSearchResult"].includes(command.action) && globalThis.RevaaVideoIndex) return globalThis.RevaaVideoIndex.selectVideoByIndex(command.index);
      if (mediaActions.has(command.action)) return execute(command);
      if (command.action === "openSearch") return globalThis.RevaaPageInteraction.execute({ action: "focusSearchBox" });
      if (command.action === "searchYouTube" && !/\byoutube\b|यूट्यूब/i.test(command.transcript || "")) return globalThis.RevaaPageInteraction.execute({ action: "searchSite", query: command.query });
      if (["searchYouTube", "navigateTo"].includes(command.action)) return globalThis.RevaaYouTube.execute(command);
      return { ok: false, message: "Open YouTube to use that command." };
    }
    return { ok: false, message: "That command is unavailable on this page." };
  }

  let animationSequence = 0;
  function notifyCommand(detail) {
    try { globalThis.window?.dispatchEvent(new CustomEvent('revaa-command-animation', { detail })); } catch { /* visual feedback is optional */ }
  }
  async function dispatch(command) {
    const animationId = ++animationSequence;
    const animationLabel = String(command.transcript || command.correctedTranscript || command.action || 'Command').slice(0, 100);
    notifyCommand({ id: animationId, phase: 'working', label: animationLabel });
    let outcome;
    try { outcome = await dispatchRaw(command); }
    catch (error) { outcome = { ok: false, message: error?.message || 'Command execution failed.' }; }
    notifyCommand({ id: animationId, phase: outcome?.ok === true ? 'success' : 'error', label: animationLabel, message: outcome?.message || '', verified: outcome?.verified === true });
    const reward = globalThis.RevaaCommands?.automaticReward?.(command, outcome);
    if (reward) {
      try { void chrome.runtime.sendMessage({ type: 'REVA_LEARNING_FEEDBACK', ...reward, automatic: true }).catch(() => {}); } catch {}
    }
    if (outcome?.ok === false && command.action !== 'unknown') return { ...outcome, userMessage: 'Working on this command', action: command.action };
    return outcome;
  }

  globalThis.RevaaBrowserActions = { execute, dispatch };
  if (typeof module !== "undefined" && module.exports) module.exports = globalThis.RevaaBrowserActions;
})();
