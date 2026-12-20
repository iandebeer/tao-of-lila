import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
for(const site of ['reading-site','landing-site']) {
  const out=resolve(root,'web',site,'dist');
  const paths=site==='reading-site'?['index.html','guide/index.html','introduction/index.html','404.html']:['index.html'];
  for(const path of paths) {
    const html=await readFile(resolve(out,path),'utf8');
    assert.match(html,/<html lang="en">/);
    assert.doesNotMatch(html,/\bLila\b/);
    for(const [,url] of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
      assert(!url.startsWith('//'),`Unexpected protocol-relative URL: ${url}`);
      await access(resolve(out,'.'+url+(url.endsWith('/')?'index.html':'')));
    }
  }
  await access(resolve(out,'robots.txt'));
  await access(resolve(out,'sitemap.xml'));
}
const pamphlet='Dao-of-Leela-The-Bookshop-Pamphlet.pdf';
const reading=resolve(root,'web/reading-site/dist');
const intro=await readFile(resolve(reading,'introduction/index.html'),'utf8');
assert(intro.includes('href="/introduction/'+pamphlet+'"'),'Introduction must link to the illustrated PDF');
assert.match(intro,/This is the only book I have/);
assert.match(intro,/before I become,/);
const publishedPdf=await readFile(resolve(reading,'introduction',pamphlet));
assert.equal(publishedPdf.subarray(0,5).toString(),'%PDF-');
assert.deepEqual(publishedPdf,await readFile(resolve(root,'docs',pamphlet)));
const landing=await readFile(resolve(root,'web/landing-site/dist/index.html'),'utf8');
assert.match(landing,/href="https:\/\/play\.leela\.day\/journey\/"/);
assert.match(landing,/href="https:\/\/read\.leela\.day\/"/);
assert.match(landing,/<strong>Play Leela<\/strong>/);
assert.match(landing,/<strong>Reading Room<\/strong>/);
assert.match(landing,/srcset="\/assets\/mountain-path-480\.webp 480w, \/assets\/mountain-path-960\.webp 960w"/);
for (const width of [480,960]) {
  const asset=`assets/mountain-path-${width}.webp`;
  const source=await readFile(resolve(root,'web/landing-site',asset));
  const published=await readFile(resolve(root,'web/landing-site/dist',asset));
  assert.equal(source.subarray(8,12).toString(),'WEBP');
  assert(source.length<=(width===480?65:175)*1024,`Landing artwork ${width} is over its size budget`);
  assert.deepEqual(published,source);
}
console.log('Static pages, local links, Leela spelling, destination links and responsive landing artwork verified.');
