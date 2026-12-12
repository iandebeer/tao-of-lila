import {diaryCover,installDiaryGestures,latestReading,diarySelection} from './diary.js?v=c004796e4e91f962';
import {horizontalFlip} from './card-shell.js?v=c004796e4e91f962';
import {appPath} from './paths.js?v=c004796e4e91f962';
import {createPrivateCasting} from './private-casting.js?v=c004796e4e91f962';
import {availablePersonas,personaEntryRoute,personaCards,personaForm,personaAvatar} from './personas.js?v=c004796e4e91f962';
import {splashMarkup,bindSplashTerms,aiDisclosure} from './splash.js?v=c004796e4e91f962';
import {bindPersonaFields,readPersonaFields} from './persona-fields.js?v=c004796e4e91f962';
import {localStateField} from './local-field.js?v=c004796e4e91f962';
import {installStateViewer,stateControl,hexControl,leelaCard,hexagramCard,hexagramThumbnail} from './state-viewer.js?v=c004796e4e91f962';
import {api} from './api.js?v=c004796e4e91f962';
import {createInterpretationFlow} from './interpretation-flow.js?v=c004796e4e91f962';
import {journey,preview,scenario} from './service.js?v=c004796e4e91f962';
import {scenarios} from './demo.js?v=c004796e4e91f962';
import {esc,label,action,questionDisplay,hexagram,reading,movement,movementDerivation,artwork,loadAssets} from './components.js?v=c004796e4e91f962';
import {mountJourneyCeremony} from './ceremony.js?v=c004796e4e91f962';
const main=document.querySelector('main'), nav=document.querySelector('#navigation'), status=document.querySelector('#status');
const interpretationFlow=createInterpretationFlow(journey);
const privateCasting=createPrivateCasting();
let accountAIConsent=false;
let personas=[], editingPersona=null, selectedPersonaId=null, acceptedAvatar=null, pendingAvatar=null, disposeSplash=()=>{},disposeDiary=()=>{};
let stateCatalog=null, stateCatalogPromise, personaLoading=api.authenticated;
let data=null, catalog=[], labels={}, draft='', journal='', dirty=false, timer, ceremony, ceremonyComplete=false, busy=false, queue=Promise.resolve();
const link=(route,text,secondary=false)=>`<a class="button ${secondary?'secondary':''}" href="#${route}">${text}</a>`;
const w=()=>data.workflow;
const heading=(eyebrow,title)=>`<div class="page-head"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div>`;
const buttons=content=>`<div class="actions">${content}</div>`;
const fieldError='<p id="form-error" class="error" role="alert"></p>';
const context=()=>`<div class="context"><small>FROM ${label(data.previousState)}</small><p>CURRENT · ${label(data.fromState)}</p></div>`;
function personaSelection(){return personaCards(personas,selectedPersonaId);}
function createPersonaScreen(){return personaForm(editingPersona,acceptedAvatar);}
function personaDraft(){return {draftName:document.querySelector('#persona-name').value,draftDescription:document.querySelector('#persona-description').value,draftContext:editingPersona?.personaContext||'',draftAttributes:readPersonaFields(document,editingPersona),draftAvatar:acceptedAvatar,draftRevision:editingPersona?.personaRevision??null};}
async function selectPersona(id){await saveDraft();await api.request(`/personas/${id}/select`,'POST');selectedPersonaId=Number(id);journey.clear();data=null;await load();go('diary-cover');}
async function choosePersonas(){
  await saveDraft();accountAIConsent=(await api.request('/account-preferences')).readingAIConsent;personas=availablePersonas(await api.request('/personas'));editingPersona=null;acceptedAvatar=null;pendingAvatar=null;
  if(personas.length===1){selectedPersonaId=personas[0].personaId;await api.request(`/personas/${selectedPersonaId}/select`,'POST');}
  else if(!personas.some(p=>p.personaId===selectedPersonaId))selectedPersonaId=null;
  personaLoading=false;go(personaEntryRoute(personas));
}
function castingLinks(r){const pair={primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines};return hexControl(r.primaryBinaryValue,`${r.primaryKingWenNumber} · ${name(r.primaryKingWenNumber)}`,pair)+(r.numberChanging?` → ${hexControl(r.transformedBinaryValue,`${r.transformedKingWenNumber} · ${name(r.transformedKingWenNumber)}`,{...pair,role:'resulting'})}`:'');}
function identity(){const r=w().workflowCasting?.result;return r?castingLinks(r):'';}
function name(number){return catalog.find(h=>h.hexagramNumber===number)?.hexagramName||Object.values(labels).find(h=>h.hexagramNumber===number)?.hexagramName||'Name not supplied';}

function splash(){return splashMarkup();}
function auth(signup){return splashMarkup(signup);}function encounter(){
  const r=w()?.workflowCasting?.result;
  return data&&w().workflowEventId?{persona:selectedPersonaName(),eventId:w().workflowEventId,question:w().workflowQuestion,interpretation:data.interpretation,pending:interpretationFlow.pending,aiConsent:data.aiConsent,selection:r?{primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:'primary'}:null}:null;
}
function castingLines(){const lines=w().workflowCasting?.completedLines||[];return `<div class="casting-lines" aria-label="${lines.length} of six lines cast, bottom first">${Array.from({length:6},(_,i)=>{const line=lines.find(l=>l.lineNumber===i+1);return `<div class="${line?`${line.lineValue%2?'yang':'yin'} ${line.isChanging?'changing':''}`:'uncast'}" aria-label="${line?`Line ${i+1}: ${line.lineValue} · ${esc(line.lineInterpretation)}`:`Line ${i+1}`}" ><span></span><span></span></div>`;}).join('')}</div>`;}
function tileActions(){const casting=w().workflowCasting,r=casting?.result;return `<nav class="journey-actions" aria-label="Casting actions">${r?action('open-reading',`${hexagramThumbnail(stateCatalog,r.primaryBinaryValue)}${r.primaryKingWenNumber} · ${esc(name(r.primaryKingWenNumber))} · Open reading`):w().workflowStage==='casting'?`${castingLines()}${action('continue-casting','Continue casting')}`:action(w().workflowStage==='question'?'edit-question':'question','Begin casting')}</nav>`;}
function tile(){return `<section data-current-encounter="${w().workflowEventId??''}">${leelaCard(stateCatalog,data.game.gameCurrentState.stateId,encounter())}${tileActions()}${fieldError}</section>`;}
function progress(){return `<section class="journey">${leelaCard(stateCatalog,data.game.gameCurrentState.stateId)}${tileActions()}<details><summary>Field of possibility</summary>${localStateField(data.game,stateCatalog)}</details></section>`;}
function diePips(amount){
  const positions={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
  return amount?`<span class="die" role="img" aria-label="${amount} pips">${Array.from({length:9},(_,i)=>`<span class="${positions[amount]?.includes(i+1)?'pip':''}"></span>`).join('')}</span>`:'<span class="action-symbol" aria-hidden="true">○</span>';
}
function readingActions(r){
  const pair={primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:'resulting'};
  return `<nav class="journey-actions" aria-label="Reading actions"><div>${hexControl(r.transformedBinaryValue,'◉ Resulting hexagram',pair)}</div><button type="button" data-view-lines data-primary="${r.primaryBinaryValue}" data-resulting="${r.transformedBinaryValue}" data-changing="${r.changingLines.join(',')}" ${r.changingLines.length?'':'disabled'}><span class="action-symbol" aria-hidden="true">☯</span>${r.changingLines.length?'Changing lines '+r.changingLines.join(', '):'No changing lines'}</button><button type="button" data-action="board-move" ${data.interpretation||data.aiConsent===false?'':'disabled'}>${diePips(r.lilaMoveSquares)}${r.lilaMoveSquares?'Leela board move':'Stay here'}<small>Reflect, then acknowledge</small></button></nav>`;
}
function selectedPersonaName(){return personas.find(p=>p.personaId===(data?.game?.gameJourney?.journeyPersonaId??selectedPersonaId))?.personaName||'';}
function question(){return `<section class="narrow">${heading('An intention for this encounter','What is asking<br>for your attention?')}${context()}<form id="question-form">${preview?'':buttons(action('suggest','Use a question from the last interpretation',true))}<label for="question">${esc(selectedPersonaName()?`${selectedPersonaName()}’s question`:'Your question')} · edit or replace freely</label><textarea id="question" required placeholder="What might I understand more clearly?">${esc(draft)}</textarea><small id="save-state" class="help">${dirty?'Unsaved changes':'Changes are saved as you write.'}</small>${fieldError}${buttons('<button type="submit">Begin Casting</button>'+action('view-tile','View tile',true))}</form></section>`;}
function casting(){const lines=w().workflowCasting.completedLines;return `<section class="ceremony-panels"><div class="ceremony-stage"><button type="button" class="casting-display" data-action="next" aria-label="${w().workflowCasting.result?'View saved hexagram':`Tap the stalks to cast line ${lines.length+1}`}"><svg id="scene" viewBox="0 0 1200 620" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Yarrow stalk arrangement"></svg><span class="casting-tap-hint">${w().workflowCasting.result?'View hexagram':'Tap the stalks'}</span></button><div class="ceremony-dock"><div id="casting-lines">${castingLines()}</div><p id="caption" aria-live="polite"></p><p id="casting-status"></p>${fieldError}${buttons(action('view-tile','View tile',true)+(preview?action('skip','Preview: complete casting',true):''))}</div></div></section>`;}

function interpretation(){
  const r=w().workflowCasting.result;
  const state=data.aiConsent===false?'<p class="muted">AI readings are off. Swipe left to read the source texts, then continue to your reflection.</p>':data.interpretation?'':interpretationFlow.pending||stage()==='result'?'<p role="status">Preparing the interpretation of your casting…</p>':`<p class="${interpretationFlow.error?'error':'muted'}" role="status">${esc(interpretationFlow.error||'Your saved reading is not available yet. Reload to check its status, or retry the interpretation.')}</p>${buttons(action('reload','Check saved reading',true)+action('generate','Retry interpretation'))}`;
  return `<section data-current-encounter="${w().workflowEventId}">${questionDisplay(w().workflowQuestion)}${hexagramCard(stateCatalog,{primary:r.primaryBinaryValue,resulting:r.transformedBinaryValue,changing:r.changingLines,role:'primary'},encounter())}${readingActions(r)}${state}${fieldError}${buttons(action('view-tile','View tile',true)+(data.interpretation||data.aiConsent===false?action('reflection','Continue to your reflection'):''))}<details><summary>Movement from this casting</summary>${movementDerivation(r)}</details></section>`;
}

function reflection(){return `<section class="narrow">${heading('Your reflection','What stays with you?')}<p>Having read the source texts or saved AI interpretation, write your own understanding, feelings, or questions below.</p>${questionDisplay(w().workflowQuestion)}<p class="serif">${identity()}</p><small>Changing lines: ${w().workflowCasting.result.changingLines.join(', ')||'none'}</small><form id="journal-form"><label for="journal">Your journal</label><textarea id="journal" placeholder="Begin wherever you are…">${esc(journal)}</textarea><small id="save-state" class="help">${dirty?'Unsaved changes':'Your writing is saved as you pause.'}</small>${fieldError}${buttons('<button type="submit">Save / Continue</button>')}</form></section>`;}
function consequence(){return `<section>${heading('Movement and consequence','Carry the insight forward.')}${questionDisplay(w().workflowQuestion)}${movementDerivation(w().workflowCasting.result)}${movement(data.movement)}<p>Your reflection is saved. Continue to acknowledge this movement and update your journey.</p>${fieldError}${buttons(action('acknowledge','Continue the Journey'))}</section>`;}
function history(){return `<section>${heading(data.terminal?'Journey complete':'Your journal',data.terminal?'A place of arrival.':'The path you have taken.')}${data.terminal?`<article class="current"><h2>${label(data.game.gameCurrentState)}</h2><p>${data.history.length} recorded moves</p></article>`:''}<div class="history">${data.history.length?data.history.map(event=>`<details><summary>${esc(event.createdAt?.slice(0,10))} · ${esc(event.from)} → ${esc(event.to)} · ${esc(event.question)}</summary><p>${castingLinks(event.casting)}. Changing lines: ${esc(event.casting.changingLines.join(', ')||'none')}</p><details><summary>Saved interpretation</summary>${reading(event.interpretation,[event.question])}</details><h3>Your reflection</h3><p class="journal-text">${esc(event.journal||'No journal entry recorded.')}</p></details>`).join(''):'<p>Your first encounter is still ahead.</p>'}</div>${data.terminal?'':buttons(action('resume','Return to the journey',true))}</section>`;}
function activePersona(){return personas.find(p=>p.personaId===selectedPersonaId);}
function closedDiary(){const p=activePersona();return p?diaryCover(p,data.history):personaSelection();}
function savedReading(){
  const id=Number(location.hash.split('/')[1]),event=data.history.find(e=>e.eventId===id&&e.completed&&e.interpretation);
  if(!event)return `<section><p>No completed saved reading is available.</p>${buttons(action('diary-cover','Return to diary'))}</section>`;
  return `<section class="diary-paper"><h1>Saved AI interpretation</h1><p>${esc(event.createdAt?.slice(0,10))} · Encounter ${event.eventId}</p>${questionDisplay(event.question)}${reading(event.interpretation)}${buttons(action('diary-cover','Return to diary'))}</section>`;
}
function diary(){
  const p=activePersona(),events=data.history||[],{hasDraft,draft:showDraft,event}=diarySelection(events,stage(),location.hash.split('/')[1]),index=events.indexOf(event);
  const current=event?.eventId===w().workflowEventId,editableQuestion=showDraft&&stage()==='question',editableReflection=current&&stage()==='reflection';
  return `<section class="diary-open" data-diary-surface data-diary-open aria-label="${esc(p.personaName)} diary"><header class="diary-toolbar"><h1>${esc(p.personaName)} · Diary</h1>${action('diary-cover','Close diary',true)}</header><details class="diary-paper"><summary>Inside cover · Persona description</summary><form id="diary-description"><label for="inside-cover">About this persona</label><textarea id="inside-cover">${esc(p.personaDescription||'')}</textarea><button>Save description</button></form>${action('diary-edit','Edit first-page profile',true)}${fieldError}</details><nav class="diary-index" aria-label="Dated encounter index">${hasDraft?`<a href="#diary/draft" ${showDraft?'aria-current="page"':''}>Current encounter</a>`:''}${events.map(e=>`<a href="#diary/${e.eventId}" ${e===event?'aria-current="page"':''}>${esc(e.createdAt?.slice(0,10))} · Encounter ${e.eventId}</a>`).join('')||'<p>Your first encounter is ahead.</p>'}</nav><article class="diary-paper"><h2>${event?`${esc(event.createdAt?.slice(0,10))} · Encounter ${event.eventId}`:showDraft?'Current encounter':'A new encounter'}</h2>${editableQuestion?question():event?`<h3>Question</h3><p class="journal-text">${esc(event.question)}</p>`:showDraft?questionDisplay(w().workflowQuestion)+buttons(action('resume','Continue casting')):buttons(action('resume','Continue journey'))}${editableReflection?reflection():event?`<h3>Your reflection</h3><p class="journal-text">${esc(event.journal||'No reflection recorded.')}</p>`:''}${event?.interpretation?`<details><summary>Saved AI interpretation</summary>${reading(event.interpretation)}</details>`:''}</article><nav class="diary-pagination" aria-label="Diary pages">${events[index+1]?`<a href="#diary/${events[index+1].eventId}">Previous</a>`:''}${events[index-1]?`<a href="#diary/${events[index-1].eventId}">Next</a>`:hasDraft&&!showDraft?'<a href="#diary/draft">Next</a>':''}${action('resume','Continue journey',true)}</nav></section>`;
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
  dialog.innerHTML=`<header><h2>${esc(persona.personaName)}</h2><button type="button" data-close-perspective>Close ×</button></header>${personaAvatar(persona.personaAvatar,persona.personaName)}<p>${esc(persona.personaDescription||'')}</p>${data?`<h3>${label(data.game.gameCurrentState)}</h3>${questionDisplay(w().workflowQuestion||'No question yet.')}<p>${data.movement?`Outcome: ${data.movement.amount===0?'Stay here':`move ${data.movement.amount}`} · ${label(data.movement.final)}`:'The casting outcome will appear here.'}</p>${['progress','question'].includes(stage())?'<button type="button" data-perspective-question>Pose or edit question</button>':'<p>The question was finalized when casting began.</p>'}${stage()==='interpretation'&&data.interpretation?'<button type="button" data-perspective-journal>Journal on this encounter</button>':''}<h3>Saved journal</h3><p class="journal-text">${esc(w().workflowJournal||'No journal entry for this encounter yet.')}</p>`:'<p>Continue this Persona’s journey to pose a question.</p>'}`;
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelector('[data-close-perspective]').onclick=()=>dialog.close();
  dialog.querySelector('[data-perspective-question]')?.addEventListener('click',()=>{dialog.close();void run(async()=>{if(stage()==='progress')await command('question');go();});});
  dialog.querySelector('[data-perspective-journal]')?.addEventListener('click',()=>{dialog.close();void run(async()=>{await command('reflection');sync(journey.state,true);go();});});
  dialog.showModal();
}
function render(){
  disposeSplash();disposeDiary();
  ceremony?.dispose();ceremony=null;ceremonyComplete=false;
  let route=(location.hash.slice(1)||'splash').split('/')[0];
  if(route!=='private-casting'&&privateCasting.active)privateCasting.clear();
  if(route==='private-casting'&&(!api.authenticated||!privateCasting.active)){if(!api.authenticated)privateCasting.clear();route=api.authenticated?'personas':'login';}
  if(data && !['private-casting','splash','login','signup','paused','history','personas','create-persona','tile','settings','diary','diary-cover','saved-reading'].includes(route))route=stage();
  if(!data && !['private-casting','splash','login','signup','personas','create-persona','settings'].includes(route))route='login';
  const screens={settings,diary,'diary-cover':closedDiary,'saved-reading':savedReading,'private-casting':()=>privateCasting.markup(name),personas:personaSelection,'create-persona':createPersonaScreen,splash,login:()=>auth(false),signup:()=>auth(true),progress,tile,question,casting,result:interpretation,interpretation,reflection,movement:consequence,completion:history,history,paused};
  document.querySelector('.masthead').hidden=!screens[route];
  document.body.dataset.journeyScreen=route;
  renderPersonaOrb(route);
  nav.innerHTML=route==='private-casting'?`${action('private-exit','My Personas',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:data?`${preview?'':action('personas','My Personas',true)}${action('pause','Pause',true)}${action('history','History',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:api.authenticated?`${action('personas','My Personas',true)}${action('account-settings','Account',true)}${action('logout','Log out',true)}`:'<a href="#login">Log In</a>';
  main.innerHTML=(preview?`<div class="demo-banner">Development preview · ${esc(scenario)} · browser-only example, no account or interpretation request <label for="scenario">Example</label><select id="scenario">${scenarios.map(s=>`<option ${s===scenario?'selected':''}>${s}</option>`).join('')}</select> ${action('reset','Reset example',true)}</div>`:'')+(screens[route]||splash)();
  window.LeelaScreenInfo?.update(route==='create-persona'&&editingPersona?'edit-persona':(screens[route]?route:'splash'));
  document.title=`${route.charAt(0).toUpperCase()+route.slice(1)} · Dao of Leela`;
  disposeSplash=bindSplashTerms(document);
  disposeDiary=installDiaryGestures(main,()=>go('diary'),()=>{if(!busy)go('diary-cover');},horizontalFlip);
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
  document.querySelector('#scenario')?.addEventListener('change',e=>{location.href=`?demo&scenario=${encodeURIComponent(e.target.value)}#progress`;});
  document.querySelector('#password-visibility')?.addEventListener('click',e=>{const input=document.querySelector('#password');const show=input.type==='password';input.type=show?'text':'password';e.currentTarget.textContent=show?'Hide password':'Show password';e.currentTarget.setAttribute('aria-pressed',String(show));});
  document.querySelector('#auth')?.addEventListener('submit',e=>{e.preventDefault();const username=e.target.username.value,password=e.target.password.value,options=route==='signup'?{authEmail:e.target.email.value.trim(),authAIConsent:e.target.ai.checked}:{};run(async()=>{if(!preview)await api.authenticate(route==='signup'?'register':'login',username,password,options);if(preview){await load();go();}else await choosePersonas();});});
  document.querySelector('#diary-description')?.addEventListener('submit',e=>{e.preventDefault();const p=activePersona(),description=document.querySelector('#inside-cover').value;run(async()=>{const saved=await api.request(`/personas/${p.personaId}`,'PUT',{draftName:p.personaName,draftDescription:description,draftContext:p.personaContext,draftAttributes:p.personaEvolvingAttributes||p.personaInitialAttributes,draftAvatar:p.personaAvatar,draftRevision:p.personaRevision});personas=personas.map(value=>value.personaId===saved.personaId?saved:value);status.textContent='Description saved.';});});
  document.querySelector('#account-settings')?.addEventListener('submit',e=>{e.preventDefault();const consent=document.querySelector('#reading-ai').checked;run(async()=>{await api.request('/account-preferences','PUT',{readingAIConsent:consent});accountAIConsent=consent;if(data)await load();status.textContent='Preferences saved.';render();});});
  bindPersonaFields(document);
  document.querySelector('#persona-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{
    const body=personaDraft();
    const saved=await api.request(editingPersona?`/personas/${editingPersona.personaId}`:'/personas',editingPersona?'PUT':'POST',body);if(editingPersona){personas=personas.map(p=>p.personaId===saved.personaId?saved:p);await load();go('diary-cover');}else{personas.push(saved);await selectPersona(saved.personaId);}
  });});
  document.querySelector('#generate-avatar')?.addEventListener('click',()=>run(async()=>{
    const body=personaDraft();
    if(!body.draftName.trim()||(!body.draftDescription.trim()&&!body.draftAttributes.some(a=>a.attributeValue!==null)))throw Error('Add a name and some persona details before generating an avatar.');
    const message=document.querySelector('#avatar-status');message.textContent='Generating your avatar…';
    try{
      pendingAvatar=await api.request('/personas/avatar','POST',{...body,draftAvatar:null});
      document.querySelector('#avatar-preview').innerHTML=personaAvatar(pendingAvatar,body.draftName);
      document.querySelector('#accept-avatar').hidden=false;
      document.querySelector('#generate-avatar').textContent='Regenerate';
      message.textContent='Preview ready. Accept this avatar or regenerate it.';
    }catch(error){message.textContent='Your persona details are still here. Keep this page open; you can retry without signing out.';throw error;}
  }));
  document.querySelector('#accept-avatar')?.addEventListener('click',()=>{
    if(busy||!pendingAvatar)return;acceptedAvatar=pendingAvatar;pendingAvatar=null;
    document.querySelector('#accept-avatar').hidden=true;document.querySelector('#avatar-status').textContent='Avatar accepted. Save the persona to keep it.';
  });
  document.querySelectorAll('[data-persona-audit]').forEach(link=>link.addEventListener('click',e=>{e.preventDefault();run(async()=>{const history=await api.request(`/personas/${link.dataset.personaAudit}/history`);const details=document.createElement('pre');details.style.whiteSpace='pre-wrap';details.textContent=JSON.stringify(history,null,2);link.replaceWith(details);});}));
  document.querySelectorAll('[data-persona]').forEach(button=>button.addEventListener('click',()=>run(async()=>{await selectPersona(button.dataset.persona);})));
  document.querySelectorAll('[data-edit-persona]').forEach(button=>button.addEventListener('click',()=>{if(busy)return;editingPersona=personas.find(p=>p.personaId===Number(button.dataset.editPersona));acceptedAvatar=editingPersona.personaAvatar;pendingAvatar=null;go('create-persona');}));
  document.querySelectorAll('[data-archive-persona]').forEach(button=>button.addEventListener('click',()=>run(async()=>{await api.request(`/personas/${button.dataset.archivePersona}`,'DELETE');data=null;journey.clear();await choosePersonas();})));
  for(const [id,kind] of [['question','draft'],['journal','journal']]){
    document.querySelector(`#${id}`)?.addEventListener('input',e=>{if(kind==='draft')draft=e.target.value;else journal=e.target.value;dirty=true;saveLabel('Unsaved changes');clearTimeout(timer);timer=setTimeout(()=>{void saveDraft().catch(showError);},900);});
  }
  document.querySelector('#question-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{if(!draft.trim())throw new Error('Please enter a question before casting.');await saveDraft();await command('begin');go();});});
  document.querySelector('#journal-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{await saveDraft();await command('movement',journal);go();});});
  queueMicrotask(maybeAutoInterpret);
  if(route==='private-casting')ceremony=privateCasting.bind(main);
  if(route==='casting'){
    ceremony=mountJourneyCeremony({svg:document.querySelector('#scene'),engine:w().workflowCasting,saved:w().workflowVisual,
      advance:async previous=>{const engine=await journey.advance(previous);sync(journey.state);return engine;},
      describe:(caption,text,label,complete)=>{document.querySelector('#caption').textContent=caption;document.querySelector('#casting-status').textContent=text;const display=document.querySelector('[data-action="next"]');display.setAttribute('aria-label',complete?'View saved hexagram':`Tap the stalks to cast line ${w().workflowCasting.completedLines.length+1}`);display.querySelector('.casting-tap-hint').textContent=complete?'View hexagram':'Tap the stalks';document.querySelector('#casting-lines').innerHTML=castingLines();ceremonyComplete=complete;window.LeelaScreenInfo?.update('casting',complete?'The six lines are complete. Tap the stalk display to view the saved hexagram. View tile returns to your Leela card.':`Tap the stalks to cast line ${w().workflowCasting.completedLines.length+1}. View tile keeps your committed lines; Continue casting resumes here.`);}
    });
  }
}
function go(route=stage()){location.hash=route;render();}
function loadStateInfo(){
  return stateCatalogPromise??=(fetch(preview?'./state-views.json?v=c004796e4e91f962':appPath('/state-views'))
    .then(response=>{if(response.ok===false)throw Error('Tile references could not be loaded. Please reload to retry.');return response.json();})
    .then(catalog=>{stateCatalog=catalog;return catalog;})
    .catch(error=>{stateCatalogPromise=null;throw error;}));
}
async function load(){const [projection,hexagrams]=await Promise.all([journey.load(),preview?fetch('./hexagrams.json?v=c004796e4e91f962').then(r=>r.json()):api.request('/hexagrams'),loadStateInfo()]);catalog=hexagrams;sync(projection,true);}
async function command(action,text=null,visual=null){sync(await journey.command(action,text,visual));}
function saveLabel(text){const node=document.querySelector('#save-state');if(node)node.textContent=text;}
function showError(error){if(error.staleSession)return;const node=document.querySelector('#form-error')||status;node.textContent=error.message;node.classList.add('error');saveLabel('Not saved yet. Your writing is still here; retry before leaving.');}
function saveDraft(){
  clearTimeout(timer);
  const operation=async()=>{
    if(!dirty||!data)return;
    const kind=w().workflowStage==='question'?'draft':'journal';
    if(!['question','reflection'].includes(w().workflowStage))return;
    const text=kind==='draft'?draft:journal;
    saveLabel('Saving…');await command(kind,text);
    dirty=text!==(kind==='draft'?draft:journal);
    saveLabel(dirty?'Unsaved changes':preview?'Saved in this preview':'Saved to your journey');
  };
  queue=queue.catch(()=>{}).then(operation);return queue;
}
async function run(operation){
  if(busy)return;busy=true;
  const controls=[...document.querySelectorAll('button,input,select,textarea')].filter(n=>!n.matches?.('[data-screen-info-key], .leela-info-dialog *'));controls.forEach(n=>{n.dataset.wasDisabled=String(n.disabled);n.disabled=true;});
  status.textContent='';document.querySelector('#form-error')?.replaceChildren();
  try{await operation();}catch(error){showError(error);if(error.message.includes('Journey changed'))status.innerHTML='Another action was saved. Your draft is still here. <button type="button" data-action="reload">Reload saved journey</button>';}
  finally{busy=false;controls.forEach(n=>n.disabled=n.dataset.wasDisabled==='true');maybeAutoInterpret();}
}
function maybeAutoInterpret(){
  if(busy||!data)return;
  const route=location.hash.slice(1);
    if(!['result','interpretation'].includes(route)||!interpretationFlow.needs(data))return;
  void run(requestInterpretation);
}
async function requestInterpretation(){
  const pending=interpretationFlow.request();
  render();
  try{sync(await pending);}
  catch(error){if(error.staleSession)throw error;sync(journey.state);}
  finally{render();}
}
async function finishCasting(){await command('result');go('interpretation');}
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
  const button=e.target.closest('[data-action]');if(!button)return;
  const a=button.dataset.action;
  run(async()=>{
    if(a==='private-casting'||a==='private-new'){await saveDraft();await privateCasting.begin(accountAIConsent);go('private-casting');return;}
    if(a==='private-exit'){privateCasting.clear();await choosePersonas();return;}
    if(a==='private-next'){await ceremony.next();if(privateCasting.complete){if(accountAIConsent)await privateCasting.interpret(render);else render();}return;}
    if(a==='private-interpret'){await privateCasting.interpret(render);return;}
    if(a==='persona-perspective'){await saveDraft();if(!data)await load();go('diary-cover');return;}
    if(a==='create-persona'){editingPersona=null;acceptedAvatar=null;pendingAvatar=null;go('create-persona');return;}
    if(a==='diary-cover'){await saveDraft();go('diary-cover');return;}
    if(a==='diary-edit'){const p=activePersona();editingPersona=p;acceptedAvatar=p.personaAvatar;go('create-persona');return;}
    if(a==='account-settings'){await saveDraft();go('settings');return;}
    if(a==='personas'){await choosePersonas();return;}
    if(a==='view-tile'){await saveDraft();go('tile');return;}
    if(a==='continue-casting'){go();return;}
    if(a==='edit-question'){go();return;}
    if(a==='open-reading'){if(stage()==='casting')await finishCasting();else go();return;}
    if(a==='board-move'){if(!data.interpretation&&data.aiConsent!==false)return;await command('reflection');sync(journey.state,true);go();return;}
    if(a==='next'){if(ceremonyComplete){await finishCasting();}else{await ceremony.next();}return;}
    if(a==='pause'){await confirmPause();return;}
    if(a==='resume'){go();return;}
    if(a==='history'){await saveDraft();go('history');return;}
    if(a==='logout'){await saveDraft();if(data&&stage()==='casting'){await confirmPause();if(location.hash!=='#paused')return;}privateCasting.clear();api.logout();journey.clear();data=null;dirty=false;personas=[];selectedPersonaId=null;editingPersona=null;acceptedAvatar=null;pendingAvatar=null;go('splash');return;}
    if(a==='reload'){if(dirty&&!confirm('Reload the saved journey and discard your unsaved edits?'))return;await load();go();return;}
    if(a==='reset'){journey.reset();return;}
    if(a==='skip'){sync(await journey.skip());go('interpretation');return;}
    if(a==='suggest'){await saveDraft();await command('suggest');sync(journey.state,true);render();return;}
    if(a==='generate'){await requestInterpretation();return;}
    if(a==='reflection'&&!data.interpretation&&data.aiConsent!==false)return;
    await saveDraft();await command(a);sync(journey.state,true);go();
  });
});
addEventListener('hashchange',()=>{if(!busy)render();});
document.querySelector('.brand').addEventListener('click',e=>{if(busy)e.preventDefault();});
addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
// Safari can restore a running page without revalidating any HTTP resources.
// Preserve edits and in-flight work; refresh only an idle page without a form.
addEventListener('pageshow',e=>{
  if(e.persisted&&!dirty&&!busy&&!document.querySelector('form'))location.reload();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)void saveDraft().catch(showError);});
installStateViewer({preview,loadCatalog:loadStateInfo,getPersonaName:selectedPersonaName,getEncounter:()=>data?encounter():null});
await loadAssets();
try{labels=await fetch('./hexagram-labels.json?v=c004796e4e91f962').then(r=>r.json());}catch{}
render();
if(!preview&&api.authenticated){const resumeRoute=location.hash.slice(1);try{await choosePersonas();try{const game=await api.game();const id=game.gameJourney.journeyPersonaId;if(personas.some(p=>p.personaId===id)){selectedPersonaId=id;await load();go(['tile','history','paused','diary-cover','diary','saved-reading','settings'].includes(resumeRoute.split('/')[0])?resumeRoute:stage());}}catch(error){if(error.status!==409&&error.status!==400)throw error;}}catch(error){if(!error.staleSession&&!api.authenticated){personaLoading=false;personas=[];data=null;if(!['#login','#signup'].includes(location.hash))go('login');}showError(error);}}
if(preview){status.textContent='Loading your saved journey…';try{await load();status.textContent='';if(location.hash && location.hash!=='#splash')go();else render();}catch(error){showError(error);}}
