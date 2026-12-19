import {esc} from './text.js?v=dcf526c6f571af61';

// Presentation only. Browsing dispatches an event; it cannot move the persona.
export function cardShell({id,title,front,back,footer=''}){
  return `<section class="card-shell" data-card="${esc(id)}" aria-label="${esc(title)} card"><div class="card-frame" data-card-surface tabindex="0" aria-label="${esc(title)}. Tap artwork or press Enter to turn the card. Use arrows to browse."><div data-card-front>${front}</div><div data-card-back hidden><div class="card-prose" tabindex="0" role="region" aria-label="${esc(title)} text">${back}</div></div></div><button type="button" class="card-turn" data-card-flip aria-label="Turn ${esc(title)} card">↶ Turn card</button>${footer}</section>`;
}
const interactive=target=>target.closest('button,a,input,textarea,select,summary,[contenteditable],[data-no-flip]');
export function horizontalFlip(dx,dy,threshold=55){return Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.6?(dx<0?'text':'art'):null;}
export function installCardGestures(root=document){
  const set=(card,text)=>{
    card.querySelector('[data-card-front]').hidden=text;card.querySelector('[data-card-back]').hidden=!text;
    if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)card.querySelector('[data-card-surface]')?.animate?.([{opacity:.4,transform:'rotateY(-25deg)'},{opacity:1,transform:'rotateY(0)'}],{duration:220});
  };
  const browse=(card,direction)=>card.dispatchEvent(new CustomEvent('card-browse',{bubbles:true,detail:{id:card.dataset.card,direction}}));
  let suppressClickUntil=0,touch=null;
  root.addEventListener('click',event=>{
    const card=event.target.closest('[data-card]');if(!card||Date.now()<suppressClickUntil)return;
    const explicit=event.target.closest('[data-card-flip]');
    // Reading and selecting reverse text never flips it. The visible turn control does.
    if(explicit||(!interactive(event.target)&&event.target.closest('[data-card-front]')&&!globalThis.getSelection?.()?.toString()))set(card,card.querySelector('[data-card-back]').hidden);
  });
  root.addEventListener('keydown',event=>{
    const surface=event.target.closest('[data-card-surface]');if(!surface||interactive(event.target))return;
    const card=surface.closest('[data-card]');
    if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();browse(card,event.key==='ArrowLeft'?-1:1);}
    else if(event.target===surface&&['Enter',' '].includes(event.key)){event.preventDefault();set(card,card.querySelector('[data-card-back]').hidden);}
  });
  root.addEventListener('touchstart',event=>{
    const surface=event.target.closest('[data-card-surface]'),p=event.touches[0];
    touch=surface&&!interactive(event.target)&&event.touches.length===1?{card:surface.closest('[data-card]'),x:p.clientX,y:p.clientY,vertical:false}:null;
  },{passive:true});
  root.addEventListener('touchmove',event=>{if(touch&&event.touches[0]){const p=event.touches[0];if(Math.abs(p.clientY-touch.y)>Math.max(12,Math.abs(p.clientX-touch.x)))touch.vertical=true;}},{passive:true});
  root.addEventListener('touchend',event=>{if(!touch)return;const p=event.changedTouches[0],side=horizontalFlip(p.clientX-touch.x,p.clientY-touch.y);if(side&&!touch.vertical){suppressClickUntil=Date.now()+500;browse(touch.card,side==='text'?1:-1);}touch=null;},{passive:true});
  root.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
}
