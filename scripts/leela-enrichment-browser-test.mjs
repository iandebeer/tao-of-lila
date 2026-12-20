// Disposable loopback acceptance only. No live provider requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const {chromium}=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8096/preview';
const database=process.env.LEELA_VORTEX_TEST_DB;
assert.ok(database&&new URL(database).hostname==='127.0.0.1'&&new URL(database).pathname==='/leela_preview');
assert.equal(new URL(base).hostname,'127.0.0.1');
const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage({viewport:{width:375,height:667},hasTouch:true});
page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));let token;
const psql=sql=>execFileSync(process.env.LEELA_PSQL||'psql',[database,'-X','-v','ON_ERROR_STOP=1','-q','-c',sql]);
async function api(path,method='GET',data){const r=await page.request.fetch(base+path,{method,headers:token?{Authorization:`Bearer ${token}`}:{},data});assert.ok(r.ok(),`${path}: ${r.status()} ${await r.text()}`);return r.json();}
try{
 console.log('CHECK opening');await page.goto(base+'/journey/');
 console.log('CHECK registering');
 token=(await api('/auth/register','POST',{authUsername:'knowledge_'+Date.now(),authPassword:'disposable-knowledge-password',authAIConsent:true})).authToken;
 const p=await api('/personas','POST',{draftName:'Balance pilgrim',draftDescription:'Fictional caretaker considering opposing duties',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});
 await api(`/personas/${p.personaId}/select`,'POST');await api('/journey-session');
 assert.ok((await api('/state-views')).stateViews[31].boardContext.planeRelation);
 console.log('CHECK fixture');psql(`UPDATE game_sessions SET current_state_id=32 WHERE persona_id=${p.personaId}; UPDATE journey_workflows SET document=jsonb_set(document,'{workflowFrom}','32') WHERE persona_id=${p.personaId}; INSERT INTO monk_exchanges(persona_id,scene,question,answer) VALUES (${p.personaId},'{"view":{"tileId":32}}','What does balance mean?','A labeled offline reflection on understanding opposing demands.');`);
 await page.evaluate(({t,key})=>sessionStorage.setItem(key,t),{t:token,key:new URL(base).pathname.startsWith('/preview')?'leela-preview-token':'tao-journey-token'});
 await page.goto(base+'/journey/#tile');await page.reload();
 console.log('CHECK tile',await page.title());await page.locator('[data-card="leela-32"] .card-front-art').evaluate(img=>img.decode());
 await page.screenshot({path:'/tmp/leela-knowledge32-front.png',fullPage:true});
 assert.equal(await page.locator('.leela-chakra-overlay svg').getAttribute('aria-label'),'Anahata · Attaining balance');
 const rect=()=>page.locator('.card-frame').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight}));const front=await rect();
 await page.locator('[data-card-flip]').click();
 const back=await rect();assert.ok(Math.abs(front.height-back.height)<1);assert.ok(Math.abs(front.width-back.width)<1);
 await page.locator('[data-card-surface]').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
 await page.screenshot({path:'/tmp/leela-knowledge32-back.png',fullPage:true});
 const region=page.locator('main .card-prose');
 await region.evaluate(el=>{el.scrollTop=270;});const top=await region.evaluate(el=>el.scrollTop);assert.ok(top>0);
 // A vertical drag remains on this tile and reverse.
 await region.evaluate(el=>{const touch=(x,y)=>new Touch({identifier:1,target:el,clientX:x,clientY:y});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(120,200)]}));el.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[touch(124,100)]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[touch(124,100)]}));});
 assert.equal(await page.locator('[data-card="leela-32"] [data-card-back]').isVisible(),true);
 await page.getByRole('button',{name:'Ask the monk',exact:true}).click();
 await page.getByText('A labeled offline reflection on understanding opposing demands.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Return to your place'}).click();
 assert.equal(await page.locator('[data-card-back]').isVisible(),true);assert.equal(await region.evaluate(el=>el.scrollTop),top);
 // Capture the page selection supplied on an explicit question; provider remains offline.
 let scene;
 await page.route('**/monk',async route=>{if(route.request().method()==='POST'){scene=JSON.parse(route.request().postDataJSON().scene);await route.fulfill({json:{answer:'A labeled browser fixture: what changes when both needs are heard?'}});}else await route.continue();});
 await page.getByRole('button',{name:'Ask the monk',exact:true}).click();
 await page.locator('#monk-question').fill('What does this mean?');await page.locator('#consultation-form button').first().click();
 await page.getByText('A labeled browser fixture: what changes when both needs are heard?',{exact:true}).waitFor();
 assert.equal(scene.view.tileId,32);assert.equal(scene.personaId,p.personaId);
 await page.locator('[data-save-monk]').last().click();await page.getByText('Passage saved. You can add your own reflection in the diary.',{exact:true}).waitFor();
 const saved=await api('/journey-session');assert.equal(saved.game.gameCurrentState.stateId,32);assert.equal(saved.diaryEntries[0].position,32);assert.match(saved.diaryEntries[0].reflection,/AI-generated personal reflection/);
 await page.reload();await page.getByText('A labeled offline reflection on understanding opposing demands.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Return to your place'}).click();
 await page.getByRole('button',{name:'Persona diary',exact:true}).click();
 await page.locator('.diary-index a').first().click();
 await page.locator('[data-diary-field="reflection"]').fill('Personal note alongside the selected monk passage.');
 await page.getByRole('button',{name:'Revisit conversations with the monk'}).click();await page.locator('#monk-question').waitFor();
 await page.getByRole('button',{name:'Return to your place'}).click();await page.locator('.diary-open').waitFor();
 await page.getByRole('button',{name:'Return to your place'}).click();
 await page.waitForURL(/#(?:tile|progress)$/);await page.locator('main[aria-busy="false"]').waitFor();
 assert.ok((await api('/journey-session')).diaryEntries.some(e=>e.reflection==='Personal note alongside the selected monk passage.'));
 for(const viewport of [{width:320,height:568},{width:667,height:375},{width:1280,height:900}]){await page.setViewportSize(viewport);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
 await page.screenshot({path:'/tmp/leela-knowledge32-desktop.png',fullPage:true});
 await page.setViewportSize({width:375,height:667});
 // State-view dialogue suspends and restores the originating native dialog.
 await page.evaluate(()=>{const b=document.createElement('button');b.dataset.viewState='32';b.id='knowledge-open-state';document.querySelector('main').append(b);});
 await page.locator('#knowledge-open-state').click();await page.locator('dialog.state-viewer[open]').waitFor();
 await page.locator('dialog.state-viewer [data-card-flip]').click();
 await page.locator('dialog.state-viewer .card-prose').evaluate(el=>el.scrollTop=230);
 await page.locator('dialog.state-viewer [data-action="consult-monk"]').click();await page.locator('#monk-question').waitFor();
 await page.getByRole('button',{name:'Return to your place'}).click();
 await page.locator('dialog.state-viewer[open]').waitFor();assert.equal(await page.locator('dialog.state-viewer .card-prose').evaluate(el=>el.scrollTop),230);
 await page.locator('[data-close-view]').click();
 // A completed engine fixture checks both casting faces without any new calculation.
 const projection=await api('/journey-session'),cast=JSON.parse(readFileSync('app/public/journey/castings.json')).ordinary.at(-1);
 const workflow={...projection.workflow,workflowRevision:projection.workflow.workflowRevision+1,workflowStage:'result',workflowFrom:32,workflowCasting:cast};
 const quoted=value=>"'"+JSON.stringify(value).replaceAll("'","''")+"'::jsonb";
 psql(`WITH event AS (INSERT INTO game_events(game_session_id,from_state_id,to_state_id,question,journal,casting_result,raw_casting) VALUES (${projection.game.gameJourney.journeySessionId},32,33,'Offline context fixture','',${quoted(cast.result)},${quoted(cast)}) RETURNING id) UPDATE journey_workflows SET document=jsonb_set(${quoted(workflow)},'{workflowEventId}',to_jsonb(event.id)) FROM event WHERE persona_id=${p.personaId};`);
 await page.goto(base+'/journey/#interpretation');await page.reload();
 await page.locator(`[data-card="hexagram-${cast.result.primaryBinaryValue}"]`).waitFor();
 await page.getByRole('button',{name:'Ask the monk',exact:true}).click();
 await page.locator('#monk-question').fill('What does this mean?');await page.locator('#consultation-form button').first().click();
 await page.getByText('A labeled browser fixture: what changes when both needs are heard?',{exact:true}).waitFor();
 assert.equal(scene.view.primary,cast.result.primaryBinaryValue);assert.equal(scene.view.resulting,cast.result.transformedBinaryValue);assert.deepEqual(scene.view.changing,cast.result.changingLines);
 await page.getByRole('button',{name:'Return to your place'}).click();
 if(cast.result.numberChanging){
   await page.locator('main [data-action="resulting-hexagram"]').first().click();
   await page.locator(`[data-card="hexagram-${cast.result.transformedBinaryValue}"]`).waitFor();
   await page.getByRole('button',{name:'Ask the monk',exact:true}).click();
   await page.locator('#monk-question').fill('And this resulting figure?');
   const sent=page.waitForRequest(r=>r.url().endsWith('/monk')&&r.method()==='POST');await page.locator('#consultation-form button').first().click();await sent;
   await page.getByRole('button',{name:'Ask',exact:true}).waitFor({state:'visible'});
   assert.equal(scene.view.role,'resulting');assert.equal(scene.view.viewedHexagram,cast.result.transformedBinaryValue);
 }
 assert.equal((await api('/journey-session')).game.gameCurrentState.stateId,32);
 assert.deepEqual(errors,[]);
 console.log('PASS: Tile 32 artwork, SVG identity, fixed flip dimensions, vertical scrolling, monk context and return, persistent conversation, selected diary passage, and phone/desktop overflow');
}catch(error){console.log('FAILED',errors,await page.title(),await page.locator('main').innerText(),await page.locator('#status').innerText());await page.screenshot({path:'/tmp/leela-knowledge-failure.png',fullPage:true});throw error;}finally{await browser.close();}
