importScripts("player-dom.js", "fullscreen-input.js", "pdf/native-input.js");

async function handleBrowserAction(command, tabId) {
  if (!command || typeof command.action !== "string") return { ok: false, message: "Invalid browser command." };
  let sourceTab;
  try { sourceTab = tabId ? await chrome.tabs.get(tabId) : null; }
  catch { return { ok: false, message: "The active browser tab is no longer available." }; }
  const activeTabs = sourceTab ? await chrome.tabs.query({ windowId: sourceTab.windowId, active: true }) : [];
  const tab = activeTabs.find((item) => item.active) || sourceTab;

  switch (command.action) {
    case "nextSlide":
    case "previousSlide": {
      if (!sourceTab?.id || !tab?.id || sourceTab.id !== tab.id) return {ok:false,message:'Focus the presentation tab and repeat.'};
      const isPresentation = value => {
        try { const url = new URL(value); return url.hostname === 'docs.google.com' && /^\/presentation\/d\/[^/]+\/(?:present|preview|embed)(?:\/|$)/.test(url.pathname); }
        catch { return false; }
      };
      const guard = async () => {
        const current = await chrome.tabs.get(tab.id);
        const [active] = await chrome.tabs.query({windowId:tab.windowId,active:true});
        const window = await chrome.windows.get(tab.windowId);
        if (active?.id !== tab.id || current.url !== tab.url || !isPresentation(current.url) || (!window.focused && !globalThis.revaaOwnsFocusedPopup?.(tab.windowId))) throw Error('Focus an active Google Slides slideshow and repeat.');
      };
      const target = {tabId:tab.id}; let attached = false;
      try {
        await guard(); await chrome.debugger.attach(target, '1.3'); attached = true; await guard();
        const next = command.action === 'nextSlide';
        const key = next ? {key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39} : {key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37};
        await chrome.debugger.sendCommand(target,'Input.dispatchKeyEvent',{...key,type:'keyDown'});
        await chrome.debugger.sendCommand(target,'Input.dispatchKeyEvent',{...key,type:'keyUp'});
        return {ok:true,verified:false,message:`${next ? 'Next' : 'Previous'} slide key sent. Check the presentation.`};
      } catch (error) { return {ok:false,message:error.message}; }
      finally { if (attached) try { await chrome.debugger.detach(target); } catch {} }
    }
    case "closeGestureCamera": {
      await stopNativePdfScroll();
      await globalThis.revaaClearGestureState();
      const cameraTabs = await chrome.tabs.query({ url: chrome.runtime.getURL('gestures/camera.html') });
      const cameraIds = cameraTabs.map(item => item.id).filter(Number.isInteger);
      if (cameraIds.length) await chrome.tabs.remove(cameraIds);
      const tabs = (await chrome.tabs.query({})).filter(item => Number.isInteger(item.id) && /^(https?:|file:)/.test(item.url || ''));
      const results = await Promise.allSettled(tabs.map(item => chrome.tabs.sendMessage(item.id, { type: 'REVA_CLOSE_GESTURE_PANEL' }, { frameId: 0 })));
      const closed = results.filter(item => item.status === 'fulfilled' && item.value?.closed).length;
      return { ok: true, message: cameraIds.length || closed ? 'Gesture camera closed.' : 'No gesture camera is open.' };
    }
    case "openGestureCamera": {
      if (!tab?.id) return {ok:false,message:'Open a website tab first.'};
      return sendToTab(tab.id, {type:'REVA_OPEN_GESTURE_PANEL'});
    }
    case "openTab": {
      const created = await chrome.tabs.create({ active: true });
      return { ok: !!created?.id, message: created?.id ? "Opened a new tab." : "Could not open a new tab." };
    }
    case "closeTab":
      if (!tab?.id) return { ok: false, message: "No active tab is available to close." };
      await chrome.tabs.remove(tab.id);
      return { ok: true, message: "Closed the current tab." };
    case "closeAllTabs": {
      if (!command.confirmed) return { ok: false, requiresConfirmation: true, message: "Close all other tabs and keep this Revaa tab open? Say confirm to continue." };
      const tabs = await chrome.tabs.query({ windowId: tab?.windowId });
      const ids = tabs.map((item) => item.id).filter((id) => Number.isInteger(id) && id !== sourceTab?.id);
      if (!ids.length) return { ok: true, message: "There are no other tabs to close; the Revaa tab remains open." };
      await chrome.tabs.remove(ids);
      return { ok: true, message: `Closed ${ids.length} other tabs. Kept this Revaa tab open.` };
    }
    case "nextTab":
    case "previousTab":
    case "switchTab": {
      if (!tab?.id) return { ok: false, message: "Could not identify the current tab." };
      const tabs = (await chrome.tabs.query({ windowId: tab.windowId })).sort((left, right) => left.index - right.index);
      if (!tabs.length) return { ok: false, message: "No tabs are available." };
      const currentIndex = tabs.findIndex((item) => item.id === tab.id);
      const targetIndex = command.action === "switchTab"
        ? Number(command.index) - 1
        : (currentIndex + (command.action === "nextTab" ? 1 : -1) + tabs.length) % tabs.length;
      const target = tabs[targetIndex];
      if (!target?.id) return { ok: false, message: `Tab ${command.index} is not available.` };
      await chrome.tabs.update(target.id, { active: true });
      return { ok: true, message: command.action === "switchTab" ? `Switched to tab ${command.index}.` : `Switched to the ${command.action === "nextTab" ? "next" : "previous"} tab.` };
    }
    case "reopenClosedTab": {
      const restored = await chrome.sessions.restore();
      return restored?.tab?.id
        ? { ok: true, message: "Reopened the recently closed tab." }
        : { ok: false, message: "No recently closed tab is available." };
    }
    case "browserBack":
    case "browserForward":
      if (!tab?.id) return { ok: false, message: "No current tab is available." };
      if (command.action === "browserBack") await chrome.tabs.goBack(tab.id);
      else await chrome.tabs.goForward(tab.id);
      return { ok: true, message: `Browser ${command.action === "browserBack" ? "back" : "forward"} navigation requested.` };
    case "reloadPage":
      if (!tab?.id) return { ok: false, message: "No current tab is available to reload." };
      await chrome.tabs.reload(tab.id);
      return { ok: true, message: "Reloaded the current tab." };
    case "openUrl": {
      let url;
      try { url = new URL(String(command.url || "")); }
      catch { return { ok: false, message: "That URL is invalid." }; }
      if (!/^https?:$/.test(url.protocol)) return { ok: false, message: "Only HTTP and HTTPS URLs can be opened by voice." };
      if (command.newTab) {
        const created = await chrome.tabs.create({ url: url.href, active: true });
        return { ok: !!created?.id, message: "Opened the link in a new tab." };
      }
      if (!tab?.id) return { ok: false, message: "No current tab is available." };
      await chrome.tabs.update(tab.id, { url: url.href });
      return { ok: true, message: "Navigating to the requested URL." };
    }
    case "searchWeb": {
      const query = String(command.query || "").trim();
      if (!query) return { ok: false, message: "Say what you want to search for." };
      const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      const created = await chrome.tabs.create({ url, active: true });
      return { ok: !!created?.id, message: "Opened web search results." };
    }
    case "navigateToBrowserPage": {
      const pages = { history: "chrome://history/", downloads: "chrome://downloads/", bookmarks: "chrome://bookmarks/" };
      const url = pages[command.page];
      if (!url) return { ok: false, message: "That browser page is not supported." };
      const created = await chrome.tabs.create({ url, active: true });
      return { ok: !!created?.id, message: `Opened browser ${command.page}.` };
    }
    case "zoomIn":
    case "zoomOut":
    case "resetZoom": {
      if (!tab?.id) return { ok: false, message: "No current tab is available to zoom." };
      const current = await chrome.tabs.getZoom(tab.id);
      const zoom = command.action === "resetZoom" ? 1 : Math.max(0.25, Math.min(5, current + (command.action === "zoomIn" ? 0.1 : -0.1)));
      await chrome.tabs.setZoom(tab.id, zoom);
      const actual = await chrome.tabs.getZoom(tab.id);
      return Math.abs(actual - zoom) < 0.01
        ? { ok: true, message: `Zoom ${Math.round(actual * 100)}%.` }
        : { ok: false, message: "Chrome did not apply the requested zoom level." };
    }
    case "browserFullscreen": {
      if (!tab?.windowId) return { ok: false, message: "Could not identify the browser window for fullscreen." };
      const current = await chrome.windows.get(tab.windowId);
      if (current.state === "fullscreen") return { ok: true, message: "Browser window is already fullscreen." };
      const restoreState = current.state === "maximized" ? "maximized" : "normal";
      const key = `revaaFullscreenRestore_${tab.windowId}`;
      await chrome.storage.session.set({ [key]: restoreState });
      const updated = await chrome.windows.update(tab.windowId, { state: "fullscreen" });
      return updated?.state === "fullscreen"
        ? { ok: true, message: "Browser window fullscreen entered. Press Escape or say exit browser fullscreen to leave." }
        : { ok: false, message: "Chrome did not enter browser fullscreen." };
    }
    case "exitBrowserFullscreen": {
      if (!tab?.windowId) return { ok: false, message: "Could not identify the browser window." };
      const current = await chrome.windows.get(tab.windowId);
      if (current.state !== "fullscreen") return { ok: true, message: "Browser window is not fullscreen." };
      const key = `revaaFullscreenRestore_${tab.windowId}`;
      const saved = await chrome.storage.session.get(key);
      const restoreState = saved[key] === "maximized" ? "maximized" : "normal";
      const updated = await chrome.windows.update(tab.windowId, { state: restoreState });
      await chrome.storage.session.remove(key);
      return updated?.state === restoreState
        ? { ok: true, message: "Exited browser fullscreen." }
        : { ok: false, message: "Chrome could not exit browser fullscreen." };
    }
    default:
      return { ok: false, message: "Unsupported browser command." };
  }
}

async function sendToTab(tabId, message) {
  try { return await chrome.tabs.sendMessage(tabId, message); }
  catch (firstError) {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["command-parser.js", "video-indexer.js", "ad-skipper.js", "playback-history.js", "player-dom.js", "player-engine.js", "youtube-adapter.js", "generic-media.js", "gestures/overlay.js", "audio-capture.js", "page-interaction.js", "browser-actions.js", "session-manager.js"] });
    // Script evaluation resolves before the runtime listener is always ready.
    // Retry briefly to absorb that startup race instead of reporting a false failure.
    let lastError = firstError;
    for (let attempt = 0; attempt < 4; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
      try { return await chrome.tabs.sendMessage(tabId, message); }
      catch (error) { lastError = error; }
    }
    throw new Error(`Content listener did not become ready after injection: ${lastError?.message || lastError}`);
  }
}

const autoStartInFlight = new Set();
const autoStartErrorAt = new Map();
async function autoStartActiveYouTubeTab(tabId) {
  if (!Number.isInteger(tabId)) return;
  if (autoStartInFlight.has(tabId)) return;
  autoStartInFlight.add(tabId);
  try {
    const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
    if (revaaSettings.autoStart !== true || revaaSettings.processing === "extension") return;
    let tab;
    try { tab = await chrome.tabs.get(tabId); } catch { return; }
    if (!/^https?:\/\//i.test(tab.url || "")) return;
    const current = await sendToTab(tabId, { type: "REVA_GET_STATE" });
    if (current?.state?.mode === "commands" || current?.state?.mode === "starting") return;
    await sendToTab(tabId, { type: "REVA_START", settings: revaaSettings, tabId });
  } catch (error) {
    const now = Date.now();
    if (now - (autoStartErrorAt.get(tabId) || 0) > 30000) {
      autoStartErrorAt.set(tabId, now);
      console.error("[Revaa inspect] Auto-start could not reach the active page:", error?.message || error);
      await appendWorkerInspect("error", `Auto-start failed: ${error?.message || error}`);
    }
  } finally {
    autoStartInFlight.delete(tabId);
  }
}

async function appendWorkerInspect(level, message, command = "") {
  try {
    const { revaaInspect = [] } = await chrome.storage.local.get("revaaInspect");
    revaaInspect.push({ at: Date.now(), level, message: String(message), command });
    await chrome.storage.local.set({ revaaInspect: revaaInspect.slice(-100) });
  } catch (error) { console.error("[Revaa inspect] Could not save diagnostic:", error); }
}

async function handleActiveTabChange(activeTabId) {
  const { revaaSettings = {} } = await chrome.storage.local.get("revaaSettings");
  if (revaaSettings.autoStart !== true || revaaSettings.processing === "extension") return;
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.filter((tab) => tab.id !== activeTabId && /^https?:\/\//i.test(tab.url || ""))
    .map((tab) => chrome.tabs.sendMessage(tab.id, { type: "REVA_STOP" }).catch(() => {})));
  await autoStartActiveYouTubeTab(activeTabId);
}

chrome.tabs.onActivated.addListener(({ tabId }) => { void handleActiveTabChange(tabId); });
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  const [tab] = await chrome.tabs.query({ windowId, active: true });
  if (tab?.id) void handleActiveTabChange(tab.id);
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.active) void autoStartActiveYouTubeTab(tabId);
});
chrome.runtime.onStartup.addListener(async () => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id) await autoStartActiveYouTubeTab(tab.id);
});
chrome.runtime.onInstalled.addListener(async () => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id) await autoStartActiveYouTubeTab(tab.id);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "REVA_FRAME_MEDIA" && sender.id === chrome.runtime.id && Number.isInteger(sender.tab?.id) && sender.frameId === 0) {
    const allowed = new Set(["play", "pause", "mute", "unmute", "setVolume", "volumeUp", "volumeDown", "forward", "rewind", "seekTo", "seekPercent", "restart", "faster", "slower", "normalSpeed", "setPlaybackSpeed", "setCaptions", "setCaptionLanguage", "fullscreen", "exitFullscreen", "toggleFullscreen", "miniPlayer"]);
    (async () => {
      if (!allowed.has(message.command?.action)) return { ok: false, message: "Unsupported embedded player command." };
      const tabId = sender.tab.id;
      await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["generic-media.js"] });
      const frames = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => {
        const media = [...document.querySelectorAll('video,audio')].filter(item => item.isConnected && item.getClientRects().length && getComputedStyle(item).visibility !== 'hidden' && getComputedStyle(item).display !== 'none');
        const active = media.find(item => !item.paused && !item.ended);
        return media.length ? { playing: !!active, area: Math.max(...media.map(item => item.clientWidth * item.clientHeight)) } : null;
      } });
      const candidates = frames.filter(frame => frame.frameId !== 0 && frame.result).sort((a, b) => Number(b.result.playing) - Number(a.result.playing) || b.result.area - a.result.area);
      if (!candidates.length) return { ok: false, message: "No accessible embedded audio or video player was found." };
      if (candidates.length > 1 && candidates[0].result.playing === candidates[1].result.playing && candidates[0].result.area === candidates[1].result.area) return { ok: false, message: "Multiple embedded players match; select a player first." };
      const result = await chrome.scripting.executeScript({ target: { tabId, frameIds: [candidates[0].frameId] }, func: command => globalThis.RevaaMedia.execute(command), args: [message.command] });
      return result[0]?.result || { ok: false, message: "The embedded player did not respond." };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, message: `Embedded player unavailable: ${error.message}` }));
    return true;
  }
  if (message?.type === 'REVA_AD_STATUS' && sender.id === chrome.runtime.id && sender.tab && typeof message.entry?.message === 'string') {
    appendWorkerInspect(message.entry.level === 'error' ? 'error' : 'info', message.entry.message.slice(0, 500), 'automatic ad skip')
      .then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === "REVA_PLAYER_INPUT") {
    sendPlayerInput(message.action, sender, message.epoch).then(sendResponse).catch(error => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type !== "REVA_BROWSER_ACTION") return false;
  handleBrowserAction(message.command, sender?.tab?.id)
    .then(sendResponse)
    .catch(async (error) => { const detail = error?.message || "Browser command failed."; await appendWorkerInspect("error", detail, message.command?.action || ""); sendResponse({ ok: false, message: detail }); });
  return true;
});

importScripts("command-parser.js");

importScripts("local-speech-router.js", "gestures/gesture-router.js");

importScripts("command-learning-worker.js", "feedback-worker.js");
