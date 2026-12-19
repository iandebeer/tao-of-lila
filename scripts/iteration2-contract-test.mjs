import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../app/public/journey/bookshop-prompt.js';
import {normalizeKoan} from '../app/public/journey/text.js';
import {diaryTitle} from '../app/public/journey/persona-fields.js';
const koan='“I am”,\nbefore I become,\nwhat I was.';
assert.equal(globalThis.LeelaBookshopPrompt,koan);
assert.ok(readFileSync('src/Domain/Koan.hs','utf8').includes('centralKoan = "'+koan.replaceAll('\n','\\n')+'"'));
const persona={personaName:'Yoda',personaInitialAttributes:[{attributeName:'diaryTitle',attributeValue:'An enduring inquiry'}]};
assert.equal(diaryTitle(persona),'An enduring inquiry');
assert.equal(diaryTitle({...persona,personaEvolvingAttributes:[{attributeName:'diaryTitle',attributeValue:null}]}),'Yoda’s Diary');
console.log('ok - identical server/browser koan, separate persisted custom title and deliberate default fallback');

assert.equal(normalizeKoan('“I am,” before I become what I was.'),koan);
assert.equal(normalizeKoan('My own question about becoming'),'My own question about becoming');
