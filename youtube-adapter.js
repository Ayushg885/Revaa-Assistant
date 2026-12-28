(() => {
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const shortRendererSelector = "ytd-reel-video-renderer[is-active]";
  let pendingShortTarget = null;
  let pendingShortOrigin = null;
  let pendingShortPath = "";

  function isShortsPage() {
    return /^\/shorts(?:\/|$)/.test(location.pathname);
  }

  function activeShortRenderer() {
    const active = document.querySelector(shortRendererSelector);
    if (active?.isConnected) return active;
    const player = document.querySelector("#shorts-player");
    return player?.closest?.("ytd-reel-video-renderer[is-active]") ||
      player?.closest?.("ytd-reel-video-renderer") ||
      document.querySelector("ytd-reel-video-renderer:not([aria-hidden='true'])") || null;
  }

  function videoIn(container) {
    const candidate = container?.querySelector("video.html5-main-video") || container?.querySelector("video");
    return candidate?.isConnected ? candidate : null;
  }

  function visibleShortVideo() {
    const videos = Array.from(document.querySelectorAll("#shorts-player video, ytd-reel-video-renderer video"));
    const visible = videos.filter((video) => {
      if (!video.isConnected || video.closest?.(".ad-showing")) return false;
      const style = globalThis.getComputedStyle?.(video);
      return (!style || (style.display !== "none" && style.visibility !== "hidden")) &&
        (!video.getClientRects || video.getClientRects().length > 0);
    });
    return visible.find((video) => !video.paused && !video.ended) ||
      visible.find((video) => video.closest?.("ytd-reel-video-renderer[is-active]")) ||
      visible[0] || null;
  }

  function currentVideo() {
    if (isShortsPage()) {
      const activeRenderer = activeShortRenderer();
      return videoIn(activeRenderer) || videoIn(document.querySelector("#shorts-player")) || visibleShortVideo();
    }
    const player = document.querySelector("ytd-player #movie_player");
    const candidate = videoIn(player) || document.querySelector("video.html5-main-video");
    return candidate && candidate.isConnected ? candidate : null;
  }

  function nextShortTarget(activeRenderer, direction) {
    const renderers = Array.from(document.querySelectorAll("ytd-reel-video-renderer"));
    const activeIndex = renderers.indexOf(activeRenderer);
    if (activeIndex < 0) return null;
    return renderers[activeIndex + direction] || null;
  }

  function scrollableFeed(activeRenderer) {
    let node = activeRenderer?.parentElement;
    while (node && node !== document.body) {
      if (node.scrollHeight > node.clientHeight + 1) return node;
      node = node.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function findShortNavigationButton(container) {
    if (!container) return null;
    const selector = "button, [role='button']";
    if (container.matches?.(selector) && visible(container)) return container;
    const direct = Array.from(container.querySelectorAll(selector)).find(visible);
    if (direct) return direct;
    if (container.shadowRoot) {
      const nested = findShortNavigationButton(container.shadowRoot);
      if (nested) return nested;
    }
    for (const element of container.querySelectorAll?.("*") || []) {
      if (element.shadowRoot) {
        const nested = findShortNavigationButton(element.shadowRoot);
        if (nested) return nested;
      }
    }
    return null;
  }

  function navigateShorts(direction, adRenderer = null) {
    const activeRenderer = adRenderer || activeShortRenderer();
    const navigationId = direction > 0 ? "#navigation-button-down" : "#navigation-button-up";
    const navigation = document.querySelector(navigationId);
    const navigationButton = findShortNavigationButton(navigation);
    if (navigationButton) {
      navigationButton.click();
      pendingShortTarget = null;
      pendingShortOrigin = null;
      pendingShortPath = location.pathname;
      return { ok: true, message: direction > 0 ? "Next Short" : "Previous Short" };
    }

    if (!activeRenderer) return { ok: false, message: direction > 0 ? "Next Short button or active Short not found." : "Previous Short button or active Short not found." };

    if (pendingShortPath !== location.pathname) {
      pendingShortTarget = null;
      pendingShortOrigin = null;
      pendingShortPath = location.pathname;
    }
    const baseRenderer = !adRenderer && pendingShortTarget?.isConnected && pendingShortOrigin === activeRenderer && pendingShortTarget !== activeRenderer
      ? pendingShortTarget
      : activeRenderer;
    const target = nextShortTarget(baseRenderer, direction);
    if (target?.scrollIntoView) {
      target.scrollIntoView({ block: "start", behavior: "instant" });
      pendingShortTarget = target;
      pendingShortOrigin = activeRenderer;
      return { ok: true, message: direction > 0 ? "Next Short" : "Previous Short" };
    }

    if (adRenderer) return { ok: false, message: "No next Short is ready." };

    const feed = scrollableFeed(activeRenderer);
    const distance = Math.max(1, Math.round((feed.clientHeight || globalThis.innerHeight || 0) * 0.9));
    const previousTop = feed.scrollTop;
    feed.scrollTop = Math.max(0, previousTop + direction * distance);
    if (feed.scrollTop === previousTop) return { ok: false, message: direction > 0 ? "No next Short is available." : "No previous Short is available." };
    pendingShortTarget = null;
    pendingShortOrigin = null;
    return { ok: true, message: direction > 0 ? "Next Short" : "Previous Short" };
  }

  function navigateVideo(action) {
    const selector = action === "nextVideo" ? ".ytp-next-button" : ".ytp-prev-button";
    const button = document.querySelector(`ytd-player #movie_player ${selector}`) || document.querySelector(selector);
    if (!button || button.disabled || button.getAttribute?.("aria-disabled") === "true") {
      return { ok: false, message: action === "nextVideo" ? "No next video is available." : "Previous video is unavailable here." };
    }
    button.click();
    return { ok: true, message: action === "nextVideo" ? "Next video" : "Previous video" };
  }

  function navigateRecommendation(index) {
    if (isShortsPage()) return { ok: false, message: "Right-side recommendations are not available in Shorts." };
    const rail = document.querySelector("#related, ytd-watch-next-secondary-results-renderer");
    if (rail && globalThis.RevaaVideoIndex) return globalThis.RevaaVideoIndex.selectVideoByIndex(index, rail);
    return navigateResult(index, "right");
  }

  function pageType() {
    if (isShortsPage()) return "shorts";
    if (/^\/watch(?:\/|\?|$)/.test(location.pathname)) return "watch";
    if (/^\/results(?:\/|\?|$)/.test(location.pathname)) return "search";
    if (/^\/playlist(?:\/|\?|$)/.test(location.pathname)) return "playlist";
    return location.pathname === "/" ? "home" : "other";
  }

  function navigateTo(path) {
    if (typeof path !== "string" || !path.startsWith("/")) return { ok: false, message: "Invalid YouTube destination." };
    const url = `https://www.youtube.com${path}`;
    if (typeof location.assign === "function") location.assign(url);
    else location.href = url;
    return { ok: true, message: `Opening ${path === "/" ? "YouTube home" : path}` };
  }

  function openSearch() {
    const input = document.querySelector("#search-input, input[name='search_query']");
    if (!input) return { ok: false, message: "YouTube search is not available on this page." };
    input.focus();
    return { ok: true, message: "Search is ready." };
  }

  async function openVoiceSearch() {
    const dialog = () => [...document.querySelectorAll('ytd-voice-search-dialog-renderer, tp-yt-paper-dialog')].find(element =>
      visible(element) && (element.matches('ytd-voice-search-dialog-renderer') || element.querySelector('ytd-voice-search-dialog-renderer')));
    if (dialog()) return { ok: true, verified: true, message: 'YouTube voice search is already open.' };
    const controls = [...document.querySelectorAll('button, [role="button"]')].filter(element =>
      visible(element) && /^(search with your voice|voice search|search by voice)$/i.test((element.getAttribute('aria-label') || element.getAttribute('title') || '').trim()));
    if (controls.length !== 1) return { ok: false, message: 'A unique YouTube voice search button was not found.' };
    controls[0].click();
    for (let i = 0; i < 12; i++) {
      if (dialog()) return { ok: true, verified: true, message: 'YouTube voice search opened. Speak your search.' };
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return { ok: false, message: 'YouTube voice search did not open. Check microphone permission or activate the mic button manually.' };
  }

  function searchYouTube(query) {
    const value = String(query || "").trim();
    if (!value) return { ok: false, message: "Say what you want to search for." };
    return navigateTo(`/results?search_query=${encodeURIComponent(value)}`);
  }

  function visible(element) {
    return !!element?.isConnected && !element.disabled && element.getAttribute?.("aria-disabled") !== "true" && (!element.getClientRects || element.getClientRects().length > 0);
  }

  function setFullscreen(action) {
    return globalThis.RevaaPlayerEngine.execute(action);
  }

  function labeledControls(root = document) {
    return Array.from(root.querySelectorAll?.("button, [role='button'], ytd-button-renderer, tp-yt-paper-button") || [])
      .filter(visible);
  }

  function scrollPage({ direction, pixels = 500, screens = 0, edge = "" }) {
    const behavior = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    const viewport = globalThis.innerHeight || 800;
    const distance = screens ? viewport * screens : Math.max(0, pixels);
    if (edge) {
      if (typeof window.scrollTo !== "function") return { ok: false, message: "Page scrolling is unavailable." };
      window.scrollTo({ top: edge === "top" ? 0 : document.documentElement.scrollHeight, behavior });
      return { ok: true, message: edge === "top" ? "Scrolled to the top." : "Scrolled to the bottom." };
    }
    if (typeof window.scrollBy !== "function") return { ok: false, message: "Page scrolling is unavailable." };
    window.scrollBy({ top: direction === "up" ? -distance : distance, behavior });
    return { ok: true, message: `Scrolled ${direction} ${Math.round(distance)} pixels.` };
  }

  function scrollToTarget(target) {
    const selectors = {
      comments: ["#comments"],
      description: ["#description-inline-expander", "#description"],
      recommendations: ["#related", "#secondary"]
    }[target] || [];
    const element = selectors.map((selector) => document.querySelector(selector)).find(visible);
    if (!element) return { ok: false, message: `The ${target} section is not available on this page.` };
    element.scrollIntoView({ block: "start", behavior: "instant" });
    return { ok: true, message: `Opened ${target}.` };
  }

  function captions(enabled) {
    const button = document.querySelector(".ytp-subtitles-button");
    if (!visible(button)) return { ok: false, message: "Captions are unavailable for this video." };
    const active = button.getAttribute?.("aria-pressed") === "true" || button.classList?.contains("ytp-button-active");
    if (enabled !== "toggle" && active === enabled) return { ok: true, message: enabled ? "Captions are already on." : "Captions are already off." };
    button.click();
    return { ok: true, message: enabled === "toggle" ? "Caption toggle requested." : `Captions turned ${enabled ? "on" : "off"}.` };
  }

  function playerMenuItem(label) {
    const settings = document.querySelector(".ytp-settings-button");
    if (!visible(settings)) return { ok: false, message: "Player settings are unavailable." };
    if (settings.getAttribute("aria-expanded") !== "true" && !visible(document.querySelector(".ytp-settings-menu"))) settings.click();
    const items = Array.from(document.querySelectorAll(".ytp-settings-menu .ytp-menuitem")).filter(visible);
    const item = items.find((element) => `${element.getAttribute?.("aria-label") || ""} ${element.textContent || ""}`.trim().toLowerCase().includes(label.toLowerCase()));
    if (!item) return { ok: false, message: `${label} is not available in player settings.` };
    item.click();
    return { ok: true, item };
  }

  function setCaptionLanguage(language) {
    const menu = playerMenuItem("subtitles");
    if (!menu.ok) return menu;
    const option = Array.from(document.querySelectorAll(".ytp-menuitem, [role='menuitem']"))
      .find((element) => visible(element) && (element.textContent || "").toLowerCase().includes(language.toLowerCase()));
    if (!option) return { ok: false, message: `${language} subtitles are not available.` };
    option.click();
    return { ok: true, message: `${language} subtitles selected.` };
  }

  function setQuality(quality) {
    const menu = playerMenuItem("quality");
    if (!menu.ok) return menu;
    const options = Array.from(document.querySelectorAll(".ytp-menuitem, [role='menuitem']")).filter(visible);
    const option = options.find((element) => {
      const label = `${element.getAttribute?.("aria-label") || ""} ${element.textContent || ""}`.toLowerCase();
      return quality === "auto" ? label.includes("auto") : label.includes(quality.toLowerCase());
    });
    if (!option) return { ok: false, message: `Quality ${quality} is not available.` };
    option.click();
    const selected = option.getAttribute?.("aria-checked") === "true" || option.getAttribute?.("aria-selected") === "true";
    return selected ? { ok: true, message: `Quality ${quality} selected.` } : { ok: false, message: `Requested ${quality}, but YouTube did not expose a verifiable selected quality.` };
  }

  function changeQuality(direction) {
    const menu = playerMenuItem("quality");
    if (!menu.ok) return menu;
    const options = Array.from(document.querySelectorAll(".ytp-settings-menu .ytp-menuitem")).filter(visible)
      .map((element) => {
        const label = `${element.getAttribute?.("aria-label") || ""} ${element.textContent || ""}`.trim();
        return { element, label, resolution: Number(label.match(/\b(\d+)p/i)?.[1] || 0) };
      });
    const selectedOption = options.find(({ element }) => element.getAttribute?.("aria-checked") === "true" ||
      element.getAttribute?.("aria-selected") === "true");
    if (!selectedOption?.resolution) return { ok: false, message: "Choose a fixed quality before requesting a higher or lower one." };
    const resolutions = options.filter(({ label, resolution }) => resolution > 0 && !/\bauto\b/i.test(label))
      .sort((a, b) => a.resolution - b.resolution);
    const next = direction > 0
      ? resolutions.find(({ resolution }) => resolution > selectedOption.resolution)
      : resolutions.findLast(({ resolution }) => resolution < selectedOption.resolution);
    if (!next) return { ok: false, message: "No adjacent quality option is available." };
    next.element.click();
    const selected = next.element.getAttribute?.("aria-checked") === "true" || next.element.getAttribute?.("aria-selected") === "true";
    return selected ? { ok: true, message: `Quality changed to ${next.label}.` } : { ok: false, message: "YouTube did not expose a verifiable selected quality." };
  }

  function togglePlaylistControl(id, label, mode = "toggle") {
    const button = document.querySelector(`#${id}`) || labeledControls().find((element) => `${element.getAttribute?.("aria-label") || ""} ${element.textContent || ""}`.toLowerCase().includes(label.toLowerCase()));
    if (!visible(button)) return { ok: false, message: `${label} is unavailable outside a compatible playlist.` };
    const pressed = button.getAttribute?.("aria-pressed") === "true" || button.getAttribute?.("aria-checked") === "true";
    const shouldEnable = mode === "on" ? true : mode === "off" ? false : !pressed;
    if (pressed === shouldEnable) return { ok: true, message: `${label} is already ${shouldEnable ? "on" : "off"}.` };
    button.click();
    const nowPressed = button.getAttribute?.("aria-pressed") === "true" || button.getAttribute?.("aria-checked") === "true";
    return nowPressed === shouldEnable
      ? { ok: true, message: `${label} turned ${shouldEnable ? "on" : "off"}.` }
      : { ok: false, message: `YouTube did not confirm ${label.toLowerCase()} state.` };
  }

  function setTheaterMode(enabled) {
    const button = document.querySelector(".ytp-size-button");
    if (!visible(button)) return { ok: false, message: "Theater mode is unavailable." };
    const label = `${button.getAttribute?.("aria-label") || ""} ${button.getAttribute?.("title") || ""}`.toLowerCase();
    const active = /default view|exit theater/.test(label);
    if (active === enabled) return { ok: true, message: `Theater mode is already ${enabled ? "on" : "off"}.` };
    if (!/theater|default view/.test(label)) return { ok: false, message: "Could not identify YouTube's theater-mode control." };
    button.click();
    const nextLabel = `${button.getAttribute?.("aria-label") || ""} ${button.getAttribute?.("title") || ""}`.toLowerCase();
    const verified = /default view|exit theater/.test(nextLabel) === enabled;
    return verified ? { ok: true, message: `Theater mode ${enabled ? "enabled" : "disabled"}.` } : { ok: false, message: "Theater mode changed, but YouTube did not expose a verifiable state." };
  }

  async function setMiniPlayer(mode) {
    const active = () => !!document.querySelector('#movie_player.ytp-player-minimized, ytd-miniplayer[active]');
    const enabled = mode === 'toggle' ? !active() : mode === 'enter';
    if (active() === enabled) return { ok: true, verified: true, message: `Mini player is already ${enabled ? 'on' : 'off'}.` };
    if (enabled) return RevaaPlayerEngine.execute('enterMiniPlayer');
    const button = document.querySelector('.ytp-miniplayer-expand-watch-page-button');
    if (!visible(button)) return { ok: false, message: 'Mini player control is unavailable for this video.' };
    button.click();
    const verified = await RevaaPlayerEngine.waitFor(() => active() === enabled, 1200);
    return { ok: !!verified, message: verified ? `Mini player ${enabled ? 'enabled' : 'disabled'}.` : 'YouTube did not confirm mini-player state.' };
  }

  function adControl(action) {
    const selectors = {
      closeAd: [".ytp-ad-overlay-close-button"],
      hideAd: [".ytp-ad-overlay-close-button"],
      reportAd: [".ytp-ad-button-icon", "button[aria-label*='Report ad']"],
      openAdInfo: [".ytp-ad-info-icon", "button[aria-label*='Ad information']"]
    }[action] || [];
    const button = selectors.map((selector) => document.querySelector(selector)).find(visible);
    if (!button) {
      return { ok: false, message: "That ad control is not available right now." };
    }
    button.click();
    return action === "reportAd"
      ? { ok: true, message: "Opened YouTube's ad reporting control. Review and confirm in YouTube." }
      : { ok: true, message: action === "openAdInfo" ? "Opened ad information." : "Ad control activated." };
  }

  function navigateResult(index, mode = "auto") {
    const page = pageType();
    if (mode === "search" && page !== "search") return { ok: false, message: "Open YouTube search results first." };
    if (globalThis.RevaaVideoIndex && mode !== "right") return globalThis.RevaaVideoIndex.selectVideoByIndex(index);
    const search = mode === "search" || (mode === "auto" && page === "search");
    if (mode === "right" && page === "shorts") return { ok: false, message: "Right-side recommendations are not available in Shorts." };
    const selector = search
      ? "ytd-video-renderer, ytd-video-with-context-renderer"
      : page === "playlist" && mode === "auto"
        ? "ytd-playlist-video-renderer"
        : mode === "right" || page === "watch"
          ? "#secondary #related ytd-compact-video-renderer, ytd-watch-next-secondary-results-renderer ytd-compact-video-renderer, #secondary #related ytd-rich-item-renderer"
          : "ytd-rich-item-renderer";
    const candidates = Array.from(document.querySelectorAll(selector)).filter((item) => {
      if (!visible(item) || item.matches?.("ytd-ad-slot-renderer, .ytd-ad-slot-renderer, ytd-promoted-sparkles-text-search-renderer")) return false;
      if (item.querySelector?.("ytd-ad-slot-renderer, .ytd-promoted-sparkles-text-search-renderer, [aria-label*='Sponsored']")) return false;
      return !!item.querySelector?.("a#thumbnail, a#video-title, a[href*='/watch']");
    });
    const candidate = candidates[index - 1];
    if (!candidate) return { ok: false, message: `Video ${index} is not available in the ${search ? "search results" : "recommendation list"}.` };
    const link = candidate.querySelector("a#thumbnail, a#video-title, a[href*='/watch']");
    const href = link?.href || link?.getAttribute?.("href") || "";
    if (!href || !/\/watch(?:\?|\/)/.test(href) && !/\/shorts\//.test(href)) return { ok: false, message: "The selected result is not a video link." };
    link.click();
    const source = search ? "search results" : page === "playlist" ? "playlist" : page === "home" ? "home" : "recommendations";
    return { ok: true, message: `Opened video ${index} from ${source}.` };
  }

  function accountAction(action) {
    const labels = {
      likeVideo: /^(?:like this video|like video|like)(?:\b|$)/i,
      unlikeVideo: /^(?:unlike|remove like)(?:\b|$)/i,
      subscribe: /^subscribe(?:\b|$)/i,
      unsubscribe: /^(?:unsubscribe|subscribed)(?:\b|$)/i,
      openChannel: /channel/i,
      openNotifications: /notifications/i,
      openProfileMenu: /account menu|profile menu/i,
      sortComments: /sort by/i
    };
    const scope = action === "openChannel" ? (isShortsPage() ? activeShortRenderer() : document.querySelector("ytd-watch-metadata #owner") || document.querySelector("#owner")) : document;
    if (action === "likeVideo" || action === "unlikeVideo") {
      const controls = labeledControls(scope);
      const control = controls.find((element) => labels[action].test(element.getAttribute?.("aria-label") || "")) ||
        controls.find((element) => labels.likeVideo.test(element.getAttribute?.("aria-label") || ""));
      if (!control) return { ok: false, message: "Like controls are unavailable." };
      const pressed = control.getAttribute("aria-pressed");
      const desired = action === "likeVideo";
      if (pressed === String(desired)) return { ok: true, message: desired ? "Video is already liked." : "Video is already unliked." };
      if (pressed === null && !labels[action].test(control.getAttribute("aria-label") || "")) {
        return { ok: false, message: "YouTube did not expose the current like state." };
      }
      control.click();
      return { ok: true, verified: false, message: desired ? "Requested to like the video." : "Requested to remove the like." };
    }
    if (action === "subscribe" || action === "unsubscribe") {
      const scopeNode = document.querySelector("ytd-subscribe-button-renderer") || document;
      const control = labeledControls(scopeNode).find((element) =>
        [element.getAttribute?.("aria-label"), element.textContent].some((text) => labels[action].test((text || "").trim())));
      if (!control) return { ok: false, message: `${action === "subscribe" ? "Subscribe" : "Unsubscribe"} control is unavailable.` };
      control.click();
      return { ok: true, message: action === "subscribe" ? "Subscribe control activated." : "Unsubscribe control activated." };
    }
    if (action === "openChannel") {
      const link = scope?.querySelector?.("a[href^='/@'], a[href^='/channel/'], a[href^='/c/']");
      if (!visible(link)) return { ok: false, message: "The channel link is unavailable." };
      link.click();
      return { ok: true, verified: false, message: "Opening the current video’s channel." };
    }
    const control = labeledControls(scope).find((element) => labels[action]?.test(`${element.getAttribute?.("aria-label") || ""} ${element.textContent || ""}`));
    if (!control) return { ok: false, message: "That YouTube control is unavailable." };
    control.click();
    return { ok: true, message: "YouTube control opened." };
  }

  function playerSettings(open) {
    const button = document.querySelector(".ytp-settings-button");
    if (!visible(button)) return { ok: false, message: "Player settings are unavailable." };
    const isOpen = button.getAttribute?.("aria-expanded") === "true" || visible(document.querySelector(".ytp-settings-menu"));
    if (isOpen === open) return { ok: true, message: open ? "Settings are already open." : "Settings are already closed." };
    button.click();
    return { ok: true, message: open ? "Opened player settings." : "Closed player settings." };
  }

  function setAmbientMode(enabled) {
    const menu = playerSettings(true);
    if (!menu.ok) return menu;
    const option = Array.from(document.querySelectorAll(".ytp-settings-menu [aria-checked]"))
      .find((element) => visible(element) && /ambient mode/i.test(element.textContent || element.getAttribute("aria-label") || ""));
    if (!option) return { ok: false, message: "Ambient mode is unavailable for this player." };
    if ((option.getAttribute("aria-checked") === "true") === enabled) {
      return { ok: true, message: `Ambient mode is already ${enabled ? "on" : "off"}.` };
    }
    option.click();
    return { ok: option.getAttribute("aria-checked") === String(enabled), message: `Requested ambient mode ${enabled ? "on" : "off"}.` };
  }

  function setPlayerControls(show) {
    const player = currentVideo()?.closest(".html5-video-player");
    if (!player || !player.querySelector(".ytp-chrome-top, .ytp-chrome-bottom")) {
      return { ok: false, message: "Player control bars are unavailable here." };
    }
    const styleId = "revaa-hidden-player-controls";
    if (!show && !document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = ".revaa-hide-bars :is(.ytp-chrome-top, .ytp-chrome-bottom) { visibility: hidden !important; }";
      document.head.append(style);
    }
    player.classList.toggle("revaa-hide-bars", !show);
    return { ok: true, message: `Player control bars ${show ? "shown" : "hidden"}.` };
  }

  async function browserFullscreenFallback(action = "browserFullscreen") {
    try {
      return await chrome.runtime.sendMessage({ type: "REVA_BROWSER_ACTION", command: { action } });
    } catch (error) {
      return { ok: false, message: error?.message || "Chrome window fullscreen is unavailable." };
    }
  }

  let seekAnimationTimer;
  let activeSeekHost;
  function showSeekAnimation(video, direction, seconds) {
    const player = video.closest?.('.html5-video-player');
    if (!player || !Number.isFinite(seconds) || seconds < 0.5) return;
    try {
      let host = player.querySelector(':scope > .revaa-seek-animation');
      if (!host) {
        host = document.createElement('div'); host.className = 'revaa-seek-animation';
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText = 'position:absolute;inset:0;z-index:60;pointer-events:none;overflow:hidden';
        const root = host.attachShadow({ mode: 'closed' });
        const style = document.createElement('style');
        style.textContent = `:host{pointer-events:none}.effect{position:absolute;top:50%;display:grid;place-items:center;gap:3px;width:112px;height:112px;margin-top:-56px;border-radius:50%;background:#000a;color:white;font:600 16px/1.2 system-ui,sans-serif;text-shadow:0 1px 3px #000;animation:revaa-seek .8s ease-out both}.forward{right:16%}.rewind{left:16%}.arrows{font-size:28px;letter-spacing:2px}@keyframes revaa-seek{0%{opacity:0;transform:scale(.75)}25%{opacity:1;transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1.06)}}@media(prefers-reduced-motion:reduce){.effect{animation:none}}`;
        const effect = document.createElement('div'); effect.className = 'effect';
        const arrows = document.createElement('span'); arrows.className = 'arrows';
        const label = document.createElement('span');
        effect.append(arrows, label); root.append(style, effect); player.append(host);
        host.revaaEffect = { effect, arrows, label };
      }
      const { effect, arrows, label } = host.revaaEffect;
      effect.className = `effect ${direction}`;
      arrows.textContent = direction === 'forward' ? '»' : '«';
      label.textContent = `${Math.round(seconds)} seconds`;
      effect.style.animation = 'none'; void effect.offsetWidth; effect.style.animation = '';
      if (activeSeekHost && activeSeekHost !== host) activeSeekHost.hidden = true;
      activeSeekHost = host; host.hidden = false; clearTimeout(seekAnimationTimer);
      seekAnimationTimer = setTimeout(() => { host.hidden = true; }, 850);
    } catch { /* The visual effect must never block playback. */ }
  }

  async function execute(command) {
    const action = command.action;
    if (action === "skipAd") return globalThis.RevaaPlayerEngine.execute(action);
    if (action === "enterFullscreen" || action === "fullscreen" || action === "exitFullscreen") return setFullscreen(action);
    if (action === "navigateTo") return navigateTo(command.path);
    if (action === "searchYouTube") return searchYouTube(command.query);
    if (action === "gestureVoiceSearch" || (action === "openSearch" && command.voiceSearch)) return openVoiceSearch();
    if (action === "openSearch") return openSearch();
    if (action === "openRecommendation") return navigateRecommendation(command.index);
    if (action === "openSearchResult") return navigateResult(command.index, "search");
    if (action === "selectVideo") return navigateResult(command.index, "auto");
    if (action === "closeAd" || action === "hideAd" || action === "reportAd" || action === "openAdInfo") return adControl(action);
    if (action === "scrollPage") return scrollPage(command);
    if (action === "scrollTo") return scrollPage({ edge: command.edge });
    if (action === "scrollTarget") return scrollToTarget(command.target);
    if (action === "description") {
      const selector = command.expanded ? "#description-inline-expander #expand, #description #expand" : "#description-inline-expander #collapse, #description #collapse";
      const control = document.querySelector(selector);
      if (!visible(control)) return { ok: false, message: "Description controls are unavailable." };
      control.click();
      return scrollToTarget("description");
    }
    if (action === "setCaptions") return captions(command.enabled);
    if (action === "setCaptionLanguage") return setCaptionLanguage(command.language);
    if (action === "setQuality") return setQuality(command.quality);
    if (action === "changeQuality") return changeQuality(command.direction);
    if (action === "shufflePlaylist") return togglePlaylistControl("shuffle", "Shuffle");
    if (action === "repeatPlaylist") return togglePlaylistControl("repeat", "Repeat", command.mode);
    if (action === "addToQueue") {
      const menu = document.querySelector("ytd-menu-popup-renderer");
      const option = menu && Array.from(menu.querySelectorAll("ytd-menu-service-item-renderer, [role='menuitem']"))
        .find((element) => visible(element) && /^add to queue$/i.test((element.getAttribute("aria-label") || element.textContent || "").trim()));
      if (!option) return { ok: false, message: "Open the video’s YouTube menu and look for Add to queue." };
      option.click();
      return { ok: true, verified: false, message: "Requested to add the video to the queue." };
    }
    if (["likeVideo", "unlikeVideo", "subscribe", "unsubscribe", "openChannel", "openNotifications", "openProfileMenu", "sortComments"].includes(action)) return accountAction(action);
    if (action === "playerSettings") return playerSettings(command.open);
    if (action === "ambientMode") return setAmbientMode(command.enabled);
    if (action === "playerControls") return setPlayerControls(command.visible);
    if (action === "slideDown") return isShortsPage() ? navigateShorts(1) : scrollPage({ direction: "down", pixels: 500 });
    if (action === "slideUp") return isShortsPage() ? navigateShorts(-1) : scrollPage({ direction: "up", pixels: 300 });
    if (action === "theaterMode") return setTheaterMode(command.enabled);
    if (action === "miniPlayer") return setMiniPlayer(command.mode);
    if (action === "toggleFullscreen") {
      const state = globalThis.RevaaPlayerDOM.probe('enterFullscreen');
      if (state.missing || state.blocked) return { ok: false, message: 'Player fullscreen state is unavailable.' };
      return setFullscreen(state.fullscreen ? 'exitFullscreen' : 'enterFullscreen');
    }
    if (["nextShort", "previousShort", "nextVideo", "previousVideo"].includes(action)) {
      const isNext = action === "nextShort" || action === "nextVideo";
      const isLegacyShort = action === "nextShort" || action === "previousShort";
      if (isLegacyShort && !isShortsPage()) return { ok: false, message: "Open a YouTube Short first." };
      if (isShortsPage()) return navigateShorts(isNext ? 1 : -1);
      if (action === "previousVideo" && command.mode !== "playlist" && globalThis.RevaaPlaybackHistory) {
        return globalThis.RevaaPlaybackHistory.goToPrevious();
      }
      return navigateVideo(action === "nextVideo" || action === "nextShort" ? "nextVideo" : "previousVideo");
    }
    const video = currentVideo();
    if (!video) return { ok: false, message: isShortsPage() ? "The active Short is not ready." : "YouTube video is not ready." };
    try {
      switch (action) {
        case "pause": video.pause(); return { ok: video.paused, verified: true, message: video.paused ? "Paused" : "Could not pause" };
        case "play": await video.play(); return { ok: !video.paused, verified: true, message: !video.paused ? "Playing" : "Playback did not start" };
        case "mute": video.muted = true; return { ok: video.muted, verified: true, message: "Muted" };
        case "unmute": video.muted = false; return { ok: !video.muted, verified: true, message: "Unmuted" };
        case "setVolume": video.volume = clamp(Number(command.volume) / 100, 0, 1); return { ok: video.volume === clamp(Number(command.volume) / 100, 0, 1), message: `Volume ${Math.round(video.volume * 100)}%` };
        case "volumeUp": video.volume = clamp(video.volume + (Number(command.amount) || 0.1), 0, 1); return { ok: true, message: `Volume ${Math.round(video.volume * 100)}%` };
        case "volumeDown": video.volume = clamp(video.volume - (Number(command.amount) || 0.1), 0, 1); return { ok: true, message: `Volume ${Math.round(video.volume * 100)}%` };
        case "forward": case "rewind": case "seekTo": case "seekPercent": case "restart": {
          const before = video.currentTime;
          const result = await globalThis.RevaaMedia.seek(video, command);
          if (result.ok && (action === 'forward' || action === 'rewind')) {
            const moved = action === 'forward' ? video.currentTime - before : before - video.currentTime;
            showSeekAnimation(video, action, moved);
          }
          return result;
        }
        case "faster": video.playbackRate = clamp(video.playbackRate + 0.25, 0.25, 3); return { ok: true, message: `Speed ${video.playbackRate}x` };
        case "slower": video.playbackRate = clamp(video.playbackRate - 0.25, 0.25, 3); return { ok: true, message: `Speed ${video.playbackRate}x` };
        case "normalSpeed": video.playbackRate = 1; return { ok: true, message: "Normal speed" };
        case "setPlaybackSpeed": video.playbackRate = clamp(Number(command.speed), 0.25, 3); return { ok: video.playbackRate === Number(command.speed), message: `Speed ${video.playbackRate}x` };
        default: return { ok: false, message: "Command not supported." };
      }
    } catch (error) {
      if (action === "fullscreen") {
        const fallback = await browserFullscreenFallback();
        if (fallback?.ok) return fallback;
      }
      return { ok: false, message: action === "play" ? "Playback was blocked by the browser or YouTube." : `Could not ${action}: ${error.message || "action failed"}` };
    }
  }
  globalThis.RevaaYouTube = {
    execute, currentVideo, isShortsPage, navigateRecommendation,
    advancePastShortAd: (renderer) => navigateShorts(1, renderer),
  };
  if (typeof module !== "undefined" && module.exports) module.exports = globalThis.RevaaYouTube;
})();
