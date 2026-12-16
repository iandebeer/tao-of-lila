import assert from 'node:assert/strict';
const {chromium}=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8096/preview';
const browser=await chromium.launch({headless:true,channel:process.env.LEELA_BROWSER_CHANNEL||'chrome'});
const page=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:2});
const failures=[];page.on('pageerror',e=>failures.push(e.message));
const account='cards_'+Date.now(),password='preview-test-password';
let token;
async function api(path,method='GET',body){const r=await page.request.fetch(base+path,{method,headers:token?{Authorization:`Bearer ${token}`}:{},data:body});assert.ok(r.ok(),`${method} ${path}: ${r.status()} ${await r.text()}`);return r.json();}
try{
 await page.goto(base+'/journey/');
 const auth=await api('/auth/register','POST',{authUsername:account,authPassword:password,authAIConsent:true});token=auth.authToken;
 await page.evaluate(t=>sessionStorage.setItem('leela-preview-token',t),token);
 const p=await api('/personas','POST',{draftName:'River pilgrim',draftDescription:'An imagined traveller',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});
 await api(`/personas/${p.personaId}/select`,'POST');
 let data=await api('/journey-session');assert.equal(data.game.gameCurrentState.stateId,0);
 await page.goto(base+'/journey/#bookshelf');await page.reload();
 await page.getByRole('button',{name:'Open Dao of Leela and resume your journey'}).waitFor();
 assert.ok(await page.getByText('Welcome back. May I hand you your book, or would you prefer your diary?').isVisible());
 await page.getByRole('button',{name:'Open Dao of Leela and resume your journey'}).click();
 await page.getByRole('button',{name:'Begin casting',exact:true}).waitFor();
 await page.screenshot({path:'/tmp/leela-offboard-mobile.png',fullPage:true});
 // Browse through all tiles; none of these interactions mutate position.
 for(let n=1;n<=72;n++){
   await page.getByRole('button',{name:'Next Leela tile',exact:true}).click();
   await page.locator(`[data-card="leela-${n}"]`).waitFor();
   assert.equal(await page.locator('.leela-lock-control').count(),1,'unvisited tile remains locked');
   assert.equal(await page.locator('.leela-cast-control').count(),0,'locked tile offers no casting');
   if(n<=9)assert.equal(await page.locator('.leela-vortex').count(),0,'first-row arrivals are not outgoing vortexes');
   if([2,10].includes(n)){await page.locator('[data-card-front] img').evaluate(img=>img.decode());await page.screenshot({path:`/tmp/leela-footer-${n}-locked.png`,fullPage:true});}
 }
 assert.equal((await api('/journey-session')).game.gameCurrentState.stateId,0);
 assert.equal(await page.getByRole('button',{name:'Next Leela tile'}).count(),0);
 const surface=page.locator('[data-card-surface]');await surface.focus();await page.keyboard.press('ArrowLeft');assert.ok(await page.locator('[data-card-back]').isVisible());
 await page.keyboard.press('ArrowRight');assert.ok(await page.locator('[data-card-front]').isVisible());
 // Auxiliary page restores viewed tile and side.
 await surface.focus();await page.keyboard.press('ArrowLeft');
 await page.getByRole('button',{name:'Ask the Monk',exact:true}).click();
 await page.getByRole('button',{name:'Return to your place'}).click();
 assert.ok(await page.locator('[data-card="leela-72"] [data-card-back]').isVisible());
 await page.getByRole('button',{name:'Persona diary',exact:true}).click();
 await page.getByRole('button',{name:'New entry',exact:true}).click();
 await page.locator('[data-diary-field="question"]').fill('A private question, not sent to the monk.');
 await page.locator('[data-diary-field="reflection"]').fill('Before the first cast.');
 await page.getByRole('button',{name:'Return to your place'}).click();
 await page.locator('[data-card="leela-72"] [data-card-back]').waitFor();
 data=await api('/journey-session');assert.equal(data.diaryEntries[0].question,'A private question, not sent to the monk.');
 await page.getByRole('button',{name:'Return before the board'}).click();
 await page.getByRole('button',{name:'Begin casting',exact:true}).click();
 await page.locator('#scene').waitFor();
 // Use real server-owned six-line transitions to avoid animation timing in this check.
 data=await api('/journey-session');
 const cmd=async action=>data=await api('/journey-session','POST',{expectedRevision:data.workflow.workflowRevision,commandPersonaId:p.personaId,commandAction:action,commandText:null,commandVisual:null});
 for(let n=0;n<6;n++)await cmd('line');await cmd('result');
 const amount=data.workflow.workflowCasting.result.numberChanging;
 await page.goto(base+'/journey/#interpretation');await page.reload();
 await page.locator('[data-card^="hexagram-"]').waitFor();
 await page.locator('[data-card-front] img').evaluate(async img=>{await img.decode();if(img.getBoundingClientRect().height<100)throw Error('Card artwork collapsed');});
 await page.screenshot({path:'/tmp/leela-hexagram-mobile.png',fullPage:true});
 await page.setViewportSize({width:375,height:667});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:'/tmp/leela-hexagram-iphone-se.png',fullPage:true});
 await page.setViewportSize({width:375,height:812});
 if(data.workflow.workflowCasting.result.numberChanging){
   await page.locator('[data-action="resulting-hexagram"]').click();
   await page.getByRole('button',{name:'Return to primary hexagram'}).waitFor();
   await page.getByRole('button',{name:'Return to primary hexagram'}).click();
 }

 await page.locator('[data-action="board-move"]').click();
 await page.waitForURL('**/#tile');await page.locator('main[aria-busy="false"]').waitFor();
 data=await api('/journey-session');assert.equal(data.game.gameCurrentState.stateId,amount);
 if(amount){
   assert.equal(await page.locator('.leela-lock-control').count(),0,'landing removes the visible lock');
   assert.equal(await page.locator('.leela-cast-control').count(),1,'casting icon replaces the lock');
   assert.equal((await page.locator('.leela-cast-control').textContent()).trim(),'','casting control has an accessible name without a text button');
   await page.locator('[data-card-front] img').evaluate(img=>img.decode());await page.screenshot({path:'/tmp/leela-footer-current-unlocked.png',fullPage:true});
   await page.reload();await page.locator('.leela-cast-control').waitFor();
   assert.equal(await page.locator('.leela-lock-control').count(),0,'visited tile stays unlocked after reload');
 }
 const duplicate=await page.request.post(base+'/journey-session',{headers:{Authorization:`Bearer ${token}`},data:{expectedRevision:data.workflow.workflowRevision,commandPersonaId:p.personaId,commandAction:'acknowledge'}});assert.equal(duplicate.status(),409);
 await page.getByRole('button',{name:'Begin casting',exact:true}).click();await page.locator('#scene').waitFor();
 await page.goto(base+'/journey/#bookshelf');
 await page.getByRole('button',{name:'Open River pilgrim’s diary'}).click();await page.locator('[data-diary-field="question"]').waitFor();
 assert.equal(await page.locator('[data-diary-field="question"]').inputValue(),'A private question, not sent to the monk.');
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Export or share diary'}).click();const download=await downloadPromise;assert.match(download.suggestedFilename(),/River pilgrim.*txt/);
 await page.screenshot({path:'/tmp/leela-diary-mobile.png',fullPage:true});
 await page.evaluate(()=>{
   Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
   Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{window.sharedText=await payload.files[0].text();}});
   const original=Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype,'contentWindow');
   Object.defineProperty(HTMLIFrameElement.prototype,'contentWindow',{configurable:true,get(){const w=original.get.call(this);return new Proxy(w,{get(target,name){if(name==='print')return ()=>{window.printedText=target.document.body.innerText;};if(name==='focus')return ()=>{};return target[name];}});}});
 });
 await page.getByRole('button',{name:'Export or share diary'}).click();
 await page.waitForFunction(()=>window.sharedText?.includes('A private question'));
 await page.getByRole('button',{name:'Print diary'}).click();
 await page.waitForFunction(()=>window.printedText?.includes('A private question'));
 // Exercise the real consultation UI with a deterministic provider response.
 const consultationRequests=[];
 await page.route('**/preview/monk',async route=>{const body=route.request().postDataJSON();consultationRequests.push(body);await route.fulfill({json:{answer:'What does this image invite you to notice?'}});});
 await page.getByRole('button',{name:'Resume this journey'}).click();await page.locator('#scene').waitFor();
 await page.getByRole('button',{name:'Ask the Monk',exact:true}).click();
 await page.locator('#monk-question').fill('What might I explore?');await page.locator('#consultation-form button').click();
 await page.getByText('What does this image invite you to notice?',{exact:true}).waitFor();
 await page.locator('#monk-question').fill('How could I stay with that?');await page.locator('#consultation-form button').click();
 await page.waitForFunction(()=>document.querySelectorAll('.consultation-exchanges .monk').length===2&&document.querySelectorAll('.consultation-exchanges .monk')[1].textContent!=='…');
 assert.equal(consultationRequests.length,2);assert.ok(consultationRequests[1].scene.includes('What might I explore?'));
 assert.ok(consultationRequests.every(r=>!r.scene.includes('A private question, not sent to the monk.')));
 await page.getByRole('button',{name:'Return to your place'}).click();await page.locator('#scene').waitFor();

 await page.setViewportSize({width:1280,height:900});await page.goto(base+'/journey/#bookshelf');await page.getByRole('button',{name:'Open River pilgrim’s diary'}).waitFor();await page.screenshot({path:'/tmp/leela-bookshop-desktop.png',fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 
 const sibling=await api('/personas','POST',{draftName:'Mountain pilgrim',draftDescription:'A separate journey',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});
 await page.getByRole('button',{name:'Open River pilgrim’s diary'}).click();await page.locator('[data-diary-field="question"]').waitFor();
 page.once('dialog',dialog=>dialog.dismiss());await page.getByRole('button',{name:'Delete this diary'}).click();
 assert.ok((await api('/personas')).some(x=>x.personaId===p.personaId));
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete this diary'}).click();
 await page.getByRole('button',{name:'Open Mountain pilgrim’s diary'}).waitFor();
 const remaining=await api('/personas');assert.equal(remaining.length,1);assert.equal(remaining[0].personaId,sibling.personaId);
 assert.deepEqual(failures,[]);

 console.log('PASS: returning Bookshop, off-board creation, 72 read-only tiles, both flips, exact monk/diary return, autosave, casting entry, direct and duplicate-safe die, same-day recasting, persistence, text export, mocked native sharing/print, consultation follow-ups, deletion confirmation, sibling preservation, phone and desktop rendering.');
}catch(error){console.error('PAGE',page.url(),await page.locator('body').innerText(),'ERRORS',failures);await page.screenshot({path:'/tmp/leela-browser-failure.png',fullPage:true});throw error;}finally{await browser.close();}
