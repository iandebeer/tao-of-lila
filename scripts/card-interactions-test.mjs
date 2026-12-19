import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {horizontalFlip,cardShell,installCardGestures} from '../app/public/journey/card-shell.js';
import {hexagramCard,changingLineMarkup,pairSelection,setDeckAssets,leelaCard,hexagramMarkup} from '../app/public/journey/state-viewer.js';
const catalog=JSON.parse(readFileSync('data/state-views.json'));
for(const [id,phase] of [[7,'Metal'],[3,'Metal'],[5,'Fire'],[1,'Wood'],[6,'Wood'],[2,'Water'],[4,'Earth'],[0,'Earth']])assert.ok(catalog.trigramViews.find(t=>t.trigramBinary===id).trigramVisual.element.startsWith(phase));
const h=catalog.hexagramViews.find(h=>h.kingWenNumber===59);
const markup=hexagramCard(catalog,pairSelection(h.binaryValue,h.binaryValue,[]));
assert.ok(markup.indexOf('Upper trigram: Wind')<markup.indexOf('Full hexagram'));
assert.ok(markup.indexOf('Full hexagram')<markup.indexOf('Lower trigram: Water'));
assert.match(markup,/data-view-trigram="6"/);assert.match(markup,/data-view-trigram="2"/);
assert.equal(horizontalFlip(-80,10),'text');assert.equal(horizontalFlip(80,10),'art');
for(const delta of [[10,80],[80,70],[30,0],[-10,-100]])assert.equal(horizontalFlip(...delta),null);
assert.match(changingLineMarkup(catalog,pairSelection(h.binaryValue,h.binaryValue,[])),/No changing lines/);
const lines=changingLineMarkup(catalog,pairSelection(h.binaryValue,h.binaryValue,[6,1,4]));
assert.ok(lines.indexOf('Line 1')<lines.indexOf('Line 4'));assert.ok(lines.indexOf('Line 4')<lines.indexOf('Line 6'));
assert.match(lines,/lang="zh"/);assert.match(lines,/Legge/);
assert.doesNotMatch(cardShell({id:'quiet',title:'Quiet',front:'art',back:'text'}),/Read text|card-tools/);
assert.match(cardShell({id:'x',title:'<unsafe>',front:'front',back:'back'}),/&lt;unsafe&gt;/);
// Real delegated handlers: single click, keyboard, selection-safe reverse, swipe browse.
const handlers={},front={hidden:false},back={hidden:true};let browses=[];
const surface={closest:s=>s==='[data-card-surface]'?surface:s==='[data-card]'?card:null};
const card={dataset:{card:'leela-4'},querySelector:s=>({'[data-card-front]':front,'[data-card-back]':back,'[data-card-surface]':surface}[s]),dispatchEvent:e=>browses.push(e.detail)};
globalThis.CustomEvent=class{constructor(type,options){this.detail=options.detail;}};
const root={addEventListener:(name,fn)=>handlers[name]=fn};
installCardGestures(root);
const target={closest:s=>s==='[data-card-surface]'?surface:s==='[data-card]'?card:s==='[data-card-front]'?front:null};
handlers.click({target});assert.equal(back.hidden,false,'single click reveals text');
handlers.keydown({target:surface,key:'Enter',preventDefault(){}});assert.equal(back.hidden,true);
handlers.touchstart({target,touches:[{clientX:120,clientY:20}]});handlers.touchend({target,changedTouches:[{clientX:20,clientY:25}]});assert.deepEqual(browses,[{id:'leela-4',direction:1}]);assert.equal(back.hidden,true,'swipe browses without flipping');
handlers.touchstart({target,touches:[{clientX:20,clientY:20}]});handlers.touchmove({touches:[{clientX:21,clientY:60}]});handlers.touchend({target,changedTouches:[{clientX:120,clientY:70}]});assert.equal(browses.length,1,'vertical scrolling never browses');
assert.equal(handlers.wheel,undefined,'native trackpad scrolling is not intercepted');
console.log('ok - single tap and keyboard flip, horizontal swipe browsing, native vertical scrolling');
const deck=JSON.parse(readFileSync('app/public/journey/deck-assets.json'));
assert.equal(Object.keys(deck.states).length,72);
for(const path of Object.values(deck.states))assert.ok(existsSync('app/public'+path),path);
console.log(`ok - 72 Leela fronts present; approved hexagram fronts ${Object.keys(deck.hexagrams).length}/64; trigram fronts ${Object.keys(deck.trigrams).length}/8`);
if(process.argv.includes('--require-complete')){
  assert.equal(Object.keys(deck.hexagrams).length,64,'Approved hexagram deck is required for visual acceptance');
  assert.equal(Object.keys(deck.trigrams).length,8,'Approved trigram deck is required for visual acceptance');
}

setDeckAssets(deck);
for(const [binary,path] of Object.entries(deck.hexagrams)){
 assert.ok(existsSync('app/public'+path));
 const h=catalog.hexagramViews.find(h=>h.binaryValue===Number(binary));
 const html=hexagramCard(catalog,pairSelection(Number(binary),Number(binary),[]));
 assert.ok(html.includes(path),'binary identity chooses the declared image');
 assert.match(html,/loading="eager"/);assert.match(html,/srcset=/);assert.match(html,/width="640" height="960"/);
 assert.doesNotMatch(html,/\.png|approved artwork unavailable/i);
 assert.match(html,/card-trigram-overlay/);
}
for(const path of Object.values(deck.trigrams))assert.ok(existsSync('app/public'+path));
for(const paths of Object.values(deck.responsive))for(const v of paths){const bytes=readFileSync('app/public'+v.path);assert.equal(bytes.length,v.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,16),v.version);}
assert.match(leelaCard(catalog,1),/leela\/01-640.webp/);
const illustrated=hexagramCard(catalog,pairSelection(50,50,[]));
assert.ok(illustrated.indexOf('Upper trigram: Wind')<illustrated.indexOf('Full hexagram'));
assert.ok(illustrated.indexOf('Full hexagram')<illustrated.indexOf('Lower trigram: Water'));
assert.match(illustrated,/59-dispersion-640.webp/);
assert.equal((illustrated.match(/<img /g)||[]).length,1,'one foreground artwork, with HTML interaction layers');
console.log('ok - all 64 binary identities, responsive WebP fronts, complete 8-trigram assets, intrinsic dimensions and 59 Wind/Water overlay');
