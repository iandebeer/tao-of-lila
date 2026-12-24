import './bookshop-prompt.js?v=768e3f0aaa6c9d38';
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Text remains escaped; blank lines become paragraphs and single line breaks
// remain visible, including paired Chinese source text and translations.
export function paragraphs(value){
  return String(value??'').replace(/\r\n?/g,'\n').trim().split(/\n[ \t]*\n+/)
    .filter(part=>part.trim()).map(part=>`<p>${esc(part.trim()).replace(/\n/g,'<br>')}</p>`).join('');
}

// Scope this renderer to one reading or reference panel. Saved text is untouched.
// Ignore typography and whitespace when comparing; preserve the first wording.
const paragraphParts=value=>String(value??'').replace(/\r\n?/g,'\n').trim().split(/\n[ \t]*\n+/).map(p=>p.trim()).filter(Boolean);
const paragraphKey=value=>value.normalize('NFKC').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim().toLocaleLowerCase('en');
export function createParagraphRenderer(alreadyRendered=[]){
  const seen=new Set(alreadyRendered.flatMap(paragraphParts).map(paragraphKey));
  return value=>paragraphParts(value).filter(part=>{
    const key=paragraphKey(part);if(seen.has(key))return false;
    seen.add(key);return true;
  }).map(part=>`<p>${esc(part).replace(/\n/g,'<br>')}</p>`).join('');
}

// Recognise historical spellings only at display boundaries; never rewrite
// saved player prose or historical casting snapshots.
export function normalizeKoan(value){
  const key=String(value??'').replace(/[“”"‘’'.,]/g,'').replace(/\s+/g,' ').trim();
  return key==='I am before I become what I was'?globalThis.LeelaBookshopPrompt:value;
}

// Old Persona documents used Haskell's Show UTCTime; normalize that known wire
// format without guessing a timezone or substituting today's date.
export function humanDate(value, time=false){
  if(typeof value!=='string'||!value.trim())return 'Date unavailable';
  let wire=value.trim().replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(\.\d+)? UTC$/, '$1T$2$3Z');
  wire=wire.replace(/(\.\d{3})\d+(?=Z|[+-]\d\d:\d\d$)/,'$1');
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(wire))return 'Date unavailable';
  const date=new Date(wire);
  return Number.isNaN(date.getTime())?'Date unavailable':time?date.toLocaleString():date.toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});
}
