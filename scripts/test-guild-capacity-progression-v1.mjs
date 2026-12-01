import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {register} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {INITIAL_GUILD_SLOTS,MAX_GUILD_SLOTS,capacityForStage,progressForStage,nearPinnedLocation} from '../cloudflare/mobile-guild-edge/src/guild-capacity-progression-v1.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=path=>readFileSync(resolve(root,path),'utf8');

test('Guild slots unlock one per verified fifth without exceeding ten',()=>{
  assert.equal(INITIAL_GUILD_SLOTS,5);assert.equal(MAX_GUILD_SLOTS,10);
  assert.deepEqual(Array.from({length:6},(_,n)=>capacityForStage(n)),[5,6,7,8,9,10]);
  assert.equal(capacityForStage(-10),5);assert.equal(capacityForStage(99),10);
  assert.equal(progressForStage(2),40);
});
test('proximity requires fresh, sufficiently accurate owner position near pinned Guild location',()=>{
  const now=Date.parse('2026-10-30T14:00:00Z');
  const pin={latitude:43.9748,longitude:-75.9108,precisionMeters:110};
  const here={latitude:43.975,longitude:-75.9105,accuracyMeters:25,capturedAt:new Date(now).toISOString()};
  assert.equal(nearPinnedLocation(pin,here,{now}).ok,true);
  assert.equal(nearPinnedLocation(pin,{...here,latitude:44.5},{now}).ok,false);
  assert.equal(nearPinnedLocation(pin,{...here,accuracyMeters:800},{now}).ok,false);
  assert.equal(nearPinnedLocation(pin,{...here,capturedAt:new Date(now-11*60*1000).toISOString()},{now}).ok,false);
});
test('founder key is distinct from synchronization key and milestone enforcement is on Cloudflare',()=>{
  const create=source('public/app/mobile-guild-create-v1.mjs');
  const base=source('cloudflare/mobile-guild-edge/src/index.mjs');
  const capacity=source('cloudflare/mobile-guild-edge/src/creator-provenance-entry.mjs');
  assert.match(create,/ownerKey:randomSecret\(\)/);
  assert.match(create,/ownerKey:state\.ownerKey/);
  assert.match(base,/authorizedOwner/);
  assert.match(capacity,/advanceOnboarding/);
  assert.match(capacity,/capacityForStage/);
  assert.match(capacity,/members>=seatLimit/);
});
test('owner management is reachable from the installed Guild navigation',()=>{
  const nav=source('public/app/guild-symbol-v1.js');
  const campus=source('public/app/working-campus-v440.html');
  const client=source('public/app/guild-owner-management-v1.js');
  assert.match(nav,/data-cw-guild-manage/);
  assert.match(campus,/guild-owner-management-v1\.js/);
  assert.match(client,/setAttribute\('aria-label','Guild management'\)/);
  assert.match(client,/data-guild-reward-slot/);
});

const claimToken='C'.repeat(48),membershipKey='M'.repeat(48),ownerKey='O'.repeat(48);
const guildId='fictional-owner-test',origin='https://guild.example.test';
const location={latitude:43.975,longitude:-75.911,accuracyMeters:25,capturedAt:'2026-12-01T00:00:00.000Z'};
const credentialHash=(domain,key)=>createHash('sha256').update(`${domain}\n${key}`).digest('base64url');
let workerModule;
async function ownerHarness(t,{legacy=false}={}){
  if(!workerModule){
    register(`data:text/javascript,${encodeURIComponent("export async function resolve(s,c,n){if(s==='cloudflare:workers')return{url:'data:text/javascript,export class DurableObject { constructor(ctx,env){this.ctx=ctx;this.env=env;} }',shortCircuit:true};return n(s,c)}")}`,import.meta.url);
    workerModule=import('../cloudflare/mobile-guild-edge/src/release-relay-entry.mjs');
  }
  const runtime=await workerModule,databases=[],instances=[],identities=[];
  const env={CIVWEAVE_GUILD_CLAIM_TOKEN:claimToken};
  for(const [binding,Class] of Object.entries({GUILD_STATE:runtime.CivweaveGuildEdgeState,CAPACITY:runtime.CivweaveGuildCapacityState,NODES:runtime.CivweaveGuildNodeState})){
    const stores=new Map(),objects=new Map();instances.push(objects);
    env[binding]={idFromName:name=>{identities.push([binding,name]);return name},get(id){
      if(!stores.has(id)){
        const database=new DatabaseSync(':memory:');databases.push(database);
        stores.set(id,{sql:{exec:(query,...args)=>database.prepare(query).all(...args)}});
      }
      if(!objects.has(id))objects.set(id,new Class({storage:stores.get(id)},env));
      return objects.get(id);
    }};
  }
  t.after(()=>databases.forEach(database=>database.close()));
  const payload={guildId,displayName:'Fictional Guild',foundingDeviceId:'device:fictional-founder',claimToken,membershipKey,ownerKey,location};
  const call=async(path,{body,token}={})=>{
    const response=await runtime.default.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),env,{});
    return{status:response.status,data:await response.json()};
  };
  const harness={env,identities,payload,call,claim:input=>call('/api/guild/claim',{body:{...payload,...input}}),manage:token=>call('/api/guild/manage',{token}),restart:()=>instances.forEach(map=>map.clear()),get state(){return env.GUILD_STATE.get('guild')},get capacity(){return env.CAPACITY.get('guild')}};
  if(legacy){
    // Historical Guilds have the same tables and identity, but no owner hash.
    for(const [key,value] of Object.entries({guildId,displayName:payload.displayName,foundingDeviceId:payload.foundingDeviceId,membershipKeyHash:credentialHash('civweave.guild-edge.membership.v1',membershipKey),location,claimedAt:'2026-08-28T00:00:00.000Z',updatedAt:'2026-08-28T00:00:00.000Z'}))harness.state.putMeta(key,value);
    harness.state.putEnvelope({payload:{revisionHash:'legacy-revision',content:'Existing Guild data'}});
    harness.capacity.bootstrap({guildId,displayName:payload.displayName,origin});
  }
  return harness;
}

test('actual Guild claim and management routes accept the same distinct owner key and reject shared/member credentials',async t=>{
  const h=await ownerHarness(t);
  const claimed=await h.claim();assert.equal(claimed.status,200);assert.equal(claimed.data.idempotent,false);
  assert.equal(h.state.meta('ownerKeyHash'),credentialHash('civweave.guild-owner-credential.v1',ownerKey));
  const managed=await h.manage(ownerKey);
  assert.equal(managed.status,200,JSON.stringify(managed.data));
  assert.equal(managed.data.guild.guildId,guildId);
  assert.equal(managed.data.capacity.status,'ready');
  assert.doesNotMatch(JSON.stringify(managed.data),/ownerKey|membershipKey|claimToken/);
  for(const token of [membershipKey,claimToken,'X'.repeat(48)])assert.equal((await h.manage(token)).status,403);
  assert.equal((await h.manage('short')).status,401);
  const resident=await h.call('/api/ai/node/session',{body:{nodeId:guildId+'-a',userId:'fictional-resident',credential:'R'.repeat(48)}});
  assert.equal(resident.status,201);
  assert.equal((await h.manage(resident.data.capacitySession.token)).status,403,'ordinary membership is not owner authority');
  h.restart();assert.equal((await h.manage(ownerKey)).status,200,'owner access survives a Durable Object restart');
  for(const binding of ['GUILD_STATE','CAPACITY','NODES']){
    const names=[...new Set(h.identities.filter(([name])=>name===binding).map(([,id])=>id))].sort();
    assert.deepEqual(names,binding==='NODES'?['a','b','c'].map(suffix=>guildId+'-'+suffix):['guild']);
  }
});

test('legacy owner upgrade requires the pairing secret plus exact Guild, device and membership proof without replacing existing state',async t=>{
  const h=await ownerHarness(t,{legacy:true});
  const before=h.state.status(),envelopes=h.state.listEnvelopes();
  assert.equal((await h.manage(ownerKey)).status,403);
  for(const [input,status] of [
    [{claimToken:''},403],[{claimToken:'X'.repeat(48)},403],
    [{guildId:'different-guild'},409],[{foundingDeviceId:'device:other'},409],
    [{membershipKey:'X'.repeat(48)},409],[{ownerKey:membershipKey},400],[{ownerKey:''},400]
  ]){
    assert.equal((await h.claim(input)).status,status);
    assert.equal(h.state.meta('ownerKeyHash'),null,'failed proof cannot establish an owner');
    assert.deepEqual(h.state.status(),before);
  }
  const resident=await h.call('/api/ai/node/session',{body:{userId:'fictional-legacy-member',credential:'R'.repeat(48)}});
  assert.equal(resident.status,201);
  assert.equal((await h.claim({claimToken:resident.data.capacitySession.token})).status,403,'resident session cannot substitute for the pairing secret');
  const upgraded=await h.claim();assert.equal(upgraded.status,200);assert.equal(upgraded.data.idempotent,true);
  assert.equal(h.state.meta('ownerKeyHash'),credentialHash('civweave.guild-owner-credential.v1',ownerKey),'authenticated legacy claim stores the missing owner hash');
  assert.deepEqual(h.state.status(),before);
  assert.deepEqual(h.state.listEnvelopes(),envelopes);
  assert.equal(h.capacity.onboardingStatus(),null,'an existing Guild keeps its established capacity policy');
  h.restart();
  assert.equal((await h.manage(ownerKey)).status,200);
  assert.equal((await h.call('/api/ai/node/session',{token:resident.data.capacitySession.token})).status,200,'existing resident sessions survive the upgrade');
  assert.equal((await h.claim()).status,200,'the same authenticated claim remains idempotent');
  assert.equal((await h.claim({ownerKey:'X'.repeat(48)})).status,409,'an established owner can never be replaced by replaying a claim');
  assert.equal((await h.manage('X'.repeat(48))).status,403);
  assert.equal((await h.manage(ownerKey)).status,200);
});

test('concurrent authenticated legacy upgrades establish only one owner',async t=>{
  const h=await ownerHarness(t,{legacy:true}),otherOwner='X'.repeat(48);
  const results=await Promise.all([h.claim(),h.claim({ownerKey:otherOwner})]);
  assert.deepEqual(results.map(result=>result.status).sort(),[200,409]);
  const accepted=results[0].status===200?ownerKey:otherOwner,rejected=accepted===ownerKey?otherOwner:ownerKey;
  assert.equal((await h.manage(accepted)).status,200);
  assert.equal((await h.manage(rejected)).status,403);
});
