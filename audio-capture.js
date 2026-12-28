(() => {
  function buildConstraints(settings, echoCancellation) {
    const audio = {
      echoCancellation,
      noiseSuppression: settings.noiseSuppression !== false,
      autoGainControl: settings.autoGainControl !== false,
      channelCount: { ideal: 1 }
    };
    if (settings.micId && settings.micId !== "default") {
      audio.deviceId = { exact: settings.micId };
    }
    return { audio, video: false };
  }

  function canRetryDevice(error) {
    return error?.name === "NotFoundError" ||
      (error?.name === "OverconstrainedError" && error.constraint === "deviceId");
  }

  function canRetryEcho(error) {
    return error?.name === "TypeError" || error?.name === "NotSupportedError" ||
      (error?.name === "OverconstrainedError" && (!error.constraint || error.constraint === "echoCancellation"));
  }

  async function open(mediaDevices, settings = {}) {
    if (!mediaDevices?.getUserMedia) throw new Error("Microphone capture is not supported in this browser.");
    const echoModes = settings.echoCancellation === false ? [false] : ["all", true];
    let lastError;

    for (let index = 0; index < echoModes.length; index++) {
      const echoCancellation = echoModes[index];
      let stream;
      let microphoneFallback = false;
      try {
        try {
          stream = await mediaDevices.getUserMedia(buildConstraints(settings, echoCancellation));
        } catch (error) {
          if (!settings.micId || settings.micId === "default" || !canRetryDevice(error)) throw error;
          microphoneFallback = true;
          stream = await mediaDevices.getUserMedia(buildConstraints({ ...settings, micId: "default" }, echoCancellation));
        }

        const track = stream.getAudioTracks()[0];
        if (!track) {
          for (const streamTrack of stream.getTracks()) streamTrack.stop();
          throw new Error("No microphone audio track is available.");
        }

        const actualSettings = typeof track.getSettings === "function" ? track.getSettings() : {};
        if (echoCancellation === "all" && actualSettings.echoCancellation === false && index + 1 < echoModes.length) {
          for (const streamTrack of stream.getTracks()) streamTrack.stop();
          continue;
        }
        return { stream, track, settings: actualSettings, requestedEchoCancellation: echoCancellation, microphoneFallback };
      } catch (error) {
        lastError = error;
        if (echoCancellation !== "all" || !canRetryEcho(error) || index + 1 >= echoModes.length) throw error;
      }
    }

    throw lastError || new Error("Could not capture microphone audio.");
  }

  const api = { buildConstraints, open };
  globalThis.RevaaAudioCapture = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();