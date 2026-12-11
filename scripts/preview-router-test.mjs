import assert from 'node:assert/strict';
import worker from '../deployment/preview/worker.mjs';
const env={PREVIEW_ORIGIN:'https://preview-web-preview-e7b45785.up.railway.app'};
let forwarded=null;
globalThis.fetch=async(url,options)=>{forwarded={url:String(url),options};return new Response('restricted',{status:303,headers:{Location:env.PREVIEW_ORIGIN+'/preview/journey/', 'Set-Cookie':'leela_preview=signed; Path=/preview; Secure; HttpOnly'}});};
for(const path of ['/','/preview-other','/previewed','/journey-session']){
 assert.equal((await worker.fetch(new Request('https://leela.day'+path),env)).status,404);assert.equal(forwarded,null);
}
assert.equal((await worker.fetch(new Request('https://other.example/preview'),env)).status,404);
assert.equal((await worker.fetch(new Request('https://leela.day/preview'),{})).status,503);
assert.equal((await worker.fetch(new Request('https://leela.day/preview'),{PREVIEW_ORIGIN:'https://play.leela.day'})).status,503);
const response=await worker.fetch(new Request('https://leela.day/preview/journey-session?check=1',{method:'POST',body:'{}',headers:{Host:'leela.day',Authorization:'Bearer test-only',Cookie:'leela_preview=test-only'}}),env);
assert.equal(forwarded.url,env.PREVIEW_ORIGIN+'/preview/journey-session?check=1');
assert.equal(forwarded.options.headers.get('Host'),null);
assert.equal(forwarded.options.headers.get('Authorization'),'Bearer test-only');
assert.equal(forwarded.options.headers.get('Cookie'),'leela_preview=test-only');
assert.equal(response.headers.get('Location'),'/preview/journey/');
assert.equal(response.headers.get('Cache-Control'),'no-store');
assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
assert.match(response.headers.get('Set-Cookie'),/Path=\/preview/);
console.log('ok - exact preview namespace, production-origin rejection, API forwarding, cookie/redirect prefix, no-cache and no-index');
