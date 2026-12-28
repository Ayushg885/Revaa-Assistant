// Worker-only trusted input, scoped to the requesting main-frame document.
const fullscreenInputBusy = new Set();
async function sendPlayerInput(action, sender, epoch) {
  const tabId = sender?.tab?.id;
  if (!['enterFullscreen', 'exitFullscreen', 'enterMiniPlayer', 'skipAd'].includes(action) || !Number.isInteger(tabId) || sender.frameId !== 0 || !sender.documentId) return { ok: false, message: 'Invalid player input source.' };
  if (fullscreenInputBusy.has(tabId)) return { ok: false, message: 'Player input is already pending.' };
  fullscreenInputBusy.add(tabId);
  const target = { tabId }, started = Date.now();
  let attached = false, cancelled = false, targetURL;
  const cancel = id => { if (id === tabId) cancelled = true; };
  const updated = (id, change) => { if (change.status === 'loading' || change.url) cancel(id); };
  const detached = source => { if (attached && source.tabId === tabId) cancelled = true; };
  const log = detail => { if (typeof appendWorkerInspect === 'function') void appendWorkerInspect('player', `${action}: ${detail} (${Date.now() - started}ms)`, action); };
  const guard = async () => {
    if (cancelled || Date.now() - started > 3500) throw Error('Player input expired or navigation interrupted it.');
    const tab = await chrome.tabs.get(tabId), win = await chrome.windows.get(tab.windowId);
    const url = new URL(tab.url);
    if (!tab.active) throw Error('Target tab is no longer active.');
    if (!(win.focused || globalThis.revaaOwnsFocusedPopup?.(tab.windowId))) throw Error('Target browser window lost focus.');
    if (url.protocol !== 'https:' || !/(^|\.)youtube\.com$/.test(url.hostname)) throw Error('Target is no longer YouTube.');
    // MessageSender.url may retain the document creation URL after SPA navigation.
    // Bind to the live URL plus the exact document ID and time origin instead.
    targetURL ??= tab.url;
    if (tab.url !== targetURL) throw Error('Target URL changed during player input.');
    const frames = await chrome.scripting.executeScript({ target: { tabId, documentIds: [sender.documentId] }, func: () => performance.timeOrigin });
    if (frames[0]?.result !== epoch) throw Error('Target document changed.');
  };
  const bounded = promise => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cancelled = true; reject(Error('Browser input timed out.')); }, Math.max(1, 3500 - (Date.now() - started)));
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
  const command = async (method, params) => { await guard(); if (!(await chrome.storage.local.get('revaaTrustedPlayerInput')).revaaTrustedPlayerInput) throw Error('Trusted player controls were disabled.'); return bounded(chrome.debugger.sendCommand(target, method, params)); };
  const snapshot = async (operation = 'snapshot') => {
    const response = await command('Runtime.evaluate', { expression: `(${RevaaPlayerDOM.probe.toString()})(${JSON.stringify(action)},${JSON.stringify(operation)})`, returnByValue: true });
    const s = response?.result?.value;
    if (!s || s.missing || s.blocked || s.epoch !== epoch || s.url !== targetURL) throw Error('Player state changed or is unavailable.');
    return s;
  };
  const verify = async () => { for (let n = 0; n < 6; n++) { if ((await snapshot()).done) return true; await new Promise(r => setTimeout(r, 50)); } return false; };
  chrome.tabs.onRemoved.addListener(cancel); chrome.tabs.onUpdated.addListener(updated); chrome.debugger?.onDetach?.addListener(detached);
  try {
    await guard();
    const settings = await chrome.storage.local.get('revaaTrustedPlayerInput');
    if (!settings.revaaTrustedPlayerInput || !await chrome.permissions.contains({ permissions: ['debugger'] })) throw Error('Enable trusted player controls in Revaa onboarding to allow browser input.');
    if (!chrome.debugger?.attach) throw Error('This browser does not provide debugger input.');
    await bounded(chrome.debugger.attach(target, '1.3').then(async () => {
      if (cancelled) { try { await chrome.debugger.detach(target); } catch {} throw Error('Late debugger attachment cancelled.'); }
      attached = true;
    })); log('attached');
    let s = await snapshot();
    if (s.done) return { ok: action !== 'skipAd', message: 'Requested state already reached.' };
    if (s.target && !['enterFullscreen', 'enterMiniPlayer'].includes(action)) {
      await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: s.target.x, y: s.target.y });
      s = await snapshot(); // Hover/fullscreen can move controls; never reuse stale geometry.
      if (s.done) return { ok: true, message: 'Requested state confirmed.' };
      if (s.target && [s.target.x, s.target.y].every(Number.isFinite) && s.target.x >= 0 && s.target.y >= 0 && s.target.x < s.target.width && s.target.y < s.target.height) {
        const point = { x: s.target.x, y: s.target.y, button: 'left', clickCount: 1 };
        await command('Input.dispatchMouseEvent', { ...point, type: 'mousePressed' });
        await command('Input.dispatchMouseEvent', { ...point, type: 'mouseReleased' });
        if (await verify()) { log('mouse state verified'); return { ok: true, message: 'Player state confirmed after trusted click.' }; }
      }
    }
    if (action !== 'skipAd') {
      s = await snapshot('focus');
      if (s.done) return { ok: true, message: 'Player state confirmed.' };
      if (!s.focused) throw Error('Player could not be focused.');
      const key = action === 'enterMiniPlayer' ? { key: 'i', code: 'KeyI', windowsVirtualKeyCode: 73 } : action === 'enterFullscreen' ? { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70 } : { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
      // Recheck immediately before the potentially toggling F input.
      if (!(await snapshot()).done) {
        await command('Input.dispatchKeyEvent', { ...key, type: 'keyDown' });
        await command('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
      }
      if (await verify()) { log('keyboard state verified'); return { ok: true, message: 'Player state confirmed after trusted key.' }; }
    }
    throw Error('Browser input did not change the player state.');
  } catch (error) {
    log(error.message);
    if (attached) { attached = false; try { await chrome.debugger.detach(target); } catch {} }
    return { ok: false, message: error.message };
  }
  finally {
    if (attached) { try { await chrome.debugger.detach(target); } catch {} }
    chrome.tabs.onRemoved.removeListener(cancel); chrome.tabs.onUpdated.removeListener(updated); chrome.debugger?.onDetach?.removeListener(detached);
    fullscreenInputBusy.delete(tabId); log('detached/finished');
  }
}
