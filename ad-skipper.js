(() => {
  if (globalThis.RevaaAutoAdSkipper) return;

  const WATCH_PLAYER = "ytd-player #movie_player, #movie_player.html5-video-player";
  const ACTIVE_SHORT = "ytd-reel-video-renderer[is-active]";
  const SHORT_AD_SLOT = ":scope > ytd-ad-slot-renderer";
  const SKIP_BUTTONS = [".ytp-skip-ad-button", ".ytp-ad-skip-button-modern", ".ytp-ad-skip-button"];
  const AD_OVERLAYS = ".ytp-ad-player-overlay, .ytp-ad-text";
  const AD_STATE = ".ad-showing, [ad-showing]";
  const OBSERVED_ATTRIBUTES = ["class", "ad-showing", "disabled", "aria-disabled", "aria-hidden", "hidden", "style"];

  let documentObserver = null;
  let targetObserver = null;
  let target = null;
  let retryTimer = null;
  let clickedButton = null;
  let lastClickAt = 0;
  let advancedFromTarget = false;
  let lastErrorAt = 0;
  let automaticPending = false;
  let automaticEpoch = 0;
  let lastAutomaticAt = -Infinity;

  function onYouTube() {
    return /^(?:(?:www|m)\.)?youtube\.com$/.test(location.hostname);
  }

  function inShorts() {
    return /^\/shorts(?:\/|$)/.test(location.pathname);
  }

  function isVisible(element) {
    if (!element?.isConnected || element.closest("[hidden], [aria-hidden='true'], [inert]")) return false;
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility === "visible" &&
      Number(style.opacity) > 0 && element.getClientRects().length > 0;
  }

  function usableButton(button) {
    return isVisible(button) && !button.classList?.contains("ytp-ad-skip-button-disabled") && !button.matches(":disabled") && button.getAttribute("aria-disabled") !== "true";
  }

  function findSkipButton(root) {
    for (const selector of SKIP_BUTTONS) {
      const button = Array.from(root.querySelectorAll(selector)).find(usableButton);
      if (button) return button;
    }
    // Restrict label fallback to a confirmed ad and actual player buttons.
    if (hasPlayerAd(root)) {
      return Array.from(root.querySelectorAll("button, [role='button']")).find((button) => {
        const label = button.getAttribute("aria-label") || button.textContent || "";
        return /^(skip(?: (?:ad|ads|advertisement|advertisements))?|(?:विज्ञापन|विज्ञापनों|ऐड|एड) छोड़ें)$/i.test(label.trim()) && usableButton(button);
      }) || null;
    }
    return null;
  }

  function findShortAdSlot(root) {
    // Only an explicit ad slot on the active reel can advance the feed.
    // A creator's sponsorship label or a preloaded ad in another reel is insufficient.
    for (const slot of root.querySelectorAll(SHORT_AD_SLOT)) {
      if (isVisible(slot)) return slot;
    }
    return null;
  }

  function hasPlayerAd(root) {
    return root.matches(AD_STATE) || !!root.querySelector(AD_STATE) ||
      Array.from(root.querySelectorAll(AD_OVERLAYS)).some(isVisible);
  }

  function report(message, level) {
    console.info("[Revaa inspect]", message);
    const entry = { at: Date.now(), level, message, command: "automatic ad skip" };
    try {
      chrome.runtime.sendMessage({ type: "REVA_AD_STATUS", entry }).catch(() => {});
    } catch { /* Extension context may be shutting down. */ }
  }

  function clearAdState() {
    if (retryTimer !== null) clearInterval(retryTimer);
    retryTimer = null;
    clickedButton = null;
    lastClickAt = 0;
  }

  function refreshTarget() {
    const next = document.querySelector(inShorts() ? ACTIVE_SHORT : WATCH_PLAYER);
    if (next === target) return;
    targetObserver?.disconnect();
    targetObserver = null;
    clearAdState();
    advancedFromTarget = false;
    target = next;
    automaticEpoch++;
    lastAutomaticAt = -Infinity;
    if (!target || !documentObserver) return;
    targetObserver = new MutationObserver(reconcile);
    targetObserver.observe(target, { subtree: true, childList: true, attributes: true, attributeFilter: OBSERVED_ATTRIBUTES });
  }

  function skipShortAd() {
    if (advancedFromTarget) return { ok: true, message: "Advance was already requested for this Shorts ad." };
    advancedFromTarget = true;
    try {
      const result = globalThis.RevaaYouTube?.advancePastShortAd(target);
      if (result?.ok) return { ok: true, message: "Requested the next Short after the ad.", requested: true };
    } catch { /* The player can change during navigation. */ }
    advancedFromTarget = false;
    return { ok: false, message: "The next Short is not available yet." };
  }

  function pressSkipButton(button) {
    if (button === clickedButton && Date.now() - lastClickAt < 1500) return null;
    clickedButton = button;
    lastClickAt = Date.now();
    try {
      button.click();
      return { ok: true, message: "Pressed YouTube’s Skip button.", requested: true };
    } catch {
      clickedButton = null;
      return { ok: false, message: "Could not press YouTube’s Skip button." };
    }
  }

  function checkAd() {
    refreshTarget();
    if (!target) return { ok: false, message: "No active YouTube player or Short found." };

    const slot = inShorts() ? findShortAdSlot(target) : null;
    const playerAd = hasPlayerAd(target);
    if (clickedButton && !usableButton(clickedButton)) clickedButton = null;
    const button = findSkipButton(target);
    if (!slot && !playerAd) {
      clearAdState();
      return null;
    } else if (documentObserver && retryTimer === null) {
      // Covers controls that become visible after a countdown or CSS transition.
      retryTimer = setInterval(reconcile, 350);
    }

    if (slot) return skipShortAd();
    if (button && playerAd) {
      if (!globalThis.RevaaPlayerEngine) return pressSkipButton(button);
      if (automaticPending || Date.now() - lastAutomaticAt < 1500) return null;
      automaticPending = true; lastAutomaticAt = Date.now();
      const epoch = automaticEpoch;
      Promise.resolve(globalThis.RevaaPlayerEngine.execute('skipAd', { automatic: true })).then(result => {
        if (epoch !== automaticEpoch || !documentObserver) return;
        if (result.ok && result.verified) report('Automatic Skip Ad confirmed: ad ended.', 'info');
        else if (Date.now() - lastErrorAt > 5000) { lastErrorAt = Date.now(); report(result.message || 'Automatic Skip Ad was not confirmed.', 'error'); }
      }).catch(error => { if (epoch === automaticEpoch) report(error.message, 'error'); })
        .finally(() => { automaticPending = false; });
      return null;
    }
    return { ok: false, message: playerAd ? "YouTube hasn’t enabled Skip for this ad." : "No skippable ad detected here." };
  }

  function reconcile() {
    if (!documentObserver) return;
    const result = checkAd();
    if (result?.requested) report(result.message, "info");
    else if (result && !result.ok && result.message.startsWith("Could not") && Date.now() - lastErrorAt > 5000) {
      lastErrorAt = Date.now();
      report(result.message, "error");
    }
  }

  function skipCurrentAd() {
    if (!onYouTube()) return { ok: false, message: "Ad skipping is available on YouTube." };
    refreshTarget();
    if (inShorts() && target && findShortAdSlot(target)) return skipShortAd();
    if (automaticPending) return { ok: false, message: 'Automatic ad skip is already pending.' };
    return globalThis.RevaaPlayerEngine?.execute('skipAd') ??
      { ok: false, message: "Ad controls are unavailable. Refresh the YouTube tab." };
  }

  function start() {
    if (documentObserver || !onYouTube()) return;
    documentObserver = new MutationObserver(reconcile);
    documentObserver.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["is-active"],
    });
    document.addEventListener("yt-navigate-finish", reconcile);
    // The adapter is loaded after this script in the extension.
    queueMicrotask(reconcile);
  }

  function stop() {
    automaticEpoch++;
    documentObserver?.disconnect();
    documentObserver = null;
    document.removeEventListener("yt-navigate-finish", reconcile);
    targetObserver?.disconnect();
    targetObserver = null;
    target = null;
    advancedFromTarget = false;
    clearAdState();
  }

  globalThis.RevaaAutoAdSkipper = Object.freeze({ start, stop, skipCurrentAd, isRunning: () => !!documentObserver });
  start();
})();