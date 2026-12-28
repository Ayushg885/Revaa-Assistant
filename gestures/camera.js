import { FilesetResolver, HandLandmarker } from './vendor/vision_bundle.mjs';
import { distance, shape, recognize, flick, twoFingerLift, indexFingerLift } from './recognizer.mjs';
const video=document.getElementById('video'), status=document.getElementById('status'), start=document.getElementById('start'), stop=document.getElementById('stop');
const canvas=document.getElementById('landmarks'), context=canvas.getContext('2d');
const detected=document.getElementById('detected'), lastCommand=document.getElementById('last-command');
const names={pause:'Pause',play:'Play',fullscreen:'Fullscreen',faster:'Speed up',slower:'Speed down',toggleMute:'Mute / unmute',search:'Voice search',forward:'Forward 10 seconds',rewind:'Back 10 seconds',home:'YouTube home',shorts:'Open Shorts',like:'Like',back:'Browser back',scrollDown:'Scroll down',scrollUp:'Scroll up',autoDown:'Auto scroll down',autoUp:'Auto scroll up',stopScroll:'Stop auto scroll',drawMode:'Drawing mode',clearInk:'Clear ink',gestureZoomIn:'Zoom in',gestureZoomOut:'Zoom out',click:'Click',pointer:'Move pointer',master:'Gestures on / off'};
let liftBase=null, liftArmed=true;
let drawingMode=false, fistsSince=0, fistsLatched=false, zoomBaseline=null, lastZoomAt=0, lastDrawing=false;
const FINGER_COOLDOWN_MS=800;
const edges=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
let stream, landmarker, active=false, starting=false, generation=0, lastTime=-1, candidate='', since=0, fired=false, enabled=true, autoScroll=false, tickId, lastPointerAt=0, pointer={x:.5,y:.5}, lastFlick=0, motion=null, pending=false, resultUntil=0;
function draw(hands){const w=video.videoWidth||320,h=video.videoHeight||240;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}context.clearRect(0,0,w,h);context.strokeStyle='#a8a1ff';context.fillStyle='#fff';context.lineWidth=2;for(const p of hands){for(const [a,b] of edges){context.beginPath();context.moveTo(p[a].x*w,p[a].y*h);context.lineTo(p[b].x*w,p[b].y*h);context.stroke();}for(const pt of p){context.beginPath();context.arc(pt.x*w,pt.y*h,3,0,2*Math.PI);context.fill();}}}
async function emit(action, extra={}) {
  if (pending && action!=='pointer') return;
  if(action!=='pointer') pending=true;
  try {const result=await chrome.runtime.sendMessage({type:'REVA_GESTURE_ACTION',action,...extra}); if(action!=='pointer') { lastCommand.textContent=result?.ok ? `${names[action] || action} · requested` : `${names[action] || action} · failed: ${result?.message || 'No response'}`; status.textContent=result?.message || 'No response'; resultUntil=performance.now()+2200; } if(result?.ok && (action==='autoDown'||action==='autoUp')) autoScroll=true; if(result?.ok && action==='stopScroll') autoScroll=false;}
  catch(error){lastCommand.textContent=`${names[action] || action} · failed: ${error.message}`; status.textContent=error.message; resultUntil=performance.now()+2200;} finally {if(action!=='pointer') pending=false;}
}
function process(result, now) {
  const hands=result.landmarks||[]; draw(hands);
  const shapes=hands.map(shape);
  const fists=hands.length===2 && shapes.every(kind=>kind==='fist');
  if(fists) {
    if(!fistsSince) fistsSince=now;
    if(!fistsLatched && now-fistsSince>650) {
      fistsLatched=true; drawingMode=!drawingMode; lastDrawing=false;
      void emit('drawMode',{enabled:drawingMode});
      status.textContent=drawingMode?'Drawing mode on · index to move, two fingers to draw':'Drawing mode off';
      resultUntil=now+1800;
    }
    return;
  }
  fistsSince=0; fistsLatched=false;
  if(enabled && hands.length===2 && shapes.every(kind=>kind==='index' || kind==='l')) {
    const gap=distance(hands[0][8],hands[1][8]);
    if(zoomBaseline===null) zoomBaseline=gap;
    if(now-lastZoomAt>800 && zoomBaseline>0.03 && (gap/zoomBaseline>1.14 || gap/zoomBaseline<0.86)) {
      void emit(gap>zoomBaseline?'gestureZoomIn':'gestureZoomOut'); lastZoomAt=now; zoomBaseline=gap;
    }
    detected.textContent='Two index fingers · zoom'; motion=null; liftBase=null; return;
  }
  zoomBaseline=null;
  if(enabled && hands.length===1) {
    const kind=shapes[0];
    if(drawingMode && (kind==='palm' || kind==='four')) {
      const center=hands[0][9], target={x:Math.max(.01,Math.min(.99,1-center.x)),y:Math.max(.01,Math.min(.99,center.y))};
      pointer={x:pointer.x*.65+target.x*.35,y:pointer.y*.65+target.y*.35};
      if(now-lastPointerAt>60) {lastPointerAt=now;lastDrawing=true;void emit('pointer',{...pointer,erasing:true});}
      detected.textContent='Eraser · open palm';return;
    }
    const pointing=['index','l','two','mute'].includes(kind);
    if(pointing) {
      const fingertip=hands[0][8], target={x:Math.max(.01,Math.min(.99,1-fingertip.x)),y:Math.max(.01,Math.min(.99,fingertip.y))};
      pointer={x:pointer.x*.65+target.x*.35,y:pointer.y*.65+target.y*.35};
      const drawing=drawingMode && (kind==='two'||kind==='mute');
      if(now-lastPointerAt>60 || drawing!==lastDrawing) {lastPointerAt=now;lastDrawing=drawing;void emit('pointer',{...pointer,drawing});}
    } else if(lastDrawing) { lastDrawing=false; void emit('pointer',{...pointer,drawing:false}); }
    if(drawingMode) { detected.textContent=pointing?(lastDrawing?'Drawing':'Pointer moving'):'Drawing mode'; return; }
  } else if(lastDrawing) { lastDrawing=false; void emit('pointer',{...pointer,drawing:false}); }
  let gesture=recognize(hands,result.handednesses,autoScroll);
  if(!enabled && gesture!=='master') gesture='';
  if(enabled && hands.length===1){
    const hand=hands[0], kind=shape(hand);
    const curled = [8,12].every(tip => distance(hand[tip],hand[0]) < distance(hand[tip-2],hand[0])*1.08);
    if(liftArmed && now-lastFlick>=FINGER_COOLDOWN_MS && twoFingerLift(liftBase,{hand,time:now})) { liftArmed=false; lastFlick=now; liftBase=null; motion=null; void emit('scrollUp'); }
    else if(liftArmed && now-lastFlick>=FINGER_COOLDOWN_MS && indexFingerLift(liftBase,{hand,time:now})) { liftArmed=false; lastFlick=now; liftBase=null; motion=null; void emit('scrollDown'); }
    else if(curled) { if(now-lastFlick>=FINGER_COOLDOWN_MS) liftArmed=true; if(!liftBase || now-liftBase.time>500) liftBase={hand,time:now}; }
    if(liftBase && now-liftBase.time>700) liftBase=null;
    if(kind==='fist') { const target={x:Math.max(.01,Math.min(.99,1-hands[0][9].x)),y:Math.max(.01,Math.min(.99,hands[0][9].y))}; pointer={x:pointer.x*.65+target.x*.35,y:pointer.y*.65+target.y*.35}; if(now-lastPointerAt>60){lastPointerAt=now;void emit('pointer',pointer);} }
    if(kind==='index'||kind==='two') { const sample={kind,hand:hands[0],time:now}; const motionAction=flick(motion,sample); if(motionAction && now-lastFlick>=FINGER_COOLDOWN_MS){lastFlick=now;liftArmed=false;motion=null;void emit(motionAction);} else if(!motion||motion.kind!==kind||now-motion.time>500) motion=sample; }
    else motion=null;
  } else { motion=null; liftBase=null; liftArmed=true; }
  detected.textContent = gesture ? (names[gesture] || gesture) : (hands.length ? 'Hand detected' : 'Waiting for hand');
  if(gesture==='pointer') gesture='';
  if(gesture!==candidate){candidate=gesture;since=now;fired=false;}
  if(!gesture){if(now>=resultUntil) status.textContent=enabled?'Camera on · show a gesture':'Gestures off · show rock sign on both hands';return;}
  if(!fired && now>=resultUntil) status.textContent=`Detected: ${gesture}`;
  const delay=gesture==='master'?650:gesture==='click'?220:gesture==='like'?450:180;
  if(!fired && now-since>delay){fired=true;if(gesture==='master'){enabled=!enabled;status.textContent=enabled?'Gestures enabled':'Gestures paused';return;} void emit(gesture,gesture==='click'?pointer:{});}
}
function loop(){if(!active)return;const started=performance.now();try{if(video.readyState>=2&&video.currentTime!==lastTime){lastTime=video.currentTime;process(landmarker.detectForVideo(video,started),performance.now());}}catch(e){status.textContent=`Tracking error: ${e.message}`;}const elapsed=performance.now()-started;tickId=setTimeout(loop,Math.min(90,Math.max(30,elapsed)));}
async function startCamera(){if(active||starting)return;starting=true;const run=++generation;start.disabled=true;stop.disabled=false;try{status.textContent='Requesting camera permission…';const captured=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:20,max:24}},audio:false});if(run!==generation){captured.getTracks().forEach(t=>t.stop());return;}stream=captured;video.srcObject=stream;await video.play();status.textContent='Loading hand tracking…';const files=await FilesetResolver.forVisionTasks(chrome.runtime.getURL('gestures/vendor/wasm'));const detector=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:chrome.runtime.getURL('gestures/model/hand_landmarker.task'),delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:0.35,minHandPresenceConfidence:0.35,minTrackingConfidence:0.35});if(run!==generation){detector.close();return;}landmarker=detector;active=true;lastTime=-1;status.textContent='Camera on';loop();}catch(e){if(run===generation){status.textContent=`Camera could not start: ${e.message}. Press Start camera to retry.`;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;start.disabled=false;stop.disabled=true;}}finally{starting=false;}}
function stopCamera(){if(drawingMode){drawingMode=false;void emit('drawMode',{enabled:false});}generation++;active=false;clearTimeout(tickId);stream?.getTracks().forEach(t=>t.stop());stream=null;landmarker?.close();landmarker=null;video.srcObject=null;context.clearRect(0,0,canvas.width,canvas.height);start.disabled=false;stop.disabled=true;autoScroll=false;candidate='';liftBase=null;liftArmed=true;detected.textContent='Camera off';status.textContent='Camera off';}
if (window === window.top) {
  document.body.classList.add('standalone');
  const hidePreview = document.getElementById('hide-preview');
  hidePreview.addEventListener('click', () => {
    const hidden = document.body.classList.toggle('collapsed');
    hidePreview.textContent = hidden ? 'Show' : 'Hide';
    hidePreview.setAttribute('aria-label', hidden ? 'Show camera preview' : 'Hide camera preview');
  });
  document.getElementById('close-camera').addEventListener('click', () => {
    stopCamera();
    void chrome.runtime.sendMessage({type:'REVA_BROWSER_ACTION',command:{action:'closeGestureCamera'}}).finally(() => window.close());
  });
}
start.addEventListener('click',()=>void startCamera());stop.addEventListener('click',()=>{if(autoScroll) void emit('stopScroll');stopCamera();void chrome.runtime.sendMessage({type:'REVA_BROWSER_ACTION',command:{action:'closeGestureCamera'}}).catch(()=>{});});window.addEventListener('pagehide',stopCamera);
chrome.runtime.sendMessage({type:'REVA_GESTURE_AUTH_START'}).then(result=>{if(result?.ok) void startCamera()}).catch(()=>{});
