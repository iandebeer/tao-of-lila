// Package the canonical viewer records for both Haskell and the static demo.
// One reference edition supplies identities, descriptions and bilingual sources.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
export function buildCatalog(){
  const {stateMetadata,...metadata}=read('data/state-view-metadata.json');
  const library=read('data/references/library.json');
  const knowledge=read('data/leela-knowledge.json');
  const boardContext=id=>{const row=knowledge.rows[Math.floor((id-1)/9)],offset=(id-1)%9;return {...row,planeRelation:knowledge.planeRelations[id],boardColumn:row.rowNumber%2?offset+1:9-offset,centralColumn:offset===4,numericReduction:1+(id-1)%9,traditionalContext:id===32?knowledge.tile32.traditionalContext:knowledge.historicalContext,symbolicContext:offset===4?(id===32?knowledge.tile32.symbolicContext:knowledge.centralContext):null,contemporaryInquiry:id===32?knowledge.tile32.reflection:null,provenance:knowledge.sources,verificationStatus:id===32?'Reference example cross-checked; Sanskrit diacritics remain edition-dependent.':'Existing square labels retained; full edition-by-edition Sanskrit and individual teaching verification remains open.'};};
  const leela=new Map(library.referenceLeela.map(e=>[e.referenceState.stateId,e]));
  const hexes=new Map(library.referenceHexagrams.map(e=>[e.referenceBinary,e.referenceText]));
  return {...metadata,catalogVersion:library.referenceVersion,
    catalogNote:'Traditional 72-square names with original Tao of Leela commentary. Bhagavad Gita chapters provide thematic background, not historical explanations of numbered squares. I Ching passages pair the received Chinese text with James Legge’s public-domain translation. Tao Te Ching and Zhuangzi supply attributed bilingual background passages. Reference snakes and arrows remain separate from movement rules.',
    sources:[...knowledge.sources.map(s=>`${s.title} · ${s.url||'original project material'} · ${s.scope}`),'Reference snake and ladder endpoints: https://en.quantumgame.love/guide/leela-board-72-squares.html (board relationships only; commentary is original)', 'Tao of Leela original tile commentary (MIT); data/references/leela-editorial.json','Bent Nielsen · A Companion to Yi jing Numerology and Cosmology (2003), pp. 9–10, Table 1 — later Five Phase correspondences: https://api.pageplace.de/preview/DT0400.9781136602696_A23836871/preview-9781136602696_A23836871.pdf',...library.referenceDocuments.map(d=>`${d.documentAuthor} · ${d.documentTitle} · ${d.documentYear || 'ancient text'} · ${d.documentSource}`)],
    stateViews:stateMetadata.map(({stateId,...extra})=>({ ...extra, boardContext:boardContext(stateId), identity:leela.get(stateId).referenceState,canonicalInterpretation:leela.get(stateId).referenceCommentary })),
    hexagramViews:metadata.hexagramViews.map(h=>({...h,chineseName:hexes.get(h.binaryValue).textChineseName,sourceText:hexes.get(h.binaryValue)}))};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const serialized=JSON.stringify(buildCatalog(),null,2)+'\n';
  for(const path of ['data/state-views.json','app/public/journey/state-views.json']){
    if(process.argv.includes('--check')){
      if(readFileSync(path,'utf8')!==serialized)throw Error(`${path} is stale; run node scripts/build-state-catalog.mjs`);
    }else writeFileSync(path,serialized);
  }
}
