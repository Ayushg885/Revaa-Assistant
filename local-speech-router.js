// All microphone/model work lives in a visible extension tab, never the popup.
(() => {
  const listenerURL = chrome.runtime.getURL('local-speech/listener.html');
  let opening;
  let inspectChain = Promise.resolve();
  function recordInspect(level, message, command) {
    inspectChain = inspectChain.then(() => appendWorkerInspect(level, message, command)).catch(error => console.error("[Revaa inspect]", error));
  }
  const popupFocus = new Map();
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== 'revaa-popup-focus' || port.sender?.url !== chrome.runtime.getURL('popup.html')) return;
    port.onMessage.addListener(message => {
      if (typeof message.focused === 'boolean' && Number.isInteger(message.windowId)) {
        popupFocus.set(port, { focused: message.focused, windowId: message.windowId, at: Date.now() });
      }
    });
    port.onDisconnect.addListener(() => popupFocus.delete(port));
  });
  globalThis.revaaOwnsFocusedPopup = ownsFocusedPopup;
  function ownsFocusedPopup(windowId) {
    return [...popupFocus.values()].some(p => p.focused && p.windowId === windowId && Date.now() - p.at < 1500);
  }
  async function listenerTab() { return (await chrome.tabs.query({ url: listenerURL }))[0]; }
  async function start() {
    const { revaaSettings = {} } = await chrome.storage.local.get('revaaSettings');
    await chrome.storage.local.set({ revaaDesktopEnabled: false, revaaSettings: { ...revaaSettings, autoStart: false } });
    const tabs = await chrome.tabs.query({});
    await Promise.allSettled(tabs.filter(t => /^https?:/.test(t.url || '')).map(t => chrome.tabs.sendMessage(t.id, { type: 'REVA_STOP' })));
    const existing = await listenerTab();
    if (existing) {
      try { await chrome.runtime.sendMessage({ type: 'REVA_LOCAL_CONTROL', action: 'start' }); }
      catch { await chrome.tabs.reload(existing.id); await chrome.tabs.update(existing.id, { active: true }); }
    } else await chrome.tabs.create({ url: listenerURL, active: true, pinned: true });
    return { ok: true };
  }
  function deadline(promise, ms, detail) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(detail)), ms); })]).finally(() => clearTimeout(timer));
  }
  async function dispatchLocal(tab, message) {
    // Inspect the current isolated world instead of trusting a possibly stale content listener.
    const checkGuards = () => Promise.all([chrome.tabs.query({ active: true, lastFocusedWindow: true }), chrome.windows.get(tab.windowId), chrome.storage.local.get('revaaLocalState')]);
    const [frames, initialGuards] = await Promise.all([
      chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => globalThis.__revaaLocalReceiverVersion === 2 }),
      checkGuards()
    ]);
    let [frame] = frames;
    let guards = initialGuards;
    if (!frame?.result) {
      [frame] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [
        'command-parser.js', 'video-indexer.js', 'ad-skipper.js', 'playback-history.js',
        'player-dom.js', 'player-engine.js', 'youtube-adapter.js', 'generic-media.js', 'gestures/overlay.js', 'page-interaction.js', 'browser-actions.js', 'local-command-receiver.js', 'feedback-widget.js'
      ] });
      guards = await checkGuards();
    }
    const [[active], currentWindow, { revaaLocalState }] = guards;
    if (active?.id !== tab.id) return { ok: false, message: 'Active tab changed before execution; repeat the command.' };
    if (!currentWindow.focused && !ownsFocusedPopup(tab.windowId)) return { ok: false, message: 'Brave lost focus before execution.' };
    if (revaaLocalState?.mode !== 'commands') return { ok: false, message: 'Listening stopped before execution.' };
    const payload = { type: 'REVA_LOCAL_EXECUTE_V2', id: crypto.randomUUID(), text: message.text, expiresAt: Date.now() + 5000 };
    const result = await deadline(chrome.tabs.sendMessage(tab.id, payload, frame?.documentId ? { documentId: frame.documentId } : {}), 6000,
      'The page did not acknowledge the command. Refresh the page and repeat; the command was not retried.');
    if (!result || typeof result.ok !== 'boolean') return { ok: false, message: 'The page returned no execution result. Refresh it and retry.' };
    return result;
  }
  async function handle(message, sender) {
    if (message.type === 'REVA_LOCAL_SESSION_END') {
      await stopNativePdfScroll();
      void chrome.runtime.sendMessage({ type: 'REVA_PDF_STOP' }).catch(() => {});
      const tabs = await chrome.tabs.query({});
      await Promise.allSettled(tabs.filter(t => /^https?:/.test(t.url || '')).map(t => chrome.tabs.sendMessage(t.id, { type: 'REVA_STOP' })));
      return { ok: true };
    }
    if (message.type === 'REVA_LOCAL_START') {
      opening ||= start().finally(() => { opening = null; });
      return opening;
    }
    if (message.type === 'REVA_LOCAL_STOP') {
      await stopNativePdfScroll();
      void chrome.runtime.sendMessage({ type: 'REVA_PDF_STOP' }).catch(() => {});
      if (await listenerTab()) await chrome.runtime.sendMessage({ type: 'REVA_LOCAL_CONTROL', action: 'stop' });
      await chrome.storage.local.set({ revaaLocalState: { mode: 'idle', message: 'Microphone stopped', engine: 'Extension · Whisper local' } });
      return { ok: true };
    }
    if (message.type === 'REVA_LOCAL_STATUS') {
      if (!await listenerTab()) return { state: { mode: 'idle', message: 'Start to open the local voice engine', engine: 'Extension · Whisper local' } };
      return { state: (await chrome.storage.local.get('revaaLocalState')).revaaLocalState };
    }
    if (sender.url !== listenerURL || typeof message.text !== 'string' || message.text.length > 2000) return { ok: false, message: 'Invalid local transcript' };
    const [{ revaaLocalState }, tabs] = await Promise.all([chrome.storage.local.get('revaaLocalState'), chrome.tabs.query({ active: true, lastFocusedWindow: true })]);
    if (revaaLocalState?.mode !== 'commands') return { ok: false, message: 'Listening stopped' };
    if (RevaaCommands.parseCommand(message.text).action === 'cancel') { await stopNativePdfScroll(); return { cancel: true }; }
    const [tab] = tabs;
    if (tab?.id !== message.tabId || (!/^(https?:|file:|chrome:|brave:)/.test(tab?.url || '') && tab?.url !== chrome.runtime.getURL('pdf/viewer.html'))) return { ok: false, message: 'Active tab changed; repeat the command' };
    const window = await chrome.windows.get(tab.windowId);
    if (!window.focused && !ownsFocusedPopup(tab.windowId)) return { ok: false, message: 'Focus the Brave page or its Revaa popup, then repeat.' };
    if (/^file:/i.test(tab.url || '') && /\.pdf(?:[?#]|$)/i.test(tab.url || '')) {
      const command = RevaaCommands.parseCommand(message.text);
      if (['scrollPage', 'scrollContinuously', 'stopScrolling'].includes(command.action)) return { ...await nativePdfCommand(tab, command), action: command.action };
      await stopNativePdfScroll();
      const browserActions = new Set(['openTab', 'closeTab', 'nextTab', 'previousTab', 'switchTab', 'reopenClosedTab', 'reloadPage', 'openUrl', 'searchWeb', 'navigateToBrowserPage', 'zoomIn', 'zoomOut', 'resetZoom', 'browserFullscreen', 'exitBrowserFullscreen', 'browserBack', 'browserForward', 'openGestureCamera', 'closeGestureCamera']);
      if (browserActions.has(command.action)) return { ...await handleBrowserAction(command, tab.id), action: command.action };
      return { ok: false, action: command.action, message: 'This command is not available in Chrome’s built-in PDF viewer.' };
    }
    await stopNativePdfScroll();
    if (tab.url === chrome.runtime.getURL('pdf/viewer.html')) {
      const result = await deadline(chrome.runtime.sendMessage({ type: 'REVA_PDF_EXECUTE', tabId: tab.id, text: message.text }), 6000, 'PDF reader did not respond.');
      return result || { ok: false, message: 'PDF reader did not respond.' };
    }
    if (/^(chrome:|brave:)/.test(tab.url || '')) {
      const command = RevaaCommands.parseCommand(message.text);
      const browserActions = new Set(['openTab', 'closeTab', 'nextTab', 'previousTab', 'switchTab', 'reopenClosedTab', 'reloadPage', 'openUrl', 'searchWeb', 'navigateToBrowserPage', 'zoomIn', 'zoomOut', 'resetZoom', 'browserFullscreen', 'exitBrowserFullscreen', 'browserBack', 'browserForward']);
      if (!browserActions.has(command.action)) return { ok: false, action: command.action, message: 'Chrome does not allow extensions to scroll or interact with this browser page. Browser tab and navigation commands are available.' };
      const result = await handleBrowserAction(command, tab.id);
      return { ...result, action: command.action };
    }
    return dispatchLocal(tab, message);
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (!['REVA_LOCAL_START', 'REVA_LOCAL_STOP', 'REVA_LOCAL_STATUS', 'REVA_LOCAL_TRANSCRIPT', 'REVA_LOCAL_SESSION_END'].includes(message?.type)) return false;
    if (sender.id !== chrome.runtime.id || ![listenerURL, chrome.runtime.getURL('popup.html'), chrome.runtime.getURL('pdf/viewer.html')].includes(sender.url)) return false;
    handle(message, sender).then(result => {
      if (message.type === 'REVA_LOCAL_TRANSCRIPT' && !result.cancel) {
        recordInspect(result.ok ? 'info' : 'error', result.message || 'No execution result', message.text);
      }
      if (message.type === 'REVA_LOCAL_TRANSCRIPT' && result.ok === false && !result.message?.startsWith('Chrome does not allow') && !result.message?.includes('PDF') && !result.message?.includes('file URLs') && !result.message?.includes('trusted player') && RevaaCommands.parseCommand(message.text).action !== 'unknown') result.userMessage = 'Working on this command';
      reply(result);
    }).catch(error => {
      if (message.type === 'REVA_LOCAL_TRANSCRIPT') recordInspect('error', error.message, message.text);
      reply({ ok: false, message: error.message, ...(message.type === 'REVA_LOCAL_TRANSCRIPT' && RevaaCommands.parseCommand(message.text).action !== 'unknown' ? { userMessage: 'Working on this command' } : {}) });
    });
    return true;
  });
})();
