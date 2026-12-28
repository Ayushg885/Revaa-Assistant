// Input is sent only to the foreground PDF tab; Chrome may still block its viewer.
let nativePdfScroll = null;
async function stopNativePdfScroll() {
  const current = nativePdfScroll;
  nativePdfScroll = null;
  if (!current) return;
  clearInterval(current.timer);
  try { await chrome.debugger.detach({ tabId: current.tabId }); } catch {}
}
async function nativePdfCommand(tab, command, options = {}) {
  await stopNativePdfScroll();
  if (command.action === 'stopScrolling') return { ok: true, message: 'PDF auto-scroll stopped.' };
  if (!await chrome.extension.isAllowedFileSchemeAccess()) return { ok: false, message: 'Enable Allow access to file URLs for Revaa in chrome://extensions.' };
  const target = { tabId: tab.id }, originalUrl = tab.url;
  const guard = async () => {
    const [[active], window, state] = await Promise.all([
      chrome.tabs.query({ active: true, windowId: tab.windowId }), chrome.windows.get(tab.windowId),
      chrome.storage.local.get('revaaLocalState')
    ]);
    if (active?.id !== tab.id || active.url !== originalUrl || (!window.focused && !globalThis.revaaOwnsFocusedPopup?.(tab.windowId)) || (!options.gesture && state.revaaLocalState?.mode !== 'commands')) throw Error('PDF tab, window focus, or listening state changed.');
    return active;
  };
  let attached = false;
  try {
    await guard(); await chrome.debugger.attach(target, '1.3'); attached = true;
    const wheel = async () => {
      const active = await guard();
      const direction = command.direction === 'up' ? -1 : 1;
      const amount = command.action === 'scrollContinuously' ? 80 : command.screens ? Math.max(200, (active.height || 700) * 0.8) : Math.max(1, Math.min(2000, command.pixels || 500));
      await chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.max(1, Math.floor((active.width || 800) / 2)), y: Math.max(1, Math.floor((active.height || 600) / 2)), deltaX: 0, deltaY: direction * amount });
    };
    await wheel();
    if (command.action === 'scrollContinuously') {
      const current = { tabId: tab.id, timer: null, busy: false }; nativePdfScroll = current;
      current.timer = setInterval(async () => {
        if (current.busy || nativePdfScroll !== current) return;
        current.busy = true;
        try { await wheel(); } catch (error) { await stopNativePdfScroll(); await appendWorkerInspect('error', `PDF auto-scroll stopped: ${error.message}`, 'scrollContinuously'); }
        finally { current.busy = false; }
      }, 250);
      attached = false;
      return { ok: true, verified: false, message: 'PDF auto-scroll input sent. Say stop scrolling to stop.' };
    }
    return { ok: true, verified: false, message: 'PDF scroll input sent; check that the document moved.' };
  } catch (error) { return { ok: false, message: `Chrome PDF input failed: ${error.message}` }; }
  finally { if (attached) { try { await chrome.debugger.detach(target); } catch {} } }
}

chrome.tabs.onActivated.addListener(({ tabId }) => { if (nativePdfScroll && nativePdfScroll.tabId !== tabId) void stopNativePdfScroll(); });
chrome.tabs.onRemoved.addListener(tabId => { if (nativePdfScroll?.tabId === tabId) void stopNativePdfScroll(); });
chrome.tabs.onUpdated.addListener((tabId, change) => { if (nativePdfScroll?.tabId === tabId && (change.status === 'loading' || change.url)) void stopNativePdfScroll(); });
chrome.windows.onFocusChanged.addListener(() => { if (nativePdfScroll) void stopNativePdfScroll(); });
