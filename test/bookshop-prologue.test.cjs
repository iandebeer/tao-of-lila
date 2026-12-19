const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const book=import('../app/public/journey/bookshop.js');
const css=fs.readFileSync(path.join(__dirname,'../app/public/journey/bookshop.css'),'utf8');

test('approved narration and dialogue retain their page order',async()=>{
  const b=await book;
  const expected=[
    ['It was a warm, humid day as I walked through the village on my pilgrimage to Bodhidharma’s cave. In a small crooked street, I came upon a bookshop. I’ve always loved books, and the smell of old paper drew me inside.'],
    ['There was no one inside. Just one book on the shelf, and a bell on the counter.'],
    ['I rang the bell. An old man in a monk’s robes appeared.','What can I do for you, fellow traveller?'],
    ['You only have one book on your shelf. May I have a look at it?','You may.'],
    ['I opened the book and read the first page.','“I am”,<br>before I become,<br>what I was.'],
    ['Is that a question or a statement?','That is for you to find out, my friend. Ponder it and hold it in your mind as you go through the book.'],
    ['The old man looked at me and smiled.','This book holds the answer to the question everyone is searching for.','You can read it through your own eyes, through the eyes of someone from history, or through the eyes of a character you imagine.'],
    ['A red cloth ribbon hung from the bottom of the book.','The ribbon is left where you stopped. When you come back, you will start from there.'],
    ['I turned the page. It asked whose eyes I would read through.','Private','My own perspective','Historical','Someone from history','Fictional','An imagined character'],
  ];
  assert.equal(b.panelCount,expected.length);
  for(let i=0;i<expected.length;i++){
    const html=b.prologue(i,'');
    let last=-1;
    for(const phrase of expected[i]){
      const index=html.indexOf(phrase);
      assert.ok(index>last, 'Missing or out of order on page '+(i+1)+': '+phrase);
      last=index;
    }
    assert.doesNotMatch(html,/I am what I became|comic-speech/);
  }
});
test('speaker tails, selectable text and narrow-screen overflow are defined',async()=>{
  const b=await book;
  assert.match(b.prologue(3,''),/comic-bubble pilgrim bubble-before/);
  assert.match(b.prologue(3,''),/comic-bubble monk bubble-art/);
  assert.match(b.prologue(5,''),/comic-bubble monk bubble-after/);
  assert.match(b.prologue(6,''),/comic-bubble monk bubble-art[\s\S]*comic-bubble monk bubble-after/);
  assert.match(css,/\.comic-panel\{[^}]*overflow:visible/);
  assert.match(css,/\.comic-bubble\{[^}]*user-select:text/);
  assert.match(css,/@media\(max-width:480px\)[\s\S]*\.bubble-art\{position:relative;grid-row:2/);
  assert.match(css,/\.bubble-before::before/);
  assert.match(css,/\.bubble-art::before/);
  assert.match(css,/\.bubble-after::before/);
});

test('Bookshop arrows and horizontal swipes follow reading order',async()=>{
  const {prologue,installBookTurns,panelCount}=await book;
  assert.doesNotMatch(prologue(0,''),/Bookshop ·|data-book-page="-1"/);
  assert.match(prologue(1,''),/aria-label="Previous page">←/);
  assert.match(prologue(1,''),/aria-label="Next page">→/);
  assert.doesNotMatch(prologue(panelCount-1,''),/data-book-page="1"/);
  const surface=new EventTarget(), turns=[];
  surface.matches=selector=>selector==='.bookshop-comic';
  surface.closest=()=>null;
  surface.querySelector=selector=>({click:()=>turns.push(selector)});
  const dispose=installBookTurns({querySelector:()=>surface},()=>assert.fail('Diary turn'));
  function swipe(clientX,clientY){
    surface.dispatchEvent(Object.assign(new Event('touchstart'),{touches:[{clientX:150,clientY:100}]}));
    surface.dispatchEvent(Object.assign(new Event('touchend'),{changedTouches:[{clientX,clientY}]}));
  }
  swipe(35,102);
  swipe(250,105);
  swipe(80,300);
  dispose();
  swipe(35,102);
  assert.deepEqual(turns,['[data-book-page="1"]:enabled','[data-book-page="-1"]:enabled']);
});

test('the story ends at perspective selection without a sample player or AI form',async()=>{
  const {panelCount,prologue}=await book;
  for(let i=0;i<panelCount;i++){
    const page=prologue(i,'');
    assert.doesNotMatch(page,/Lin’s|example-portrait|casting-stalks|monk-form|Ask the monk/);
  }
  assert.equal((prologue(panelCount-1,'').match(/data-book-perspective=/g)||[]).length,3);
});

test('persona forms ask the reader for the selected perspective and preserve fiction metadata',async()=>{
  const {personaForm}=await import('../app/public/journey/personas.js');
  const personal=personaForm(null,null,'Private');
  assert.match(personal,/Your name or chosen name[\s\S]*persona-sex[\s\S]*persona-age[\s\S]*Geographical location/);
  assert.doesNotMatch(personal,/persona-bookTitle|persona-historicalPeriod/);
  const historical=personaForm(null,null,'Historical');
  assert.match(historical,/Historical person’s name/);
  assert.doesNotMatch(historical,/persona-bookTitle/);
  const fiction=personaForm({personaName:'Alice',personaInitialAttributes:[{attributeName:'bookTitle',attributeValue:'Wonderland'}]},null,'Fictional');
  assert.match(fiction,/Character name[\s\S]*Alice[\s\S]*persona-bookTitle[\s\S]*Wonderland[\s\S]*persona-bookAuthor/);
});

test('the monk answers in plain text, with a follow-up and no shortcut past a required choice',async()=>{
  const {answerPage}=await import('../app/public/journey/monk.js');
  const html=answerPage('<question>','<script>','', 'A bell');
  assert.match(html,/&lt;question&gt;[\s\S]*06-monk-replies.webp[\s\S]*monk bubble-after[\s\S]*&lt;script&gt;[\s\S]*monk-form/);
  assert.doesNotMatch(html,/data-book-page="1"|<script>/);
  assert.match(answerPage('Why?','Listen.',true,'A bell'),/data-book-page="1"/);
});
