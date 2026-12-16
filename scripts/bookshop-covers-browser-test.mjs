import assert from 'node:assert/strict';
const {chromium}=await import(process.env.LEELA_PLAYWRIGHT_MODULE||'playwright');
const base=process.env.LEELA_TEST_URL||'http://127.0.0.1:8096/preview';const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage();let token;const errors=[];page.on('pageerror',e=>errors.push(e.message));
async function api(path,method='GET',body){return page.evaluate(async({url,method,body,token})=>{const r=await fetch(url,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(`${r.status} ${await r.text()}`);return r.json();},{url:base+path,method,body,token});}
try{
 await page.goto(base+'/journey/');const username='books_'+Date.now(),password='disposable-preview-password';token=(await api('/auth/register','POST',{authUsername:username,authPassword:password,authAIConsent:false})).authToken;
 await page.evaluate(t=>sessionStorage.setItem('leela-preview-token',t),token);await page.goto(base+'/journey/#bookshelf');await page.reload();await page.locator('[data-comic-page="1"]').waitFor();assert.match(await page.locator('.comic-art img').getAttribute('src'),/01-village/);
 await page.getByRole('button',{name:'Next page'}).click();await page.locator('[data-comic-page="2"]').waitFor();
 await page.locator('[data-action="logout"]').evaluate(b=>b.click());await page.locator('#auth').waitFor();await page.locator('#auth [name="username"]').fill(username);await page.locator('#auth [name="password"]').fill(password);await page.locator('#auth button[type="submit"]').click();await page.locator('[data-comic-page="1"]').waitFor();
 for(let i=0;i<9;i++){
  await api('/personas','POST',{draftName:i===1?'The wandering philosopher':'Pilgrim '+(i+1),draftDescription:'Acceptance diary',draftContext:'Fictional',draftAttributes:[],draftAvatar:null,draftRevision:null});
  if(i!==1&&i!==8)continue;
  for(const width of [375,1280]){await page.setViewportSize({width,height:900});await page.goto(base+'/journey/#bookshelf');await page.reload();await page.getByRole('button',{name:'Open Dao of Leela and resume your journey'}).waitFor();await page.locator('.shelf-book-emblem').evaluate(img=>img.decode());
   const covers=await page.locator('.shelf-book').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {width:r.width,height:r.height,backgroundImage:getComputedStyle(n).backgroundImage};}));assert.equal(covers.length,i+3);for(const c of covers){assert.ok(Math.abs(c.width/c.height-2/3)<.005);assert.ok(Math.abs(c.width-covers[0].width)<1);assert.ok(Math.abs(c.height-covers[0].height)<1);assert.ok(!c.backgroundImage.includes('url('));}assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('.original-book img[src*="empty-diary"]').count(),0);await page.screenshot({path:`/tmp/leela-books-${width}-${i+1}.png`,fullPage:true});
  }
 }
 assert.deepEqual(errors,[]);console.log('PASS: existing login with no personas starts at street scene; all books have equal portrait proportions and no scene background, on phone/desktop with two and nine diaries.');
}catch(error){console.error(await page.locator('body').innerText());throw error;}finally{await browser.close();}
