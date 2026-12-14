import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const source=await fs.readFile(new URL('../cloudflare/node-cloud/src/server-ai-entry-v6.mjs',import.meta.url),'utf8');
assert.match(source,/CREATOR_PROVENANCE_ROUTE=['"]\/api\/node\/creator-provenance['"]/);
assert.match(source,/function corsify\(response\)/,'Durable Object responses need an explicit public CORS bridge');
assert.match(source,/return corsify\(response\)/,'provenanceDo must restore CORS on successful/internal Durable Object responses');
assert.match(source,/access-control-allow-origin['"]?:['"]\*['"]/);
const headerValue=source.match(/['"]access-control-allow-headers['"]\s*:\s*['"]([^'"]+)['"]/)?.[1];
assert.ok(headerValue,'Public CORS header declaration required');
const allowed=new Set(headerValue.toLowerCase().split(',').map(h=>h.trim()));
for(const header of ['authorization','content-type','x-civweave-node-id'])assert.ok(allowed.has(header),'Missing required CORS header '+header);
assert.ok(!allowed.has('x-civweave-internal-provenance'),'Internal provenance credential must never be exposed as a public CORS header');
assert.match(source,/audit\/appeal/);assert.match(source,/audit\/human\/pending/);assert.match(source,/audit\/human\/finding/);
assert.match(source,/trusted=\{\.\.\.input,memberUserId:member\.userId\}/,'public wrapper must overwrite reviewer/creator member identity with the authenticated Guild session');
assert.doesNotMatch(source,/trusted=\{\.\.\.input,memberUserId:input\./,'client-supplied member IDs must never be authoritative');
// Exercise the actual bridge with a synthetic upstream verifier and internal
// Durable Object. No real credentials, user records or network calls.
const section=source.slice(source.indexOf('async function authenticatedMember('),source.indexOf('function apiRequest('));
const corsSource=source.slice(source.indexOf('const CORS='),source.indexOf('const clean='));
const corsifySource=source.slice(source.indexOf('function corsify('),source.indexOf('async function guildkeeperAdmin('));
let sessionPayload={ok:true,nodeId:'guild-a',member:{userId:'resident-a'}},sessionStatus=200,sessionCalls=[],internalCalls=[];
const baseWorker={async fetch(request){sessionCalls.push(request);return Response.json(sessionPayload,{status:sessionStatus})}};
const nodeStub=(env,nodeId)=>({id:nodeId,stub:{async fetch(url,options){internalCalls.push({nodeId,url,options});return Response.json({ok:true},{headers:{'cache-control':'public'}})}}});
const clean=(v,n=180)=>String(v??'').trim().slice(0,n);
const normalizeNodeId=v=>/^[a-z0-9-]+$/.test(String(v||''))?String(v):'';
const {creatorProvenance}=new Function('baseWorker','nodeStub','creatorProvenanceInternalToken','clean','normalizeNodeId','nodeIdFromHostname',corsSource+'\n'+corsifySource+'\n'+section+'\nreturn {creatorProvenance};')(baseWorker,nodeStub,async()=> 'synthetic-internal-token',clean,normalizeNodeId,()=> '');
const request=(node='guild-a',auth='Bearer synthetic-session',body={memberUserId:'forged-id'})=>new Request('https://example.invalid/api/node/creator-provenance/audit/requests?nodeId='+node,{method:'POST',headers:{'content-type':'application/json',...(auth?{authorization:auth}:{})},body:JSON.stringify(body)});
const call=async(req,action='requests')=>creatorProvenance(req,{},null,action);
let response=await call(request());
assert.equal(response.status,200);
assert.equal(response.headers.get('access-control-allow-origin'),'*');
assert.equal(response.headers.get('cache-control'),'no-store');
assert.equal(internalCalls.length,1);
assert.equal(internalCalls[0].nodeId,'guild-a');
assert.equal(JSON.parse(internalCalls[0].options.body).memberUserId,'resident-a');
assert.equal(sessionCalls[0].headers.get('authorization'),'Bearer synthetic-session');
assert.equal(internalCalls[0].options.headers['x-civweave-internal-provenance'],'synthetic-internal-token');
assert.equal(internalCalls[0].options.headers.authorization,undefined);
for(const auth of ['', 'Basic fake','Bearer ']){
  const count=sessionCalls.length;
  response=await call(request('guild-a',auth));
  assert.equal(response.status,401);assert.equal(sessionCalls.length,count);assert.equal(internalCalls.length,1);
}
response=await call(request('guild-b'));assert.equal(response.status,403);assert.equal(internalCalls.length,1);
sessionPayload={ok:true,member:{userId:'resident-a'}};
response=await call(request());assert.equal(response.status,401);assert.equal(internalCalls.length,1);
sessionPayload={ok:false,nodeId:'guild-a',member:{userId:'resident-a'}};
response=await call(request());assert.equal(response.status,401);assert.equal(internalCalls.length,1);
sessionStatus=401;sessionPayload={error:'invalid session'};
response=await call(request());assert.equal(response.status,401);assert.equal(internalCalls.length,1);
assert.equal(response.headers.get('access-control-allow-origin'),'*');
sessionStatus=200;sessionPayload={ok:true,nodeId:'guild-a',member:{userId:'resident-a'}};
response=await call(request(),'unsupported');assert.equal(response.status,404);assert.equal(internalCalls.length,1);
console.log('PASS: required CORS headers, authenticated identity, bearer requirement, cross-Guild denial, incomplete/failed verifier denial, no-store and internal credential isolation.');
