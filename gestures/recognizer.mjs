// Pure landmark interpretation; all thresholds are normalized to hand size.
export function distance(a,b) { return Math.hypot(a.x-b.x,a.y-b.y); }
export function shape(p) {
  const size=Math.max(distance(p[0],p[9]),.03);
  const [i,m,r,k]=[8,12,16,20].map(t=>distance(p[t],p[0])>distance(p[t-2],p[0])*1.12);
  const thumb=distance(p[4],p[5])>size*.8;
  if (distance(p[4],p[8])<size*.38 && m&&r&&k) return 'ok';
  if (i&&m&&r&&k) return thumb?'palm':'four';
  if(i&&!m&&!r&&k&&!thumb) return 'rock';
  if(!i&&!m&&!r&&k&&thumb) return 'shaka';
  if(i&&!m&&!r&&!k&&thumb) return 'l';
  if(i&&m&&!r&&!k&&thumb) return 'mute';
  if(!i&&!m&&!r&&!k&&thumb) return p[4].y<p[2].y-size*.45?'thumbUp':p[4].y>p[2].y+size*.45?'thumbDown':'fist';
  if(!i&&!m&&!r&&!k&&!thumb) return 'fist';
  if(i&&!m&&!r&&!k) return Math.abs(p[8].x-p[5].x)>Math.abs(p[8].y-p[5].y)*1.3 ? 'side' : 'index';
  if(i&&m&&!r&&!k) return 'two';
  if(i&&m&&r&&!k&&!thumb) return 'three';
  return '';
}
export function palmFacing(p, label) {
  // Winding reverses between left and right hands and when a hand turns over.
  const cross=(p[5].x-p[0].x)*(p[17].y-p[0].y)-(p[5].y-p[0].y)*(p[17].x-p[0].x);
  if (Math.abs(cross)<.002 || !label) return 'unknown';
  return (cross>0)===(label==='Left')?'front':'back';
}
export function recognize(hands, handedness=[], autoScroll=false) {
  const shapes=hands.map(shape);
  if (hands.length===2) {
    if(shapes.every(x=>x==='rock')) return 'master';
    if(shapes.every(x=>x==='index')) return 'autoDown';
    if(shapes.every(x=>x==='two')) return 'autoUp';
    const [a,b]=hands;
    const scale=Math.max(distance(a[0],a[9]),distance(b[0],b[9]),.03);
    if(distance(a[8],b[8])<scale*.55 && distance(a[4],b[4])<scale*.65 && distance(a[0],b[0])>scale*1.1) return 'like';
    if(shapes.every(x=>x==='palm')) {
      const faces=hands.map((p,n)=>palmFacing(p,handedness[n]?.[0]?.categoryName));
      if(faces.every(x=>x==='front')) return 'forward';
      if(faces.every(x=>x==='back')) return 'rewind';
    }
    return '';
  }
  if(hands.length!==1) return '';
  return ({palm:autoScroll?'stopScroll':'pause',rock:'search',l:'fullscreen',thumbUp:'faster',thumbDown:'slower',mute:'toggleMute',shaka:'search',three:'home',four:'shorts',side:'back',ok:'click',fist:'pointer'})[shapes[0]] || '';
}
export function flick(previous,current) {
  if(!previous || !current || previous.kind!==current.kind || current.time-previous.time>700) return '';
  const size=Math.max(distance(current.hand[0],current.hand[9]),.03);
  if(distance(previous.hand[0],current.hand[0])>size*.35) return '';
  const dy=current.hand[8].y-previous.hand[8].y;
  if(current.kind==='index' && dy < -size*.16) return 'scrollDown';
  if(current.kind==='two') {
    const middleDy=current.hand[12].y-previous.hand[12].y;
    if (dy < -size*.16 && middleDy < -size*.16) return 'scrollUp';
  }
  return '';
}

export function indexFingerLift(previous, current) {
  if (!previous || !current || current.time - previous.time > 700) return false;
  const a=previous.hand,b=current.hand,size=Math.max(distance(b[0],b[9]),.03);
  if(distance(a[0],b[0])>size*.35) return false;
  const lift=tip=>(a[tip].y-a[0].y)-(b[tip].y-b[0].y);
  const folded=tip=>distance(b[tip],b[0])<distance(b[tip-2],b[0])*1.12;
  return folded(12) && folded(16) && folded(20) && lift(8)>size*.16 && lift(12)<size*.08;
}

// Compare fingertip movement to the wrist so lifting two fingers works even
// before they are fully straight and moving the whole hand does not trigger it.
export function twoFingerLift(previous, current) {
  if (!previous || !current || current.time - previous.time > 700) return false;
  const a = previous.hand, b = current.hand;
  const size = Math.max(distance(b[0], b[9]), .03);
  if (distance(a[0], b[0]) > size * .35) return false;
  const lift = tip => (a[tip].y - a[0].y) - (b[tip].y - b[0].y);
  const folded = tip => distance(b[tip], b[0]) < distance(b[tip - 2], b[0]) * 1.12;
  return folded(16) && folded(20) && lift(8) > size * .16 && lift(12) > size * .16;
}
