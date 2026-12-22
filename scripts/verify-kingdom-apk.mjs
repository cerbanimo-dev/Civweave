import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const origin=new URL(process.argv[2]);
const source=readFileSync(new URL('../public/Kingdom/index.html',import.meta.url),'utf8');
function info(html){
 const name=html.match(/id="android-download" href="\.\/([\w.-]+\.apk)"/)?.[1];
 const sha=html.match(/id="apk-digest"[^>]*>([a-f0-9]{64})</)?.[1];
 assert.ok(name&&sha,'Missing Android download metadata');
 return {name,sha};
}
async function bytes(path){
 const response=await fetch(new URL('/Kingdom/'+path,origin),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(120000)});
 assert.equal(response.status,200,path);
 if(path==='')return response.text();
 assert.doesNotMatch(response.headers.get('content-type')||'',/text\/html/i,path);
 return Buffer.from(await response.arrayBuffer());
}
const expected=info(source);
const published=info(await bytes(''));
assert.deepEqual(published,expected);
const {name,sha}=published;
const digest=b=>createHash('sha256').update(b).digest('hex');
const direct=await bytes(name);
assert.equal(direct.readUInt32BE(),0x504b0304);
assert.equal(digest(direct),sha);
const parts=await Promise.all([1,2,3,4].map(i=>bytes(name+'.'+i+'.bin?build='+sha.slice(0,16))));
assert.equal(digest(Buffer.concat(parts)),sha);
console.log('Verified Android direct and recovery downloads',name,direct.length,sha);
