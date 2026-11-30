import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';

const source=readFileSync(new URL('../public/app/cw-reward-ledger-v2.js',import.meta.url),'utf8');
const contract=readFileSync(new URL('../public/app/civweave-ledger-contract-v1.js',import.meta.url),'utf8');
const key='civweave.reward-ledger.v2';

function sharedState(){
  const values=new Map(),queues=new Map();
  return{values,indexedDB:new IDBFactory(),locks:{request(name,_options,callback){
    const before=queues.get(name)||Promise.resolve(),next=before.then(callback,callback);
    queues.set(name,next.catch(()=>{}));return next;
  }}};
}
function fixture(shared=sharedState(),{locks=true}={}){
  const events=[],atDispatch=[];let failWrite=false;
  const localStorage={getItem:name=>shared.values.get(name)||null,setItem(name,value){
    if(failWrite&&name===key)throw new Error('Storage unavailable');shared.values.set(name,String(value));
  }};
  const context={crypto:webcrypto,indexedDB:shared.indexedDB,TextEncoder,TextDecoder,localStorage,console,
    navigator:locks?{locks:shared.locks}:{},
    CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},
    dispatchEvent(event){events.push(event);atDispatch.push(JSON.parse(localStorage.getItem(key)||'null'));return true},
    btoa:value=>Buffer.from(value,'binary').toString('base64'),atob:value=>Buffer.from(value,'base64').toString('binary')};
  vm.createContext(context);vm.runInContext(contract,context);vm.runInContext(source,context);
  return{api:context.CivweaveCanonicalRewardsV2,events,atDispatch,values:shared.values,failWrite:value=>{failWrite=value}};
}
const accountId='passport:arcade-test';
const entry=(assetType,amount,sourceId,account=accountId)=>({assetType,operation:'earn',amount,sourceId,sourceSystem:'civweave',sourceKind:'doing',accountId:account});
async function fund(app,{acorns=1,buttons=1,account=accountId}={}){
  if(acorns)await app.api.appendEntry(entry('acorn',acorns,`fund-acorns:${account}`,account));
  if(buttons)await app.api.appendEntry(entry('button',buttons,`fund-buttons:${account}`,account));
}
const context=(id='round-1',account=accountId)=>({accountId:account,sourceSystem:'civweave',sourceKind:'arcade',sourceId:id,sourceKey:`arcade:${account}:${id}`,metadata:{game:'memory-pairs',system:'civweave'}});

test('one arcade fee is signed and persisted atomically, scoped to its account, without a reward delta',async()=>{
  const app=fixture();await fund(app,{acorns:3,buttons:2});await fund(app,{acorns:40,buttons:50,account:'passport:other'});
  const before=app.api.readLedger().entries.length,result=await app.api.burnBundle({acorns:1,buttons:1},context());
  assert.equal(result.duplicate,false);assert.equal(result.entries.length,2);
  assert.ok(result.entries.every(row=>row.operation==='burn'&&row.sourceKind==='arcade'&&row.accountId===accountId));
  assert.equal(result.projection.acorns,2);assert.equal(result.projection.buttons,1);
  const other=app.api.project(undefined,{accountId:'passport:other'});assert.equal(other.acorns,40);assert.equal(other.buttons,50);
  for(const event of app.events.slice(-2))assert.equal(event.detail.grantDelta,null);
  assert.ok(app.atDispatch.slice(-2).every(row=>row.entries.length===before+2),'Both entries must already be durable before either notification');
  assert.equal((await app.api.verifyLedger()).ok,true);
});

test('insufficient second currency never consumes the first or borrows another account balance',async()=>{
  const app=fixture();await fund(app,{acorns:5,buttons:0});await fund(app,{account:'passport:other'});
  const before=app.values.get(key),events=app.events.length;
  await assert.rejects(app.api.burnBundle({acorns:1,buttons:1},context()),/Insufficient button/);
  assert.equal(app.values.get(key),before);assert.equal(app.events.length,events);
});

test('a retry of the last paid credits returns the same signed fee even with zero remaining balance',async()=>{
  const app=fixture();await fund(app);const first=await app.api.burnBundle({acorns:1,buttons:1},context()),count=app.events.length;
  const second=await app.api.burnBundle({acorns:1,buttons:1},context());
  assert.equal(second.duplicate,true);assert.deepEqual(second.entries.map(row=>row.id),first.entries.map(row=>row.id));
  assert.equal(app.events.length,count);assert.equal(second.projection.acorns,0);assert.equal(second.projection.buttons,0);
  await assert.rejects(app.api.burnBundle({acorns:2,buttons:1},context()),/conflict/i);
  await assert.rejects(app.api.burnBundle({acorns:1,buttons:0},context()),/conflict/i);
});

test('single-entry burn retry also resolves its receipt before checking its now-empty balance',async()=>{
  const app=fixture();await fund(app,{buttons:0});
  const burn={...entry('acorn',1,'single-round'),operation:'burn',sourceKind:'arcade'};
  const first=await app.api.appendEntry(burn),again=await app.api.appendEntry(burn);
  assert.equal(again.duplicate,true);assert.equal(first.entry.id,again.entry.id);
});

test('failed fee persistence writes neither entry and supports a later explicit retry',async()=>{
  const app=fixture();await fund(app);const before=app.values.get(key),count=app.events.length;app.failWrite(true);
  await assert.rejects(app.api.burnBundle({acorns:1,buttons:1},context()),/Storage unavailable/);
  assert.equal(app.values.get(key),before);assert.equal(app.events.length,count);app.failWrite(false);
  assert.equal((await app.api.burnBundle({acorns:1,buttons:1},context())).duplicate,false);
  assert.equal((await app.api.verifyLedger()).ok,true);
});

test('two documents competing for one fee cannot double spend or lose either signed chain',async()=>{
  const shared=sharedState(),a=fixture(shared),b=fixture(shared);await fund(a);
  const results=await Promise.allSettled([a.api.burnBundle({acorns:1,buttons:1},context('a')),b.api.burnBundle({acorns:1,buttons:1},context('b'))]);
  assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal(results.filter(row=>row.status==='rejected').length,1);
  assert.equal(a.api.project(undefined,{accountId}).acorns,0);assert.equal(a.api.readLedger().entries.length,4);
  assert.equal((await b.api.verifyLedger()).ok,true);
});

test('the fee fails closed without cross-document locking and rejects malformed or transferable amounts',async()=>{
  const app=fixture(undefined,{locks:false});await fund(app);const before=app.values.get(key);
  await assert.rejects(app.api.burnBundle({acorns:1,buttons:1},context()),/lock|supported/i);assert.equal(app.values.get(key),before);
  const ready=fixture();await fund(ready,{acorns:10,buttons:10});
  for(const amount of [-1,NaN,Infinity,0.001])await assert.rejects(ready.api.burnBundle({acorns:amount,buttons:1},context()),/amount/i);
  await assert.rejects(ready.api.burnBundle({acorns:1,buttons:1},{...context(),toAccountId:'passport:other'}),/non-transferable/);
  await assert.rejects(ready.api.burnBundle({acorns:1,buttons:1},{...context(),accountId:''}),/account/i);
});
