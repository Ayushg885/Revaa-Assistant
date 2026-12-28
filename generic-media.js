(() => {
  if (globalThis.RevaaMedia) return;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function documents(root = document, found = []) {
    found.push(root);
    for (const frame of root.querySelectorAll('iframe')) {
      try { if (frame.contentDocument) documents(frame.contentDocument, found); } catch { /* Cross-origin frames are inaccessible here. */ }
    }
    return found;
  }
  function videos() {
    return documents().flatMap((doc) => [...doc.querySelectorAll("video,audio")]).filter((media) => {
      const style = media.ownerDocument.defaultView.getComputedStyle(media);
      return media.isConnected && style.display !== "none" && style.visibility !== "hidden" && media.getClientRects().length;
    });
  }
  function current() {
    const list = videos();
    return list.find((media) => !media.paused && !media.ended) ||
      list.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))[0] || null;
  }
  async function seek(media, command) {
    const time = media.currentTime;
    const duration = media.duration;
    const finite = Number.isFinite(duration) && duration > 0;
    const ranges = media.seekable;
    const hasRange = ranges?.length > 0;
    if (!finite && !hasRange) return { ok: false, message: "The media is still loading or cannot be seeked." };
    const from = finite ? 0 : ranges.start(0);
    const to = finite ? duration : ranges.end(ranges.length - 1);
    const requested = {
      forward: () => time + (Number(command.seconds) || 10),
      rewind: () => time - (Number(command.seconds) || 10),
      seekTo: () => command.edge === "end" ? Math.max(from, to - 0.25) : Number(command.seconds) || 0,
      seekPercent: () => from + (to - from) * clamp(Number(command.percent) || 0, 0, 100) / 100,
      restart: () => from,
    }[command.action]();
    const target = clamp(requested, from, to);
    if (Math.abs(time - target) > 0.05) {
      await new Promise((resolve, reject) => {
        const done = () => {
          clearTimeout(timer);
          media.removeEventListener("seeked", done);
          resolve();
        };
        const timer = setTimeout(done, 1800);
        media.addEventListener("seeked", done, { once: true });
        try { media.currentTime = target; }
        catch (error) {
          clearTimeout(timer);
          media.removeEventListener("seeked", done);
          reject(error);
          return;
        }
        if (!media.seeking && Math.abs(media.currentTime - target) <= 0.1) done();
      });
    }
    if (Math.abs(media.currentTime - target) > 0.75) return { ok: false, message: "The player did not reach the requested time." };
    if (command.action === "restart") {
      await media.play();
      return { ok: !media.paused, verified: true, message: media.paused ? "Playback did not restart." : "Restarted media." };
    }
    return { ok: true, message: `Jumped to ${Math.round(media.currentTime)} seconds.` };
  }
  async function execute(command) {
    if (command.action === "skipAd") {
      const controls = documents().flatMap((doc) => [...doc.querySelectorAll("button, [role='button']")]).filter((element) =>
        element.getClientRects().length && !element.disabled && element.getAttribute("aria-disabled") !== "true" &&
        /^(skip (ad|ads|advertisement)|skip advertisement)$/i.test((element.getAttribute("aria-label") || element.textContent || "").trim()));
      if (controls.length !== 1) return { ok: false, message: "No unique visible skip-ad control was found." };
      controls[0].click();
      return { ok: true, verified: false, message: "Requested ad skip." };
    }
    if (command.action === "nextVideo" || command.action === "previousVideo") {
      const next = command.action === "nextVideo";
      const label = next ? /^next (video|episode|track|song)$/i : /^(previous|prev) (video|episode|track|song)$/i;
      const controls = documents().flatMap((doc) => [...doc.querySelectorAll("a[href], button, [role='button']")]).filter((element) =>
        element.getClientRects().length && !element.disabled && element.getAttribute("aria-disabled") !== "true" &&
        label.test((element.getAttribute("aria-label") || element.textContent || "").trim()));
      if (controls.length !== 1) return { ok: false, message: "This site does not expose a unique next or previous media control." };
      controls[0].click();
      return { ok: true, verified: false, message: `Requested the ${next ? "next" : "previous"} media item.` };
    }
    const media = current();
    if (!media) return { ok: false, message: "No visible audio or video player was found on this page." };
    try {
      switch (command.action) {
        case "fullscreen": case "exitFullscreen": case "toggleFullscreen": {
          const doc = media.ownerDocument;
          const active = !!doc.fullscreenElement;
          const enter = command.action === "fullscreen" || (command.action === "toggleFullscreen" && !active);
          if (enter && !active) await media.requestFullscreen();
          if (!enter && active) await doc.exitFullscreen();
          const reached = !!doc.fullscreenElement === enter;
          return { ok: reached, verified: true, message: reached ? (enter ? "Fullscreen on." : "Fullscreen off.") : "The player did not change fullscreen state." };
        }
        case "miniPlayer": {
          const doc = media.ownerDocument;
          if (!doc.pictureInPictureElement) await media.requestPictureInPicture();
          const active = doc.pictureInPictureElement === media;
          return { ok: active, verified: true, message: active ? "Picture-in-picture on." : "Picture-in-picture is unavailable." };
        }
        case "play": await media.play(); return { ok: !media.paused, verified: true, message: media.paused ? "Playback did not start." : "Playing media." };
        case "pause": media.pause(); return { ok: media.paused, verified: true, message: media.paused ? "Paused media." : "Could not pause media." };
        case "mute": media.muted = true; return { ok: media.muted, verified: true, message: "Muted media." };
        case "unmute": media.muted = false; return { ok: !media.muted, verified: true, message: "Unmuted media." };
        case "setVolume": media.volume = clamp(Number(command.volume) / 100, 0, 1); return { ok: true, message: `Volume ${Math.round(media.volume * 100)}%.` };
        case "volumeUp": media.volume = clamp(media.volume + (Number(command.amount) || 0.1), 0, 1); return { ok: true, message: `Volume ${Math.round(media.volume * 100)}%.` };
        case "volumeDown": media.volume = clamp(media.volume - (Number(command.amount) || 0.1), 0, 1); return { ok: true, message: `Volume ${Math.round(media.volume * 100)}%.` };
        case "forward": case "rewind": case "seekTo": case "seekPercent": case "restart":
          return await seek(media, command);
        case "setCaptions":
        case "setCaptionLanguage": {
          const tracks = Array.from(media.textTracks || []).filter((track) => ["captions", "subtitles"].includes(track.kind));
          if (!tracks.length) return { ok: false, message: "Captions are unavailable for this media." };
          const showing = tracks.find((track) => track.mode === "showing");
          const enable = command.enabled === "toggle" ? !showing : command.enabled !== false;
          const track = command.language
            ? tracks.find((item) => item.language.split("-")[0] === (command.language === "Hindi" ? "hi" : "en") ||
              item.label.toLowerCase().includes(command.language.toLowerCase()))
            : showing || tracks[0];
          if (enable && !track) return { ok: false, message: "The requested caption language is unavailable." };
          for (const item of tracks) item.mode = enable && item === track ? "showing" : "disabled";
          return { ok: true, message: enable ? "Captions are on." : "Captions are off." };
        }
        case "faster": media.playbackRate = clamp(media.playbackRate + 0.25, 0.25, 3); return { ok: true, message: `Speed ${media.playbackRate}x.` };
        case "slower": media.playbackRate = clamp(media.playbackRate - 0.25, 0.25, 3); return { ok: true, message: `Speed ${media.playbackRate}x.` };
        case "normalSpeed": media.playbackRate = 1; return { ok: true, message: "Normal speed." };
        case "setPlaybackSpeed": media.playbackRate = clamp(Number(command.speed), 0.25, 3); return { ok: media.playbackRate === Number(command.speed), message: `Speed ${media.playbackRate}x.` };
        default: return { ok: false, message: "This media command is not supported here." };
      }
    } catch (error) { return { ok: false, message: `${command.action} failed: ${error.message || error}` }; }
  }
  globalThis.RevaaMedia = { execute, current, seek };
})();
