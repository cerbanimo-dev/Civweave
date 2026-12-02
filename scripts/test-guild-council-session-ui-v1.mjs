import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const script=readFileSync(new URL('../public/app/guild-democratic-governance-v1.js',import.meta.url),'utf8');
const selectionKey='civweave.host-node.selection.v1';
const credentialKey='council-fixture.credentials';
const alpha={origin:'https://alpha.example.test',nodeId:'alpha',userId:'fixture-a',token:'alpha-fixture'};
const beta={origin:'https://beta.example.test',nodeId:'beta',userId:'fixture-b',token:'beta-fixture'};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done});return {resolve,promise}};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t,handler){
  const dom=new JSDOM('<!doctype html>',{url:'https://civweave.example.test',runScripts:'outside-only'});
  const {window}=dom;
  const calls=[];
  let selected=null,session=null;
  window.CivweaveHostNodeSessionV1={
    selectionKey,credentialKey,selectedOrigin:()=>selected?.origin||'',
    sessionFor:id=>[session?.nodeId,session?.origin].includes(id)?session:null,
  };
  window.fetch=async(url,init)=>{
    const call={origin:url.origin,path:url.pathname,node:url.searchParams.get('nodeId'),method:init.method,
      authorization:init.headers.authorization,body:init.body&&JSON.parse(init.body)};
    calls.push(call);
    return {ok:true,json:async()=>handler?.(call)||{ok:true,activeCount:1}};
  };
  const select=(node,event='civweave:host-node-selected')=>{
    selected=node;session=node;
    if(node)window.localStorage.setItem(selectionKey,JSON.stringify({nodeId:node.nodeId}));
    else window.localStorage.removeItem(selectionKey);
    window.dispatchEvent(new window.Event(event));
  };
  const logout=()=>{
    session=null;window.dispatchEvent(new window.Event('civweave:capacity-session-cleared'));
  };
  window.eval(script);t.after(()=>dom.window.close());
  return {window,select,logout,calls,api:window.CivweaveGuildGovernanceV1,
    council:()=>window.document.querySelector('#cw-guild-democratic-council-v1')};
}
const scopeFor=member=>({
  origin:member.origin,node:member.nodeId,authorization:'Bearer '+member.token,
});
const votePacket=member=>({ok:true,actorRole:'member',eligible:[member.userId],activeCount:1,
  ballots:[{id:'fixture-ballot',status:'open',action:'Fixture decision',targetUserId:member.userId}]});

test('switching the selected Guild clears the panel and reopening reads only the new context',async t=>{
  const f=fixture(t,call=>votePacket(call.node==='alpha'?alpha:beta));
  f.select(alpha);
  assert.equal(await f.api.open(),true);
  assert.match(f.council().querySelector('[data-gc-ballots]').textContent,/fixture-a/);
  f.calls.length=0;
  f.select(beta);
  assert.equal(f.council().hidden,true);
  assert.equal(f.council().querySelector('[data-gc-ballots]').textContent,'');
  assert.equal(await f.api.open(),true);
  assert.match(f.council().querySelector('[data-gc-ballots]').textContent,/fixture-b/);
  assert.ok(f.calls.some(call=>call.path.endsWith('/nearby')));
  for(const {origin,node,authorization} of f.calls)assert.deepEqual({origin,node,authorization},scopeFor(beta));
});

test('closing or signing out discards the pending refresh without continuing the read',async t=>{
  for(const dismiss of ['close','logout']){
    const pending=deferred();
    let pause=false;
    const f=fixture(t,call=>pause&&call.path.endsWith('/governance')?pending.promise:{ok:true,activeCount:1});
    f.select(alpha);await flush();f.calls.length=0;
    pause=true;
    const opening=f.api.open();
    if(dismiss==='close')f.api.close();else f.logout();
    pending.resolve({ok:true,activeCount:1});
    assert.equal(await opening,false);
    assert.equal(f.council().hidden,true);
    assert.equal(f.council().querySelector('[data-gc-summary]').textContent,'');
    assert.equal(f.calls.filter(call=>call.path.endsWith('/nearby')).length,0);
  }
});

test('leaving the panel while an action completes does not reopen it or queue another operation',async t=>{
  const pending=deferred();
  const f=fixture(t,call=>call.method==='POST'?pending.promise:votePacket(alpha));
  f.select(alpha);await f.api.open();await flush();f.calls.length=0;
  f.council().querySelector('[data-gc-vote="yes"]').click();
  assert.equal(f.calls.length,1);
  assert.deepEqual(f.calls[0].body,{action:'vote',choice:'yes',ballotId:'fixture-ballot'});
  f.api.close();
  pending.resolve({ok:true,ballot:{status:'open'}});await flush();
  assert.equal(f.calls.length,1);
  assert.equal(f.council().hidden,true);
  assert.equal(f.council().querySelector('[data-gc-message]').textContent,'');
});

test('a signed-out resident keeps the existing original-device appeal path',async t=>{
  const f=fixture(t,call=>call.method==='POST'?{ok:true}:{ok:true,activeCount:1});
  f.select(alpha);f.logout();
  f.window.localStorage.setItem(credentialKey,JSON.stringify({[alpha.origin+'#'+alpha.nodeId]:{userId:alpha.userId,credential:'fixture-original-device'}}));
  await f.api.open();
  const form=f.council().querySelector('[data-gc-appeal-form]');
  assert.ok(form);
  form.elements.statement.value='A synthetic appeal for the original device.';
  form.dispatchEvent(new f.window.Event('submit',{bubbles:true,cancelable:true}));
  await flush();
  const call=f.calls.find(row=>row.method==='POST');
  assert.equal(call.path,'/api/guild/governance/appeal');
  assert.equal(call.node,alpha.nodeId);
  assert.equal(call.authorization,undefined);
  assert.equal(call.body.userId,alpha.userId);
});
