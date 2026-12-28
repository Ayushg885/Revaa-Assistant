(() => {
  const armed = new Map();
  let stateQueue = Promise.resolve();
  function updateState(task) { stateQueue = stateQueue.then(task, task); return stateQueue; }
  globalThis.revaaClearGestureState = () => updateState(() => chrome.storage.session.remove('revaaGestureTab'));
  const actions = {
    pause: {domain:'youtube',action:'pause'}, play: {domain:'youtube',action:'play'},
    faster: {domain:'youtube',action:'faster'}, slower: {domain:'youtube',action:'slower'},
    toggleMute: {domain:'browser',action:'toggleGestureMute'}, fullscreen: {domain:'youtube',action:'toggleFullscreen'},
    search: {domain:'youtube',action:'gestureVoiceSearch'},
    forward: {domain:'youtube',action:'forward',seconds:10}, rewind: {domain:'youtube',action:'rewind',seconds:10},
    home: {domain:'youtube',action:'navigateTo',path:'/'}, shorts: {domain:'youtube',action:'navigateTo',path:'/shorts'},
    like: {domain:'youtube',action:'likeVideo'}, back: {domain:'browser',action:'browserBack'},
    scrollDown: {domain:'browser',action:'scrollPage',direction:'down',smooth:true}, scrollUp: {domain:'browser',action:'scrollPage',direction:'up',smooth:true},
    autoDown: {domain:'browser',action:'scrollContinuously',direction:'down'}, autoUp: {domain:'browser',action:'scrollContinuously',direction:'up'},
    stopScroll: {domain:'browser',action:'stopScrolling'}
  };
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === 'REVA_GESTURE_STATUS' || message?.type === 'REVA_GESTURE_ARM') {
      if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id)) { reply({ok:false}); return false; }
      if (message.type === 'REVA_GESTURE_ARM') {
        updateState(async () => { await chrome.storage.session.set({revaaGestureTab:sender.tab.id}); armed.set(sender.tab.id, Date.now() + 10000); return {ok:true}; }).then(reply, error => reply({ok:false,message:error.message}));
      } else {
        updateState(async () => ({ok:true,open:(await chrome.storage.session.get('revaaGestureTab')).revaaGestureTab === sender.tab.id})).then(reply, () => reply({ok:false}));
      }
      return true;
    }
    if (message?.type === 'REVA_GESTURE_AUTH_START') {
      const id = sender.tab?.id;
      const allowed = sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('gestures/camera.html') && Number.isInteger(id) && (armed.get(id) || 0) >= Date.now();
      if (allowed) armed.delete(id);
      reply({ok:!!allowed}); return false;
    }
    if (message?.type !== 'REVA_GESTURE_ACTION') return false;
    if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('gestures/camera.html') || (!actions[message.action] && !['pointer','click','drawMode','clearInk','gestureZoomIn','gestureZoomOut'].includes(message.action))) { reply({ok:false,message:'Invalid gesture request.'}); return false; }
    (async () => {
      const [tab] = await chrome.tabs.query({active:true,lastFocusedWindow:true});
      if (!tab?.id) return {ok:false,message:'Focus a website or PDF tab to use gestures.'};
      if (message.action === 'gestureZoomIn' || message.action === 'gestureZoomOut') {
        const current = await chrome.tabs.getZoom(tab.id);
        const value = Math.max(0.25, Math.min(3, current * (message.action === 'gestureZoomIn' ? 1.1 : 1/1.1)));
        await chrome.tabs.setZoom(tab.id, value);
        return {ok:true,verified:false,message:`Zoom ${Math.round(value*100)}% requested.`};
      }
      if (message.action === 'clearInk') return sendToTab(tab.id,{type:'REVA_GESTURE_CLEAR_INK'});
      if (message.action === 'drawMode') {
        if (typeof message.enabled !== 'boolean') return {ok:false,message:'Invalid drawing mode.'};
        return sendToTab(tab.id,{type:'REVA_GESTURE_DRAW_MODE',enabled:message.enabled});
      }
      if (message.action === 'pointer' || message.action === 'click') {
        if (![message.x, message.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return {ok:false,message:'Invalid pointer position.'};
        const tool = ['pen','highlighter','pencil'].includes(message.tool) ? message.tool : 'pen';
        const color = /^#[0-9a-f]{6}$/i.test(message.color || '') ? message.color : '#ff385c';
        return sendToTab(tab.id, {type:'REVA_GESTURE_POINTER',action:message.action,x:message.x,y:message.y,drawing:message.drawing === true,erasing:message.erasing === true,tool,color});
      }
      if (/^file:/i.test(tab.url || '') && /\.pdf(?:[?#]|$)/i.test(tab.url || '')) {
        if (['scrollDown','scrollUp','autoDown','autoUp','stopScroll'].includes(message.action)) return nativePdfCommand(tab, actions[message.action], {gesture:true});
        return {ok:false,message:'This gesture is not available in the Chrome PDF viewer.'};
      }
      if (!/^https?:/.test(tab.url || '')) return {ok:false,message:'Focus a website or PDF tab to use gestures.'};
      if (['scrollDown','scrollUp'].includes(message.action)) {
        const url = new URL(tab.url);
        if (/^(?:www\.|m\.)?youtube\.com$/.test(url.hostname) && /^\/shorts(?:\/|$)/.test(url.pathname)) {
          return sendToTab(tab.id, {type:'REVA_DESKTOP_COMMAND',command:{domain:'youtube',action:message.action === 'scrollDown' ? 'nextShort' : 'previousShort'},expiresAt:Date.now()+2000});
        }
      }

      return sendToTab(tab.id, {type:'REVA_DESKTOP_COMMAND',command:actions[message.action],expiresAt:Date.now()+2000});
    })().then(reply).catch(error=>reply({ok:false,message:error.message}));
    return true;
  });
})();
