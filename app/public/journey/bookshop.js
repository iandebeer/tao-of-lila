import {diaryTitle} from './persona-fields.js?v=58133713928b7f4c';
import './bookshop-prompt.js?v=58133713928b7f4c';
import {composer,guide} from './monk.js?v=58133713928b7f4c';
import {esc} from './text.js?v=58133713928b7f4c';
import {appPath} from './paths.js?v=58133713928b7f4c';
import {personaAvatar} from './personas.js?v=58133713928b7f4c';

export const bookPrompt=globalThis.LeelaBookshopPrompt;
// The illustrated pages follow the approved Bookshop PDF. Dialogue is kept
// separate from narration so it can be read and selected independently.
const panels=[
  {art:'01-village',caption:'It was a warm, humid day as I walked through the village on my pilgrimage to Bodhidharma’s cave. In a small crooked street, I came upon a bookshop. I’ve always loved books, and the smell of old paper drew me inside.'},
  {art:'02-single-book',caption:'There was no one inside. Just one book on the shelf, and a bell on the counter.'},
  {art:'03-monk-appears',caption:'I rang the bell. An old man in a monk’s robes appeared.',dialogue:[['monk','art','What can I do for you, fellow traveller?']]},
  {art:'04-offering-the-book',caption:'I looked past him at the single book on the shelf.',dialogue:[['pilgrim','before','You only have one book on your shelf. May I have a look at it?'],['monk','art','You may.']]},
  {art:'05-book-within-the-book',caption:'I opened the book and read the first page.',inscription:true},
  {art:'06-monk-replies',caption:'I read the words again, then looked up at the old man.',dialogue:[['pilgrim','before','Is that a question or a statement?'],['monk','after','That is for you to find out, my friend. Ponder it and hold it in your mind as you go through the book.']]},
  {art:'07-monk-explains',caption:'The old man looked at me and smiled.',dialogue:[['monk','art','This book holds the answer to the question everyone is searching for.'],['monk','after','You can read it through your own eyes, through the eyes of someone from history, or through the eyes of a character you imagine.']]},
  {art:'08-empty-diary-cover',caption:'A red cloth ribbon hung from the bottom of the book.',dialogue:[['monk','after','The ribbon is left where you stopped. When you come back, you will start from there.']]},
  {art:'09-blank-diary-spread',caption:'I turned the page. It asked whose eyes I would read through.'}
];
export const panelCount=panels.length;
const perspectiveOptions=[['Private','My own perspective'],['Historical','Someone from history'],['Fictional','An imagined character']];
function bubble([speaker,position,words]){
  return `<p class="comic-bubble ${speaker} bubble-${position}"><span class="comic-speaker">${speaker==='monk'?'Monk':'Pilgrim'}: </span>${esc(words)}</p>`;
}
export function prologue(page,perspective){
  const panel=panels[page]||panels[0];
  const dialogue=panel.dialogue||[];
  const at=position=>dialogue.filter(d=>d[1]===position).map(bubble).join('');
  const src=appPath('/assets/bookshop/'+panel.art+'.webp');
  return `<section class="bookshop-comic" data-book-surface aria-label="Bookshop prologue">
    ${panel.caption?`<p class="comic-caption">${esc(panel.caption)}</p>`:''}
    <figure class="comic-panel" data-comic-page="${page+1}">
      ${at('before')}
      <div class="comic-art"><img src="${src}" alt="" ${page?'loading="lazy"':''}>
        ${at('art')}
        ${panel.inscription&&page===4?`<span class="illustrated-prompt">${esc(bookPrompt).replace(/\n/g,'<br>')}</span>`:''}
      </div>
      ${at('after')}
    </figure>
    ${page===8?`<fieldset class="perspectives"><legend>Choose a perspective</legend>${perspectiveOptions.map(([p,description])=>`<button type="button" data-book-perspective="${p}" aria-pressed="${p===perspective}"><strong>${p==='Private'?'Personal':p}</strong><small>${description}</small></button>`).join('')}
      <p>Choose whose eyes to read through. You can enter their details on the next page.</p></fieldset>`:''}
    <nav class="book-navigation" aria-label="Prologue pages">${page?`<button type="button" data-book-page="-1" aria-label="Previous page">←</button>`:''}
    ${page===panelCount-1?'':'<button type="button" data-book-page="1" aria-label="Next page">→</button>'}</nav>
  </section>`;
}
export function bookCover(persona){
  const name=persona?.personaName||'';
  const tag=name?'button':'div';
  return `<${tag} ${name?`type="button" data-action="book-open-diary" aria-label="Open ${esc(name)}’s diary"`:''} class="book-cover-art">
    <img src="${appPath('/assets/bookshop/08-empty-diary-cover.webp')}" alt="">
    <span class="cover-inlay">${persona?.personaAvatar?personaAvatar(persona.personaAvatar,name):''}</span>
    <span class="cover-title">${name?esc(diaryTitle(persona)):'New diary'}</span></${tag}>`;
}
const hints={1:'What has been given to me at this beginning?',2:'What might I be taking for the whole truth?',3:'What was I trying to protect when I became angry?',4:'What do I expect the next possession to give me?',5:'What does my body need today?',6:'What am I reluctant to see clearly?'};
export const noteHint=id=>hints[id]||'What does this tile bring to mind?';
export function tileArtwork(id){
  const n=String(id).padStart(2,'0');
  return `<img class="book-tile-image" src="${appPath('/assets/deck/leela/'+n+'-640.webp')}" srcset="${appPath('/assets/deck/leela/'+n+'-360.webp')} 360w, ${appPath('/assets/deck/leela/'+n+'-640.webp')} 640w" sizes="(max-width: 460px) 78vw, 350px" alt="Leela tile ${esc(id)}">`;
}
export function castPanel(r,thumbnail,lines,current){
  const selection=`data-primary="${esc(r.primaryBinaryValue)}" data-resulting="${esc(r.transformedBinaryValue)}" data-changing="${esc(r.changingLines.join(','))}"`;
  function card(role,binary,number){
    return `<button type="button" data-view-hex="${esc(binary)}" ${selection} data-role="${role}">${thumbnail(binary)}<span>${role==='primary'?'Primary':'Resulting'} · ${esc(number)}</span></button>`;
  }
  return `<section class="book-cast" ${current?'data-current-encounter':''} aria-label="Cast hexagrams">
    ${card('primary',r.primaryBinaryValue,r.primaryKingWenNumber)}
    <button type="button" data-view-lines ${selection}>${lines}<span>${r.changingLines.length?'Changing lines '+esc(r.changingLines.join(', ')):'No changes'}</span></button>
    ${card('resulting',r.transformedBinaryValue,r.transformedKingWenNumber)}
  </section>`;
}
export function bookSpread({illustration='',scene='',intro='',enabled=false,leaf='tile',tileId,note='',reflection='',result=null,summaries=[],name='',status='',bookmark=false,entry=null,previous=null,next=null,actions='',historical=false}){
  const right=leaf==='notes';
  const summary=result&&summaries[result.primaryKingWenNumber-1];
  const number=result?.primaryKingWenNumber;
  return `<section class="bookshop-spread" aria-label="Diary spread">
    ${intro?guide(intro):''}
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
      </div>`:`<button type="button" class="book-tile-mount" data-view-state="${esc(tileId)}" aria-haspopup="dialog" aria-label="Explore the meaning of tile ${esc(tileId)}">${tileArtwork(tileId)}</button>`}
      </div>
      ${right&&bookmark?`<button type="button" class="book-ribbon" data-action="book-bookmark" aria-label="Open the last saved spread"><span aria-hidden="true"></span></button>`:''}
    </div>
    ${illustration}
    ${scene?composer(scene,enabled):''}
    <nav class="book-navigation" aria-label="Diary pages">
      <button type="button" data-book-leaf="${right?'tile':'notes'}">${right?'Tile page':'Notes / Reading page'}</button>
      ${historical&&previous?`<a class="button secondary" href="#diary/${previous.eventId}">Earlier · ${esc(previous.createdAt?.slice(0,10)||'Entry')}</a>`:''}
      ${historical&&next?`<a class="button secondary" href="#diary/${next.eventId}">Later · ${esc(next.createdAt?.slice(0,10)||'Entry')}</a>`:''}
    </nav>
    <div class="book-actions">${actions}</div>
  </section>`;
}
// Keep trackpad momentum from turning several pages across renders.
const wheelGestures=new WeakMap();
// Gestures leave fields, controls and vertical scrolling alone.
export function installBookTurns(root,turn){
  const surface=root.querySelector('[data-book-surface]');if(!surface)return ()=>{};
  const life=new AbortController(), opts={signal:life.signal};
  const eligible=t=>(!t.closest('button,a,input,textarea,select,summary,[contenteditable]')||t.closest('.book-tile-mount'));
  let touch=null,wheel=wheelGestures.get(root);
  function navigate(forward){
    if(surface.matches('.bookshop-comic')){
      surface.querySelector(`[data-book-page="${forward?1:-1}"]:enabled`)?.click();
    }else turn(forward?'notes':'tile');
  }
  surface.addEventListener('touchstart',e=>{touch=eligible(e.target)&&e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{...opts,passive:true});
  surface.addEventListener('touchend',e=>{if(touch&&e.changedTouches.length){const p=e.changedTouches[0],x=p.clientX-touch.x,y=p.clientY-touch.y;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y)*1.6)navigate(x<0);}touch=null;},opts);
  surface.addEventListener('touchcancel',()=>{touch=null;},opts);
  surface.addEventListener('wheel',e=>{
    if(!eligible(e.target)||e.ctrlKey)return;
    const now=Date.now();if(!wheel||now-wheel.time>220)wheel={x:0,y:0,time:now,done:false};
    wheelGestures.set(root,wheel);
    wheel.time=now;const scale=e.deltaMode===1?16:e.deltaMode===2?surface.clientWidth:1;
    wheel.x-=e.deltaX*scale;wheel.y+=e.deltaY*scale;
    if(Math.abs(wheel.x)>70&&Math.abs(wheel.x)>Math.abs(wheel.y)*1.6){e.preventDefault();if(!wheel.done){wheel.done=true;navigate(wheel.x<0);}}
  },{...opts,passive:false});
  return ()=>life.abort();
}
