(() => {
  if (globalThis.RevaaPlaybackHistory) return;
  const KEY = "revaaPlaybackHistory";
  let history = { currentId: "", currentUrl: "", previousId: "", previousUrl: "" };
  let readyPromise = null;
  let observer = null;
  let captureQueued = false;

  function currentVideoIdentity() {
    const url = new URL(location.href);
    const shorts = url.pathname.match(/^\/shorts\/([^/?#]+)/);
    const id = url.searchParams.get("v") || shorts?.[1] || "";
    if (!id) return null;
    return { id, url: shorts ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` };
  }

  async function persist() {
    try { await chrome.storage.local.set({ [KEY]: history }); } catch { /* storage may be unavailable in a restricted context */ }
  }

  async function recordCurrentVideo() {
    const current = currentVideoIdentity();
    const video = document.querySelector("video");
    if (!current || !video || video.paused) return;
    if (current.id === history.currentId) return;
    if (history.currentId) {
      history.previousId = history.currentId;
      history.previousUrl = history.currentUrl;
    }
    history.currentId = current.id;
    history.currentUrl = current.url;
    await persist();
  }

  async function captureCurrentVideo() {
    await initialize();
    await recordCurrentVideo();
  }

  function scheduleCapture() {
    if (captureQueued) return;
    captureQueued = true;
    setTimeout(() => {
      captureQueued = false;
      void captureCurrentVideo();
    }, 0);
  }

  async function initialize() {
    if (readyPromise) return readyPromise;
    readyPromise = (async () => {
      try {
        const saved = await chrome.storage.local.get(KEY);
        history = { ...history, ...(saved[KEY] || {}) };
      } catch { /* start with this page only */ }
      await recordCurrentVideo();
      return history;
    })();
    return readyPromise;
  }

  async function goToPrevious() {
    await initialize();
    if (!history.previousUrl) return { ok: false, message: "No previously played video has been recorded in Revaa yet." };
    location.assign(history.previousUrl);
    return { ok: true, message: "Opening your previously played video." };
  }

  function start() {
    void initialize();
    document.addEventListener("yt-navigate-finish", scheduleCapture);
    document.addEventListener("yt-page-data-updated", scheduleCapture);
    window.addEventListener("popstate", scheduleCapture);
    document.addEventListener("playing", scheduleCapture, true);
    document.addEventListener("play", scheduleCapture, true);
    const root = document.querySelector("ytd-watch-flexy") || document.querySelector("ytd-player");
    if (root && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(scheduleCapture);
      observer.observe(root, { attributes: true, attributeFilter: ["video-id"], childList: true });
    }
  }

  function stop() {
    observer?.disconnect();
    observer = null;
    document.removeEventListener("yt-navigate-finish", scheduleCapture);
    document.removeEventListener("yt-page-data-updated", scheduleCapture);
    window.removeEventListener("popstate", scheduleCapture);
    document.removeEventListener("playing", scheduleCapture, true);
    document.removeEventListener("play", scheduleCapture, true);
  }

  globalThis.RevaaPlaybackHistory = Object.freeze({ goToPrevious, captureCurrentVideo, stop });
  start();
})();
