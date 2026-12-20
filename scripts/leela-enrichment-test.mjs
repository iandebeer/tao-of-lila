import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {leelaCard,leelaFront,chakraSymbol} from '../app/public/journey/state-viewer.js';
const catalog=JSON.parse(readFileSync('data/state-views.json'));
for(const s of catalog.stateViews){
 const id=s.identity.stateId,b=s.boardContext,row=Math.ceil(id/9),offset=(id-1)%9;
 assert.equal(b.rowNumber,row);assert.equal(b.boardColumn,row%2?offset+1:9-offset);
 assert.equal(b.centralColumn,[5,14,23,32,41,50,59,68].includes(id));
 assert.ok(b.provenance.some(p=>p.kind==='historical-scholarship'));
 assert.match(leelaFront(catalog,id,s.identity.stateName),/leela-chakra-overlay/);
 const back=leelaCard(catalog,id,{persona:'A <traveller>'});
 for(const heading of ['The state','Traditional context','Chakra and plane','Personal reflection','Sources and provenance'])assert.ok(back.includes(heading));
 assert.equal(back.includes('Symbolic and numerological significance'),b.centralColumn);
 assert.ok(!back.includes('A <traveller>'));
}
const b=catalog.stateViews[31].boardContext;
assert.equal(b.chakraName,'Anahata');assert.equal(b.accentColor,'#49734e');assert.equal(b.numericReduction,5);
assert.match(chakraSymbol(b),/role="img" aria-label="Anahata/);
assert.equal(catalog.stateViews[67].boardContext.chakraName,'Beyond the chakras');
const card=leelaCard(catalog,32,{persona:'River',eventId:1,interpretation:{context:'Test personal reflection'}});
assert.ok(card.indexOf('The state')<card.indexOf('AI-generated personal interpretation'));
console.log('PASS: 72 row/column/chakra/provenance records, accessible SVG overlays, reverse hierarchy, conditional symbolism, and separated AI reflection');
