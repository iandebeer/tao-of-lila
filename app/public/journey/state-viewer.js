import {castingPictogram,monkPictogram} from './pictograms.js?v=768e3f0aaa6c9d38';
import {leelaFooterArt} from './leela-footer-art.js?v=768e3f0aaa6c9d38';
import {setArtwork,responsiveArtwork} from './art-assets.js?v=768e3f0aaa6c9d38';
import {appPath} from './paths.js?v=768e3f0aaa6c9d38';
import {cardShell,installCardGestures} from './card-shell.js?v=768e3f0aaa6c9d38';
import {esc,paragraphs,createParagraphRenderer} from './text.js?v=768e3f0aaa6c9d38';

export function safeAsset(path){return typeof path==='string' && /^\/assets\/[a-zA-Z0-9_./-]+$/.test(path) && !path.includes('..')?path:null;}
export function imageMarkup(path,alt){const safe=safeAsset(path);return safe?`<img class="state-art" src="${esc(appPath(safe))}" alt="${esc(alt)}" loading="lazy">`:'';}
let deckAssets={};
export function setDeckAssets(assets){deckAssets=assets||{};setArtwork(deckAssets);}
const colour=v=>/^#[0-9a-f]{6}$/i.test(v?.hue||'')?v.hue:'transparent';
const artwork=v=>imageMarkup(v?.imageAsset,'State artwork');
const stateById=(catalog,id)=>catalog.stateViews.find(s=>s.identity.stateId===Number(id));
const hexById=(catalog,id)=>catalog.hexagramViews.find(h=>h.binaryValue===Number(id));
export function pairSelection(primary,resulting,changing=[],role='primary'){
  const valid=b=>Number.isInteger(b)&&b>=0&&b<64;
  if(!valid(primary)||!valid(resulting))throw Error('Hexagram information is unavailable.');
  return {primary,resulting,changing:[...new Set(changing.filter(n=>Number.isInteger(n)&&n>=1&&n<=6))],role:role==='resulting'?'resulting':'primary'};
}
export function hexControl(binary,text,selection={}){
  const p=selection.primary??binary,r=selection.resulting??binary,c=selection.changing||[];
  return `<button type="button" class="state-link" data-view-hex="${esc(binary)}" data-primary="${esc(p)}" data-resulting="${esc(r)}" data-changing="${esc(c.join(','))}" data-role="${esc(selection.role||'primary')}">${esc(text)}</button>`;
}
export const stateControl=(id,text='Explore this state',relation={})=>`<button type="button" class="state-link" aria-haspopup="dialog" data-view-state="${esc(id)}"${['snake','ladder'].includes(relation.type)&&Number.isInteger(relation.destination)?` data-transition="${esc(relation.type)}" data-destination="${esc(relation.destination)}"`:''}>${esc(text)}</button>`;
// Read-only board relationships: include both ends without inventing moves.
export function referenceTransitions(catalog,id){
  const views=catalog?.stateViews||[];
  return views.flatMap(origin=>{
    const transition=origin.traditionalReference?.transition;
    if(!transition||(origin.identity.stateId!==Number(id)&&transition.destination!==Number(id)))return [];
    const destination=views.find(view=>view.identity.stateId===transition.destination);
    return destination?[{...transition,origin:origin.identity,destination:destination.identity}]:[];
  });
}
export function referenceLinks(catalog,id,personaName=''){
  const relations=referenceTransitions(catalog,id);
  if(!relations.length)return '';
  return `<section class="reference-links" aria-label="Snake and ladder references">${relations.map(r=>`<p><small>Reference ${r.transitionType==='snake'?'↓ Snake':'↑ Ladder'} · ${r.origin.stateId===Number(id)?'origin':'destination'}</small><br>${stateControl(r.origin.stateId,`${r.origin.stateId} · ${r.origin.stateName}`)} → ${stateControl(r.destination.stateId,`${r.destination.stateId} · ${r.destination.stateName}`)}</p>`).join('')}<small>Opening these references does not move ${esc(personaName||'your Persona')}. After landing on an origin, explore it and activate its vortex to travel.</small></section>`;
}
export function lineFigure(binary,count,changing=[]){return `<div class="state-lines" role="img" aria-label="Lines from bottom to top: ${Array.from({length:count},(_,i)=>binary>>i&1?'Yang':'Yin').join(', ')}">${Array.from({length:count},(_,i)=>count-1-i).map(bit=>`<div class="state-line ${binary>>bit&1?'yang':'yin'} ${changing.includes(bit+1)?'is-changing':''}"><span></span><span></span><small>${bit+1}${changing.includes(bit+1)?' •':''}</small></div>`).join('')}</div>`;}
export function trigramMarkup(t,position){
  if(!t)return '<p>Trigram details are not yet available.</p>';
  return `<section class="trigram-field" style="--state-hue:${colour(t.trigramVisual)}"><p class="eyebrow">${esc(position)}</p><div class="trigram-mark"><span lang="zh">${esc(t.trigramChinese)}</span>${lineFigure(t.trigramBinary,3)}</div><h3>${esc(t.trigramPinyin)} · ${esc(t.naturalImage)}</h3>${artwork(t.trigramVisual)}${imageMarkup(t.animalImageAsset,t.animal)}<dl class="association-labels"><div><dt>Family</dt><dd>${esc(t.family)}</dd></div><div><dt>Animal</dt><dd>${esc(t.animal)}</dd></div>${t.trigramVisual.element?`<div><dt>Five Phase · later correspondence</dt><dd>${esc(t.trigramVisual.element)}</dd></div>`:''}<div><dt>Earlier Heaven</dt><dd>${esc(t.earlierHeavenDirection)}</dd></div><div><dt>Later Heaven</dt><dd>${esc(t.laterHeavenDirection)}</dd></div></dl></section>`;
}
// Simplified lotus emblems are original SVGs, not reproductions of ritual diagrams.
export function chakraSymbol(board){
  if(!board)return '';
  const petals=board.chakraPetals;
  const shape=petals?Array.from({length:petals},(_,i)=>`<ellipse cx="20" cy="9" rx="3" ry="6" transform="rotate(${i*360/petals} 20 20)"/>`).join(''):'<circle cx="20" cy="20" r="15"/><path d="M20 7v26M7 20h26M11 11l18 18M11 29l18-18"/>';
  return `<svg class="chakra-symbol" viewBox="0 0 40 40" role="img" aria-label="${esc(board.chakraName)} · ${esc(board.planeTheme)}" style="color:${esc(board.accentColor)}"><g fill="none" stroke="currentColor" stroke-width="1.25">${shape}<circle cx="20" cy="20" r="7"/>${board.rowNumber===4?'<path d="m20 13 6 10H14zM20 27l-6-10h12z"/>':''}</g></svg>`;
}
function leelaReferenceMarkup(catalog,id,activeTransition={},personaName=''){
  const view=stateById(catalog,id);if(!view)throw Error('This tile is not in the state catalogue.');
  const prose=createParagraphRenderer(),s=view.identity,ref=view.traditionalReference,t=ref?.transition,b=view.boardContext;
  const target=t?stateById(catalog,t.destination)?.traditionalReference:null;
  const activeTarget=['snake','ladder'].includes(activeTransition.type)?stateById(catalog,activeTransition.destination):null;
  const activePreview=activeTarget?`<section class="state-transition"><p>Game transition preview · ${esc(activeTransition.type)} to ${activeTarget.identity.stateId} · ${esc(activeTarget.identity.stateName)}. Exploring this information does not enter either state.</p>${stateControl(activeTarget.identity.stateId,'Explore the transition destination')}</section>`:'';
  return `<div class="state-atmosphere" style="--state-hue:${b?.accentColor||colour(view.visualIdentity)}"><header><p class="eyebrow">Leela · Tile ${s.stateId}</p><h2 id="state-view-title">${esc(s.stateName)}</h2>${ref?`<p>${esc(ref.sanskritName)} · ${esc(ref.englishName)}</p>`:''}${b?`<p class="chakra-heading">${chakraSymbol(b)}<span>${esc(b.chakraName)}<br>Row ${b.rowNumber} of 8 · ${esc(b.planeTheme)}</span></p>`:''}</header>${activePreview}<section><h3>The state</h3>${prose(ref?.coreMeaning||s.stateDescription)}</section><section><h3>Traditional context</h3><small>Johari interpretative framework · original summary</small>${b?.traditionalContext?.startsWith('Gyan chaupar boards vary')?'':`<p>${esc(b?.traditionalContext||'Traditional names are retained; explanations are editorial summaries.')}</p>`}<button type="button" class="state-link" data-board-info aria-haspopup="dialog">ⓘ About the Leela board</button><div class="prose">${prose(view.canonicalInterpretation||ref?.traditionalInterpretation||s.stateDescription)}</div><small>Dao of Leela commentary; not a quotation from an ancient text.</small></section>${b?`<section><h3>Chakra and plane</h3><p class="chakra-association"><span class="chakra-jewel" aria-hidden="true" style="--jewel:${/^#[0-9a-f]{6}$/i.test(b.accentColor)?b.accentColor:'#9a865f'}"></span>${esc(b.chakraName)}</p><p>${esc(b.rowContext)}</p><p>${esc(b.planeRelation)}</p><small>Contemporary Dao of Leela relationship to this row.</small><small>Seven chakra associations follow the Johari framework. Colour and simplified emblems are a modern visual convention.</small></section>${b.symbolicContext?`<section><h3>Symbolic and numerological significance</h3><p>${esc(b.symbolicContext)}</p></section>`:''}`:''}${t?`<section class="state-transition"><h3>Transitions</h3><p>${t.transitionType==='snake'?'↓ Snake · descent':'↑ Arrow / ladder · ascent'} · ${s.stateId} → ${t.destination} · ${esc(target?.englishName)}</p><div class="prose">${prose(t.transitionInterpretation)}</div><small>Original philosophical interpretation of the reference connection. Descent is an invitation to revisit experience, not a judgment of the player.</small>${stateControl(t.destination,`Explore destination ${t.destination}`)}</section>`:''}${referenceLinks(catalog,id,personaName)}<section class="viewer-reflection"><h3>Personal reflection</h3><small>Contemporary Dao of Leela inquiry · not a traditional quotation or AI reading</small><p>${esc(b?.contemporaryInquiry||`How does ${ref?.englishName||s.stateName} meet ${personaName?personaName+'’s':'your persona’s'} circumstances? What becomes clearer if you stay with it?`)}</p></section>${b?`<details><summary>Sources and provenance</summary><p>${esc(b.verificationStatus)}</p>${b.provenance.map(p=>`<p><strong>${esc(p.kind)}</strong> · ${p.url?`<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>`:esc(p.title)}<br><small>${esc(p.scope)}</small></p>`).join('')}</details>`:''}</div>`;
}
export function hexagramSources(text, selection){
  if(!text)return '';
  const passage=(chinese,source)=>source?.translationText?`<p lang="zh">${esc(chinese)}</p><div class="prose">${paragraphs(source.translationText)}</div>`:'';
  const changing=selection.role==='primary'?selection.changing:[];
  return `<section class="reference-text"><h3>Judgment</h3>${passage(text.textJudgmentChinese,text.textLeggeJudgment)}<h3>Image</h3>${passage(text.textImageChinese,text.textLeggeImage)}<p><small>James Legge · The Yî King (1882) · public-domain translation. Historical language is retained.</small></p></section>`;
}
function hexagramReferenceMarkup(catalog,selection){
  const b=selection.role==='resulting'?selection.resulting:selection.primary,h=hexById(catalog,b);
  if(!h)throw Error('This hexagram is not in the state catalogue.');
  const upper=catalog.trigramViews.find(t=>t.trigramBinary===h.upperBinary),lower=catalog.trigramViews.find(t=>t.trigramBinary===h.lowerBinary);
  return `<div class="hexagram-view"><p class="eyebrow">${selection.role==='resulting'?'Resulting · configuration toward which the casting moves':'Primary · configuration encountered'}</p><h2 id="state-view-title">${h.kingWenNumber} · ${esc(h.translatedName)}</h2><div class="hexagram-field"><section class="hexagram-centre"><span class="hex-glyph" aria-hidden="true">${esc(h.glyph)}</span>${h.chineseName?`<p class="chinese-name" lang="zh">${esc(h.chineseName)}</p>`:''}${lineFigure(b,6,selection.role==='primary'?selection.changing:[])}<p>${selection.role==='primary'?'• marks changing lines.':'The resulting figure is shown after the change.'}</p></section></div>${h.traditionalSummary?`<section><h3>Traditional perspective</h3><div class="prose">${paragraphs(h.traditionalSummary)}</div><small>Dao of Leela editorial summary. Hues are an editorial palette; associations are symbolic, not predictions.</small></section>`:""}${hexagramSources(h.sourceText,selection)}<nav class="state-pair" aria-label="Casting transformation">${selection.primary!==selection.resulting?hexControl(selection.primary,'Primary',{...selection,role:'primary'}):''}<button type="button" class="state-link" data-view-lines data-primary="${selection.primary}" data-resulting="${selection.resulting}" data-changing="${selection.changing.join(',')}">Changing lines: ${esc(selection.changing.join(', ')||'none')}</button>${selection.primary!==selection.resulting?hexControl(selection.resulting,'Resulting',{...selection,role:'resulting'}):''}</nav>${selection.primary===selection.resulting?'<p>The primary and resulting configurations are identical.</p>':''}<details><summary>Sources and interpretation boundaries</summary><p>${esc(catalog.catalogNote)}</p><ul>${catalog.sources.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></details></div>`;
}

// All identities are catalogue keys. No name-based routing or artwork hit boxes.
const cardImage=(path,title,options={})=>responsiveArtwork(path,`${title} artwork`,options);
export function hexagramThumbnail(catalog,binary){
  const h=hexById(catalog,binary);if(!h)return '';
  return cardImage(deckAssets.hexagrams?.[binary],`${h.kingWenNumber} · ${h.translatedName}`,{thumbnail:true})||`<span class="mini-hexagram">${lineFigure(binary,6)}</span>`;
}
function interpretationMarkup(value){return typeof value==='string'?paragraphs(value):Array.isArray(value)?value.map(paragraphs).join(''):'';}

function reflectionForm(context,tileId=null){return `<form class="tile-reflection" data-reflection-event="${context?.eventId||''}" data-reflection-tile="${tileId||''}"><label>A space for reflection<textarea required name="reflection" placeholder="Write a reflection (optional)"></textarea></label><button>Save to diary</button><p role="status"></p></form>`;}
function encounterText(context,part){
  if(!context)return '';
  if(!context.interpretation)return context.eventId?`<section><h3>Persona-specific interpretation</h3>${context.aiConsent===false?'<p>AI interpretation is optional. Enable AI in account settings if you want a personal reading.</p>':`<p role="status">${context.pending?'Preparing your reading…':esc(context.error||'Request a reading for this persona and their saved question.')}</p><button type="button" data-action="generate" ${context.pending?'disabled':''}>${context.error?'Retry interpretation':'Request interpretation'}</button>`}</section>`:'';
  return `<section><button type="button" data-action="open-complete-reading" data-reading-event="${context.eventId||''}">Read the complete interpretation</button><p class="eyebrow">AI-generated personal interpretation · saved for this persona and encounter</p>${interpretationMarkup(context.interpretation[part]||context.interpretation.context)}</section>`;
}
const lockIcon='<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="14" width="18" height="15" rx="2"/><path d="M11 14V9a5 5 0 0 1 10 0v5M16 20v4"/></svg>';
export function leelaFront(catalog,id,title,controls=null){
  const view=stateById(catalog,id),image=cardImage(deckAssets.states?.[id]||view?.visualIdentity.imageAsset,title);
  if(!image)return `<div class="card-front-reference"><h2>${esc(title)}</h2><p>Approved artwork unavailable</p></div>`;
  const relations=referenceTransitions(catalog,id),paired=relations.length>0,transition=view?.traditionalReference?.transition;
  // Footer glyphs in the supplied artwork are static (including incoming snake
  // tails). Cover only those glyphs; live controls never come from image pixels.
  const paperId=`leela-paper-${id}`,paint=leelaFooterArt[id]||{paper:'#fed8a2'};
  const [cx,cy,r]=paint.printedPortal||[239,529,47];
  const [lx,ly,lw,lh]=paint.printedLock||[paired?79:144,495,72,60];
  const [dx,dy,dw,dh]=paint.printedDivider||[165,505,9,48];
  const mask=`<svg class="leela-footer-mask" viewBox="0 0 360 594" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="${paperId}-feather"><feGaussianBlur stdDeviation="1.8"/></filter><filter id="${paperId}-grain"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch" result="noise"/><feColorMatrix in="noise" type="matrix" values="0 0 0 0 0.6 0 0 0 0 0.45 0 0 0 0 0.25 0 0 0 .09 0" result="grain"/><feBlend in="SourceGraphic" in2="grain" mode="multiply"/></filter><mask id="${paperId}-mask"><g filter="url(#${paperId}-feather)"><rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="8" fill="white"/>${paired?`<circle cx="${cx}" cy="${cy}" r="${r+3}" fill="white"/><rect x="${dx}" y="${dy}" width="${dw}" height="${dh}" rx="2" fill="white"/>`:''}</g></mask></defs><rect x="0" y="465" width="360" height="129" fill="${paint.paper}" filter="url(#${paperId}-grain)" mask="url(#${paperId}-mask)"/></svg>`;
  const vortexFace=`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#4d285e" stroke="#bd9149" stroke-width="2"/><path d="M31 7c25 0 31 35 9 42C21 56 10 32 25 23c12-7 24 8 15 17-7 7-17-3-10-8" fill="none" stroke="#e8bd68" stroke-width="2" opacity=".8"/></svg><span>${transition?.transitionType==='snake'?'↓':'↑'} ${transition?.destination??''}</span>`;
  let control='';
  if(controls?.unlocked){
    if(transition&&controls.kind==='vortex')control=`<button type="button" class="leela-vortex ${transition.transitionType}" data-action="${controls.kind==='return'?'current-tile':'travel-vortex'}" data-vortex-destination="${transition.destination}" aria-label="${esc(controls.label)}" title="${esc(controls.label)}">${vortexFace}</button>`;
    else control=`<button type="button" class="leela-cast-control" data-action="${esc(controls.action)}" aria-label="${esc(controls.label)}" title="${esc(controls.label)}">${castingPictogram}</button>`;
  }else if(controls)control=`<span class="leela-lock-control" role="img" aria-label="Unvisited tile: land here to unlock journey actions; reference text is available">${lockIcon}</span>`;
  else if(transition)control=`<button type="button" class="leela-vortex ${transition.transitionType}" data-view-state="${transition.destination}" aria-label="Explore vortex destination ${transition.destination}">${vortexFace}</button>`;
  return `<div class="leela-illustrated-front">${image}${mask}<span class="leela-chakra-overlay">${chakraSymbol(view?.boardContext)}</span><div class="leela-live-footer">${control}</div></div>`;
}

export function leelaCard(catalog,id,context=null,controls=null){
  const view=stateById(catalog,id);if(!view)return '<p role="status">Loading tile…</p>';
  const title=`${id} · ${view.identity.stateName}`;
  return cardShell({id:`leela-${id}`,title,front:leelaFront(catalog,id,title,controls),back:leelaReferenceMarkup(catalog,id,{},context?.persona).replace('id="state-view-title"','')+encounterText(context,'context')+reflectionForm(context,id)});
}
export function leelaMarkup(catalog,id,transition={},personaName='',controls=null){
  const view=stateById(catalog,id);if(!view)throw Error('This tile is not in the state catalogue.');
  const title=`${id} · ${view.identity.stateName}`;
  return `<h2 class="sr-only" id="state-view-title">${esc(title)}</h2>`+cardShell({id:`leela-${id}`,title,front:leelaFront(catalog,id,title,controls),back:'<p class="eyebrow">Reference text</p>'+leelaReferenceMarkup(catalog,id,transition,personaName).replace('id="state-view-title"','')+reflectionForm(null,id),footer:`<nav class="hex-browse" aria-label="Browse Leela tiles">${id>1?stateControl(Number(id)-1,'← Previous'):''}${id<72?stateControl(Number(id)+1,'Next →'):''}</nav>`});
}
const trigramButton=(t,position,bounds=null,selection=null)=>`<button type="button" data-view-trigram="${t.trigramBinary}"${selection?` data-primary="${selection.primary}" data-resulting="${selection.resulting}" data-changing="${selection.changing.join(',')}" data-role="${selection.role}"`:''}${bounds?` class="card-trigram-target" style="left:${bounds[0]}%;top:${bounds[1]}%;width:${bounds[2]-bounds[0]}%;height:${bounds[3]-bounds[1]}%"`: ''} aria-label="${position} trigram: ${esc(t.naturalImage)} · ${esc(t.trigramPinyin)}"><span class="${bounds?'sr-only':''}"><strong>${esc(t.naturalImage)}</strong><br><span lang="zh">${esc(t.trigramChinese)}</span> · ${esc(t.trigramPinyin)}${lineFigure(t.trigramBinary,3)}</span></button>`;
export function hexagramCard(catalog,selection,context=null){
  const b=selection.role==='resulting'?selection.resulting:selection.primary,h=hexById(catalog,b);if(!h)return '<p>Hexagram unavailable.</p>';
  const upper=catalog.trigramViews.find(t=>t.trigramBinary===h.upperBinary),lower=catalog.trigramViews.find(t=>t.trigramBinary===h.lowerBinary),title=`${h.kingWenNumber} · ${h.translatedName}`;
  const image=cardImage(deckAssets.hexagrams?.[b]||h.hexagramVisual?.imageAsset||h.visualIdentity?.imageAsset,title);
  const targets=image?deckAssets.hexagramTargets?.[b]:null;
  const changing=selection.role==='primary'?selection.changing:[];
  return cardShell({id:`hexagram-${b}`,title,front:`<div class="card-hex-front ${image?'approved-front':''}">${image||`<div class="card-front-reference"><h2>${esc(title)}</h2><p lang="zh">${esc(h.chineseName)}</p>${lineFigure(b,6,selection.role==='primary'?selection.changing:[])}<small>Reference figure · approved artwork unavailable</small></div>`}${targets?`<nav class="card-trigrams card-trigram-overlay" aria-label="Trigram details">${trigramButton(upper,'Upper',targets.upper,selection)}<div class="sr-only" aria-label="Full hexagram">${lineFigure(b,6,changing)}</div>${trigramButton(lower,'Lower',targets.lower,selection)}</nav><div class="card-changing-cues" aria-label="Changing lines">${changing.map(n=>`<span aria-label="Line ${n} changing">${n} •</span>`).join('')}</div>`:''}</div>${targets?'':`<nav class="card-trigrams" aria-label="Trigram details">${trigramButton(upper,'Upper',null,selection)}<div aria-label="Full hexagram">${lineFigure(b,6,changing)}</div>${trigramButton(lower,'Lower',null,selection)}</nav>`}`,back:encounterText(context,selection.role==='resulting'?'transformation':'primary_hexagram')+hexagramReferenceMarkup(catalog,selection).replace('id="state-view-title"','')+reflectionForm(context)});
}
export function hexagramMarkup(catalog,selection,context=null){return '<h2 class="sr-only" id="state-view-title">Hexagram details</h2>'+hexagramCard(catalog,selection,context);}
function trigramCard(catalog,id,selection,context){
  const t=catalog.trigramViews.find(t=>t.trigramBinary===Number(id));if(!t)throw Error('This trigram is not in the catalogue.');
  const title=`${t.naturalImage} · ${t.trigramPinyin}`;
  return `<h2 class="sr-only" id="state-view-title">${esc(title)}</h2><button type="button" data-trigram-back>← Back to hexagram</button>`+cardShell({id:`trigram-${id}`,title,front:(cardImage(deckAssets.trigrams?.[t.trigramBinary]||t.trigramVisual.imageAsset,`${title} · ${t.trigramChinese} · ${t.animal} · ${t.laterHeavenDirection} · ${t.trigramVisual.element} · ${t.family}`))||`<div class="card-front-reference">${trigramMarkup(t,'Trigram reference')}<small>Approved artwork unavailable</small></div>`,back:encounterText(context,'primary_hexagram')+trigramMarkup(t,'Reference associations')+(selection?hexagramSources(hexById(catalog,selection.role==='resulting'?selection.resulting:selection.primary)?.sourceText,{...selection,changing:[]}):'')});
}
export function changingLineMarkup(catalog,selection,context=null){
  const h=hexById(catalog,selection.primary),text=h?.sourceText;
  const lines=[...selection.changing].sort((a,b)=>a-b);
  return `<h2 id="state-view-title">${esc(h?.kingWenNumber)} · ${esc(h?.translatedName)} · Changing lines</h2>${encounterText(context,'changing_lines')}${lines.length?lines.map(n=>`<section><h3>Line ${n} · ${n===1?'bottom':n===6?'top':n}</h3><p lang="zh">${esc(text?.textLineChinese[n-1]||'')}</p><div class="prose">${paragraphs(text?.textLeggeLines[n-1]?.translationText||'Source text unavailable.')}</div></section>`).join(''):'<p>No changing lines</p>'}<small>James Legge · The Yî King (1882), public-domain translation.</small>`;
}

// Native dialog keeps keyboard focus inside the information layer. Opening or
// closing it never changes hashes, saves a draft, or advances the ceremony.
export function installStateViewer({preview=false,loadCatalog,getPersonaName=()=>'',getEncounter=()=>null,getLeelaControls=()=>null,canAskMonk=()=>false}={}){
  let catalogPromise,dialog,opener,request=0,currentSelection=null,activeEncounter=null,suspended=false;
  installCardGestures();
  const load=loadCatalog||(()=>catalogPromise??=(fetch(preview?'./state-views.json?v=768e3f0aaa6c9d38':appPath('/state-views')).then(r=>{if(!r.ok)throw Error('State information could not be loaded. Please try again.');return r.json();}).catch(error=>{catalogPromise=null;throw error;})));
  const close=()=>dialog?.close();
  document.addEventListener('monk-suspend-view',()=>{if(dialog?.open){suspended=true;dialog.close();}});
  document.addEventListener('monk-restore-view',()=>{if(suspended&&dialog){suspended=false;dialog.showModal();dialog.querySelector('[data-action="consult-monk"]')?.focus();}});
  document.addEventListener('monk-discard-view',()=>{if(suspended&&dialog){suspended=false;dialog.remove();dialog=null;}});
  document.addEventListener('click',async event=>{
    // Resolve the card's real button so text, artwork and padding all open
    // the same view, with keyboard focus returning to an accessible control.
    if(event.target.closest('[data-board-info]')?.hasAttribute('data-board-info')){
      const catalog=await load(),info=document.createElement('dialog');
      info.setAttribute('aria-label','About the Leela board');
      const general=catalog.stateViews.map(s=>s.boardContext?.traditionalContext).find(t=>t?.startsWith('Gyan chaupar boards vary'));
      info.innerHTML=`<h2>About the Leela board</h2><p>${esc(general||'Board traditions vary across communities and periods.')}</p><form method="dialog"><button>Done</button></form>`;
      document.body.append(info);info.addEventListener('close',()=>info.remove(),{once:true});info.showModal();return;
    }
    const direct=event.target.closest('[data-view-state],[data-view-hex],[data-view-trigram],[data-view-lines],[data-trigram-back]');
    const card=event.target.closest('.local-state');
    const button=direct||(!event.target.closest('button,a,input,textarea,select')&&card?.querySelector('[data-view-state]'));
    if(!button||button.disabled)return;
    event.preventDefault();
    const live=activeEncounter||(button.closest('[data-current-encounter]')?getEncounter():null);
    if(button.hasAttribute('data-view-lines')&&live?.selection&&Number(button.dataset.primary)===live.selection.primary&&Number(button.dataset.resulting)===live.selection.resulting){
      close();document.dispatchEvent(new Event('open-casting-lines'));return;
    }
    if(!dialog){
      opener=button;currentSelection=null;activeEncounter=button.closest('[data-current-encounter]')?getEncounter():null;dialog=document.createElement('dialog');dialog.className='state-viewer';dialog.setAttribute('aria-labelledby','state-view-title');
      dialog.innerHTML=`<div class="state-toolbar"><span>DAO OF LEELA · STATE VIEW</span>${canAskMonk()?`<button type="button" class="companion-pictogram" data-action="consult-monk" aria-label="Ask the monk" title="Ask the monk">${monkPictogram}</button>`:''}<button type="button" data-close-view aria-label="Close state view">Close ×</button></div><div class="state-view-content"></div>`;
      if(globalThis.LeelaScreenInfo)dialog.querySelector('.state-toolbar').insertAdjacentHTML('afterbegin',globalThis.LeelaScreenInfo.buttonMarkup('state-view'));
      document.body.append(dialog);
      dialog.querySelector('[data-close-view]').addEventListener('click',close);
      dialog.addEventListener('close',()=>{if(suspended)return;request++;dialog.remove();dialog=null;if(opener?.isConnected)opener.focus({preventScroll:true});});
      dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
      dialog.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true;},true);
      dialog.addEventListener('card-browse',async e=>{
        e.stopPropagation();const {id,direction}=e.detail,content=dialog.querySelector('.state-view-content'),catalog=await load();
        if(id.startsWith('leela-')){const next=Number(id.slice(6))+direction;if(next>=1&&next<=72)content.innerHTML=leelaMarkup(catalog,next,{},getPersonaName(),getLeelaControls(next));}
        else if(id.startsWith('hexagram-')&&currentSelection?.primary!==currentSelection?.resulting){currentSelection={...currentSelection,role:direction>0?'resulting':'primary'};content.innerHTML=hexagramMarkup(catalog,currentSelection,activeEncounter);}
      });
      dialog.showModal();
    }
    const token=++request,content=dialog.querySelector('.state-view-content');
    content.innerHTML='<h2 id="state-view-title">Loading state…</h2>';
    try{
      const catalog=await load();if(token!==request||!dialog)return;
      const encounter=activeEncounter;
      if(button.hasAttribute('data-view-state'))content.innerHTML=leelaMarkup(catalog,button.dataset.viewState,{type:button.dataset.transition,destination:Number(button.dataset.destination)},getPersonaName(),getLeelaControls(Number(button.dataset.viewState)));
      else if(button.hasAttribute('data-view-trigram')){
        // A trigram opened from the reading inherits that exact casting pair.
        currentSelection=button.hasAttribute('data-primary')?pairSelection(Number(button.dataset.primary),Number(button.dataset.resulting),(button.dataset.changing||'').split(',').filter(Boolean).map(Number),button.dataset.role):currentSelection||encounter?.selection||getEncounter()?.selection||null;
        content.innerHTML=trigramCard(catalog,button.dataset.viewTrigram,currentSelection,encounter);
      }else if(button.hasAttribute('data-trigram-back'))content.innerHTML=hexagramMarkup(catalog,currentSelection,encounter);
      else{
        currentSelection=pairSelection(Number(button.dataset.primary),Number(button.dataset.resulting),(button.dataset.changing||'').split(',').filter(Boolean).map(Number),button.dataset.role);
        content.innerHTML=button.hasAttribute('data-view-lines')?changingLineMarkup(catalog,currentSelection,encounter):hexagramMarkup(catalog,currentSelection,encounter);
      }
      if(button.hasAttribute('data-view-state')&&button.closest('.bookshop-spread')){
        content.querySelector('[data-card-front]').hidden=true;
        content.querySelector('[data-card-back]').hidden=false;
      }
      dialog.scrollTop=0;
      dialog.querySelector('[data-close-view]').focus({preventScroll:true});
    }catch(error){if(token===request&&dialog)content.innerHTML=`<h2 id="state-view-title">State information unavailable</h2><p role="alert">${esc(error.message)}</p><p>Close this view and select the state again to retry. Your journey has not changed.</p>`;}
  });
}
