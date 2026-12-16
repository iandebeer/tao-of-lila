const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dir=path.join(__dirname,'../app/public/journey');
const summaries=JSON.parse(fs.readFileSync(path.join(dir,'bookshop-reading.json')));
const modulePromise=import('../app/public/journey/bookshop.js');

test('all 64 source summaries are present and short',()=>{
  assert.equal(summaries.length,64);
  for(const pair of summaries){
    assert.equal(pair.length,2);
    assert.ok(pair.join(' ').split(/\s+/).length<=60);
  }
});
test('the same prompt appears in the illustrated book and the writing leaf',async()=>{
  const b=await modulePromise;
  assert.equal(b.bookPrompt,'I am before I become what I was.');
  assert.ok(b.prologue(4,'').replaceAll('<br>',' ').replaceAll(',','').includes(b.bookPrompt));
  const html=b.bookSpread({leaf:'notes',tileId:3});
  assert.ok(html.includes(b.bookPrompt));
  assert.ok(html.includes('What was I trying to protect when I became angry?'));
  assert.match(html,/<\/textarea>/);
  assert.doesNotMatch(html,/<textarea[^>]*>What was/);
});
test('one leaf at a time, with a separate escaped note and reflection',async()=>{
  const b=await modulePromise;
  const left=b.bookSpread({leaf:'tile',tileId:3});
  const right=b.bookSpread({leaf:'notes',tileId:3,note:'<private>',reflection:'Later',result:{primaryKingWenNumber:40},summaries,name:'Deliverance',bookmark:true});
  assert.match(left,/left-leaf/);
  assert.doesNotMatch(left,/book-writing/);
  assert.match(right,/right-leaf/);
  assert.doesNotMatch(right,/book-tile-mount/);
  assert.match(right,/&lt;private&gt;/);
  assert.ok(right.indexOf('book-reading')<right.indexOf('id="book-reflection"'));
  assert.match(right,/aria-label="Open the last saved spread"/);
  assert.doesNotMatch(b.bookSpread({leaf:'notes',tileId:3}),/book-ribbon/);
});
test('perspectives and navigation never generate a portrait',async()=>{
  const b=await modulePromise;
  const panel=b.prologue(8,'Private');
  for(const p of ['Private','Historical','Fictional'])assert.ok(panel.includes(p));
  assert.match(panel,/aria-pressed="true"/);
  assert.doesNotMatch(panel,/fetch|generate-avatar/);
});
test('older entries show dates and link to their own identifiers',async()=>{
  const b=await modulePromise;
  const html=b.bookSpread({leaf:'notes',tileId:3,historical:true,entry:{createdAt:'2026-12-15T12:00:00Z'},previous:{eventId:8,createdAt:'2026-12-10T12:00:00Z'}});
  assert.match(html,/Entry · 2026-12-15/);
  assert.match(html,/#diary\/8">Earlier · 2026-12-10/);
});

test('the book shows both engine hexagrams and changing lines above the monk question',async()=>{
  const b=await modulePromise;
  const result={primaryBinaryValue:0,transformedBinaryValue:4,primaryKingWenNumber:2,transformedKingWenNumber:15,changingLines:[3],lilaMoveSquares:3};
  const illustration=b.castPanel(result,n=>`art-${n}`,'lines',true);
  const page=b.bookSpread({leaf:'notes',tileId:2,scene:'Reading',illustration,result,enabled:true});
  assert.match(page,/data-view-hex="0".*data-changing="3".*data-role="primary"/);
  assert.match(page,/data-view-lines[\s\S]*data-view-hex="4".*data-role="resulting"[\s\S]*monk-form[\s\S]*book-navigation/);
  assert.doesNotMatch(b.castPanel(result,String,'lines',false),/data-current-encounter/);
});
