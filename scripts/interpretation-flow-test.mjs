import {splashMarkup,bindSplashTerms} from '../app/public/journey/splash.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDemo} from '../app/public/journey/demo.js';
import {createInterpretationFlow} from '../app/public/journey/interpretation-flow.js';
const demo=createDemo(JSON.parse(readFileSync('app/public/journey/preview.json')),JSON.parse(readFileSync('app/public/journey/castings.json')));
demo.command('question');demo.command('draft','What can I learn?');demo.command('begin');
while(!demo.get().workflow.workflowCasting.result)demo.command('next');
demo.command('result');
const original=demo.get().workflow.workflowCasting;
let calls=0,fail=false,release;
const journey={get state(){return demo.get();},async command(action){return demo.command(action);},async interpret(){calls++;if(fail)throw Error('The interpretation reached its output limit.');await new Promise(resolve=>{release=resolve;});return demo.interpret();}};
const flow=createInterpretationFlow(journey);
assert.equal(flow.needs(journey.state),true);
const pending=flow.request();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(flow.pending,true);
assert.equal(flow.needs(journey.state),false);
await flow.request();assert.equal(calls,1,'repeated renders do not request twice');
assert.throws(()=>demo.command('reflection'),/Read the interpretation/);
release();await pending;
assert.equal(flow.pending,false);assert.equal(flow.needs(journey.state),false);
assert.deepEqual(journey.state.workflow.workflowCasting,original);
const resumed=createInterpretationFlow(journey);
assert.equal(resumed.needs(journey.state),false,'saved readings do not regenerate on reload');
demo.command('reflection');demo.command('journal','My own reflection');
assert.equal(journey.state.workflow.workflowJournal,'My own reflection');
// A failed request stays on interpretation with its casting intact until retry.
const saved=demo.get();saved.workflow.workflowStage='interpretation';saved.workflow.workflowEventId=2;saved.interpretation=null;demo.restore(saved);
fail=true;assert.equal(flow.needs(journey.state),false,'reloading an unfinished reading must not make another automatic model request');
const pendingReload=createInterpretationFlow(journey);assert.equal(pendingReload.needs(journey.state),false);
await assert.rejects(flow.request(),/output limit/);
assert.match(flow.error,/output limit/);assert.equal(flow.needs(journey.state),false);
assert.equal(journey.state.workflow.workflowStage,'interpretation');
assert.deepEqual(journey.state.workflow.workflowCasting,original);
fail=false;const retry=flow.request();await new Promise(resolve=>setImmediate(resolve));
assert.equal(flow.error,'');release();await retry;
assert.ok(journey.state.interpretation);assert.equal(calls,3);
console.log('ok - automatic interpretation, duplicate suppression, saved reading reuse, failure/retry, reflection order and unchanged casting');
// Real card/die orchestration is exercised by consolidated-browser-test.mjs.
// Readings remain explicitly requested; they are no longer a movement gate.
// The ceremony must animate the same seed that the server saved at Begin.
globalThis.location={search:''};
globalThis.sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.localStorage=globalThis.sessionStorage;
let wireState={workflow:{workflowRevision:0,workflowCasting:null},game:{gameJourney:{journeyPersonaId:1}}};
const paths=[];
globalThis.fetch=async(path,options)=>{
  paths.push(path);
  assert.equal(path,'/journey-session','loading must not draw an unrelated casting seed');
  if(options.method==='POST')wireState={...wireState,workflow:{...wireState.workflow,workflowRevision:1,workflowCasting:{...original,seed:456789}}};
  return {ok:true,json:async()=>structuredClone(wireState)};
};
const {journey:live}=await import('../app/public/journey/service.js');
await live.load();await live.command('begin');
assert.equal(live.initial.seed,456789);
await live.load();assert.equal(live.initial.seed,456789);
console.log('ok - ceremony seed matches the persisted casting across Begin and reload');
