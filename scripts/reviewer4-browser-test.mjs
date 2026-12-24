import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const engines=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8097/preview';
if(!/^http:\/\/127\.0\.0\.1:\d+\/preview$/.test(base))throw Error('This fixture test requires a disposable loopback preview.');
const db=process.env.LEELA_REVIEW_TEST_DB;
if(!/^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/leela_preview$/.test(db||''))throw Error('Set LEELA_REVIEW_TEST_DB to a disposable loopback leela_preview database.');
const engine=process.env.LEELA_TEST_ENGINE||'chromium';
const browser=await engines[engine].launch({...(engine==='chromium'?{channel:'chrome'}:{}),headless:true});
const page=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true});
page.setDefaultTimeout(15000);
const failures=[];page.on('pageerror',e=>failures.push({message:e.message,stack:e.stack,url:page.url()}));
let token,data,persona,aiCalls=0;
const account='review4_'+Date.now(),password='review-only-test-password';
const output=process.env.LEELA_SCREENSHOTS||'/private/tmp/leela-review4-screenshots';mkdirSync(output,{recursive:true});
async function api(path,method='GET',body){const r=await page.request.fetch(base+path,{method,headers:token?{Authorization:`Bearer ${token}`}:{},data:body});assert.ok(r.ok(),`${path}: ${r.status()} ${await r.text()}`);return r.json();}
async function reopen(route){await page.goto('about:blank');await page.goto(base+'/journey/#'+route);}
async function idle(){await page.locator('main:not([aria-busy="true"])').waitFor();}
async function command(action,text=null){data=await api('/journey-session');data=await api('/journey-session','POST',{expectedRevision:data.workflow.workflowRevision,commandPersonaId:persona.personaId,commandAction:action,commandText:text,commandVisual:null});return data;}
try{
 await page.goto(base+'/journey/');
 token=(await api('/auth/register','POST',{authUsername:account,authPassword:password,authAIConsent:true})).authToken;
 persona=await api('/personas','POST',{draftName:'Review traveller',draftDescription:'A fictional traveller at a crossroads',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});
 assert.ok(!Number.isNaN(Date.parse(persona.personaCreatedAt)));
 await api(`/personas/${persona.personaId}/select`,'POST');
 await page.evaluate(t=>sessionStorage.setItem('leela-preview-token',t),token);
 await reopen('diary');
 await page.locator('#personal-question').waitFor();
 assert.doesNotMatch(await page.locator('main').innerText(),/Invalid Date|invalid date|Date unavailable/);
 await page.locator('#personal-question').fill('How can I act with care?');
 await page.getByRole('button',{name:'Save question',exact:true}).click();
 await page.getByRole('button',{name:'Begin your first casting',exact:true}).click();
 await page.locator('#casting-question').waitFor();await idle();
 for(const width of [320,375,390,1280]){
   await page.setViewportSize({width,height:width===1280?900:812});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width}px overflow`);
   const button=page.getByRole('button',{name:'Begin casting',exact:true});assert.ok((await button.boundingBox()).width>140);
   await page.screenshot({path:`${output}/question-${width}.png`,fullPage:true});
 }
 await page.setViewportSize({width:375,height:812});
 await page.locator('#casting-question').fill('What needs patience today?');
 await page.getByRole('button',{name:'Begin casting',exact:true}).click();await page.locator('#scene').waitFor();await idle();
 data=await api('/journey-session');const initial=data.workflow.workflowCasting;
 await page.reload();await page.locator('#scene').waitFor();assert.deepEqual((await api('/journey-session')).workflow.workflowCasting,initial);
 for(let n=0;n<6;n++)await command('line');await command('result');const cast=structuredClone(data.workflow.workflowCasting),eventId=data.workflow.workflowEventId;
 assert.equal(data.diary.personal_question,'How can I act with care?');assert.equal(data.workflow.workflowQuestion,'What needs patience today?');
 await reopen('interpretation');await page.locator('[data-card]').waitFor();await idle();
 // Open the primary reverse and use its explicit interpretation request.
 await page.locator('[data-card] [data-card-front]').evaluate(el=>{el.hidden=true;el.parentElement.querySelector('[data-card-back]').hidden=false;});
 let release;const slow=new Promise(resolve=>release=resolve);
 await page.route('**/game/contemplation/*',async route=>{aiCalls++;await slow;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Test service temporarily unavailable. Retry your saved casting.'})});});
 const aiRequest=page.waitForRequest(r=>r.url().includes('/game/contemplation/'));
 await page.getByRole('button',{name:'Request interpretation',exact:true}).click();await aiRequest;
 await page.locator('.reading-yinyang').waitFor();assert.equal(aiCalls,1);assert.equal(await page.locator('main [data-card-front]').count(),0);
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.reading-yinyang').evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.screenshot({path:`${output}/reading-pending-375.png`,fullPage:true});
 release();await page.getByRole('button',{name:'Retry interpretation',exact:true}).waitFor();await idle();
 assert.deepEqual((await api('/journey-session')).workflow.workflowCasting,cast);
 await page.unroute('**/game/contemplation/*');
 const response={context:'A LOCAL TEST READING about patience.',primary_hexagram:'The recorded image invites care.',changing_lines:cast.result.changingLines.map(n=>`Line ${n} invites a pause.`),transformation:'Consider how change meets the original question.',possible_readings:[],questions_for_contemplation:['What can wait?']};
 await page.route('**/game/contemplation/*',async route=>{aiCalls++;execFileSync('/opt/homebrew/opt/postgresql@16/bin/psql',[db,'-v','ON_ERROR_STOP=1','-c',`INSERT INTO contemplations(game_event_id,response) VALUES (${Number(eventId)},'${JSON.stringify(response)}'::jsonb)`],{stdio:'pipe'});await route.fulfill({status:200,contentType:'application/json',body:'{}'});});
 await page.getByRole('button',{name:'Retry interpretation',exact:true}).click();await page.getByText('A LOCAL TEST READING about patience.',{exact:true}).waitFor();await idle();assert.equal(aiCalls,2);
 assert.ok(await page.locator('#reading-primary').isVisible());
 for(const width of [320,375,390,1280]){await page.setViewportSize({width,height:812});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`${output}/reading-${width}.png`,fullPage:true});}
 await page.setViewportSize({width:375,height:812});
 await page.getByRole('button',{name:'Done',exact:true}).click();await idle();assert.equal(await page.locator('.reading-actions>button').count(),3);
 assert.deepEqual((await api('/journey-session')).workflow.workflowCasting,cast);
 await page.locator('[data-action="reading-lines"]').click();await page.locator('#reading-changing-lines').waitFor();await idle();await page.getByRole('button',{name:'Done',exact:true}).click();await idle();
 // Direct label on reverse reaches the same internally scrolling reading.
 await page.locator('[data-card-front]').evaluate(el=>{el.hidden=true;el.parentElement.querySelector('[data-card-back]').hidden=false;});
 await page.locator('.state-pair [data-view-lines]').click();await page.locator('#reading-changing-lines').waitFor();await idle();await page.getByRole('button',{name:'Done',exact:true}).click();await idle();
 const historyBefore=(await api('/journey-session')).history.length;
 await command('reflection-add','A reflection that must survive login.');
 await page.reload();await page.locator('[data-card]').waitFor();
 assert.equal(aiCalls,2);assert.equal((await api('/journey-session')).history.length,historyBefore);
 await page.locator('[data-action="board-move"]').click();await idle();data=await api('/journey-session');const position=data.game.gameCurrentState.stateId;
 // Sign in again and enter through the existing persona diary.
 await page.locator('[data-action="logout"]').evaluate(button=>button.click());await page.waitForURL('**/#splash');
 token=(await api('/auth/login','POST',{authUsername:account,authPassword:password})).authToken;
 await page.evaluate(t=>sessionStorage.setItem('leela-preview-token',t),token);
 await reopen('diary');await page.locator('#personal-question').waitFor();
 const reopened=await api('/journey-session');assert.equal(reopened.diaryEntries[0].reflection,'A reflection that must survive login.');await page.locator(`.diary-index a[href="#diary/${reopened.diaryEntries[0].id}"]`).click();await page.locator('[data-entry-id]').waitFor();assert.equal(await page.locator('[data-entry-id]').inputValue(),'A reflection that must survive login.');
 await page.getByRole('button',{name:'Continue your journey',exact:true}).click();await idle();assert.equal((await api('/journey-session')).game.gameCurrentState.stateId,position);assert.equal(aiCalls,2);
 await reopen('saved-reading/'+eventId);await page.getByText('A LOCAL TEST READING about patience.',{exact:true}).waitFor();assert.equal(aiCalls,2);await page.getByRole('button',{name:'Done',exact:true}).click();await idle();assert.equal(await page.locator('.reading-actions>button').count(),3);assert.equal((await api('/journey-session')).game.gameCurrentState.stateId,position);
 // Separate blank annotation journey, retaining its original question.
 persona=await api('/personas','POST',{draftName:'Blank question traveller',draftDescription:'',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});await api(`/personas/${persona.personaId}/select`,'POST');data=await api('/journey-session');await command('personal-question','The original enduring question?');await command('begin','  \n ');assert.equal(data.workflow.workflowQuestion,'The original enduring question?');assert.equal(data.diary.personal_question,'The original enduring question?');for(let n=0;n<6;n++)await command('line');await command('result');await reopen('diary');await page.getByText('Saved encounters and earlier reflections',{exact:true}).click();await page.locator('.saved-encounter').waitFor();assert.equal(await page.locator('.saved-encounter textarea').count(),0);assert.match(await page.locator('.saved-encounter').innerText(),/Leela 0.*Hexagram/);
 // Presentation fixtures exercise rare line patterns without replacing a saved cast.
 for(const changing of [[2,4,6],[]]){
   await page.evaluate(async changing=>{
     const {unifiedReading}=await import('./unified-reading.js');const catalog=await (await fetch('./state-views.json')).json();
     const r={primaryBinaryValue:41,primaryKingWenNumber:21,transformedBinaryValue:changing.length?3:41,transformedKingWenNumber:changing.length?19:21,changingLines:changing,numberChanging:changing.length};
     document.querySelector('main').innerHTML=unifiedReading(catalog,r,{context:'A local presentation fixture.',primary_hexagram:'Listen carefully.',changing_lines:changing.map(n=>`Line ${n} invites attention.`),transformation:'A movement toward approach.',possible_readings:[],questions_for_contemplation:[]});
   },changing);
   assert.equal(await page.locator('#reading-resulting').count(),changing.length?1:0);
   if(changing.length){assert.match(await page.locator('#reading-changing-lines').innerText(),/deprived of his ears/);assert.doesNotMatch(await page.locator('#reading-changing-lines').innerText(),/his cars/);}else assert.match(await page.locator('#reading-changing-lines').innerText(),/No changing lines/);
   await page.screenshot({path:`${output}/reading-${changing.length?'246':'unchanged'}-375.png`,fullPage:true});
 }
 for(const id of [1,10,19,28,32,37,46,55,64]){
   await page.evaluate(async id=>{const {leelaMarkup}=await import('./state-viewer.js');const catalog=await (await fetch('./state-views.json')).json();document.querySelector('main').innerHTML=leelaMarkup(catalog,id);document.querySelector('[data-card-front]').hidden=true;document.querySelector('[data-card-back]').hidden=false;},id);
   assert.ok(await page.locator('.chakra-jewel').count());assert.doesNotMatch(await page.locator('main').innerText(),/Gyan chaupar boards vary/);
   if(id===32)await page.screenshot({path:`${output}/chakra-32-375.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'ⓘ About the Leela board',exact:true}).click();await page.getByRole('dialog',{name:'About the Leela board',exact:true}).waitFor();assert.match(await page.getByRole('dialog',{name:'About the Leela board',exact:true}).innerText(),/Gyan chaupar boards vary/);
 await page.getByRole('button',{name:'Done',exact:true}).click();
 assert.deepEqual(failures,[]);
 console.log(`PASS reviewer 4 real local API/browser: date, 320/375/390/desktop, first cast, resume, annotation/fallback, slow/failure/retry, saved reading, Done, direct lines, die, login and notes. Screenshots: ${output}`);
}finally{await browser.close();}
