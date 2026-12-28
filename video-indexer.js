(() => {
  if (globalThis.RevaaVideoIndex) return;

  const CARD_SELECTOR = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-playlist-video-renderer",
    "ytd-playlist-panel-video-renderer",
    "ytd-reel-item-renderer",
    "yt-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model-v2",
    "yt-lockup-view-model",
  ].join(",");
  const GENERIC_SELECTOR = 'main a[href], [role="main"] a[href], body a[href]';
  const isYouTube = () => !globalThis.location?.hostname || /^(?:(?:www|m)\.)?youtube\.com$/i.test(globalThis.location.hostname);
  const BADGE_CLASS = "revaa-video-index-badge";
  const EXCLUDED_CARD_SELECTOR = [
    "ytd-ad-slot-renderer",
    "ytd-promoted-sparkles-text-search-renderer",
    "ytd-promoted-video-renderer",
    "[is-ad]",
    ".ytp-ad-player-overlay",
    ".ytd-ad-slot-renderer",
  ].join(",");
  const EXCLUDED_LABEL = /\b(sponsored|promoted|advertisement)\b/i;
  let indexedVideos = [];
  let observer = null;
  let scheduled = false;
  let disposed = false;
  let styleNode = null;
  let overlay = null;
  const badges = new Map();

  function isVisible(element) {
    return !!element?.isConnected && (!element.getClientRects || element.getClientRects().length > 0);
  }

  function videoLink(card) {
    const links = card?.querySelectorAll?.("a[href]") || [];
    return Array.from(links).find((link) => {
      const href = link.href || link.getAttribute?.("href") || "";
      return /(?:\/watch\?(?:[^#]*&)?v=|\/shorts\/)[^&?#/]+/.test(href);
    }) || null;
  }

  function isExcluded(card, link) {
    if (card.matches?.(EXCLUDED_CARD_SELECTOR) || card.closest?.(EXCLUDED_CARD_SELECTOR)) return true;
    if (card.querySelector?.(EXCLUDED_CARD_SELECTOR)) return true;
    const labels = [card.getAttribute?.("aria-label"), card.textContent, link?.getAttribute?.("aria-label")]
      .filter(Boolean).join(" ");
    return EXCLUDED_LABEL.test(labels);
  }

  function ensureStyles() {
    if (styleNode?.isConnected || !document.head) return;
    styleNode = document.createElement("style");
    styleNode.dataset.revaaVideoIndex = "true";
    styleNode.textContent = `.${BADGE_CLASS}{position:fixed!important;z-index:2147483000!important;display:grid!important;place-items:center!important;min-width:23px!important;height:23px!important;padding:0 6px!important;border:1px solid rgba(255,255,255,.85)!important;border-radius:7px!important;background:#6d5dfc!important;color:#fff!important;font:700 12px/1 system-ui,sans-serif!important;box-shadow:0 1px 5px #000a!important;pointer-events:none!important}`;
    document.head.append(styleNode);
  }

  function genericLink(link) {
    if (!link?.isConnected || !isVisible(link) || isExcluded(link, link)) return null;
    const image = link.querySelector?.('img, video');
    const rect = image?.getBoundingClientRect?.();
    if (!rect || rect.width < 80 || rect.height < 45) return null;
    const href = link.href || '';
    try {
      const url = new URL(href, document.baseURI);
      const netmirror = /(^|\.)netmirror\.fast$/i.test(location.hostname) && url.hostname === location.hostname && url.pathname !== '/';
      if (!/^https?:$/.test(url.protocol) || (!netmirror && !/(?:^|[\/_.-])(watch|video|videos|movie|movies|episode|episodes|series|shorts|title|titles|clip|clips)(?:[\/_.-]|$)/i.test(url.pathname))) return null;
      return link;
    } catch { return null; }
  }

  function badgeHost(card, link) {
    return card.querySelector?.('a#thumbnail, a.yt-lockup-view-model__content-image') || link;
  }

  function ensureOverlay() {
    if (overlay?.isConnected) return;
    overlay = document.createElement("div");
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none";
    (document.body || document.documentElement).append(overlay);
    badges.clear();
  }

  function ensureBadge(host, index) {
    ensureOverlay();
    let badge = badges.get(host);
    if (!badge) {
      badge = document.createElement("span");
      badge.className = BADGE_CLASS;
      badge.setAttribute("aria-hidden", "true");
      overlay.append(badge);
      badges.set(host, badge);
    }
    const rect = host.getBoundingClientRect?.();
    if (rect && badge.style) {
      badge.style.setProperty("top", `${rect.top + 7}px`, "important");
      badge.style.setProperty("left", `${rect.left + 7}px`, "important");
      const offscreen = rect.bottom <= 0 || rect.right <= 0 || rect.top >= window.innerHeight || rect.left >= window.innerWidth;
      badge.style.setProperty("visibility", offscreen ? "hidden" : "visible", "important");
    }
    const label = String(index);
    if (badge.textContent !== label) badge.textContent = label;
  }

  function removeStaleBadges(validHosts) {
    for (const [host, badge] of badges) {
      if (!validHosts.has(host)) { badge.remove(); badges.delete(host); }
    }
  }

  function refreshVideoIndexes() {
    if (disposed) return [];
    ensureStyles();
    const seen = new Set();
    const validHosts = new Set();
    const next = [];
    const youtube = isYouTube();
    for (const card of document.querySelectorAll(youtube ? CARD_SELECTOR : GENERIC_SELECTOR)) {
      if (seen.has(card) || !isVisible(card)) continue;
      seen.add(card);
      // A rich item can wrap an entire Shorts shelf or another card. Index
      // the individual leaf cards so every Short gets exactly one number.
      if (youtube && card.querySelector?.(CARD_SELECTOR)) continue;
      const link = youtube ? videoLink(card) : genericLink(card);
      if (!link || !isVisible(link) || isExcluded(card, link)) continue;
      const host = badgeHost(card, link);
      if (!host?.isConnected || validHosts.has(host)) continue;
      const record = { index: next.length + 1, card, link, host };
      next.push(record);
      validHosts.add(host);
      ensureBadge(host, record.index);
    }
    removeStaleBadges(validHosts);
    indexedVideos = next;
    return getIndexedVideos();
  }

  function getIndexedVideos() {
    return indexedVideos.filter(({ card, link }) => card.isConnected && link.isConnected)
      .map(({ index, card, link }) => ({ index, card, link }));
  }

  function getVideoByIndex(index) {
    const requested = Number(index);
    if (!Number.isInteger(requested) || requested < 1) return null;
    const record = indexedVideos.find((item) => item.index === requested && item.card.isConnected && item.link.isConnected);
    return record ? { index: record.index, card: record.card, link: record.link } : null;
  }

  function selectVideoByIndex(index, scope = null) {
    // Refresh synchronously so newly loaded/filter-changed cards share the exact
    // order currently represented by the thumbnail badges.
    refreshVideoIndexes();
    const record = getVideoByIndex(index);
    if (!record || (scope && !scope.contains(record.card))) return { ok: false, message: `Video number ${index} is unavailable in this list.` };
    record.link.click();
    return { ok: true, verified: false, message: `Requested video number ${record.index}.` };
  }

  function scheduleRefresh() {
    if (scheduled || disposed) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      refreshVideoIndexes();
    });
  }

  function start() {
    if (observer || disposed || !document.documentElement) return;
    refreshVideoIndexes();
    observer = new MutationObserver(scheduleRefresh);
    const root = document.querySelector("ytd-page-manager") || document.body || document.documentElement;
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["href", "class", "aria-label", "hidden"] });
    document.addEventListener("yt-navigate-finish", scheduleRefresh);
    document.addEventListener("yt-page-data-updated", scheduleRefresh);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", scheduleRefresh);
  }

  function onScroll() {
    scheduleRefresh();
  }

  function stop() {
    disposed = true;
    if (observer) observer.disconnect();
    observer = null;
    document.removeEventListener("yt-navigate-finish", scheduleRefresh);
    document.removeEventListener("yt-page-data-updated", scheduleRefresh);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", scheduleRefresh);
    overlay?.remove(); overlay = null; badges.clear();
    styleNode?.remove();
    indexedVideos = [];
  }

  const api = Object.freeze({ getIndexedVideos, getVideoByIndex, refreshVideoIndexes, selectVideoByIndex, start, stop });
  globalThis.RevaaVideoIndex = api;
  start();
})();
