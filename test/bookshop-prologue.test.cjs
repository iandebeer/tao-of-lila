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
    ['I opened the book and read the first page.','I am,<br>before I become,<br>what I was.'],
    ['Is that a question or a statement?','That is for you to find out, my friend. Ponder it and hold it in your mind as you go through the book.'],
    ['The old man looked at me and smiled.','This book holds the answer to the question everyone is searching for.','You can read it through your own eyes, through the eyes of someone from history, or through the eyes of a character you imagine.'],
    ['A red cloth ribbon hung from the bottom of the book.','Leave the ribbon where you stop. When you come back, start there.'],
    ['I turned the page. It asked whose eyes I would read through.','Private','My own perspective','Historical','Someone from history','Fictional','An imagined character'],
    ['When the book closed, Lin’s portrait was set into the cover.','I turned to the first casting.'],
    ['I am before I become what I was.','I held those words in mind as I prepared to cast the six lines of the I Ching, one at a time.']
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
