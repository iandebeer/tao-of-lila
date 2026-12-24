import {diaryTitle} from './persona-fields.js?v=768e3f0aaa6c9d38';
import {esc} from './text.js?v=768e3f0aaa6c9d38';
import {personaAvatar} from './personas.js?v=768e3f0aaa6c9d38';
export const possessive=name=>/[sS]$/.test(name)?`${name}’`:`${name}’s`;
export const latestReading=history=>history.find(event=>event.completed&&event.interpretation)||null;
export function diarySelection(history,stage,page){
  const hasDraft=['question','casting'].includes(stage);
  const draft=hasDraft&&(!page||page==='draft');
  return {hasDraft,draft,event:draft?null:history.find(e=>e.eventId===Number(page))||history[0]};
}
export function diaryCover(persona,history=[]){
  const saved=latestReading(history);
  return `<section class="diary-closed"><div class="diary-cover" data-diary-surface tabindex="0" role="button" aria-label="Open ${esc(possessive(persona.personaName))} diary. Swipe left or press Enter.">${personaAvatar(persona.personaAvatar,persona.personaName)}<h1>${esc(diaryTitle(persona))}</h1></div>${saved?`<a class="diary-bookmark" href="#saved-reading/${saved.eventId}" aria-label="Latest completed saved reading">Saved reading</a>`:''}<div class="actions"><button type="button" data-action="resume">Continue your journey</button><button type="button" class="secondary" data-action="personas">Diary shelf</button></div></section>`;
}
// Shared physical gesture direction with cards. This never casts, journals or moves.
export function installDiaryGestures(root,open,close,horizontalFlip){
  const lifetime=new AbortController(),listen=(type,fn,options={})=>root.addEventListener(type,fn,{...options,signal:lifetime.signal});
  const surface=target=>!target.closest('button,a,input,textarea,select,[contenteditable]')&&target.closest('[data-diary-surface]');
  const reveal=(node,side)=>{if(side==='text'&&!node.hasAttribute('data-diary-open'))open();if(side==='art'&&node.hasAttribute('data-diary-open'))close();};
  listen('click',event=>{const node=surface(event.target);if(node&&!node.hasAttribute('data-diary-open'))open();});
  listen('keydown',event=>{const node=event.target.closest('[data-diary-surface]');if(node&&!node.hasAttribute('data-diary-open')&&['Enter',' '].includes(event.key)){event.preventDefault();open();}});
  listen('dblclick',event=>{const node=surface(event.target);if(node){event.preventDefault();node.hasAttribute('data-diary-open')?close():open();}});
  let touch=null,wheel=null;
  listen('touchstart',event=>{const node=surface(event.target);touch=node&&event.touches.length===1?{node,x:event.touches[0].clientX,y:event.touches[0].clientY,axis:null}:null;},{passive:true});
  listen('touchmove',event=>{if(!touch)return;if(event.touches.length!==1){touch=null;return;}const p=event.touches[0],dx=p.clientX-touch.x,dy=p.clientY-touch.y;if(!touch.axis&&Math.max(Math.abs(dx),Math.abs(dy))>12)touch.axis=Math.abs(dx)>Math.abs(dy)*1.6?'x':'y';},{passive:true});
  listen('touchend',event=>{if(touch&&touch.axis!=='y'&&event.changedTouches.length){const p=event.changedTouches[0];reveal(touch.node,horizontalFlip(p.clientX-touch.x,p.clientY-touch.y));}touch=null;},{passive:true});
  listen('touchcancel',()=>{touch=null;},{passive:true});
  listen('wheel',event=>{const node=surface(event.target);if(!node||event.ctrlKey)return;const now=Date.now();if(!wheel||wheel.node!==node||now-wheel.time>220)wheel={node,x:0,y:0,time:now,axis:null,done:false};wheel.time=now;const scale=event.deltaMode===1?16:event.deltaMode===2?node.clientWidth:1;wheel.x-=event.deltaX*scale;wheel.y+=event.deltaY*scale;if(!wheel.axis&&Math.max(Math.abs(wheel.x),Math.abs(wheel.y))>12)wheel.axis=Math.abs(wheel.x)>Math.abs(wheel.y)*1.6?'x':'y';if(wheel.axis!=='x')return;event.preventDefault();const side=horizontalFlip(wheel.x,wheel.y,70);if(side&&!wheel.done){wheel.done=true;reveal(node,side);}},{passive:false});
  return ()=>lifetime.abort();
}
