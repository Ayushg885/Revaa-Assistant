// Run with Playwright installed in NODE_PATH and a 16 kHz PCM WAV containing
// "pause video" followed by at least 1 second of silence (REVAA_TEST_WAV).
const { chromium }=require('playwright'); const fs=require('fs');
const path = require('path'); const os = require('os');
const root = path.resolve(__dirname, '..');
const wav = process.env.REVAA_TEST_WAV;
if (!wav) throw new Error('Set REVAA_TEST_WAV to a padded 16 kHz PCM recording of pause video');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'revaa-brave-test-'));
(async()=>{
const ctx=await chromium.launchPersistentContext(profile,{executablePath:process.env.REVAA_BROWSER_BINARY || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',headless:true,args:[`--disable-extensions-except=${root}`,`--load-extension=${root}`,'--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-audio-capture=${wav}`]});
try{
console.log('launched');
const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');const id=new URL(sw.url()).host;
console.log('worker',id);const target=await ctx.newPage();await target.route('https://example.com/',r=>r.fulfill({contentType:'text/html',body:`<html><body><video autoplay muted loop src="data:audio/wav;base64,${fs.readFileSync(wav).toString('base64')}"></video></body></html>`}));
await target.goto('https://example.com/');console.log('target loaded');
await ctx.setOffline(true); console.log('NETWORK OFFLINE, fresh profile without model cache');await target.locator('video').evaluate(v=>{void v.play()});
const engine=await ctx.newPage();engine.on('pageerror',e=>console.log('ERROR',e.message));await engine.goto(`chrome-extension://${id}/local-speech/listener.html`);
await engine.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Listening'),{},{timeout:60000});
console.log('engine ready');await target.bringToFront();
await target.waitForFunction(()=>document.querySelector('video').paused,{},{timeout:40000});
console.log('E2E PAUSED',await target.locator('video').evaluate(v=>v.paused));console.log('TRANSCRIPT',await engine.locator('#transcript').innerText());console.log('STATE',await sw.evaluate(()=>chrome.storage.local.get('revaaLocalState')));
await engine.locator('#stop').click();console.log('STOP',await engine.locator('#status').innerText());
}catch(e){console.error(e); for(const p of ctx.pages()){console.log('PAGE',p.url()); console.log(await p.locator('body').innerText().catch(()=>''));} console.log(await ctx.serviceWorkers()[0].evaluate(()=>chrome.storage.local.get(['revaaLocalState','revaaInspect'])));process.exitCode=1;}finally{await ctx.close();fs.rmSync(profile,{recursive:true,force:true})}
})();
