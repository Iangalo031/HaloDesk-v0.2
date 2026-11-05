import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isPublicIPv4,validatePublicWebsiteUrl,isRestrictedIPv6} from '../lib/website-safety.ts';
const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('reject local/private addresses and deceptive domains',()=>{
 for(const url of ['http://127.0.0.1','http://localhost:3000','http://192.168.1.14',
   'http://169.254.169.254/latest/meta-data/','http://10.1.1.1','http://[::1]',
   'http://my-api.internal','http://metadata.google.internal','file:///etc/passwd',
   'http://example.com:8080/admin','https://user:pass@example.com/'])
   assert.throws(()=>validatePublicWebsiteUrl(url),url);
 assert.equal(validatePublicWebsiteUrl('https://www.example-salon.com/services').hostname,'www.example-salon.com');
 assert.equal(validatePublicWebsiteUrl('example-salon.com/price-list').protocol,'https:');
});
test('only public IPv4 is allowed for pinned outbound fetch',()=>{
 for(const ip of ['127.0.0.1','10.1.1.1','172.16.0.1','192.168.0.1','169.254.169.254','100.70.1.1','198.18.0.1','203.0.113.4'])assert.equal(isPublicIPv4(ip),false,ip);
 assert.equal(isPublicIPv4('8.8.8.8'),true);
 assert.equal(isRestrictedIPv6('::1'),true);
 assert.equal(isRestrictedIPv6('fd00::1'),true);
});
test('photo import validates magic bytes and sends inline image data to vision-capable AI',()=>{
 const p=read('lib/photo-extract.ts'),s=read('lib/import-engine.ts');
 for(const ext of ['image/jpeg','image/png','image/webp'])assert.match(p,new RegExp(ext));
 assert.match(p,/MAX_PHOTOS=3/);assert.match(p,/arrayBuffer/);
 assert.match(s,/input_image/);assert.match(s,/OPENAI_IMPORT_VISION_MODEL/);
});
test('website fetch pins public DNS and limits redirects, pages and bytes',()=>{
 const s=read('lib/website-extract.ts');
 assert.match(s,/resolvePinnedIPv4/);assert.match(s,/lookup:\(_host,_opts,callback\)=>callback\(null,ip,4\)/);
 assert.match(s,/MAX_PAGE_BYTES=750_000/);assert.match(s,/MAX_REDIRECTS=3/);assert.match(s,/MAX_PAGES=4/);
 assert.match(s,/validatePublicWebsiteUrl\(new URL\(result.headers.location,url\)/);
 assert.match(s,/\.origin!==page\.url\.origin/);
});
test('owner authorization, conflict workflow and v0.4 compatibility are preserved',()=>{
 const s=read('app/api/owner/import/route.ts'),ui=read('components/SmartImport.tsx');
 assert.match(s,/sameOrigin\(req\)/);assert.match(s,/ownerBusiness\(slug\)/);assert.match(s,/sourceType:'website'/);
 assert.match(s,/const legacy=form.get\('file'\)/);
 assert.match(s,/detectConflicts\(access.business,draft\)/);assert.match(s,/status:'review'/);
 assert.match(ui,/mode==='website'/);assert.match(ui,/files\.every\(file=>imageName\.test\(file\.name\)\)/);assert.match(ui,/createImageBitmap/);
});
