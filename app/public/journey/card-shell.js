import {esc} from './text.js?v=dfc7bf5dd67a78e5';

// This layer presents records; it has no API, storage, casting or movement effects.
export function cardShell({id,title,front,back,footer=''}){
  return `<section class="card-shell" data-card="${esc(id)}" aria-label="${esc(title)} card"><div class="card-frame" data-card-surface tabindex="0" aria-label="${esc(title)}. Swipe left or press Left Arrow for text; right for artwork."><div data-card-front>${front}</div><div data-card-back hidden><button type="button" data-card-scroll="-1" aria-label="Scroll text up">↑</button><div class="card-prose" tabindex="0" role="region" aria-label="${esc(title)} text">${back}</div><button type="button" data-card-scroll="1" aria-label="Scroll text down">↓</button></div></div>${footer}</section>`;
}
const interactive=target=>target.closest('button,a,input,textarea,select,[contenteditable],[data-no-flip]');
export function horizontalFlip(dx,dy,threshold=55){return Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.6?(dx<0?'text':'art'):null;}
export function installCardGestures(root=document){
  const set=(card,text)=>{
    const front=card.querySelector('[data-card-front]'),back=card.querySelector('[data-card-back]');
    const focusWasInside=card.contains(root.activeElement||document.activeElement);
    front.hidden=text;back.hidden=!text;
    if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)card.querySelector('[data-card-surface]')?.animate?.([{transform:'perspective(1000px) rotateY(-65deg)',opacity:.5},{transform:'perspective(1000px) rotateY(0)',opacity:1}],{duration:340,easing:'ease-out'});
    if(focusWasInside)card.querySelector('[data-card-surface]')?.focus({preventScroll:true});
  };
  const cardDirection=(dx,dy,threshold)=>horizontalFlip(dx,dy,threshold);
  const flip=(card,side)=>set(card,side==='text');
  root.addEventListener('click',event=>{
    const card=event.target.closest('[data-card]');if(!card)return;
    if(event.target.closest('[data-card-flip]'))set(card,card.querySelector('[data-card-back]').hidden);
    const scroll=event.target.closest('[data-card-scroll]');
    if(scroll)card.querySelector('.card-prose').scrollBy({top:Number(scroll.dataset.cardScroll)*card.querySelector('.card-prose').clientHeight*.75,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  root.addEventListener('keydown',event=>{
    const surface=event.target.closest('[data-card-surface]');if(!surface||interactive(event.target))return;
    const card=surface.closest('[data-card]');
    if(['ArrowRight','ArrowLeft','Enter',' '].includes(event.key)){event.preventDefault();set(card,event.key==='ArrowLeft'?true:event.key==='ArrowRight'?false:card.querySelector('[data-card-back]').hidden);}
  });
  root.addEventListener('dblclick',event=>{const surface=event.target.closest('[data-card-surface]');if(surface&&!interactive(event.target)){event.preventDefault();const card=surface.closest('[data-card]');set(card,card.querySelector('[data-card-back]').hidden);}});
  let touch=null;
  root.addEventListener('touchstart',event=>{const surface=event.target.closest('[data-card-surface]');touch=surface&&!interactive(event.target)&&event.touches.length===1?{card:surface.closest('[data-card]'),x:event.touches[0].clientX,y:event.touches[0].clientY,axis:null}:null;},{passive:true});
  root.addEventListener('touchmove',event=>{if(!touch)return;if(event.touches.length!==1){touch=null;return;}const p=event.touches[0],dx=p.clientX-touch.x,dy=p.clientY-touch.y;if(!touch.axis&&Math.max(Math.abs(dx),Math.abs(dy))>12)touch.axis=Math.abs(dx)>Math.abs(dy)*1.6?'x':'y';},{passive:true});
  root.addEventListener('touchend',event=>{if(!touch)return;const p=event.changedTouches[0],side=cardDirection(p.clientX-touch.x,p.clientY-touch.y);if(side&&touch.axis!=='y')flip(touch.card,side);touch=null;},{passive:true});
  root.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
  // Trackpad wheel events: lock the axis for the entire gesture, then latch
  // until momentum has ended. Vertical scrolling remains native.
  let wheel=null;
  root.addEventListener('wheel',event=>{
    const surface=event.target.closest('[data-card-surface]');if(!surface||interactive(event.target)||event.ctrlKey)return;
    const now=Date.now();if(!wheel||wheel.surface!==surface||now-wheel.time>220)wheel={surface,x:0,y:0,axis:null,done:false,time:now};
    wheel.time=now;const scale=event.deltaMode===1?16:event.deltaMode===2?surface.clientWidth:1;
    wheel.x-=event.deltaX*scale;wheel.y+=event.deltaY*scale;
    if(!wheel.axis&&Math.max(Math.abs(wheel.x),Math.abs(wheel.y))>12)wheel.axis=Math.abs(wheel.x)>Math.abs(wheel.y)*1.6?'x':'y';
    if(wheel.axis!=='x')return;event.preventDefault();
    const side=cardDirection(wheel.x,wheel.y,70);if(side&&!wheel.done){flip(surface.closest('[data-card]'),side);wheel.done=true;}
  },{passive:false});
}
