const phrase = document.getElementById('phrase');
const list = document.getElementById('commands');
const filter = document.getElementById('filter');
const status = document.getElementById('status');
const help = document.getElementById('help');
const choices = [
  ...RevaaCommands.learningCommands.map(command => ({ label: command, command }))
];
function renderChoices() {
  const query = filter.value.trim().toLowerCase();
  list.replaceChildren();
  for (const item of choices.filter(item => item.label.toLowerCase().includes(query))) {
    const option = document.createElement('option'); option.value = item.command || `unsupported:${item.label}`; option.textContent = item.command ? `${item.label} ✓` : item.label; list.append(option);
  }
}
renderChoices(); filter.addEventListener('input', renderChoices);
list.addEventListener('change', () => { help.textContent = list.value.startsWith('unsupported:') ? 'Feedback will be saved locally; this action cannot be trained automatically.' : 'Eligible misheard phrases become active after saving.'; });
document.getElementById('close').onclick = () => parent.postMessage('revaa-close-feedback', '*');
document.getElementById('save').onclick = async () => {
  if (!list.value) { status.textContent = 'Select the command you wanted.'; return; }
  if (!phrase.value.trim()) { status.textContent = 'Say a command or enter what Revaa heard.'; return; }
  const button = document.getElementById('save'); button.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ type: 'REVA_SAVE_FEEDBACK', phrase: phrase.value.trim(), command: list.value });
    if (!response?.ok) throw Error(response?.message || 'Could not save feedback.');
    if (response.learned || response.alreadySupported) {
      status.textContent = 'Command saved locally and ready to use.';
      parent.postMessage({ type: 'revaa-feedback-saved', message: response.alreadySupported ? 'Already supported and ready to use.' : 'Command saved and ready to use.' }, '*');
    } else {
      status.textContent = response.reason || 'This phrase cannot be taught. Try a short misheard phrase.';
    }
  } catch (error) { status.textContent = /context invalidated|receiving end does not exist/i.test(error?.message || '') ? 'Revaa was reloaded. Refresh this page, then save your feedback again.' : error.message; }
  finally { button.disabled = false; }
};
let transcriptKey = '';
let edited = false;
let updateVersion = 0;
phrase.addEventListener('input', () => { edited = true; });
function applyTranscript(value) { if (!edited) phrase.value = value || ''; }
function refreshPhrase() {
  edited = false;
  const requestedAt = ++updateVersion;
  try {
    chrome.runtime.sendMessage({ type: 'REVA_FEEDBACK_LAST' }).then(result => {
      transcriptKey = result?.key || '';
      if (requestedAt === updateVersion) applyTranscript(result?.phrase);
    }).catch(() => {});
  } catch { status.textContent = 'Revaa was reloaded. Refresh this page, then save your feedback again.'; }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && transcriptKey && changes[transcriptKey]) { updateVersion++; applyTranscript(changes[transcriptKey].newValue); }
});
window.addEventListener('message', event => {
  if (event.source !== parent) return;
  if (event.data === 'revaa-refresh-feedback') refreshPhrase();
  else if (event.data?.type === 'revaa-transcript' && typeof event.data.phrase === 'string') { updateVersion++; applyTranscript(event.data.phrase); }
});
refreshPhrase();
parent.postMessage('revaa-feedback-ready', '*');
