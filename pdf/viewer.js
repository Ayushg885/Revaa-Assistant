import * as pdfjs from './vendor/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('pdf/vendor/pdf.worker.mjs');
const input = document.getElementById('file');
const status = document.getElementById('status');
const pages = document.getElementById('pages');
let doc, observer, generation = 0;
document.getElementById('listen').addEventListener('click', async () => {
  try { await chrome.runtime.sendMessage({ type: 'REVA_LOCAL_START' }); }
  catch (error) { status.textContent = `Could not start voice control: ${error.message}`; }
});
document.getElementById('stop').addEventListener('click', async () => {
  RevaaPageInteraction.stopContinuousScroll();
  try { await chrome.runtime.sendMessage({ type: 'REVA_LOCAL_STOP' }); }
  catch (error) { status.textContent = `Could not stop voice control: ${error.message}`; }
});
input.addEventListener('change', async () => {
  const file = input.files[0]; if (!file) return;
  const current = ++generation; observer?.disconnect(); pages.replaceChildren();
  try {
    status.textContent = 'Opening PDF…';
    const old = doc; doc = null; await old?.destroy();
    const loaded = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    if (current !== generation) { await loaded.destroy(); return; }
    doc = loaded;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.target.dataset.rendering) continue;
        const el = entry.target; el.dataset.rendering = '1';
        void (async () => {
          try {
            const page = await loaded.getPage(Number(el.dataset.page));
            if (current !== generation) return;
            const base = page.getViewport({ scale: 1 });
            const scale = Math.min(1.5, 900 / base.width);
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
            el.style.width = `${viewport.width}px`; el.style.minHeight = `${viewport.height}px`;
            el.append(canvas); await page.render({ canvas, viewport }).promise; observer?.unobserve(el);
          } catch (error) { el.textContent = `Page could not be rendered: ${error.message}`; }
        })();
      }
    }, { rootMargin: '1000px 0px' });
    const first = await loaded.getPage(1); const viewport = first.getViewport({ scale: 1 });
    const width = Math.min(900, viewport.width * 1.5); const height = width * viewport.height / viewport.width;
    for (let n = 1; n <= loaded.numPages; n++) {
      const el = document.createElement('section'); el.className = 'page'; el.dataset.page = n;
      el.style.width = `${width}px`; el.style.minHeight = `${height}px`; pages.append(el); observer.observe(el);
    }
    status.textContent = `${file.name} · ${loaded.numPages} pages`;
  } catch (error) { if (current === generation) status.textContent = `Could not open PDF: ${error.message}`; }
});
let ownTabId;
void chrome.tabs.getCurrent().then(tab => { ownTabId = tab?.id; });
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.type === 'REVA_PDF_STOP') { RevaaPageInteraction.stopContinuousScroll(); return false; }
  if (message?.type !== 'REVA_PDF_EXECUTE' || message.tabId !== ownTabId) return false;
  const command = RevaaCommands.parseCommand(message.text);
  if (message.text.trim() && !RevaaCommands.isNonSpeechTranscript?.(message.text)) RevaaPageInteraction.stopContinuousScroll();
  const allowed = new Set(['scrollPage', 'scrollTo', 'scrollContinuously', 'stopScrolling', 'slideDown', 'slideUp']);
  if (!doc) { reply({ ok: false, message: 'Choose a PDF first.' }); return false; }
  if (!allowed.has(command.action)) { reply({ ok: false, message: 'This command is not available in the PDF reader.', action: command.action }); return false; }
  Promise.resolve(RevaaPageInteraction.execute(command)).then(result => reply({ ...result, action: command.action })).catch(error => reply({ ok: false, message: error.message }));
  return true;
});
