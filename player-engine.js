(() => {
  if (globalThis.RevaaPlayerEngine) return;
  let busy = false;
  function waitFor(test, timeout) {
    return new Promise(resolve => {
      let timer, observer, poll;
      const finish = value => { clearTimeout(timer); clearInterval(poll); observer?.disconnect(); document.removeEventListener('fullscreenchange', check); resolve(value); };
      const check = () => { try { const value = test(); if (value) finish(value); } catch { finish(false); } };
      observer = new MutationObserver(check);
      observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
      document.addEventListener('fullscreenchange', check);
      timer = setTimeout(() => finish(false), timeout); poll = setInterval(check, 50); check();
    });
  }
  async function execute(action, options = {}) {
    if (action === 'fullscreen') action = 'enterFullscreen';
    if (!['enterFullscreen', 'exitFullscreen', 'enterMiniPlayer', 'skipAd'].includes(action)) return { ok: false, message: 'Invalid player action.' };
    if (busy) return { ok: false, message: 'A player action is still pending.' };
    busy = true;
    const autoRunning = !options.automatic && globalThis.RevaaAutoAdSkipper?.isRunning();
    if (action === 'skipAd' && autoRunning) globalThis.RevaaAutoAdSkipper?.stop();
    const probe = operation => RevaaPlayerDOM.probe(action, operation);
    let initial;
    const valid = s => !s.missing && s.url === initial.url && s.epoch === initial.epoch;
    const confirmed = () => { const s = probe(); return valid(s) && s.done; };
    const result = (ok, message) => ({ ok, message, ...(ok ? { verified: true } : {}) });
    try {
      initial = probe();
      if (initial.missing || initial.blocked) return result(false, 'Player fullscreen state is unavailable or inconsistent.');
      if (initial.done) return result(action !== 'skipAd', action === 'skipAd' ? 'No active ad to skip.' : 'Player is already in the requested state.');
      if (action === 'skipAd' && !await waitFor(() => { const s = probe(); return valid(s) && s.ad && s.target; }, 1200)) return result(false, 'No enabled Skip Ad button; this ad cannot currently be skipped.');
      if (!valid(probe())) return result(false, 'Page changed; action cancelled.');
      if (action === 'enterFullscreen' || action === 'enterMiniPlayer') {
        const response = await chrome.runtime.sendMessage({ type: 'REVA_PLAYER_INPUT', action, epoch: initial.epoch });
        if (await waitFor(confirmed, 250)) return result(true, action === 'enterMiniPlayer' ? 'Mini player confirmed after I input.' : 'Player fullscreen confirmed after F input.');
        return result(false, response?.message || 'Keyboard input did not produce the requested player state.');
      }
      if (action === 'exitFullscreen' && document.fullscreenElement) { try { await document.exitFullscreen(); } catch {} }
      else probe('click');
      if (await waitFor(confirmed, 250)) return result(true, 'Player state confirmed after DOM input.');
      const response = await chrome.runtime.sendMessage({ type: 'REVA_PLAYER_INPUT', action, epoch: initial.epoch });
      if (await waitFor(confirmed, 250)) return result(true, 'Player state confirmed after fallback input.');
      return result(false, response?.message || 'Input did not produce the requested player state.');
    } catch (error) { return result(false, error.message); }
    finally { busy = false; if (action === 'skipAd' && autoRunning) globalThis.RevaaAutoAdSkipper?.start(); }
  }
  globalThis.RevaaPlayerEngine = { execute, waitFor };
})();
