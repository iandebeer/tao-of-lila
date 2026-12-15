import './bookshop-prompt.js';
import {esc} from './text.js';
import {appPath} from './paths.js';
import {personaAvatar} from './personas.js';

export const bookPrompt=globalThis.LeelaBookshopPrompt;
const panels=[
  ['01-village','The humid air follows me through a crooked street near Bodhidharma’s cave. A small bookshop stands open.',''],
  ['02-single-book','Inside, I smell old paper. There is one book on the table and a bell beside it.',''],
  ['03-monk-appears','I ring the bell. An elderly monk emerges.','What can I do for you, fellow traveller?'],
  ['04-offering-the-book','I look around the empty shop.','You have only one book?'],
  ['05-book-within-the-book',bookPrompt,'The book holds an answer. Look inside.'],
  ['06-monk-replies','The picture inside shows the street I have just walked.','Whose eyes will you look through?'],
  ['07-monk-explains','Choose a perspective for the journey.','Private, Historical, or Fictional. Each has a diary of its own.'],
  ['08-empty-diary-cover','The monk places a diary before me. Its cover waits for a name.',''],
  ['09-blank-diary-spread','I open the diary to its first page. I can describe the person whose journey I will follow.',''],
  ['08-empty-diary-cover','A portrait may be placed in the round space on the cover. I can leave it empty.',''],
  ['11-casting-stalks',bookPrompt,'The stalks wait beside the open diary.']
];
export const panelCount=panels.length;
export function prologue(page,perspective){
  const [art,narration,speech]=panels[page]||panels[0];
  const src=appPath('/assets/bookshop/'+art+'.webp');
  return `<section class="bookshop-comic" aria-label="Bookshop prologue">
    <p class="book-kicker">Bookshop · ${page+1} of ${panelCount}</p>
    <figure class="comic-panel"><img src="${src}" alt="" ${page?'loading="lazy"':''}>${page===4?`<span class="illustrated-prompt">${esc(bookPrompt)}</span>`:''}</figure>
    <p class="comic-caption">${esc(narration)}</p>${speech?`<p class="comic-speech">${esc(speech)}</p>`:''}
    ${page===6?`<fieldset class="perspectives"><legend>Choose a perspective</legend>${['Private','Historical','Fictional'].map(p=>`<button type="button" data-book-perspective="${p}" aria-pressed="${p===perspective}">${p}</button>`).join('')}<p>Supply the details yourself. Choosing a perspective sends nothing to an AI provider.</p></fieldset>`:''}
    <nav class="book-navigation" aria-label="Prologue pages">${page?`<button type="button" data-book-page="-1">Previous</button>`:''}
    ${page===6?`<button type="button" data-book-page="1" ${perspective?'':'disabled'}>Next</button>`:page===panelCount-1?'<button type="button" data-action="book-create">Create diary</button>':'<button type="button" data-book-page="1">Next</button>'}</nav>
  </section>`;
}
export function bookCover(persona){
  const name=persona?.personaName||'';
  const tag=name?'button':'div';
  return `<${tag} ${name?`type="button" data-action="book-open-diary" aria-label="Open ${esc(name)}’s diary"`:''} class="book-cover-art">
    <img src="${appPath('/assets/bookshop/08-empty-diary-cover.webp')}" alt="">
    <span class="cover-inlay">${persona?.personaAvatar?personaAvatar(persona.personaAvatar,name):''}</span>
    <span class="cover-title">${name?`${esc(name)}’s Diary`:'New diary'}</span></${tag}>`;
}
const hints={1:'What has been given to me at this beginning?',2:'What might I be taking for the whole truth?',3:'What was I trying to protect when I became angry?',4:'What do I expect the next possession to give me?',5:'What does my body need today?',6:'What am I reluctant to see clearly?'};
export const noteHint=id=>hints[id]||'What does this tile bring to mind?';
export function tileArtwork(id){
  const n=String(id).padStart(2,'0');
  return `<img class="book-tile-image" src="${appPath('/assets/deck/leela/'+n+'-640.webp')}" srcset="${appPath('/assets/deck/leela/'+n+'-360.webp')} 360w, ${appPath('/assets/deck/leela/'+n+'-640.webp')} 640w" sizes="(max-width: 460px) 78vw, 350px" alt="Leela tile ${esc(id)}">`;
}
export function bookSpread({leaf='tile',tileId,note='',reflection='',result=null,summaries=[],name='',status='',bookmark=false,entry=null,previous=null,next=null,actions='',historical=false}){
  const right=leaf==='notes';
  const summary=result&&summaries[result.primaryKingWenNumber-1];
  const number=result?.primaryKingWenNumber;
  return `<section class="bookshop-spread" aria-label="Diary spread">
    <div class="leela-book ${right?'right-leaf':'left-leaf'}" data-book-surface>
      <div class="book-paper">
      ${right?`<div class="book-writing">
        ${entry?.createdAt?`<p class="book-kicker">Entry · ${esc(entry.createdAt.slice(0,10))}</p>`:''}
        <p class="book-kicker">The question</p><h2>${esc(bookPrompt)}</h2>
        <label for="tile-note">My note for this tile <small>(optional)</small></label>
        <textarea id="tile-note" class="ruled-note" data-book-field="note" placeholder="${esc(noteHint(tileId))}">${esc(note)}</textarea>
        ${result?`<section class="book-reading" aria-label="I Ching reading"><p class="book-kicker">I Ching</p><h3>${esc(number)} · ${esc(name)}</h3>
          ${summary?`<p><strong>Image</strong> · ${esc(summary[0])}</p><p><strong>Judgment</strong> · ${esc(summary[1])}</p>`:''}
        </section><label for="book-reflection">My reflection</label><textarea id="book-reflection" data-book-field="reflection" placeholder="What stays with me?">${esc(reflection)}</textarea>`:''}
        <p class="book-save" role="status" aria-live="polite">${esc(status)}</p>
      </div>`:`<div class="book-tile-mount">${tileArtwork(tileId)}</div>`}
      </div>
      ${right&&bookmark?`<button type="button" class="book-ribbon" data-action="book-bookmark" aria-label="Open the last saved spread"><span aria-hidden="true"></span></button>`:''}
    </div>
    <nav class="book-navigation" aria-label="Diary pages">
      <button type="button" data-book-leaf="${right?'tile':'notes'}">${right?'Tile page':'Notes / Reading page'}</button>
      ${historical&&previous?`<a class="button secondary" href="#diary/${previous.eventId}">Earlier · ${esc(previous.createdAt?.slice(0,10)||'Entry')}</a>`:''}
      ${historical&&next?`<a class="button secondary" href="#diary/${next.eventId}">Later · ${esc(next.createdAt?.slice(0,10)||'Entry')}</a>`:''}
    </nav>
    <div class="book-actions">${actions}</div>
  </section>`;
}
// Gestures leave fields, controls and vertical scrolling alone.
export function installBookTurns(root,turn){
  const surface=root.querySelector('[data-book-surface]');if(!surface)return ()=>{};
  const life=new AbortController(), opts={signal:life.signal};
  const eligible=t=>!t.closest('button,a,input,textarea,select,summary,[contenteditable]');
  let touch=null,wheel=null;
  surface.addEventListener('touchstart',e=>{touch=eligible(e.target)&&e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{...opts,passive:true});
  surface.addEventListener('touchend',e=>{if(touch&&e.changedTouches.length){const p=e.changedTouches[0],x=p.clientX-touch.x,y=p.clientY-touch.y;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y)*1.6)turn(x<0?'notes':'tile');}touch=null;},opts);
  surface.addEventListener('touchcancel',()=>{touch=null;},opts);
  surface.addEventListener('wheel',e=>{
    if(!eligible(e.target)||e.ctrlKey)return;
    const now=Date.now();if(!wheel||now-wheel.time>220)wheel={x:0,y:0,time:now,done:false};
    wheel.time=now;const scale=e.deltaMode===1?16:e.deltaMode===2?surface.clientWidth:1;
    wheel.x-=e.deltaX*scale;wheel.y+=e.deltaY*scale;
    if(Math.abs(wheel.x)>70&&Math.abs(wheel.x)>Math.abs(wheel.y)*1.6){e.preventDefault();if(!wheel.done){wheel.done=true;turn(wheel.x<0?'notes':'tile');}}
  },{...opts,passive:false});
  return ()=>life.abort();
}
