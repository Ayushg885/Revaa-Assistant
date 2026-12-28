// Shared, serializable probe. No caller-supplied selectors, keys or coordinates.
(() => {
  function probe(action, operation = 'snapshot') {
    const visible = el => {
      if (!el?.isConnected || el.closest('[hidden], [aria-hidden="true"]')) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 && r.width > 0 && r.height > 0;
    };
    const player = [...document.querySelectorAll('ytd-reel-video-renderer[is-active] .html5-video-player, ytd-player #movie_player, #movie_player.html5-video-player, #shorts-player')].find(visible);
    if (!player) return { missing: true, url: location.href };
    const fs = document.fullscreenElement;
    const fullscreen = !!fs && (fs === player || fs.contains(player) || player.contains(fs));
    const playerFullscreen = player.classList.contains('ytp-fullscreen');
    const ad = player.classList.contains('ad-showing') || player.hasAttribute('ad-showing') || [...player.querySelectorAll('.ytp-ad-player-overlay, .ytp-ad-text')].some(visible);
    const mini = player.classList.contains('ytp-player-minimized') || !!document.querySelector('ytd-miniplayer[active]');
    const done = action === 'enterMiniPlayer' ? mini : action === 'enterFullscreen' ? fullscreen : action === 'exitFullscreen' ? !fs && !playerFullscreen : !ad;
    const blocked = !!fs && !fullscreen || !fs && playerFullscreen || action === 'enterMiniPlayer' && fullscreen;
    const selectors = action === 'enterMiniPlayer' ? '.ytp-miniplayer-button' : action === 'skipAd' ? '.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button' : '.ytp-fullscreen-button, button[data-tooltip-target-id="ytp-fullscreen-button"]';
    const semantic = action === 'enterMiniPlayer' ? /^mini.?player(?:\s*\(i\))?$/i : action === 'skipAd' ? /^(skip(?: ad| ads)?|विज्ञापन छोड़ें)$/i : action === 'exitFullscreen' ? /exit full\s?screen|फ़ुल स्क्रीन से बाहर/i : /^(full\s?screen|enter full\s?screen|फ़ुल स्क्रीन)(?:\s*\(f\))?$/i;
    const buttons = [...player.querySelectorAll(selectors), ...player.querySelectorAll('button, [role="button"]')];
    let target = null;
    if (!blocked && !done && (action !== 'skipAd' || ad)) for (const button of buttons) {
      if (!visible(button) || button.closest('[inert]') || button.matches(':disabled') ||
          button.getAttribute('aria-disabled') === 'true' || button.classList.contains('ytp-ad-skip-button-disabled')) continue;
      const label = (button.getAttribute('aria-label') || button.getAttribute('title') || button.textContent).trim();
      if (!button.matches(selectors) && !semantic.test(label)) continue;
      const r = button.getBoundingClientRect();
      const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right), top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
      const x = (left + right) / 2, y = (top + bottom) / 2;
      if (right <= left || bottom <= top) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit !== button && !button.contains(hit)) continue;
      target = { x, y, width: innerWidth, height: innerHeight };
      if (operation === 'click') button.click();
      break;
    }
    if (operation === 'focus' && !blocked && !done) { if (!player.hasAttribute('tabindex')) player.setAttribute('tabindex', '-1'); player.focus({ preventScroll: true }); }
    return { url: location.href, epoch: performance.timeOrigin, fullscreen, playerFullscreen, mini, ad, done, blocked, target, focused: document.activeElement === player || player.contains(document.activeElement) };
  }
  globalThis.RevaaPlayerDOM = { probe };
})();