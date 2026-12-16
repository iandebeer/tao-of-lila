import assert from 'node:assert/strict';
const {chromium}=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8096/preview';
const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:375,height:812}});let token;const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function api(path,method='GET',body){return page.evaluate(async({url,method,body,token})=>{const r=await fetch(url,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(`${r.status()} ${await r.text()}`);return r.json();},{url:base+path,method,body,token});}
try{
 await page.goto(base+'/journey/');token=(await api('/auth/register','POST',{authUsername:'pictogram_'+Date.now(),authPassword:'disposable-preview-password',authAIConsent:false})).authToken;
 const p=await api('/personas','POST',{draftName:'Pictogram pilgrim',draftDescription:'Acceptance traveller',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});await api(`/personas/${p.personaId}/select`,'POST');
 let d=await api('/journey-session');const cmd=async action=>d=await api('/journey-session','POST',{expectedRevision:d.workflow.workflowRevision,commandPersonaId:p.personaId,commandAction:action});
 // Reach a genuine engine tile before checking the frame alignment.
 for(let n=0;!d.game.gameCurrentState.stateId&&n<12;n++){await cmd('begin');for(let i=0;i<6;i++)await cmd('line');await cmd('result');await cmd('acknowledge');}
 assert.ok(d.game.gameCurrentState.stateId);if(d.vortex)await cmd('vortex');
 await page.evaluate(t=>sessionStorage.setItem('leela-preview-token',t),token);await page.goto(base+'/journey/#tile');await page.reload();await page.locator('[data-card]').waitFor();
 for(const viewport of [{width:375,height:812},{width:1280,height:900}]){
  await page.setViewportSize(viewport);
  const rects=await page.evaluate(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,width:r.width,height:r.height};};return {card:rect('[data-card]'),info:rect('.tile-top-pictograms [data-screen-info-key]'),persona:rect('#persona-orb'),monk:rect('[data-action="consult-monk"]'),diary:rect('[data-action="open-diary"]')};});
  assert.ok(Math.abs(rects.card.x-rects.info.x)<2);assert.ok(Math.abs(rects.card.right-rects.persona.right)<2);assert.ok(Math.abs(rects.card.x-rects.monk.x)<2);assert.ok(Math.abs(rects.card.right-rects.diary.right)<2);for(const key of ['info','persona','monk','diary'])assert.equal(rects[key].width,48);
  assert.equal(await page.locator('[data-browse]').count(),0);
  await page.screenshot({path:`/tmp/leela-pictogram-${viewport.width}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'Info about this screen'}).click();assert.match(await page.locator('.leela-info-dialog').innerText(),/Swipe left/);await page.keyboard.press('Escape');
 const surface=page.locator('[data-card-surface]');await surface.focus();await page.keyboard.press('ArrowLeft');assert.ok(await page.locator('[data-card-back]').isVisible());await page.keyboard.press('ArrowRight');
 await page.getByRole('button',{name:'Begin casting',exact:true}).click();await page.locator('#scene').waitFor();const tile=page.getByRole('button',{name:'View tile',exact:true});assert.ok(await tile.isDisabled());assert.equal(await tile.textContent(),'');assert.equal(await tile.locator('svg').count(),1);
 await page.evaluate(()=>location.hash='tile');await page.locator('#scene').waitFor();assert.equal(await page.locator('[data-card]').count(),0);
 for(let i=0;i<6;i++){assert.ok(await tile.isDisabled());await page.locator('[data-action="next"]').click();await page.waitForFunction(n=>document.querySelector('#casting-status').textContent.startsWith(`${n} of 6`),i+1);await page.waitForTimeout(600);}
 assert.ok(await tile.isEnabled());const tileSize=await tile.boundingBox();assert.equal(tileSize.width,48);assert.equal(tileSize.height,48);const svgSize=await tile.locator('svg').boundingBox();assert.equal(svgSize.height,48);await page.screenshot({path:'/tmp/leela-completed-casting-pictogram.png',fullPage:true});await tile.click();await page.locator('[data-card]').waitFor();assert.ok((await api('/journey-session')).workflow.workflowCasting.result);
 await page.getByRole('button',{name:'Continue casting',exact:true}).click();await page.locator('#scene').waitFor();assert.ok(await tile.isEnabled());assert.deepEqual(errors,[]);
 console.log('PASS: phone/desktop corner alignment, four 48px pictograms, borderless information and help, no arrows, card flips, casting tile locked through five lines and direct route, enabled after six and on resume.');
}catch(error){console.error(await page.locator('body').innerText());await page.screenshot({path:'/tmp/leela-pictogram-failure.png',fullPage:true});throw error;}finally{await browser.close();}
