import assert from 'node:assert/strict';
import worker from '../deployment/preview/worker.mjs';
let forwarded=false;
globalThis.fetch=async()=>{forwarded=true;throw Error('Retired preview must not forward account data');};
for(const path of ['/','/preview-other','/previewed','/journey-session'])assert.equal((await worker.fetch(new Request('https://leela.day'+path))).status,404);
for(const path of ['/preview','/preview/','/preview/journey/','/preview/journey-session']){
 const r=await worker.fetch(new Request('https://leela.day'+path,{method:'POST',body:'private',headers:{Authorization:'Bearer test-only'}}));
 assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'https://play.leela.day/');assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
}
const bookmark=await worker.fetch(new Request('https://leela.day/preview'));assert.equal(bookmark.status,308);assert.equal(bookmark.headers.get('Location'),'https://play.leela.day/');
assert.equal(forwarded,false);
assert.equal((await worker.fetch(new Request('https://other.example/preview'))).status,404);
console.log('ok - retired preview redirects to main without forwarding account data');
