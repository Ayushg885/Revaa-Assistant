(() => {
  if (globalThis.RevaaGestureOverlay) return;
  let host, pointer, ink, toolbar, lastPoint, drawingMode = false, generation = 0, selectedTool = 'pen', selectedColor = '#ff385c', strokeWidth = 4, lastTool = null, toolbarControls = [], toolbarPressed = false;
  async function open() {
    if (host?.isConnected) { host.hidden = false; return {ok:true,message:'Gesture camera panel opened.'}; }
    const current = ++generation;
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:78px;z-index:2147483647;width:280px;max-width:calc(100vw - 32px)';
    const root = host.attachShadow({mode:'closed'});
    const style = document.createElement('style');
    style.textContent = ':host{font:13px system-ui;color:white}.shell{background:#10131c;border:1px solid #555377;border-radius:14px;box-shadow:0 12px 40px #0008;overflow:hidden}.bar{display:flex;align-items:center;padding:9px 10px;gap:6px}.title{flex:1;font-weight:700}.bar button{background:#34314b;color:#fff;border:0;border-radius:6px;padding:5px 8px;cursor:pointer}iframe{display:block;width:100%;height:385px;border:0;background:#10131c}.collapsed iframe{display:none}';
    const shell=document.createElement('div');shell.className='shell';
    const bar=document.createElement('div');bar.className='bar';
    const title=document.createElement('span');title.className='title';title.textContent='✦ Revaa · Hand control';
    const hide=document.createElement('button');hide.textContent='Hide';hide.setAttribute('aria-label','Hide camera preview');
    const close=document.createElement('button');close.textContent='×';close.setAttribute('aria-label','Close gesture camera');
    const frame=document.createElement('iframe');frame.allow='camera';frame.title='Revaa gesture camera';
    hide.addEventListener('click',()=>{hide.textContent=shell.classList.toggle('collapsed')?'Show':'Hide';});
    close.addEventListener('click',()=>{ void chrome.runtime.sendMessage({type:'REVA_BROWSER_ACTION',command:{action:'closeGestureCamera'}}).catch(()=>{}); closePanel(); });
    bar.append(title,hide,close);shell.append(bar,frame);root.append(style,shell);document.documentElement.append(host);
    toolbar = document.createElement('div');
    toolbar.style.cssText='all:initial;box-sizing:border-box;position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;width:min(660px,calc(100vw - 32px));padding:10px 12px;border:1px solid #555377;border-radius:14px;background:#10131c;color:#eff1ff;box-shadow:0 12px 40px #0008;font:13px system-ui;display:none';
    toolbar.style.display = 'none';
    const heading=document.createElement('strong');heading.textContent='Drawing tools';
    const controls=document.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:8px 0';
    const buttons=[];
    for (const [tool,label] of [['pen','Pen'],['highlighter','Highlight'],['pencil','Pencil'],['eraser','Eraser']]) {
      const button=document.createElement('button');button.type='button';button.textContent=label;button.style.cssText='padding:7px 3px;background:#34314b;color:white;border:0;border-radius:7px;cursor:pointer;font:11px system-ui';
      button.addEventListener('click',()=>{selectedTool=tool;lastPoint=null;for(const item of buttons) item.button.style.background=item.tool===tool?'#7166f5':'#34314b';});
      buttons.push({button,tool}); toolbarControls.push(button); controls.append(button);
    }
    buttons[0].button.style.background='#7166f5';
    const palette=document.createElement('div');palette.style.cssText='display:flex;align-items:center;gap:7px;flex-wrap:wrap';
    for (const shade of ['#ff385c','#111111','#ffffff','#ffcc00','#20c777','#448aff','#b356ed']) {
      const swatch=document.createElement('button');swatch.type='button';swatch.title=`Color ${shade}`;swatch.setAttribute('aria-label',`Color ${shade}`);swatch.style.cssText=`width:23px;height:23px;border:2px solid #9da6bc;border-radius:50%;background:${shade};cursor:pointer`;
      swatch.addEventListener('click',()=>{selectedColor=shade;lastPoint=null});toolbarControls.push(swatch);palette.append(swatch);
    }
    const sizeLabel=document.createElement('span');sizeLabel.textContent='Size 4';sizeLabel.style.cssText='font:11px system-ui;color:#c5ccdc';
    for(const [delta,label] of [[-2,'−'],[2,'+']]) {
      const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-label',delta<0?'Decrease brush size':'Increase brush size');button.style.cssText='padding:5px 9px;background:#34314b;color:white;border:0;border-radius:6px;cursor:pointer';
      button.addEventListener('click',()=>{strokeWidth=Math.max(1,Math.min(24,strokeWidth+delta));sizeLabel.textContent=`Size ${strokeWidth}`});toolbarControls.push(button);palette.append(button);
    }
    palette.append(sizeLabel);
    const clear=document.createElement('button');clear.textContent='Clear ink';clear.style.cssText='padding:7px;background:#34314b;color:white;border:0;border-radius:7px;cursor:pointer';clear.addEventListener('click',()=>{ink?.remove();ink=null;lastPoint=null});toolbarControls.push(clear);controls.append(clear);
    const help=document.createElement('div');help.textContent='Index moves · index + middle selects or draws · open palm erases';help.style.cssText='font-size:11px;color:#a8b4cd;margin-top:8px';
    toolbar.append(heading,controls,palette,help);document.documentElement.append(toolbar);
    try {
      const result=await chrome.runtime.sendMessage({type:'REVA_GESTURE_ARM'});
      if (!result?.ok) throw Error(result?.message || 'Could not start gesture camera.');
      if (current===generation && host?.isConnected) frame.src=chrome.runtime.getURL('gestures/camera.html');
      return {ok:true,verified:false,message:'Gesture camera opening. Allow camera access if prompted.'};
    } catch(error) { if (current===generation && host?.isConnected) frame.title=error.message; return {ok:false,message:error.message}; }
  }
  function closePanel() {
    generation++;pointer?.remove();pointer=null;toolbar?.remove();toolbar=null;toolbarControls=[];toolbarPressed=false;ink?.remove();ink=null;lastPoint=null;drawingMode=false;
    if (!host?.isConnected) return {ok:true,closed:false,message:'Gesture camera is already closed.'};
    globalThis.RevaaPageInteraction?.execute({action:'stopScrolling'});
    host.remove();host=null;return {ok:true,closed:true,message:'Gesture camera panel closed.'};
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if (sender.id!==chrome.runtime.id) return false;
    if (message?.type==='REVA_CLOSE_GESTURE_PANEL') {reply(closePanel());return false;}
    if (message?.type==='REVA_GESTURE_CLEAR_INK' && host?.isConnected) { ink?.remove(); ink=null; lastPoint=null; reply({ok:true,message:'Screen annotations cleared.'}); return false; }
    if (message?.type==='REVA_GESTURE_DRAW_MODE' && host?.isConnected) {
      drawingMode = message.enabled === true; lastPoint = null; toolbarPressed = false; if (toolbar) toolbar.style.display = drawingMode ? 'block' : 'none';
      reply({ok:true,message:drawingMode?'Drawing mode on.':'Drawing mode off.'}); return false;
    }
    if (message?.type==='REVA_GESTURE_POINTER' && host?.isConnected) {
      if (![message.x,message.y].every(value=>Number.isFinite(value)&&value>=0&&value<=1)) {reply({ok:false,message:'Invalid pointer position.'});return false;}
      if (!pointer) {pointer=document.createElement('div');pointer.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;width:18px;height:18px;border:2px solid white;border-radius:50%;background:#796aff;box-shadow:0 0 10px #000;transform:translate(-50%,-50%)';document.documentElement.append(pointer);}
      const x=message.x*innerWidth,y=message.y*innerHeight;pointer.style.left=`${x}px`;pointer.style.top=`${y}px`;
      const rect = drawingMode && toolbar?.getBoundingClientRect?.();
      const inToolbar = !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
      if (!message.drawing) toolbarPressed = false;
      if (inToolbar) {
        lastPoint = null;
        if (message.drawing && !toolbarPressed) {
          toolbarPressed = true;
          const target = toolbarControls.find(item => { const bounds=item.getBoundingClientRect(); return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom; });
          target?.click();
        }
        reply({ok:true,verified:false,message:'Drawing toolbar.'});return false;
      }
      if (drawingMode && (message.drawing === true || message.erasing === true)) {
        if (!ink) { ink=document.createElement('canvas');ink.width=innerWidth;ink.height=innerHeight;ink.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483645;pointer-events:none';document.documentElement.append(ink); }
        const ctx=ink.getContext('2d');const point={x,y};
        const tool=message.erasing ? 'eraser' : selectedTool; if (lastTool !== tool) lastPoint = null; lastTool = tool;
        ctx.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';ctx.globalAlpha=tool==='highlighter'?.3:1;ctx.strokeStyle=selectedColor;ctx.lineWidth=tool==='eraser'?Math.max(30,strokeWidth*5):tool==='highlighter'?Math.max(12,strokeWidth*4):tool==='pencil'?Math.max(1,strokeWidth/2):strokeWidth;ctx.lineCap='round';ctx.lineJoin='round';
        ctx.beginPath();ctx.moveTo(lastPoint?.x ?? x,lastPoint?.y ?? y);ctx.lineTo(x,y);ctx.stroke();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;lastPoint=point;
      } else lastPoint=null;
      if (message.action==='click') {const target=document.elementFromPoint(x,y);if(!target || target===host || host.contains(target)){reply({ok:false,message:'No page target at the pointer.'});return false;}target.click();reply({ok:true,verified:false,message:'Clicked the page at the gesture pointer.'});return false;}
      reply({ok:true,verified:false,message:'Pointer moved.'});return false;
    }
    if (message?.type!=='REVA_OPEN_GESTURE_PANEL') return false;
    open().then(reply,error=>reply({ok:false,message:error.message}));return true;
  });
  const initialGeneration=generation;
  try { void chrome.runtime.sendMessage({type:'REVA_GESTURE_STATUS'}).then(state=>{if(state?.open && generation===initialGeneration) void open();}).catch(()=>{}); } catch {}
  globalThis.RevaaGestureOverlay={open,close:closePanel};
})();
