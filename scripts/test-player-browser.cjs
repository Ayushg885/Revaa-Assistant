// NODE_PATH=<Playwright installation>/node_modules node scripts/test-player-browser.cjs
// Isolated real-browser DOM/CDP fixtures, not a claim of testing live YouTube ads.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
(async () => {
const extensionMode = process.env.REVAA_EXTENSION_TEST === '1';
for (const browserName of extensionMode ? ['Brave Browser'] : ['Google Chrome', 'Brave Browser']) {
 const options = { executablePath: `/Applications/${browserName}.app/Contents/MacOS/${browserName}`, headless: true };
 const profile = extensionMode ? fs.mkdtempSync(require('os').tmpdir() + '/revaa-player-') : null;
 const browser = extensionMode ? await chromium.launchPersistentContext(profile, { ...options, args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`] }) : await chromium.launch(options);
 let worker;
 if (extensionMode) {
   worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
   await worker.evaluate(() => chrome.storage.local.set({ revaaTrustedPlayerInput: true, revaaSettings: { autoStart: false } }));
 }
 try {
 const page = await browser.newPage(); const cdp = extensionMode ? null : await page.context().newCDPSession(page);
 await page.route('https://www.youtube.com/**', r => r.fulfill({contentType:'text/html',body:`<style>#movie_player {width:640px;height:360px;background:#333}#movie_player:fullscreen {width:100%;height:100%}button {width:120px;height:40px}#movie_player.theatre {width:900px}</style><div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video><button class="ytp-miniplayer-button" aria-label="Miniplayer">Mini</button><button class="ytp-fullscreen-button" aria-label="Full screen">Fullscreen</button><button class="ytp-skip-ad-button" hidden>Skip Ad</button></div><script>
 window.player=document.querySelector('#movie_player');window.clicks=0;window.trusted=0;
 document.querySelector('.ytp-fullscreen-button').onclick=e=>{clicks++;if(!e.isTrusted)return;trusted++;if(document.fullscreenElement)document.exitFullscreen();else player.requestFullscreen();};
 document.addEventListener('keydown',e=>{if(!e.isTrusted)return;if(e.key==='f'){trusted++;player.requestFullscreen();}if(e.key==='i'){trusted++;player.classList.add('ytp-player-minimized');}});
 document.addEventListener('fullscreenchange',()=>player.classList.toggle('ytp-fullscreen',!!document.fullscreenElement));
 document.querySelector('.ytp-skip-ad-button').onclick=e=>{clicks++;if(e.isTrusted){trusted++;player.classList.remove('ad-showing');e.target.hidden=true;}};
 </script>`}));
 await page.goto('https://www.youtube.com/watch?v=fixture');
 if (!extensionMode) for (const file of ['player-dom.js','player-engine.js','youtube-adapter.js']) await page.addScriptTag({path:path.join(root,file)});
 if (!extensionMode) await page.exposeFunction('trustedInput',async ({action})=>{
  const s=await page.evaluate(a=>RevaaPlayerDOM.probe(a),action);
  if(s.done)return {ok:true};
  if(['enterFullscreen','enterMiniPlayer'].includes(action)){await page.evaluate(a=>RevaaPlayerDOM.probe(a,'focus'),action);const key=action==='enterMiniPlayer'?'i':'f';for(const type of ['keyDown','keyUp'])await cdp.send('Input.dispatchKeyEvent',{type,key,code:key==='i'?'KeyI':'KeyF',windowsVirtualKeyCode:key==='i'?73:70});return {ok:true};}
  if(!s.target)return {ok:false,message:'No target'};
  for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:s.target.x,y:s.target.y,button:'left',clickCount:1});
  return {ok:true};
 });
 if (!extensionMode) await page.evaluate(()=>{window.chrome={runtime:{sendMessage:window.trustedInput}};});
 if (extensionMode) { await page.waitForTimeout(600); await worker.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>RevaaAutoAdSkipper.stop()});}); }
 const run = extensionMode ? action => worker.evaluate(async a => {
   const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
   const results = await chrome.scripting.executeScript({ target:{tabId:tab.id}, func: a => RevaaYouTube.execute({action:a,mode:'enter'}), args:[a] });
   return results[0].result;
 }, action) : action=>page.evaluate(a=>RevaaYouTube.execute({action:a,mode:'enter'}),action);
 for(const theatre of [false,true]) {
  await page.evaluate(t=>player.classList.toggle('theatre',t),theatre);
  assert.equal((await run('fullscreen')).ok,true);
  assert.equal(await page.evaluate(()=>document.fullscreenElement===player),true);
  const clicks=await page.evaluate(()=>window.clicks);
  assert.equal((await run('fullscreen')).ok,true);assert.equal(await page.evaluate(()=>window.clicks),clicks);
  assert.equal((await run('exitFullscreen')).ok,true);assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
  assert.equal((await run('exitFullscreen')).ok,true);
 }
 assert.equal((await run('miniPlayer')).ok,true);
 assert.equal(await page.evaluate(()=>player.classList.contains('ytp-player-minimized')),true);
 const miniTrusted=await page.evaluate(()=>trusted);assert.equal((await run('miniPlayer')).ok,true);assert.equal(await page.evaluate(()=>trusted),miniTrusted);
 await page.evaluate(()=>player.classList.remove('ytp-player-minimized'));
 await page.evaluate(()=>{player.classList.add('ad-showing');const b=player.querySelector('.ytp-skip-ad-button');b.hidden=false;b.disabled=true;});
 const before=await page.evaluate(()=>clicks);assert.equal((await run('skipAd')).ok,false);assert.equal(await page.evaluate(()=>clicks),before);
 await page.evaluate(()=>setTimeout(()=>player.querySelector('.ytp-skip-ad-button').disabled=false,150));
 assert.equal((await run('skipAd')).ok,true);assert.equal(await page.evaluate(()=>player.classList.contains('ad-showing')),false);
 assert.equal((await run('skipAd')).ok,false);
 if (extensionMode) {
   await worker.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>RevaaAutoAdSkipper.start()});});
   await page.evaluate(()=>{player.classList.add('ad-showing');player.querySelector('.ytp-skip-ad-button').hidden=false;});
   await page.waitForFunction(()=>!player.classList.contains('ad-showing'),null,{timeout:6000});
   const learned=await worker.evaluate(async()=>{
     const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
     await chrome.scripting.executeScript({target:{tabId:tab.id},func:async()=>{
       for(let n=0;n<3;n++) await RevaaBrowserActions.dispatch(RevaaCommands.parseCommand('paws video'));
     }});
     for(let n=0;n<40;n++){const model=(await chrome.storage.local.get('revaaCommandLearning')).revaaCommandLearning;if(model?.entries?.[0]?.count===3)return model;await new Promise(r=>setTimeout(r,50));}
   });
   assert.equal(learned.entries[0].source,'automatic-outcome');assert.equal(learned.entries[0].q,.875);
 }
 if (extensionMode) await page.addScriptTag({path:path.join(root,'player-dom.js')});
 // A stale exit label cannot serve as proof of fullscreen.
 await page.evaluate(()=>player.querySelector('.ytp-fullscreen-button').setAttribute('aria-label','Exit full screen'));
 assert.equal(await page.evaluate(()=>RevaaPlayerDOM.probe('enterFullscreen').fullscreen),false);
 // Occluded coordinates must never be used.
 await page.evaluate(()=>{const cover=document.createElement('div');cover.style='position:fixed;inset:0;z-index:999;background:red';document.body.append(cover)});
 assert.equal(await page.evaluate(()=>RevaaPlayerDOM.probe('enterFullscreen').target),null);
 console.log(`${browserName}${extensionMode ? ' extension worker' : ''}: normal/theatre/fullscreen, idempotence, trusted F/I, miniplayer, automatic learning/skip (extension mode), delayed skip, unskippable/no ad, stale labels and occlusion PASS`);
 } finally { await browser.close(); if(profile) fs.rmSync(profile,{recursive:true,force:true}); }
}
})().catch(e=>{console.error(e);process.exitCode=1});
