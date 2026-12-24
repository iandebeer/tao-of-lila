import {unifiedReading} from './unified-reading.js?v=768e3f0aaa6c9d38';
import {normalizeKoan} from './text.js?v=768e3f0aaa6c9d38';
import {tilePictogram} from './pictograms.js?v=768e3f0aaa6c9d38';
import {createExperience,companions,icon,returningBookshop} from './experience.js?v=768e3f0aaa6c9d38';
import {diaryCover,installDiaryGestures,latestReading,diarySelection} from './diary.js?v=768e3f0aaa6c9d38';
import {horizontalFlip} from './card-shell.js?v=768e3f0aaa6c9d38';
import {appPath} from './paths.js?v=768e3f0aaa6c9d38';
import {createPrivateCasting} from './private-casting.js?v=768e3f0aaa6c9d38';
import {availablePersonas,personaEntryRoute,personaCards,personaForm,personaAvatar} from './personas.js?v=768e3f0aaa6c9d38';
import {splashMarkup,bindSplashTerms,aiDisclosure} from './splash.js?v=768e3f0aaa6c9d38';
import {bindPersonaFields,readPersonaFields} from './persona-fields.js?v=768e3f0aaa6c9d38';
import {localStateField} from './local-field.js?v=768e3f0aaa6c9d38';
import {installStateViewer,stateControl,hexControl,leelaCard,hexagramCard,hexagramThumbnail,lineFigure} from './state-viewer.js?v=768e3f0aaa6c9d38';
import {api} from './api.js?v=768e3f0aaa6c9d38';
import {createInterpretationFlow} from './interpretation-flow.js?v=768e3f0aaa6c9d38';
import {diaryTitle} from './persona-fields.js?v=768e3f0aaa6c9d38';
import {journey,preview,scenario} from './service.js?v=768e3f0aaa6c9d38';
import {scenarios} from './demo.js?v=768e3f0aaa6c9d38';
import {esc,label,action,questionDisplay,hexagram,reading,movement,movementDerivation,artwork,loadAssets} from './components.js?v=768e3f0aaa6c9d38';
import {mountJourneyCeremony} from './ceremony.js?v=768e3f0aaa6c9d38';
import {bindMonk,composer,guide,stalks} from './monk.js?v=768e3f0aaa6c9d38';
import {bookPrompt,panelCount,prologue,bookCover,bookSpread,castPanel,installBookTurns} from './bookshop.js?v=768e3f0aaa6c9d38';
const main=document.querySelector('main'), nav=document.querySelector('#navigation'), status=document.querySelector('#status');
const interpretationFlow=createInterpretationFlow(journey);
const privateCasting=createPrivateCasting();
const illustratedJourney=true;
let castingAnnotation='', readingReturn=null;
let accountAIConsent=false, monkReturn=null,renderedHash=null,hexRole='primary';
let personas=[], editingPersona=null, selectedPersonaId=null, acceptedAvatar=null, pendingAvatar=null, disposeSplash=()=>{},disposeDiary=()=>{};
let stateCatalog=null, stateCatalogPromise, personaLoading=api.authenticated;
let data=null, catalog=[], labels={}, draft='', journal='', dirty=false, timer, ceremony, ceremonyComplete=false, busy=false, queue=Promise.resolve();
let bookPage=0, perspective='', bookLeaf=location.hash.startsWith('#tile')?'tile':'notes', bookSummaries=[], disposeBook=()=>{}, bookTimer;
const bookEdits=new Map(),disabledControls=new Map();
const experience=createExperience({getData:()=>data,getPersona:activePersona,command,go,render,request:api.request,getConsent:()=>accountAIConsent,getStage:stage,getContext:monkViewContext});
const link=(route,text,secondary=false)=>`<a class="button ${secondary?'secondary':''}" href="#${route}">${text}</a>`;
const w=()=>data.workflow;
const heading=(eyebrow,title)=>`<div class="page-head"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div>`;
const buttons=content=>`<div class="actions">${content}</div>`;
const fieldError='<p id="form-error" class="error" role="alert"></p>';
const context=()=>`<div class="context"><small>FROM ${label(data.previousState)}</small><p>CURRENT · ${label(data.fromState)}</p></div>`;
function personaSelection(){return personaCards(personas,selectedPersonaId);}
function personaKind(){
  return illustratedJourney?(editingPersona?.personaContext??perspective):'';
}
function createPersonaScreen(){
  const kind=personaKind();
  const form=personaForm(editingPersona,acceptedAvatar,kind);
  const scene=kind==='Fictional'?'Creating a fictional persona. Choose a character name. The book title and author are optional.':kind==='Historical'?'Creating a historical persona. Give the historical person’s name and any known circumstances.':'Creating a personal persona. A chosen name is required. Sex, age and location are optional.';
  const help=companions().replace(/<button[^>]*data-action="open-diary"[\s\S]*?<\/button>/,'');
  const change=editingPersona?'':action('change-perspective','← Change perspective',true);

  return illustratedJourney?change+form.replace('<p id="avatar-status"',`<label for="portrait-file">Choose a local portrait</label><input id="portrait-file" type="file" accept="image/png,image/jpeg,image/webp">
    <label class="ai-choice"><input id="portrait-consent" type="checkbox"> I consent to sending these persona details to OpenAI to generate a portrait.</label><p id="avatar-status"`)+help:form;
}
function personaDraft(){return {draftName:document.querySelector('#persona-name').value,draftDescription:document.querySelector('#persona-description').value,draftContext:editingPersona?.personaContext||(illustratedJourney?perspective:''),draftAttributes:readPersonaFields(document,editingPersona,personaKind()),draftAvatar:acceptedAvatar,draftRevision:editingPersona?.personaRevision??null};}
async function selectPersona(id,openCover=true){castingAnnotation='';readingReturn=null;await saveDraft();experience.reset();hexRole='primary';await api.request(`/personas/${id}/select`,'POST');selectedPersonaId=Number(id);journey.clear();data=null;await load();if(openCover)go('diary-cover');}
async function choosePersonas(){
  await saveDraft();accountAIConsent=(await api.request('/account-preferences')).readingAIConsent;personas=availablePersonas(await api.request('/personas'));editingPersona=null;acceptedAvatar=null;pendingAvatar=null;
  if(personas.length===1){selectedPersonaId=personas[0].personaId;await api.request(`/personas/${selectedPersonaId}/select`,'POST');}
  else if(!personas.some(p=>p.personaId===selectedPersonaId))selectedPersonaId=null;
  personaLoading=false;if(illustratedJourney&&!personas.length){bookPage=0;perspective='';go('bookshop');}else go(illustratedJourney||personas.length?'bookshelf':personaEntryRoute(personas));
}
function castingLinks(r){const pair={primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines};return hexControl(r.primaryBinaryValue,`${r.primaryKingWenNumber} · ${name(r.primaryKingWenNumber)}`,pair)+(r.numberChanging?` → ${hexControl(r.transformedBinaryValue,`${r.transformedKingWenNumber} · ${name(r.transformedKingWenNumber)}`,{...pair,role:'resulting'})}`:'');}
function identity(){const r=w().workflowCasting?.result;return r?castingLinks(r):'';}
function name(number){return catalog.find(h=>h.hexagramNumber===number)?.hexagramName||Object.values(labels).find(h=>h.hexagramNumber===number)?.hexagramName||'Name not supplied';}

function splash(){return splashMarkup();}
function guideFirstPage(name){
  return `${name?name+', welcome':'Welcome'}. Hold these words in mind. When you are ready, begin your first casting.`;
}
function bookView(){
  const route=location.hash.slice(1), historical=route.startsWith('diary/');
  const events=data.history||[], index=historical?events.findIndex(e=>e.eventId===Number(route.split('/')[1])):-1;
  if(historical&&index<0)return `<p>This diary entry is unavailable.</p>${action('resume','Return to journey')}`;
  const event=historical?events[index]:events.find(e=>e.eventId===w().workflowEventId);
  const tileId=event?.from??w().workflowFrom??data.game.gameCurrentState.stateId;
  const result=event?.casting??null, leaf=bookLeaf;
  const field=(kind,fallback)=>bookEdits.get(bookKey(kind,event?.eventId))?.text??fallback??'';
  const savedReadingLink=event?.interpretation?`<a class="button secondary" href="#saved-reading/${event.eventId}">Saved interpretation</a>`:'';
  const actions=historical? savedReadingLink+action('resume','Return to current journey',true)
    : ['progress','question'].includes(stage())?action('book-begin','Begin casting')
    : stage()==='casting'?action('continue-casting','Resume casting')
    : ['result','interpretation'].includes(stage())?`${savedReadingLink}${data.aiConsent!==false&&!data.interpretation?`<p role="status">${interpretationFlow.pending?'Preparing the saved reading…':'Reading unavailable.'}</p>${interpretationFlow.pending?'':action('generate','Retry reading',true)}`:action('board-move',`${diePips(result.lilaMoveSquares)}<span>${result.lilaMoveSquares?'Move '+result.lilaMoveSquares:'Stay'} · Continue to reflection</span>`)}`
    : stage()==='reflection'?action('book-finish','Continue to movement')
    : stage()==='movement'?action('acknowledge',`Turn to tile ${data.movement.final.stateId}`)
    : action('resume','Continue journey');
  const tile=stateCatalog?.stateViews.find(s=>s.identity.stateId===Number(tileId))?.identity;
  const reading=leaf==='notes'&&result;
  const moving=reading&&!historical&&stage()==='movement';
  const illustration=reading?castPanel(result,binary=>hexagramThumbnail(stateCatalog,binary),
    lineFigure(result.primaryBinaryValue,6,result.changingLines),!historical)
    +(moving?movementDerivation(result)+movement(data.movement):''):'';
  const scene=[`Leela tile ${tileId} ${tile?.stateName||''}. ${tile?.stateDescription||''}`,
    leaf==='notes'?bookPrompt:'',
    reading?`Hexagram ${result.primaryKingWenNumber} ${name(result.primaryKingWenNumber)}. Changing lines: ${result.changingLines?.join(', ')||'none'}. Resulting hexagram ${result.transformedKingWenNumber} ${name(result.transformedKingWenNumber)}. Recorded move: ${result.lilaMoveSquares}. ${moving?`Landing ${data.movement.landing.stateId}, final tile ${data.movement.final.stateId} ${data.movement.final.stateName}.`:''} ${bookSummaries[result.primaryKingWenNumber-1]?.join(' ')||''}`:''
  ].join(' ');
  const intro=leaf==='notes'&&!result&&!historical&&stage()==='question'&&!events.length?
    guideFirstPage(activePersona()?.personaName):reading?introduction('reading',`Your six lines form hexagram ${result.primaryKingWenNumber}, ${name(result.primaryKingWenNumber)}. Read the Image slowly. What do you recognise in it? Your cast gives you ${result.lilaMoveSquares===0?'a moment to stay here':result.lilaMoveSquares===1?'one step':result.lilaMoveSquares+' steps'} in Leela.`)
    :leaf==='tile'?introduction('tile',`This is your Leela tile, ${tile?.stateName||tileId}. Look at the picture before you turn the page. What catches your eye? You can write it down on the facing page.`):'';
  return bookSpread({illustration,scene,intro,enabled:accountAIConsent,leaf,tileId,note:field('note',event?.tileNote??data.tileNote),reflection:field('reflection',event?.journal),
    result,summaries:bookSummaries,name:result?name(result.primaryKingWenNumber):'',status:bookEdits.size?'Changes waiting to save':'',
    bookmark:events.length>0,entry:event,previous:events[index+1],next:events[index-1],
    historical,actions:leaf==='notes'?actions:`${stateControl(tileId,'What does this tile mean?')}${stage()==='casting'&&!historical?action('continue-casting','Resume casting'):''}`});
}
function bookKey(kind,eventId){return `${selectedPersonaId}:${eventId??'draft'}:${kind}`;}
function saveBookEdits(){
  clearTimeout(bookTimer);
  const operation=async()=>{
    for(const [key,edit] of [...bookEdits]){
      if(edit.persona!==selectedPersonaId)continue;
      const label=document.querySelector('.book-save');if(label)label.textContent='Saving…';
      try{await command(edit.eventId?(edit.kind==='note'?'entry-note':'entry-reflection'):'tile-note',edit.text,edit.eventId?{eventId:edit.eventId}:null);}catch(error){if(label)label.textContent='Not saved. Your edits remain here for retry.';throw error;}
      if(bookEdits.get(key)===edit)bookEdits.delete(key);
    }
    const label=document.querySelector('.book-save');if(label)label.textContent=bookEdits.size?'Changes waiting to save':'Saved to your diary';
  };
  queue=queue.catch(()=>{}).then(operation);return queue;
}
function auth(signup){return splashMarkup(signup);}function encounter(){
  const r=w()?.workflowCasting?.result;
  return data&&w().workflowEventId?{persona:selectedPersonaName(),eventId:w().workflowEventId,question:w().workflowQuestion,interpretation:data.interpretation,pending:interpretationFlow.pending,error:interpretationFlow.error,aiConsent:data.aiConsent,selection:r?{primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:'primary'}:null}:null;
}
function castingLines(){const lines=w().workflowCasting?.completedLines||[];return `<div class="casting-lines" aria-label="${lines.length} of six lines cast, bottom first">${Array.from({length:6},(_,i)=>{const line=lines.find(l=>l.lineNumber===i+1);return `<div class="${line?`${line.lineValue%2?'yang':'yin'} ${line.isChanging?'changing':''}`:'uncast'}" aria-label="${line?`Line ${i+1}: ${line.lineValue} · ${esc(line.lineInterpretation)}`:`Line ${i+1}`}" ><span></span><span></span></div>`;}).join('')}</div>`;}
function tileActions(){return experience.position()===0?`<nav class="entry-casting" aria-label="Casting actions">${action(experience.tileControls(0).action,experience.tileControls(0).label)}</nav>`:'';}
function castingQuestion(){return `<section class="narrow casting-question">${heading('A new casting','Hold your question.')}<p class="koan">${esc(bookPrompt)}</p>${questionDisplay(data.diary?.personal_question||w().workflowQuestion)}<form id="casting-question-form"><label for="casting-question">Ask a question specific to this casting.</label><textarea id="casting-question" placeholder="Optional — leave blank to use your enduring question">${esc(castingAnnotation)}</textarea><p class="help">This adds to your enduring question for this casting.</p>${fieldError}${buttons('<button type="submit">Begin casting</button>'+action('resume','Return to your journey',true))}</form></section>`;}
function completeReading(){const r=w().workflowCasting.result;return `<section data-current-encounter="${w().workflowEventId}">${unifiedReading(stateCatalog,r,data.interpretation,{pending:interpretationFlow.pending,error:interpretationFlow.error,aiConsent:data.aiConsent,question:w().workflowQuestion})}${fieldError}</section>`;}
function openCompleteReading(lines=false){
  document.querySelector('dialog.state-viewer')?.close?.();
  if(location.hash.startsWith('#saved-reading/')){document.querySelector('#reading-changing-lines')?.scrollIntoView({block:'start'});return;}
  readingReturn='interpretation';go('complete-reading');
  if(lines)document.querySelector('#reading-changing-lines')?.scrollIntoView({block:'start'});
}

function monkViewContext(){
  const workflow=data?.workflow;
  const card=document.querySelector('dialog.state-viewer [data-card]')||document.querySelector('main [data-card]');
  const historical=location.hash.match(/^#(?:saved-reading|diary)\/(\d+)$/);
  const explicit=historical?data?.history?.find(e=>e.eventId===Number(historical[1])):null;
  const tileId=card?.dataset.card?.startsWith('leela-')?Number(card.dataset.card.slice(6)):explicit?.from??experience.position();
  const browsing=tileId!==data?.game?.gameCurrentState?.stateId;
  const event=explicit||(browsing?data?.history?.find(e=>e.from===tileId):null);
  const r=event?.casting||(browsing?null:workflow?.workflowCasting?.result);
  const hex=card?.dataset.card?.startsWith('hexagram-')?Number(card.dataset.card.slice(9)):null;
  const pair=card?.querySelector('[data-primary]')?.dataset;
  return {screen:location.hash.slice(1),tileId,eventId:event?.eventId??(browsing?null:workflow?.workflowEventId)??null,...(r?{primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:hexRole}:{}),...(pair?{primary:Number(pair.primary),resulting:Number(pair.resulting),changing:(pair.changing||'').split(',').filter(Boolean).map(Number),role:pair.role}:{}),...(hex!==null&&!r&&!pair?{primary:hex,resulting:hex,changing:[]}:{}),...(hex!==null?{viewedHexagram:hex}: {})};
}
function tileContext(id){
  const current=id===data.game.gameCurrentState.stateId?encounter():null;
  if(current)return current;
  const saved=data.history.find(e=>e.from===id&&e.interpretation);
  return saved?{persona:selectedPersonaName(),eventId:saved.eventId,question:saved.question,interpretation:saved.interpretation}:{persona:selectedPersonaName()};
}
function tile(){const id=experience.position();return `<section class="tile-stage" data-current-encounter="${w().workflowEventId??''}"><nav class="tile-top-pictograms" aria-label="Screen information and persona"></nav>${id?leelaCard(stateCatalog,id,tileContext(id),experience.tileControls(id)):experience.offboard()}${experience.browseBar()}${tileActions()}${companions()}${fieldError}</section>`;}
function progress(){return tile();}
function diePips(amount){
  const positions={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
  return amount?`<span class="die" role="img" aria-label="${amount} pips">${Array.from({length:9},(_,i)=>`<span class="${positions[amount]?.includes(i+1)?'pip':''}"></span>`).join('')}</span>`:'<span class="action-symbol" aria-hidden="true">○</span>';
}
function readingActions(r){
  return `<nav class="journey-actions reading-actions" aria-label="Reading actions"><button type="button" ${r.numberChanging?'':'disabled'} data-action="resulting-hexagram" data-primary="${r.primaryBinaryValue}" data-resulting="${r.transformedBinaryValue}" data-changing="${r.changingLines.join(',')}" data-role="resulting" aria-label="Resulting hexagram ${r.transformedKingWenNumber}">${r.numberChanging?hexagramThumbnail(stateCatalog,r.transformedBinaryValue):'<span aria-label="No resulting transformation">—</span>'}</button><button type="button" data-action="reading-lines" data-primary="${r.primaryBinaryValue}" data-resulting="${r.transformedBinaryValue}" data-changing="${r.changingLines.join(',')}" aria-label="${r.changingLines.length?'Changing lines '+r.changingLines.join(', '):'No changing lines'}">${lineFigure(r.primaryBinaryValue,6,r.changingLines)}</button><button type="button" data-action="board-move" aria-label="${data.movement?.amount?'Activate move '+data.movement.amount:'Stay'}">${data.movement?.amount?diePips(data.movement.amount):'<span class="stay">Stay</span>'}</button></nav>`;
}
function selectedPersonaName(){return personas.find(p=>p.personaId===(data?.game?.gameJourney?.journeyPersonaId??selectedPersonaId))?.personaName||'';}
function question(){return `<section class="narrow">${heading('An intention for this encounter','What is asking<br>for your attention?')}${context()}<form id="question-form">${preview?'':buttons(action('suggest','Use a question from the last interpretation',true))}<label for="question">${esc(selectedPersonaName()?`${selectedPersonaName()}’s question`:'Your question')} · edit or replace freely</label><textarea id="question" required placeholder="What might I understand more clearly?">${esc(draft)}</textarea><small id="save-state" class="help">${dirty?'Unsaved changes':'Changes are saved as you write.'}</small>${fieldError}${buttons('<button type="submit">Begin Casting</button>'+action('view-tile','View tile',true))}</form></section>`;}
let visibleGuide;
function introduction(kind,words){
  const key=`leela-preview-guide-${selectedPersonaId}-${kind}`;
  if(visibleGuide!==key){
    try{
      if(localStorage.getItem(key))return '';
      localStorage.setItem(key,'seen');
    }catch{}
    visibleGuide=key;
  }
  return words;
}
function castingScene(){
  return `${stalks} ${w().workflowCasting.completedLines.length} of six lines cast. ${bookPrompt}`;
}
function casting(){const lines=w().workflowCasting.completedLines;return `<section class="ceremony-panels"><h2 class="casting-prompt">${esc(bookPrompt)}</h2><div class="ceremony-stage"><button type="button" class="casting-display" data-action="next" aria-label="${w().workflowCasting.result?'View saved hexagram':`Tap the stalks to cast line ${lines.length+1}`}"><svg id="scene" viewBox="0 0 1200 620" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Yarrow stalk arrangement"></svg><span class="casting-tap-hint">${w().workflowCasting.result?'View hexagram':'Tap the stalks'}</span></button><div class="ceremony-dock"><div id="casting-lines">${castingLines()}</div><p id="caption" aria-live="polite"></p><p id="casting-status"></p>${fieldError}${buttons(`<button type="button" class="companion-pictogram casting-tile-control" data-action="view-tile" aria-label="View tile" title="View tile after casting is complete" ${w().workflowCasting.result?'':'disabled'}>${tilePictogram}</button>`+(preview?action('skip','Preview: complete casting',true):''))}</div></div>${companions()}</section>`;}

function interpretation(){
  const r=w().workflowCasting.result;
  return `<section data-current-encounter="${w().workflowEventId}">${hexagramCard(stateCatalog,{primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:hexRole},encounter())}${r.numberChanging?`<nav class="hex-browse" aria-label="Browse cast hexagrams"><button type="button" data-action="primary-hexagram" ${hexRole==='primary'?'disabled':''}>← Primary</button><button type="button" data-action="resulting-hexagram" ${hexRole==='resulting'?'disabled':''}>Resulting →</button></nav>`:''}${hexRole==='primary'?readingActions(r):''}${companions()}${fieldError}</section>`;
}

function reflection(){return `<section class="narrow">${heading('Your reflection','What stays with you?')}<p>Having read the source texts or saved AI interpretation, write your own understanding, feelings, or questions below.</p>${questionDisplay(w().workflowQuestion)}<p class="serif">${identity()}</p><small>Changing lines: ${w().workflowCasting.result.changingLines.join(', ')||'none'}</small><form id="journal-form"><label for="journal">Your journal</label><textarea id="journal" placeholder="Begin wherever you are…">${esc(journal)}</textarea><small id="save-state" class="help">${dirty?'Unsaved changes':'Your writing is saved as you pause.'}</small>${fieldError}${buttons('<button type="submit">Save / Continue</button>')}</form></section>`;}
function consequence(){return `<section>${heading('Movement and consequence','Carry the insight forward.')}${questionDisplay(w().workflowQuestion)}${movementDerivation(w().workflowCasting.result)}${movement(data.movement)}<p>Your reflection is saved. Continue to acknowledge this movement and update your journey.</p>${fieldError}${buttons(action('acknowledge','Continue the Journey'))}</section>`;}
function history(){return `<section>${heading(data.terminal?'Journey complete':'Your journal',data.terminal?'A place of arrival.':'The path you have taken.')}${data.terminal?`<article class="current"><h2>${label(data.game.gameCurrentState)}</h2><p>${data.history.length} recorded moves</p></article>`:''}<div class="history">${data.history.length?data.history.map(event=>`<details><summary>${esc(event.createdAt?.slice(0,10))} · ${esc(event.from)} → ${esc(event.to)} · ${esc(normalizeKoan(event.question))}</summary><p>${castingLinks(event.casting)}. Changing lines: ${esc(event.casting.changingLines.join(', ')||'none')}</p><details><summary>Saved interpretation</summary>${reading(event.interpretation,[event.question])}</details><h3>Your reflection</h3><p class="journal-text">${esc(event.journal||'No journal entry recorded.')}</p></details>`).join(''):'<p>Your first encounter is still ahead.</p>'}</div>${data.terminal?'':buttons(action('resume','Return to the journey',true))}</section>`;}
function activePersona(){return personas.find(p=>p.personaId===selectedPersonaId);}
function closedDiary(){const p=activePersona();return p?diaryCover(p,data.history):personaSelection();}
function savedReading(){
  const id=Number(location.hash.split('/')[1]),event=data.history.find(e=>e.eventId===id&&e.interpretation);
  if(!event)return `<section><p>No completed saved reading is available.</p>${buttons(action('diary-cover','Return to diary'))}</section>`;
  return `<section class="diary-paper"><h1>Saved I Ching reading</h1>${unifiedReading(stateCatalog,event.casting,event.interpretation,{question:event.question})}</section>`;
}
function savedResult(){
  const id=Number(location.hash.split('/')[1]),event=data.history.find(e=>e.eventId===id);
  if(!event)return `<p>This saved casting is unavailable.</p>${action('diary-cover','Return to diary')}`;
  const r=event.casting,selection={primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:hexRole};
  const savedContext={persona:selectedPersonaName(),eventId:id,question:event.question,interpretation:event.interpretation,selection};
  return `<section>${hexagramCard(stateCatalog,selection,savedContext).replaceAll('data-view-lines',`data-action="reading-lines" data-reading-event="${id}"`)}${hexRole==='resulting'?action('primary-hexagram','Return to primary hexagram',true):''}<nav class="journey-actions reading-actions" aria-label="Saved casting actions"><button type="button" data-action="resulting-hexagram" ${r.numberChanging?'':'disabled'} aria-label="Resulting hexagram">${r.numberChanging?hexagramThumbnail(stateCatalog,r.transformedBinaryValue):'—'}</button><button type="button" data-action="reading-lines" data-reading-event="${id}" aria-label="Changing lines">${lineFigure(r.primaryBinaryValue,6,r.changingLines)}</button>${id===w().workflowEventId&&!event.completed?action('board-move',diePips(r.lilaMoveSquares)): '<button type="button" disabled aria-label="This saved move is already complete">✓</button>'}</nav>${action('diary-cover','Return to diary',true)}</section>`;
}
function diary(){
  const p=activePersona(),events=data.history||[],{hasDraft,draft:showDraft,event}=diarySelection(events,stage(),location.hash.split('/')[1]),index=events.indexOf(event);
  const current=event?.eventId===w().workflowEventId,editableQuestion=showDraft&&stage()==='question',editableReflection=current&&stage()==='reflection';
  return `<section class="diary-open" data-diary-surface data-diary-open aria-label="${esc(p.personaName)} diary"><header class="diary-toolbar"><h1>${esc(p.personaName)} · Diary</h1>${action('diary-cover','Close diary',true)}</header><details class="diary-paper"><summary>Inside cover · Persona description</summary><form id="diary-description"><label for="inside-cover">About this persona</label><textarea id="inside-cover">${esc(p.personaDescription||'')}</textarea><button>Save description</button></form>${action('diary-edit','Edit first-page profile',true)}${fieldError}</details><nav class="diary-index" aria-label="Dated encounter index">${hasDraft?`<a href="#diary/draft" ${showDraft?'aria-current="page"':''}>Current encounter</a>`:''}${events.map(e=>`<a href="#diary/${e.eventId}" ${e===event?'aria-current="page"':''}>${esc(e.createdAt?.slice(0,10))} · Encounter ${e.eventId}</a>`).join('')||'<p>Your first encounter is ahead.</p>'}</nav><article class="diary-paper"><h2>${event?`${esc(event.createdAt?.slice(0,10))} · Encounter ${event.eventId}`:showDraft?'Current encounter':'A new encounter'}</h2>${editableQuestion?question():event?`<h3>Question</h3><p class="journal-text">${esc(normalizeKoan(event.question))}</p>`:showDraft?questionDisplay(w().workflowQuestion)+buttons(action('resume','Continue casting')):buttons(action('resume','Continue journey'))}${editableReflection?reflection():event?`<h3>Your reflection</h3><p class="journal-text">${esc(event.journal||'No reflection recorded.')}</p>`:''}${event?.interpretation?`<details><summary>Saved AI interpretation</summary>${reading(event.interpretation)}</details>`:''}</article><nav class="diary-pagination" aria-label="Diary pages">${events[index+1]?`<a href="#diary/${events[index+1].eventId}">Previous</a>`:''}${events[index-1]?`<a href="#diary/${events[index-1].eventId}">Next</a>`:hasDraft&&!showDraft?'<a href="#diary/draft">Next</a>':''}${action('resume','Continue journey',true)}</nav></section>`;
}
function settings(){return `<section class="narrow"><h1>Account settings</h1><form id="account-settings"><label class="ai-choice"><input id="reading-ai" type="checkbox" ${accountAIConsent?'checked':''}>Use AI for my readings (optional)</label><p>${aiDisclosure}</p><p>When off, source texts, reflection and movement remain available. Existing saved readings stay in your diary.</p><button>Save preferences</button>${fieldError}</form></section>`;}
function paused(){return `<section class="narrow">${heading('A moment of stillness','Your place is kept.')}<p>The last accepted step is saved${preview?' in this browser preview':' on the server'}. Return whenever you are ready.</p>${buttons(action('resume','Resume the journey'))}</section>`;}
function sync(value,resetDrafts=false){data=value;if(resetDrafts){draft=w().workflowQuestion;journal=w().workflowJournal;dirty=false;}}
function stage(){return data.terminal?'completion':w().workflowStage;}
function renderPersonaOrb(route){
  let orb=document.querySelector('#persona-orb');
  if(!orb){orb=document.createElement('button');orb.id='persona-orb';orb.className='persona-orb';orb.type='button';document.querySelector('.leela-brand-tools').prepend(orb);}
  const persona=personas.find(p=>p.personaId===(data?.game?.gameJourney?.journeyPersonaId??selectedPersonaId));
  orb.hidden=!api.authenticated||['private-casting','splash','login','signup'].includes(route);
  orb.disabled=personaLoading;orb.setAttribute('aria-label',personaLoading?'Loading persona':persona?`${persona.personaName} · perspective`:'Create persona');
  orb.innerHTML=personaLoading?'…':persona?personaAvatar(persona.personaAvatar,persona.personaName):'?';
  orb.dataset.action=persona?'persona-perspective':'create-persona';
}
function openPersonaPerspective(){
  const persona=personas.find(p=>p.personaId===(data?.game?.gameJourney?.journeyPersonaId??selectedPersonaId));if(!persona)return;
  const dialog=document.createElement('dialog');dialog.className='persona-perspective';dialog.setAttribute('aria-label',`${persona.personaName} perspective`);
  dialog.innerHTML=`<header><h2>${esc(persona.personaName)}’s question</h2><button type="button" data-close-perspective aria-label="Close question">×</button></header>${data?questionDisplay(data.diary?.personal_question||'No personal question saved yet.'):'<p>No question yet.</p>'}<div class="actions"><button type="button" data-perspective-diary>View diary</button></div>`;
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelector('[data-close-perspective]').onclick=()=>dialog.close();
  dialog.querySelector('[data-perspective-diary]').addEventListener('click',()=>{dialog.close();void run(async()=>{await saveDraft();if(!data)await load();go('diary');});});
  dialog.showModal();
}
function render(){
  const priorCard=main.querySelector('[data-card]'),priorFace=priorCard?{id:priorCard.dataset.card,back:!priorCard.querySelector('[data-card-back]').hidden,scroll:priorCard.querySelector('.card-prose')?.scrollTop||0}:null;
  renderedHash=location.hash;
  disposeSplash();disposeDiary();
  if(location.hash!=='#settings'&&monkReturn)monkReturn=null;
  const menu=document.querySelector('.journey-menu');if(menu)menu.open=false;
  ceremony?.dispose();ceremony=null;ceremonyComplete=false;
  let route=(location.hash.slice(1)||'splash').split('/')[0];
  if(route!=='private-casting'&&privateCasting.active)privateCasting.clear();
  if(route==='private-casting'&&(!api.authenticated||!privateCasting.active)){if(!api.authenticated)privateCasting.clear();route=api.authenticated?'personas':'login';}
  if(data && !['private-casting','splash','login','signup','paused','history','personas','create-persona','tile','settings','diary','diary-cover','saved-reading','saved-result','complete-reading','casting-question','bookshop','bookshelf','monk'].includes(route))route=stage();
  if(!data && !['private-casting','splash','login','signup','personas','create-persona','settings','bookshop','bookshelf','monk'].includes(route))route='login';
  if(data&&stage()==='casting'&&!w().workflowCasting?.result&&['tile','progress','question'].includes(route))route='casting';
  if(data&&route==='complete-reading'&&!w().workflowCasting?.result)route=stage();
  if(data&&route==='casting-question'&&!['progress','question'].includes(stage()))route=stage();
  const screens={'casting-question':castingQuestion,'complete-reading':completeReading,bookshelf:()=>personaLoading?'<p role="status">Opening the Bookshop…</p>':returningBookshop(personas,selectedPersonaId),monk:()=>experience.monk(),settings,diary:()=>experience.diary(),'diary-cover':closedDiary,'saved-reading':savedReading,'saved-result':savedResult,'private-casting':()=>privateCasting.markup(name),personas:personaSelection,'create-persona':createPersonaScreen,splash,login:()=>auth(false),signup:()=>auth(true),progress,tile,question,casting,result:interpretation,interpretation,reflection,movement:consequence,completion:history,history,paused};
  screens.bookshop=()=>prologue(bookPage,perspective);
  screens.progress=tile;screens.tile=tile;screens.question=tile;screens.vortex=tile;
  screens.result=interpretation;screens.interpretation=interpretation;
  screens.reflection=interpretation;screens.movement=interpretation;
  document.querySelector('.masthead').hidden=!screens[route];
  document.body.dataset.journeyScreen=route;
  const tools=document.querySelector('.leela-brand-tools');
  for(const control of document.querySelectorAll('.tile-top-pictograms > button'))tools.append(control);
  renderPersonaOrb(route);
  nav.innerHTML=route==='private-casting'?`${action('private-exit','My Personas',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:data?`${preview?'':icon('personas','Home · Bookshop','home')}${action('pause','Pause',true)}${action('history','History',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:api.authenticated?`${action('personas','My Personas',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:'<a href="#login">Log In</a>';
  main.innerHTML=(preview?`<div class="demo-banner">Development preview · ${esc(scenario)} · browser-only example, no account or interpretation request <label for="scenario">Example</label><select id="scenario">${scenarios.map(s=>`<option ${s===scenario?'selected':''}>${s}</option>`).join('')}</select> ${action('reset','Reset example',true)}</div>`:'')+(screens[route]||splash)();
  const tileTools=main.querySelector('.tile-top-pictograms');
  if(tileTools){tileTools.append(tools.querySelector('[data-screen-info-key]'),tools.querySelector('#persona-orb'));}
  if(!main.querySelector('.monk-guide'))visibleGuide=null;
  const nextCard=main.querySelector('[data-card]');if(priorFace&&nextCard?.dataset.card===priorFace.id&&priorFace.back){nextCard.querySelector('[data-card-front]').hidden=true;nextCard.querySelector('[data-card-back]').hidden=false;nextCard.querySelector('.card-prose').scrollTop=priorFace.scroll;}
  experience.bind(main);
  main.querySelectorAll('[data-open-persona-diary]').forEach(b=>b.onclick=()=>run(async()=>{await selectPersona(Number(b.dataset.openPersonaDiary),false);experience.remember();go('diary');}));
  disposeBook();disposeBook=installBookTurns(main,leaf=>{if(bookLeaf!==leaf){bookLeaf=leaf;render();}});
  main.querySelectorAll('[data-book-leaf]').forEach(button=>button.addEventListener('click',()=>{bookLeaf=button.dataset.bookLeaf;render();}));
  main.querySelectorAll('[data-book-page]').forEach(button=>button.addEventListener('click',()=>{bookPage=Math.max(0,Math.min(panelCount-1,bookPage+Number(button.dataset.bookPage)));render();}));
  main.querySelectorAll('[data-book-perspective]').forEach(button=>button.addEventListener('click',()=>{perspective=button.dataset.bookPerspective;
    editingPersona=null;acceptedAvatar=null;pendingAvatar=null;go('create-persona');}));
  main.querySelectorAll('[data-book-field]').forEach(field=>field.addEventListener('input',()=>{
    const eventId=location.hash.startsWith('#diary/')?Number(location.hash.split('/')[1]):w().workflowEventId;
    const kind=field.dataset.bookField,key=bookKey(kind,eventId);
    bookEdits.set(key,{persona:selectedPersonaId,eventId,kind,text:field.value});
    const label=main.querySelector('.book-save');if(label)label.textContent='Unsaved changes';
    clearTimeout(bookTimer);bookTimer=setTimeout(()=>{if(busy){bookTimer=setTimeout(()=>void saveBookEdits().catch(showError),900);}else void saveBookEdits().catch(showError);},900);
  }));
  window.LeelaScreenInfo?.update(tileTools?'tile':route==='create-persona'&&editingPersona?'edit-persona':(screens[route]?route:'splash'));
  document.title=`${route.charAt(0).toUpperCase()+route.slice(1)} · Dao of Leela`;
  disposeSplash=bindSplashTerms(document);
  disposeDiary=installDiaryGestures(main,()=>go('diary'),()=>{if(!busy)go('diary-cover');},horizontalFlip);
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
  document.querySelector('#scenario')?.addEventListener('change',e=>{location.href=`?demo&scenario=${encodeURIComponent(e.target.value)}#progress`;});
  document.querySelector('#password-visibility')?.addEventListener('click',e=>{const input=document.querySelector('#password');const show=input.type==='password';input.type=show?'text':'password';e.currentTarget.textContent=show?'Hide password':'Show password';e.currentTarget.setAttribute('aria-pressed',String(show));});
  document.querySelector('#auth')?.addEventListener('submit',e=>{e.preventDefault();const username=e.target.username.value,password=e.target.password.value,options=route==='signup'?{authEmail:e.target.email.value.trim(),authAIConsent:e.target.ai.checked}:{};run(async()=>{if(!preview)await api.authenticate(route==='signup'?'register':'login',username,password,options);if(preview){await load();go();}else await choosePersonas();});});
  document.querySelector('#diary-description')?.addEventListener('submit',e=>{e.preventDefault();const p=activePersona(),description=document.querySelector('#inside-cover').value;run(async()=>{const saved=await api.request(`/personas/${p.personaId}`,'PUT',{draftName:p.personaName,draftDescription:description,draftContext:p.personaContext,draftAttributes:p.personaEvolvingAttributes||p.personaInitialAttributes,draftAvatar:p.personaAvatar,draftRevision:p.personaRevision});personas=personas.map(value=>value.personaId===saved.personaId?saved:value);status.textContent='Description saved.';});});
  document.querySelector('#account-settings')?.addEventListener('submit',e=>{e.preventDefault();const consent=document.querySelector('#reading-ai').checked;run(async()=>{await api.request('/account-preferences','PUT',{readingAIConsent:consent});accountAIConsent=consent;if(data)await load();status.textContent='Preferences saved.';
    if(monkReturn){
      const {route,text,fields}=monkReturn;
      monkReturn=null;
      location.hash=route;
      render();
      window.addEventListener('hashchange',()=>{
        const input=main.querySelector('.monk-form textarea');
        if(input&&location.hash==='#'+route){
          for(const [id,value] of fields){
            const field=document.getElementById(id);
            if(field){field.value=value;if(field.tagName==='SELECT')field.dispatchEvent(new Event('change'));}
          }
          input.value=text;input.focus();
        }
      },{once:true});
    }else render();});});
  bindPersonaFields(document);
  document.querySelector('#persona-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{
      const body=personaDraft();
      const saved=await api.request(editingPersona?`/personas/${editingPersona.personaId}`:'/personas',editingPersona?'PUT':'POST',body);
      if(editingPersona)personas=personas.map(p=>p.personaId===saved.personaId?saved:p);
      else personas.push(saved);
      const firstPage=illustratedJourney&&!editingPersona;
      await selectPersona(saved.personaId,!firstPage);
      if(firstPage){
        perspective='';
        go('tile');
      }
  });});
  document.querySelector('#generate-avatar')?.addEventListener('click',()=>run(async()=>{
    if(illustratedJourney&&!document.querySelector('#portrait-consent').checked)throw Error('Please confirm portrait generation consent first.');
    const body=personaDraft();
    if(!body.draftName.trim()||(!body.draftDescription.trim()&&!body.draftAttributes.some(a=>a.attributeValue!==null)))throw Error('Add a name and some persona details before generating an avatar.');
    const message=document.querySelector('#avatar-status');message.textContent='Generating your avatar…';
    try{
      pendingAvatar=await api.request('/personas/avatar','POST',{...body,draftAvatar:null});
      document.querySelector('#avatar-preview').innerHTML=personaAvatar(pendingAvatar,body.draftName);
      document.querySelector('#accept-avatar').hidden=false;
      document.querySelector('#generate-avatar').textContent='Regenerate';
      message.textContent='Preview ready. Accept this avatar or regenerate it.';
    }catch(error){message.textContent='Your persona details are preserved. Edit the fields above and retry Generate Avatar, choose a local portrait, or save and continue without an avatar.';throw error;}
  }));
  document.querySelector('#portrait-file')?.addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file)return;
    const message=document.querySelector('#avatar-status');
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024){message.textContent='Choose a PNG, JPEG or WebP image under 8 MB.';return;}
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      const size=Math.min(image.naturalWidth,image.naturalHeight),canvas=document.createElement('canvas');canvas.width=canvas.height=512;
      canvas.getContext('2d').drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,512,512);
      acceptedAvatar={avatarDescription:'Player-selected portrait',avatarAsset:canvas.toDataURL('image/png')};
      document.querySelector('#avatar-preview').innerHTML=personaAvatar(acceptedAvatar,'your persona');
      pendingAvatar=null;document.querySelector('#accept-avatar').hidden=true;message.textContent='Portrait selected locally. Save the diary to keep it.';
    }catch{message.textContent='This image could not be opened.';}finally{URL.revokeObjectURL(url);}
  });
  document.querySelector('#accept-avatar')?.addEventListener('click',()=>{
    if(busy||!pendingAvatar)return;acceptedAvatar=pendingAvatar;pendingAvatar=null;
    document.querySelector('#accept-avatar').hidden=true;document.querySelector('#avatar-status').textContent='Avatar accepted. Save the persona to keep it.';
  });
  document.querySelectorAll('[data-persona-audit]').forEach(link=>link.addEventListener('click',e=>{e.preventDefault();run(async()=>{const history=await api.request(`/personas/${link.dataset.personaAudit}/history`);const details=document.createElement('pre');details.style.whiteSpace='pre-wrap';details.textContent=JSON.stringify(history,null,2);link.replaceWith(details);});}));
  document.querySelectorAll('[data-persona]').forEach(button=>button.addEventListener('click',()=>run(async()=>{await selectPersona(button.dataset.persona);})));
  document.querySelectorAll('[data-edit-persona]').forEach(button=>button.addEventListener('click',()=>{if(busy)return;editingPersona=personas.find(p=>p.personaId===Number(button.dataset.editPersona));acceptedAvatar=editingPersona.personaAvatar;pendingAvatar=null;go('create-persona');}));
  document.querySelectorAll('[data-remove-diary]').forEach(button=>button.addEventListener('click',()=>{
    const id=Number(button.dataset.removeDiary);
    const persona=personas.find(p=>p.personaId===id);
    if(busy||!persona||!window.confirm(`Are you sure you want to permanently delete ${diaryTitle(persona)}?\n\nThis will delete the persona, all entries, readings and saved history. This cannot be undone.`))return;
    run(async()=>{
      await api.request(`/personas/${id}/diary`,'DELETE');
      personas=personas.filter(p=>p.personaId!==id);
      for(const [key,edit] of bookEdits)if(edit.persona===id)bookEdits.delete(key);
      if(selectedPersonaId===id||data?.game?.gameJourney?.journeyPersonaId===id){
        clearTimeout(timer);clearTimeout(bookTimer);
        selectedPersonaId=null;data=null;dirty=false;draft='';journal='';journey.clear();
      }
      if(editingPersona?.personaId===id){editingPersona=null;acceptedAvatar=null;pendingAvatar=null;}
      render();
      status.textContent='Diary removed.';
    });
  }));
  document.querySelectorAll('[data-archive-persona]').forEach(button=>button.addEventListener('click',()=>run(async()=>{await api.request(`/personas/${button.dataset.archivePersona}`,'DELETE');data=null;journey.clear();await choosePersonas();})));
  for(const [id,kind] of [['question','draft'],['journal','journal']]){
    document.querySelector(`#${id}`)?.addEventListener('input',e=>{if(kind==='draft')draft=e.target.value;else journal=e.target.value;dirty=true;saveLabel('Unsaved changes');clearTimeout(timer);timer=setTimeout(()=>{void saveDraft().catch(showError);},900);});
  }
  document.querySelector('#casting-question')?.addEventListener('input',e=>{castingAnnotation=e.target.value;});
  document.querySelector('#casting-question-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{await saveDraft();await command('begin',castingAnnotation);castingAnnotation='';go('casting');});});
  document.querySelector('#question-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{if(!draft.trim())throw new Error('Please enter a question before casting.');await saveDraft();await command('begin');go();});});
  document.querySelector('#journal-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{await saveDraft();await command('movement',journal);go();});});
  if(busy)lockControls();
  queueMicrotask(maybeAutoInterpret);
  if(route==='private-casting')ceremony=privateCasting.bind(main);
  if(route==='casting'){
    ceremony=mountJourneyCeremony({svg:document.querySelector('#scene'),engine:w().workflowCasting,saved:w().workflowVisual,
      advance:async previous=>{const engine=await journey.advance(previous);sync(journey.state);return engine;},
      describe:(caption,text,label,complete)=>{document.querySelector('#caption').textContent=caption;document.querySelector('#casting-status').textContent=text;const display=document.querySelector('[data-action="next"]');display.setAttribute('aria-label',complete?'View saved hexagram':`Tap the stalks to cast line ${w().workflowCasting.completedLines.length+1}`);display.querySelector('.casting-tap-hint').textContent=complete?'View hexagram':'Tap the stalks';document.querySelector('#casting-lines').innerHTML=castingLines();ceremonyComplete=complete;const tileControl=main.querySelector('.casting-tile-control');if(tileControl){if(disabledControls.has(tileControl))disabledControls.set(tileControl,!complete);tileControl.disabled=busy||!complete;}const form=main.querySelector('.monk-form');if(form)form.dataset.scene=castingScene();window.LeelaScreenInfo?.update('casting',complete?'The primary hexagram is opening automatically.':`Tap the stalks to cast line ${w().workflowCasting.completedLines.length+1}. The tile pictogram becomes available when all six lines are complete.`);}
    });
  }
}
function go(route=stage()){
  if(illustratedJourney){
    if(['tile','progress'].includes(route))bookLeaf='tile';
    if(['question','result','interpretation','reflection','movement'].includes(route)||route.startsWith('diary/'))bookLeaf='notes';
  }
  location.hash=route;render();
}
function loadStateInfo(){
  return stateCatalogPromise??=(fetch(preview?'./state-views.json?v=768e3f0aaa6c9d38':appPath('/state-views'))
    .then(response=>{if(response.ok===false)throw Error('Tile references could not be loaded. Please reload to retry.');return response.json();})
    .then(catalog=>{stateCatalog=catalog;return catalog;})
    .catch(error=>{stateCatalogPromise=null;throw error;}));
}
async function load(){const [projection,hexagrams]=await Promise.all([journey.load(),preview?fetch('./hexagrams.json?v=768e3f0aaa6c9d38').then(r=>r.json()):api.request('/hexagrams'),loadStateInfo()]);catalog=hexagrams;sync(projection,true);if(stage()==='casting'&&w().workflowCasting?.result)await finishCasting();}
let commandQueue=Promise.resolve();
function command(action,text=null,visual=null){const pending=commandQueue.catch(()=>{}).then(async()=>{sync(await journey.command(action,text,visual));});commandQueue=pending;return pending;}
function saveLabel(text){const node=document.querySelector('#save-state');if(node)node.textContent=text;}
function showError(error){if(error.staleSession)return;const node=document.querySelector('#form-error')||status;node.textContent=error.message;node.classList.add('error');saveLabel('Not saved yet. Your writing is still here; retry before leaving.');}
function saveDraft(){
  clearTimeout(timer);
  const operation=async()=>{
    await experience.flush();
    if(!dirty||!data)return;
    const kind=w().workflowStage==='question'?'draft':'journal';
    if(!['question','reflection'].includes(w().workflowStage))return;
    const text=kind==='draft'?draft:journal;
    saveLabel('Saving…');await command(kind,text);
    dirty=text!==(kind==='draft'?draft:journal);
    saveLabel(dirty?'Unsaved changes':preview?'Saved in this preview':'Saved to your journey');
  };
  if(bookEdits.size)return saveBookEdits().then(()=>{queue=queue.catch(()=>{}).then(operation);return queue;});
  queue=queue.catch(()=>{}).then(operation);return queue;
}
function lockControls(){
  for(const node of document.querySelectorAll('button,input,select,textarea')){
    if(node.matches?.('[data-screen-info-key], .leela-info-dialog *')||disabledControls.has(node))continue;
    disabledControls.set(node,node.disabled);node.disabled=true;
  }
}
async function run(operation){
  if(busy)return;busy=true;main.setAttribute('aria-busy','true');
  lockControls();
  status.textContent='';document.querySelector('#form-error')?.replaceChildren();
  try{await operation();}catch(error){showError(error);if(error.message.includes('Journey changed'))status.innerHTML='Another action was saved. Your draft is still here. <button type="button" data-action="reload">Reload saved journey</button>';}
  finally{busy=false;main.setAttribute('aria-busy','false');for(const [node,wasDisabled] of disabledControls)node.disabled=wasDisabled;disabledControls.clear();maybeAutoInterpret();}
}
function maybeAutoInterpret(){}
async function requestInterpretation(){
  const pending=interpretationFlow.request();
  render();
  document.querySelector('.interpretation-wait')?.scrollIntoView({block:'center'});
  try{sync(await pending);}
  catch(error){if(error.staleSession)throw error;sync(journey.state);}
  finally{render();if(interpretationFlow.error)document.querySelector('.unified-reading [role=alert]')?.scrollIntoView({block:'center'});}
}
async function finishCasting(){hexRole='primary';await command('result');go('interpretation');}
async function confirmPause(){
  await saveDraft();
  if(stage()==='casting'){
    const accepted=await new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.innerHTML='<h2>Pause this casting?</h2><p>Your saved stalk arrangement and completed lines will be here when you return.</p><form method="dialog"><div class="actions"><button value="cancel">Keep casting</button><button class="secondary" value="pause">Pause and exit</button></div></form>';
      document.body.append(dialog);dialog.addEventListener('close',()=>{resolve(dialog.returnValue==='pause');dialog.remove();},{once:true});dialog.showModal();
    });
    if(!accepted)return;
  }
  go('paused');
}
document.addEventListener('click',e=>{
  const menu=document.querySelector('.journey-menu');if(menu&&!e.target.closest('.journey-menu'))menu.open=false;
  const button=e.target.closest('[data-action]');if(!button)return;
  const a=button.dataset.action;
  run(async()=>{
    if(['direct-cast','continue-casting','open-reading','current-tile','travel-vortex'].includes(a))document.querySelector('dialog.state-viewer')?.close?.();
    if(await experience.handle(a))return;
    if(a==='resulting-hexagram'||a==='primary-hexagram'){hexRole=a==='resulting-hexagram'?'resulting':'primary';render();return;}
    if(a==='travel-vortex'){await saveDraft();await command('vortex');sync(journey.state,true);experience.reset();go('tile');return;}
    if(a==='reading-lines'){const id=Number(button.dataset.readingEvent);if(id&&id!==w().workflowEventId){go('saved-reading/'+id);document.querySelector('#reading-changing-lines')?.scrollIntoView({block:'start'});}else openCompleteReading(true);return;}
    if(a==='open-complete-reading'){const id=Number(button.dataset.readingEvent);if(id&&id!==w().workflowEventId){go('saved-reading/'+id);}else openCompleteReading();return;}
    if(a==='reading-done'){if(location.hash.startsWith('#saved-reading/')){const id=Number(location.hash.split('/')[1]);hexRole='primary';go(id===w().workflowEventId&&['result','interpretation','reflection','movement'].includes(stage())?'interpretation':'saved-result/'+id);}else{hexRole='primary';go(readingReturn||'interpretation');}return;}
    if(a==='direct-cast'){if(data.vortex)throw Error('Follow the vortex before casting.');if(experience.position()!==data.game.gameCurrentState.stateId){await experience.handle('current-tile');return;}await saveDraft();const personal=data.diary?.personal_question?.trim();if(!personal){go('diary');document.querySelector('#personal-question')?.focus();status.textContent='Save your enduring question to begin casting.';return;}go('casting-question');return;}
    if(a==='resume-book'){
      if(!selectedPersonaId&&personas.length){
        try{const game=await api.game();const id=game.gameJourney.journeyPersonaId;if(personas.some(p=>p.personaId===id))selectedPersonaId=id;}
        catch(error){if(error.status!==409&&error.status!==400)throw error;}
      }
      if(selectedPersonaId){if(!data)await load();go();}else if(personas.length===1){await selectPersona(personas[0].personaId,false);go();}else if(!personas.length){bookPage=panelCount-1;go('bookshop');}else{status.textContent='Choose a diary to resume its journey.';}return;}
    if(a==='delete-active-diary'){const p=activePersona();if(!p||!confirm(`Permanently delete ${diaryTitle(p)} and its journey? This cannot be undone.`))return;await api.request(`/personas/${p.personaId}/diary`,'DELETE');data=null;selectedPersonaId=null;journey.clear();experience.reset();await choosePersonas();return;}
    if(a==='change-perspective'){
      bookPage=panelCount-1;acceptedAvatar=null;pendingAvatar=null;go('bookshop');return;
    }
    if(a==='book-begin'){go('casting-question');return;}
    if(a==='book-finish'){await saveDraft();await command('movement',w().workflowJournal);go();return;}
    if(a==='book-bookmark'){
      await saveDraft();
      if(stage()==='casting'){go('casting');return;}
      const saved=data.history?.[0];if(saved)go('diary/'+saved.eventId);return;
    }
    if(a==='book-open-diary'){
      await saveDraft();go('diary');return;
    }
    if(a==='private-casting'||a==='private-new'){await saveDraft();await privateCasting.begin(accountAIConsent);go('private-casting');return;}
    if(a==='private-exit'){privateCasting.clear();await choosePersonas();return;}
    if(a==='private-next'){await ceremony.next();if(privateCasting.complete){if(accountAIConsent)await privateCasting.interpret(render);else render();}return;}
    if(a==='private-interpret'){await privateCasting.interpret(render);return;}
    if(a==='persona-perspective'){openPersonaPerspective();return;}
    if(a==='create-persona'){editingPersona=null;acceptedAvatar=null;pendingAvatar=null;if(illustratedJourney){bookPage=panelCount-1;perspective='';go('bookshop');}else go('create-persona');return;}
    if(a==='diary-cover'){await saveDraft();go('diary-cover');return;}
    if(a==='diary-edit'){const p=activePersona();editingPersona=p;acceptedAvatar=p.personaAvatar;go('create-persona');return;}
    if(a==='monk-settings'){
      await saveDraft();
      const fields=Array.from(main.querySelectorAll('#persona-form input:not([type=file]):not([type=checkbox]),#persona-form select,#persona-form textarea'),field=>[field.id,field.value]);
      monkReturn={route:location.hash.slice(1),fields,text:main.querySelector('.monk-form textarea').value};
      go('settings');return;
    }
    if(a==='account-settings'){await saveDraft();go('settings');return;}
    if(a==='personas'){await choosePersonas();return;}
    if(a==='view-tile'){if(stage()==='casting'&&!w().workflowCasting?.result)return;await saveDraft();go('tile');return;}
    if(a==='continue-casting'){go();return;}
    if(a==='edit-question'){go();return;}
    if(a==='open-reading'){if(stage()==='casting')await finishCasting();else go();return;}
    if(a==='board-move'){await saveDraft();await command('acknowledge');sync(journey.state,true);experience.reset();go('tile');return;}
    if(a==='next'){if(!ceremonyComplete)await ceremony.next();if(ceremonyComplete)await finishCasting();return;}
    if(a==='pause'){await confirmPause();return;}
    if(a==='resume'){await saveDraft();experience.reset();go();return;}
    if(a==='history'){await saveDraft();go('history');return;}
    if(a==='logout'){monkReturn=null;await saveDraft();if(data&&stage()==='casting'){await confirmPause();if(location.hash!=='#paused')return;}experience.reset();privateCasting.clear();api.logout();journey.clear();data=null;dirty=false;personas=[];selectedPersonaId=null;editingPersona=null;acceptedAvatar=null;pendingAvatar=null;go('splash');return;}
    if(a==='reload'){if(dirty&&!confirm('Reload the saved journey and discard your unsaved edits?'))return;await load();go();return;}
    if(a==='reset'){journey.reset();return;}
    if(a==='skip'){sync(await journey.skip());go('interpretation');return;}
    if(a==='suggest'){await saveDraft();await command('suggest');sync(journey.state,true);render();return;}
    if(a==='generate'){openCompleteReading();await requestInterpretation();return;}
    if(a==='reflection'&&!data.interpretation&&data.aiConsent!==false)return;
    await saveDraft();await command(a);sync(journey.state,true);go();
  });
});
document.addEventListener('open-casting-lines',()=>{if(data?.workflow?.workflowCasting?.result)openCompleteReading(true);});
document.addEventListener('card-browse',e=>{
  if(busy)return;
  const {id,direction}=e.detail;
  if(id.startsWith('leela-')){const n=Number(id.slice(6))+direction;if(n>=1&&n<=72)experience.browse(n);}
  else if(id.startsWith('hexagram-')&&w()?.workflowCasting?.result?.numberChanging){hexRole=direction>0?'resulting':'primary';render();}
});
document.addEventListener('submit',e=>{
  const form=e.target.closest('.tile-reflection');if(!form)return;e.preventDefault();
  run(async()=>{const input=form.elements.reflection,feedback=form.querySelector('[role=status]');try{await command('reflection-add',input.value,{eventId:Number(form.dataset.reflectionEvent)||null,position:Number(form.dataset.reflectionTile)||data.game.gameCurrentState.stateId});input.value='';feedback.textContent='Saved to diary';}catch(error){feedback.textContent=error.message;}});
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.journey-menu');if(menu?.open){menu.open=false;document.querySelector('.brand')?.focus();}}});
addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#diary/'))bookLeaf='notes';if(!busy&&renderedHash!==location.hash){void saveDraft().catch(showError);render();}});
document.querySelector('.brand').addEventListener('click',e=>{if(busy)e.preventDefault();});
addEventListener('beforeunload',e=>{if(dirty||busy||bookEdits.size||experience.hasEdits()){e.preventDefault();e.returnValue='';}});
// Safari can restore a running page without revalidating any HTTP resources.
// Preserve edits and in-flight work; refresh only an idle page without a form.
addEventListener('pageshow',e=>{
  if(e.persisted&&!dirty&&!busy&&!document.querySelector('form'))location.reload();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(data||dirty))void saveDraft().catch(showError);});
installStateViewer({preview,loadCatalog:loadStateInfo,getPersonaName:selectedPersonaName,getEncounter:()=>data?encounter():null,getLeelaControls:id=>data?experience.tileControls(id):null,canAskMonk:()=>Boolean(activePersona())});
await loadAssets();
if(illustratedJourney){
  try{const response=await fetch('./bookshop-reading.json?v=768e3f0aaa6c9d38');if(!response.ok)throw Error('Reading summaries unavailable');bookSummaries=await response.json();}
  catch{status.textContent='Reading summaries could not be loaded. Reload to retry.';}
}
try{labels=await fetch('./hexagram-labels.json?v=768e3f0aaa6c9d38').then(r=>r.json());}catch{}
render();
if(!preview&&api.authenticated){
  const resumeRoute=location.hash.slice(1);
  try{
    await choosePersonas();
    if(['settings','bookshop'].includes(resumeRoute)&&location.hash==='#bookshelf')go(resumeRoute);
    // The shelf is already usable. Only restore a requested journey deep link;
    // a late startup response must never replace a book the player just opened.
    if(['tile','history','paused','diary-cover','diary','saved-reading','saved-result','complete-reading','monk','casting','result','interpretation','vortex'].includes(resumeRoute.split('/')[0])){
      try{
        const game=await api.game(),id=game.gameJourney.journeyPersonaId;
        if(personas.some(p=>p.personaId===id)){
          selectedPersonaId=id;await load();
          if(location.hash==='#bookshelf'||location.hash==='#personas')go(resumeRoute);
        }
      }catch(error){if(error.status!==409&&error.status!==400)throw error;}
    }
  }catch(error){if(!error.staleSession&&!api.authenticated){personaLoading=false;personas=[];data=null;if(!['#login','#signup'].includes(location.hash))go('login');}showError(error);}
}
if(preview){status.textContent='Loading your saved journey…';try{await load();status.textContent='';if(location.hash && location.hash!=='#splash')go();else render();}catch(error){showError(error);}}
