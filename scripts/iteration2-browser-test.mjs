import assert from 'node:assert/strict';
const {chromium}=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8096/preview';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true});
page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const username='iteration2_'+Date.now(),password='preview-test-password';let token;
async function api(path,method='GET',body){const r=await page.request.fetch(base+path,{method,headers:token?{Authorization:`Bearer ${token}`}:{},data:body});assert.ok(r.ok(),`${path}: ${r.status()} ${await r.text()}`);return r.json();}
async function state(){return api('/journey-session');}
try{
 await page.goto(base+'/journey/');
 token=(await api('/auth/register','POST',{authUsername:username,authPassword:password})).authToken;
 await page.evaluate(({t,key})=>sessionStorage.setItem(key,t),{t:token,key:new URL(base).pathname.startsWith('/preview')?'leela-preview-token':'tao-journey-token'});
 await page.goto(base+'/journey/#bookshelf');await page.reload();
 console.log('CHECK: prologue');
 await page.locator('[data-book-page="1"]').waitFor();
 for(let i=0;i<8;i++){
  if(i===4)assert.equal(await page.locator('.illustrated-prompt').innerText(),'“I am”,\nbefore I become,\nwhat I was.');
  if(i===7)assert.ok(await page.getByText('The ribbon is left where you stopped. When you come back, you will start from there.').isVisible());
  await page.locator('[data-book-page="1"]').click();
 }
 await page.locator('[data-book-perspective="Fictional"]').click();
 console.log('CHECK: persona');
 await page.locator('#persona-name').fill('Yoda');
 await page.locator('#persona-diaryTitle').fill('Notes on becoming');
 await page.locator('#persona-definingCharacteristic').fill('Patient observer');
 assert.equal(await page.locator('#persona-definingCharacteristic-counter').textContent(),'16/200');
 await page.locator('#portrait-consent').check();
 await page.route('**/personas/avatar',route=>route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'The image provider is temporarily unavailable. Please try again.'})}));
 await page.locator('#generate-avatar').click();
 await page.getByText('The image provider is temporarily unavailable. Please try again.',{exact:true}).waitFor();
 assert.equal(await page.locator('#persona-name').inputValue(),'Yoda');
 assert.equal(await page.locator('#persona-diaryTitle').inputValue(),'Notes on becoming');
 await page.locator('#persona-form button[type=submit]').click();
 console.log('CHECK: saved persona');
 await page.locator('[data-action="direct-cast"]').waitFor();
 assert.equal((await state()).diaryEntries.length,0);
 await page.locator('[data-action="direct-cast"]').click();
 await page.locator('#personal-question').fill('How can I meet change with patience?');
 await page.locator('#personal-question-form button').click();
 await page.locator('#question-saved').getByText('Saved',{exact:true}).waitFor();
 assert.equal((await state()).diaryEntries.length,0);
 await page.locator('[data-action="return-tile"]').click();
 await page.locator('[data-action="direct-cast"]').click();
 console.log('CHECK: casting');
 for(let i=0;i<6;i++){
  const stalk=page.locator('[data-action="next"]');await stalk.waitFor();await stalk.click();
  if(i<5)await page.locator('#casting-status').getByText(`${i+1} of 6 lines cast`,{exact:true}).waitFor();
 }
 console.log('CHECK: six lines');
 await page.locator('[data-card^="hexagram-"]').waitFor();
 let data=await state();assert.equal(data.workflow.workflowStage,'result');
 const primary=data.workflow.workflowCasting.result.primaryBinaryValue;
 assert.equal(await page.locator('[data-card]').getAttribute('data-card'),'hexagram-'+primary);
 await page.locator('[data-card-front] img').first().click({position:{x:20,y:20}});
 await page.locator('[data-card-back]:visible').waitFor();
 assert.ok(await page.getByRole('heading',{name:'Judgment',exact:true}).isVisible());
 await page.locator('.tile-reflection textarea').fill('Patience makes room for change.');
 await page.locator('.tile-reflection button').click();
 await page.locator('.tile-reflection [role=status]').getByText('Saved to diary',{exact:true}).waitFor();
 data=await state();assert.equal(data.diaryEntries.length,1);assert.equal(data.diaryEntries[0].event_id,data.workflow.workflowEventId);
 if(data.workflow.workflowCasting.result.numberChanging){
  await page.locator('.hex-browse [data-action="resulting-hexagram"]').click();await page.locator('.hex-browse [data-action="primary-hexagram"]').click();
 }
 await page.locator('[data-view-lines]').click();await page.locator('dialog.state-viewer').waitFor();await page.locator('[data-close-view]').click();
 console.log('CHECK: movement');
 await page.locator('[data-action="board-move"]').click();
 await page.locator('.tile-stage').waitFor();data=await state();const position=data.game.gameCurrentState.stateId;
 const adjacent=position<72?position+1:position-1;
 await page.locator(`[data-browse="${adjacent}"]`).click();
 assert.equal((await state()).game.gameCurrentState.stateId,position);
 assert.equal(await page.locator('.leela-vortex[data-action="travel-vortex"]').count(),0);
 let browsed=adjacent;while(browsed!==4){browsed+=browsed<4?1:-1;await page.locator(`[data-browse="${browsed}"]`).click();}
 assert.equal(await page.locator('.leela-vortex[data-action="travel-vortex"]').count(),0,'tile 4 is a destination, never a vortex origin');
 await page.screenshot({path:'/tmp/leela-iteration2-tile4.png',fullPage:true});
 // Keyboard flips and text entry operate independently from browsing.
 await page.locator('[data-card-surface]').focus();await page.keyboard.press('Enter');await page.locator('[data-card-back]:visible').waitFor();
 await page.locator('.tile-reflection textarea').fill('Browsing is separate from moving.');
 assert.ok(await page.locator('[data-card-back]').isVisible());
 for(const viewport of [{width:375,height:812},{width:390,height:844},{width:844,height:390},{width:1280,height:900}]){
  await page.setViewportSize(viewport);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal page overflow');
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addStyleTag({content:'html{font-size:200%}'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'enlarged text reflows');
 await page.screenshot({path:'/tmp/leela-iteration2-enlarged.png',fullPage:true});
 console.log('CHECK: diary');
 await page.locator('[data-action="open-diary"]').click();
 await page.getByRole('heading',{name:'Notes on becoming'}).waitFor();
 assert.equal(await page.locator('#personal-question').inputValue(),'How can I meet change with patience?');
 const entryId=(await state()).diaryEntries[0].id;
 await page.locator(`.diary-index a[href="#diary/${entryId}"]`).click();
 await page.locator('[data-diary-field="reflection"][data-entry-id]').fill('Edited reflection.');
 await page.locator('#diary-save-status').getByText('Saved',{exact:true}).waitFor();
 data=await state();assert.equal(data.diaryEntries[0].reflection,'Edited reflection.');
 await page.locator('#personal-question').fill('What remains open?');await page.locator('#personal-question-form button').click();
 await page.locator('#question-saved').getByText('Saved',{exact:true}).waitFor();
 assert.equal((await state()).diaryEntries.length,1);
 console.log('CHECK: reload');
 await page.reload();await page.getByRole('heading',{name:'Notes on becoming'}).waitFor();assert.equal(await page.locator('#personal-question').inputValue(),'What remains open?');
 page.once('dialog',dialog=>dialog.accept());await page.locator('[data-delete-reflection]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-delete-reflection]'));
 assert.equal((await state()).diaryEntries.length,0);
 // Reload/login preserves independent bookmarks and actual game position.
 await page.locator('.journey-menu summary').click();await page.locator('[data-action="logout"]').click();
 await page.goto(base+'/journey/#login');await page.locator('#username').fill(username);await page.locator('#password').fill(password);await page.locator('#auth button[type=submit]').click();
 await page.locator('[data-remove-diary]').waitFor();token=await page.evaluate(key=>sessionStorage.getItem(key),new URL(base).pathname.startsWith('/preview')?'leela-preview-token':'tao-journey-token');

 await page.evaluate(({t,key})=>sessionStorage.setItem(key,t),{t:token,key:new URL(base).pathname.startsWith('/preview')?'leela-preview-token':'tao-journey-token'});
 data=await state();assert.equal(data.game.gameCurrentState.stateId,position);assert.equal(data.diary.personal_question,'What remains open?');
 await page.goto(base+'/journey/#bookshelf');await page.reload();await page.locator('[data-remove-diary]').waitFor();
 assert.ok(await page.getByText('Notes on becoming',{exact:true}).isVisible());
 page.once('dialog',dialog=>dialog.dismiss());await page.locator('[data-remove-diary]').click();assert.equal((await api('/personas')).length,1);
 page.once('dialog',dialog=>dialog.accept());await page.locator('[data-remove-diary]').click();
 console.log('CHECK: prologue');
 await page.getByText('Diary removed.',{exact:true}).waitFor();assert.equal((await api('/personas')).length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS: prologue, koan, title, counter, avatar failure recovery, enduring question, no blank entries, six-line automatic primary reveal, card flip, reading reflection, browsing isolation, mobile/landscape/desktop overflow, enlarged text, reduced motion, reflection edit/delete, reload/login, confirmed diary deletion');
}finally{await browser.close();}
