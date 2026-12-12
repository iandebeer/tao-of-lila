import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {horizontalFlip,cardShell,installCardGestures} from '../app/public/journey/card-shell.js';
import {hexagramCard,changingLineMarkup,pairSelection} from '../app/public/journey/state-viewer.js';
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
assert.match(cardShell({id:'x',title:'<unsafe>',front:'front',back:'back'}),/&lt;unsafe&gt;/);
// Real event handlers, including vertical-axis lock and trackpad momentum.
const handlers={},front={hidden:false},back={hidden:true},control={setAttribute(){},focus(){}},prose={clientHeight:100,scrollBy(){}};
const card={querySelector:s=>({'[data-card-front]':front,'[data-card-back]':back,'[data-card-flip]':control,'.card-prose':prose}[s]),contains:()=>false};
const surface={clientWidth:400,closest:()=>card};
const root={addEventListener:(name,fn)=>handlers[name]=fn,activeElement:null};
globalThis.document={activeElement:null};
installCardGestures(root);
const target={closest:s=>s==='[data-card-surface]'?surface:s==='[data-card]'?card:null};
handlers.touchstart({target,touches:[{clientX:100,clientY:20}]});handlers.touchend({target,changedTouches:[{clientX:20,clientY:25}]});assert.equal(back.hidden,false);
handlers.touchstart({target,touches:[{clientX:20,clientY:25}]});handlers.touchend({target,changedTouches:[{clientX:100,clientY:30}]});assert.equal(back.hidden,true);
const wheel=(dx,dy)=>handlers.wheel({target,deltaX:dx,deltaY:dy,deltaMode:0,preventDefault(){}});
wheel(0,30);wheel(-120,1);assert.equal(back.hidden,true,'vertical gesture stays scrolling');
// New surface starts a separate gesture without waiting for wall clock.
const other={clientWidth:400,closest:()=>card},wheelTarget={closest:s=>s==='[data-card-surface]'?other:null};
handlers.wheel({target:wheelTarget,deltaX:100,deltaY:1,deltaMode:0,preventDefault(){}});assert.equal(back.hidden,false);
handlers.wheel({target:wheelTarget,deltaX:-200,deltaY:1,deltaMode:0,preventDefault(){}});assert.equal(back.hidden,false,'momentum cannot flip back');
console.log('ok - 59 Wind/Water order, stable trigram IDs, bilingual bottom-up line sources, touch direction, vertical lock and trackpad momentum');
const deck=JSON.parse(readFileSync('app/public/journey/deck-assets.json'));
assert.equal(Object.keys(deck.states).length,72);
for(const path of Object.values(deck.states))assert.ok(existsSync('app/public'+path),path);
console.log(`ok - 72 Leela PNGs present; approved hexagram fronts ${Object.keys(deck.hexagrams).length}/64; trigram fronts ${Object.keys(deck.trigrams).length}/8`);
if(process.argv.includes('--require-complete')){
  assert.equal(Object.keys(deck.hexagrams).length,64,'Approved hexagram deck is required for visual acceptance');
  assert.equal(Object.keys(deck.trigrams).length,8,'Approved trigram deck is required for visual acceptance');
}
