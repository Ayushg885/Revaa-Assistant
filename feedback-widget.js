(() => {
  // Chrome's PDF viewer is a protected embedded extension. Its file wrapper
  // cannot load our feedback panel and is not a controllable document.
  if (globalThis.__revaaFeedbackWidget || window !== window.top ||
      /\.pdf$/i.test(globalThis.location?.pathname || "") ||
      document.querySelector?.('embed[type="application/pdf"], object[type="application/pdf"]')) return;
  globalThis.__revaaFeedbackWidget = true;
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483646';
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `button{width:48px;height:48px;border:1px solid #ffffff80;border-radius:50%;padding:4px;background:#18162c;box-shadow:0 4px 18px #0008;cursor:pointer;display:block;margin-left:auto}button img{width:100%;height:100%;border-radius:50%}iframe{display:block;width:min(360px,calc(100vw - 36px));height:min(520px,calc(100vh - 90px));border:0;border-radius:18px;box-shadow:0 8px 35px #0008;margin-bottom:10px;background:#111322}iframe[hidden]{display:none}.command-toast{position:absolute;right:56px;bottom:5px;max-width:min(280px,calc(100vw - 105px));min-width:130px;padding:9px 12px;background:#181a2cf2;color:#fff;border:1px solid #7471a55e;border-radius:13px;box-shadow:0 4px 20px #0006;font:12px/1.35 system-ui,sans-serif;opacity:0;transform:translateY(5px) scale(.97);transition:opacity .18s ease,transform .18s ease;pointer-events:none;overflow-wrap:anywhere}.command-toast.visible{opacity:1;transform:none}.command-toast strong{display:block;font-size:11px;color:#c2b8ff;margin-bottom:2px}.command-toast[data-phase="error"] strong{color:#ffb8b8}.command-toast[data-phase="success"] strong{color:#a9efce}button.working{animation:revaa-pulse 1s ease-in-out infinite}button.success{animation:revaa-pop .32s ease-out}button.error{animation:revaa-shake .32s ease-out}@keyframes revaa-pulse{50%{box-shadow:0 0 0 7px #8d7aff55,0 4px 18px #0008}}@keyframes revaa-pop{50%{transform:scale(1.1)}}@keyframes revaa-shake{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}@media(prefers-reduced-motion:reduce){.command-toast{transition:none}button.working,button.success,button.error{animation:none}}`;
  const button = document.createElement('button'); button.type = 'button'; button.title = 'Revaa feedback'; button.setAttribute('aria-label', 'Open Revaa feedback');
  const image = document.createElement('img'); image.src = chrome.runtime.getURL('icons/revaa-48.png'); image.alt = ''; button.append(image);
  const frame = document.createElement('iframe'); frame.title = 'Revaa command feedback'; frame.hidden = true; frame.src = chrome.runtime.getURL('feedback/panel.html');
  const toast = document.createElement('div'); toast.className = 'command-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  const toastTitle = document.createElement('strong'); const toastText = document.createElement('span'); toast.append(toastTitle, toastText);
  root.append(style, frame, toast, button); (document.body || document.documentElement).append(host);
  let latestCommandId = 0; let hideTimer;
  function showNotice(title, message, phase) {
    clearTimeout(hideTimer);
    button.classList.remove('working', 'success', 'error');
    button.classList.add(phase);
    toast.dataset.phase = phase;
    toastTitle.textContent = title;
    toastText.textContent = message;
    toast.classList.add('visible');
    hideTimer = setTimeout(() => { toast.classList.remove('visible'); button.classList.remove(phase); }, 4500);
  }
  window.addEventListener('revaa-command-animation', event => {
    const detail = event.detail;
    if (!detail || !Number.isInteger(detail.id) || !['working', 'success', 'error'].includes(detail.phase)) return;
    if (detail.phase === 'working') latestCommandId = detail.id;
    else if (detail.id !== latestCommandId) return;
    clearTimeout(hideTimer); button.classList.remove('working', 'success', 'error');
    void button.offsetWidth; button.classList.add(detail.phase);
    toast.dataset.phase = detail.phase;
    toastTitle.textContent = detail.phase === 'working' ? 'Working…' : detail.phase === 'error' ? 'Could not complete' : detail.verified ? 'Done' : 'Request sent';
    toastText.textContent = detail.phase === 'working' ? detail.label : detail.message || detail.label;
    toast.classList.add('visible');
    if (detail.phase !== 'working') hideTimer = setTimeout(() => { toast.classList.remove('visible'); button.classList.remove('success', 'error'); }, 2600);
  });
  let currentTranscript = '';
  const extensionOrigin = chrome.runtime.getURL('').replace(/\/$/, '');
  function sendTranscript() {
    if (currentTranscript) frame.contentWindow?.postMessage({ type: 'revaa-transcript', phrase: currentTranscript }, extensionOrigin);
  }
  function readSessionState(state) {
    if (state?.mode !== 'commands') return;
    const value = state.interimTranscript || state.lastCommand;
    if (typeof value === 'string' && value.trim()) { currentTranscript = value; sendTranscript(); }
  }
  window.addEventListener('revaa-state', event => readSessionState(event.detail));
  frame.addEventListener('load', () => { if (!currentTranscript) readSessionState(globalThis.RevaaSessionState?.getState()); sendTranscript(); });
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'REVA_FEEDBACK_TRANSCRIPT' && typeof message.phrase === 'string') {
      const state = globalThis.RevaaSessionState?.getState();
      if (message.source === 'page' && state?.mode === 'commands' && (state.interimTranscript || state.lastCommand)) readSessionState(state);
      else { currentTranscript = message.phrase; sendTranscript(); }
    }
  });
  button.addEventListener('click', () => {
    try { if (!chrome.runtime.id) throw Error('Extension context invalidated'); }
    catch { frame.hidden = true; button.setAttribute('aria-expanded', 'false'); showNotice('Refresh this page', 'Revaa was reloaded. Refresh this page to use feedback.', 'error'); return; }
    frame.hidden = !frame.hidden; button.setAttribute('aria-expanded', String(!frame.hidden));
    if (!frame.hidden) { frame.contentWindow?.postMessage('revaa-refresh-feedback', extensionOrigin); if (!currentTranscript) readSessionState(globalThis.RevaaSessionState?.getState()); sendTranscript(); }
  });
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== extensionOrigin) return;
    if (event.data === 'revaa-feedback-ready') { if (!currentTranscript) readSessionState(globalThis.RevaaSessionState?.getState()); sendTranscript(); }
    if (event.data === 'revaa-close-feedback' || event.data?.type === 'revaa-feedback-saved') {
      frame.hidden = true; button.setAttribute('aria-expanded', 'false');
      if (event.data?.type === 'revaa-feedback-saved') showNotice('Ready', event.data.message === 'Already supported and ready to use.' ? event.data.message : 'Command saved and ready to use.', 'success');
    }
  });
})();
