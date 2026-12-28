// Independent of old tab microphone listeners; safe to inject into an already-open page.
(() => {
  if (globalThis.__revaaLocalReceiverVersion === 2) return;
  globalThis.__revaaLocalReceiverVersion = 2;
  const requests = new Map();
  let pending = null;
  let epoch = 0;
  async function execute(message) {
    if (document.visibilityState === 'hidden') return { ok: false, message: 'The target page is hidden; return to it and repeat.' };
    if (!Number.isFinite(message.expiresAt) || Date.now() > message.expiresAt) return { ok: false, message: 'Voice command expired; repeat it.' };
    if (message.text.trim() && !RevaaCommands.isNonSpeechTranscript?.(message.text)) globalThis.RevaaPageInteraction?.stopContinuousScroll?.();
    let command = RevaaCommands.parseCommand(message.text);
    if (command.action === 'cancel' || command.action === 'decline') { pending = null; return { ok: true, message: 'Pending action cancelled.' }; }
    if (command.action === 'confirm') {
      if (!pending || Date.now() > pending.until) { pending = null; return { ok: false, message: 'No action is waiting for confirmation.' }; }
      command = { ...pending.command, confirmed: true, requiresConfirmation: false }; pending = null;
    } else if (command.requiresConfirmation) {
      pending = { command, until: Date.now() + 15000 };
      return { ok: true, message: command.confirmationText || 'Say confirm to proceed or cancel to discard.' };
    } else pending = null;
    if (command.action === 'unknown') return { ok: false, message: `Command not recognized: “${message.text}”` };
    const current = epoch;
    const result = await RevaaBrowserActions.dispatch(command);
    return current === epoch ? { ...result, action: command.action, correctedTranscript: command.correctedTranscript } : { ok: false, message: 'Listening stopped; action outcome may be unknown.' };
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === 'REVA_STOP') { pending = null; epoch++; globalThis.RevaaPageInteraction?.stopContinuousScroll?.(); return false; }
    if (message?.type !== 'REVA_LOCAL_EXECUTE_V2') return false;
    if (typeof message.id !== 'string' || typeof message.text !== 'string' || message.text.length > 2000) { reply({ ok: false, message: 'Invalid voice command' }); return false; }
    if (!requests.has(message.id)) {
      requests.set(message.id, execute(message).catch(error => ({ ok: false, message: error.message })));
      if (requests.size > 128) requests.delete(requests.keys().next().value);
    }
    requests.get(message.id).then(reply); return true;
  });
})();
