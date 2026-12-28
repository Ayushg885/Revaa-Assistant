// Transcripts are session-only and scoped to the tab where recognition happened.
(() => {
  const panelURL = chrome.runtime.getURL('feedback/panel.html');
  const listenerURL = chrome.runtime.getURL('local-speech/listener.html');
  let writes = Promise.resolve();
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (!['REVA_FEEDBACK_RECORD', 'REVA_FEEDBACK_LAST'].includes(message?.type) || sender.id !== chrome.runtime.id || !Number.isInteger(sender.tab?.id)) return false;
    if (message.type === 'REVA_FEEDBACK_RECORD') {
      const local = sender.url === listenerURL && Number.isInteger(message.tabId);
      const page = sender.frameId === 0 && /^https?:\/\//.test(sender.url || '');
      if ((!local && !page) || typeof message.phrase !== 'string' || !message.phrase.trim()) return false;
      const tabId = local ? message.tabId : sender.tab.id;
      const key = `revaaFeedbackLast:${tabId}`;
      const write = async () => {
        if (local) {
          const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (active?.id !== tabId) return;
        }
        const phrase = message.phrase.trim().slice(0, 100);
        await chrome.storage.session.set({ [key]: phrase });
        // Extension iframe storage events are not reliable in all browsers.
        try { void chrome.tabs.sendMessage?.(tabId, { type: 'REVA_FEEDBACK_TRANSCRIPT', phrase, source: local ? 'local' : 'page' })?.catch?.(() => {}); } catch {}

      };
      writes = writes.then(write, write);
      writes.then(() => reply({ ok: true }), () => reply({ ok: false }));
    } else {
      if (sender.url !== panelURL) return false;
      const key = `revaaFeedbackLast:${sender.tab.id}`;
      writes.then(() => chrome.storage.session.get(key)).then(value => reply({ key, phrase: value[key] || '' }), () => reply({ key, phrase: '' }));
    }
    return true;
  });
  chrome.tabs.onRemoved.addListener(tabId => { void chrome.storage.session.remove(`revaaFeedbackLast:${tabId}`); });
})();
