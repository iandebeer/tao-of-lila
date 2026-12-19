import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {leelaFooterArt} from '../app/public/journey/leela-footer-art.js';
import {createExperience} from '../app/public/journey/experience.js';
import {leelaCard,setDeckAssets} from '../app/public/journey/state-viewer.js';
const catalog=JSON.parse(readFileSync('data/state-views.json'));
setDeckAssets(JSON.parse(readFileSync('app/public/journey/deck-assets.json')));
const ladders=[[10,23],[17,69],[20,32],[22,60],[27,41],[28,50],[37,66],[45,67],[46,62],[54,68]];
const snakes=[[12,8],[16,4],[24,7],[29,6],[44,9],[52,35],[55,3],[61,13],[63,2],[72,51]];
const transitions=new Map([...ladders,...snakes]);
let data={workflow:{workflowStage:'progress'},game:{gameCurrentState:{stateId:23}},history:[{from:9,landing:10,to:23,completed:true},{from:23,landing:29,to:6,completed:false}]};
const experience=createExperience({getData:()=>data});
assert.equal(experience.tileControls(10).unlocked,true,'landing before a vortex remains visited');
assert.equal(experience.tileControls(9).unlocked,true);
assert.equal(experience.tileControls(23).unlocked,true);
assert.equal(experience.tileControls(29).unlocked,false,'pending move does not unlock landing');
assert.equal(experience.tileControls(6).unlocked,false,'pending move does not unlock destination');
assert.equal(experience.tileControls(1).unlocked,false,'browsing never unlocks a tile');
assert.equal(experience.tileControls(10).action,'current-tile','historical control returns to actual position');
assert.equal(experience.tileControls(23).action,'direct-cast');
for(const [stage,action] of [['casting','continue-casting'],['result','open-reading'],['interpretation','open-reading']]){data.workflow.workflowStage=stage;assert.equal(experience.tileControls(23).action,action);}
data.workflow.workflowStage='progress';
assert.equal(Object.keys(leelaFooterArt).length,72);
for(const paint of Object.values(leelaFooterArt)){
 assert.match(paint.paper,/^#[0-9a-f]{6}$/);
 if(paint.printedPortal){const [x,y,r]=paint.printedPortal;assert.ok(x>220&&x<260&&y>500&&y<550&&r>30&&r<55,'art bounds remain inside the footer');}
}
for(let id=1;id<=72;id++){
 const html=leelaCard(catalog,id,null,experience.tileControls(id));
 const actual=[...html.matchAll(/data-vortex-destination="(\d+)"/g)].map(m=>Number(m[1]));
 assert.deepEqual(actual,transitions.has(id)&&experience.tileControls(id).kind==='vortex'?[transitions.get(id)]:[],`tile ${id}: only unlocked origins show a vortex`);
 assert.match(html,/leela-footer-mask/,'baked footer is covered');
 assert.equal(html.includes('aria-label="Unvisited tile:'),!experience.tileControls(id).unlocked);
 assert.equal(html.includes('class="leela-cast-control"'),experience.tileControls(id).unlocked&&experience.tileControls(id).kind!=='vortex');
 assert.ok(!(html.includes('class="leela-cast-control"')&&html.includes('class="leela-vortex ')),'one footer action, never both');
}
for(let id=1;id<=9;id++)assert.ok(!transitions.has(id),'first row has no outgoing snake or ladder');
const sibling=createExperience({getData:()=>({...data,game:{gameCurrentState:{stateId:1}},history:[]})});
assert.equal(sibling.tileControls(10).unlocked,false,'visits are persona-specific');
assert.equal(data.game.gameCurrentState.stateId,23);
data={workflow:{workflowStage:'vortex'},vortex:{kind:'ladder',destination:{stateId:23}},game:{gameCurrentState:{stateId:10}},history:[{from:9,landing:10,to:10,completed:true}]};
assert.equal(experience.tileControls(10).action,'travel-vortex');
assert.equal(experience.tileControls(23).unlocked,false,'vortex destination stays locked until travelled');
const waiting=leelaCard(catalog,10,null,experience.tileControls(10));
assert.match(waiting,/data-action="travel-vortex"/);
assert.doesNotMatch(waiting,/leela-cast-control|Locked tile/);
data={workflow:{workflowStage:'progress'},game:{gameCurrentState:{stateId:23}},history:[],vortexHistory:[{from_state_id:10,to_state_id:23}]};
assert.equal(experience.tileControls(10).unlocked,true,'explicit travel preserves a legacy origin visit');
console.log('ok - all 20 directed vortices, no first-row departures, unlocked landing/resting tiles, pending isolation and contextual casting controls');
