// Single writer serializes automatic outcomes, explicit feedback and reset.
(() => {
  let pending = Promise.resolve();
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (!['REVA_LEARNING_FEEDBACK', 'REVA_SAVE_FEEDBACK'].includes(message?.type)) return false;
    const popup = sender.url === chrome.runtime.getURL('popup.html');
    const panel = sender.url === chrome.runtime.getURL('feedback/panel.html') && Number.isInteger(sender.tab?.id);
    const page = sender.frameId === 0 && Number.isInteger(sender.tab?.id) && /^https?:\/\//.test(sender.url || '');
    if (message.type === 'REVA_SAVE_FEEDBACK') {
      if (sender.id !== chrome.runtime.id || !panel) return false;
      const task = async () => {
        const phrase = typeof message.phrase === 'string' ? message.phrase.trim() : '';
        const command = typeof message.command === 'string' ? message.command : '';
        if (!phrase || phrase.length > 100 || !command || command.length > 160) throw Error('Enter what Revaa heard and select a command.');
        if (!RevaaCommands.learningCommands.includes(command)) return { ok: false, message: 'Select a supported command from the list.' };
        const existing = RevaaCommands.parseExactCommand(phrase);
        const target = RevaaCommands.parseExactCommand(command);
        if (existing.action !== 'unknown') {
          if (existing.action === target.action && existing.domain === target.domain && JSON.stringify(existing.parameters) === JSON.stringify(target.parameters)) return { ok: true, alreadySupported: true };
          return { ok: true, learned: false, reason: `“${phrase}” already means ${existing.action}. Built-in commands cannot be reassigned. Enter the misheard phrase instead.` };
        }
        const key = RevaaCommands.learningKey;
        const saved = await chrome.storage.local.get([key, 'revaaFeedback']);
        let model;
        try { model = RevaaCommands.teachCommand(saved[key], phrase, command); } catch { return { ok: true, learned: false, reason: 'Use a short misheard phrase without search, typing, negation, or multiple commands.' }; }
        const feedback = Array.isArray(saved.revaaFeedback) ? saved.revaaFeedback : [];
        await chrome.storage.local.set({ revaaFeedback: [...feedback, { phrase, command, at: Date.now() }].slice(-200), [key]: model });
        return { ok: true, learned: true };
      };
      pending = pending.then(task, task);
      pending.then(reply, error => reply({ ok: false, message: error.message }));
      return true;
    }
    if (sender.id !== chrome.runtime.id || !(popup || panel && !message.reset && message.automatic !== true || page && message.automatic === true)) return false;
    const task = async () => {
      const key = RevaaCommands.learningKey;
      const saved = await chrome.storage.local.get([key, 'revaaAutomaticLearning']);
      if (message.automatic && saved.revaaAutomaticLearning === false) return { ok: true, ignored: true };
      if (message.automatic && !['pause video', 'play video', 'mute', 'unmute', 'fullscreen', 'exit fullscreen', 'mini player'].includes(message.command)) throw Error('Unsupported automatic learning action.');
      const model = popup && message.reset ? { version: 1, entries: [] } : RevaaCommands.rewardCommand(saved[key], message.phrase, message.command, message.reward, message.automatic ? 'automatic-outcome' : 'user-reward');
      await chrome.storage.local.set({ [key]: model });
      return { ok: true };
    };
    pending = pending.then(task, task);
    pending.then(reply, error => reply({ ok: false, message: error.message }));
    return true;
  });
})();
