import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sessionSource=read('public/app/host-node-session-v1.js');
const installer=read('public/app/index.html');
const stateKey='civweave.mobile-guild.v1';
const origin='https://first-guild.example';
const guildId='first-guild';
const nodeId='first-guild-a';
const deviceId='device:fictional-founder';
const foundingState={schema:'civweave.mobile-guild-create.v3',guildId,deviceId,displayName:'Fictional Repair Guild',cloudAttached:true,primaryOrigin:origin,ownerKey:'O'.repeat(48),membershipKey:'M'.repeat(48),cloudPairingCode:null,cloudFabric:{starterNodes:[{nodeId,publicOrigin:origin+'/nodes/'+nodeId}]}};
function storage(){const rows=new Map();return{getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,String(value)),removeItem:key=>rows.delete(key),clear:()=>rows.clear()}}
globalThis.localStorage=storage();
const mobile=await import('../public/app/mobile-guild-create-v1.mjs');

function fixture({state=foundingState}={}){
  const localStorage=storage(),sessionStorage=storage(),requests=[],events=[],members=new Map();
  if(state)localStorage.setItem(stateKey,JSON.stringify(state));
  let fail=null;
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
  const send=async(url,options={})=>{
    const target=new URL(String(url)),request={url:target,options};requests.push(request);
    if(fail){const override=await fail(request);if(override)return override}
    if(target.origin!==origin)throw new Error('Fixture refuses another Guild origin.');
    if(target.pathname==='/api/guild/status')return response({ok:true,claimed:true,guildId,foundingDeviceId:deviceId,infrastructure:{status:'ready',starterNodes:foundingState.cloudFabric.starterNodes}});
    if(target.pathname==='/api/ai/node/session'){
      if(options.method==='POST'){
        const body=JSON.parse(options.body),prior=members.get(body.userId);
        if(prior&&prior.credential!==body.credential)return response({error:'Credential mismatch'},403);
        members.set(body.userId,body);
        return response({ok:true,idempotent:Boolean(prior),member:{nodeId,userId:body.userId,seatClass:'community'},capacitySession:{nodeId,userId:body.userId,origin,token:body.userId+'-session-token',seatClass:'community',expiresAt:new Date(Date.now()+60000).toISOString()},quota:{includedRemainingNeurons:600}});
      }
      const token=new Headers(options.headers).get('authorization')||'',member=[...members.values()].find(row=>token==='Bearer '+row.userId+'-session-token');
      return member?response({ok:true,nodeId,userId:member.userId,member:{nodeId,userId:member.userId,seatClass:'community'},capacity:{guildId},quota:{includedRemainingNeurons:600}}):response({error:'Session invalid'},401);
    }
    throw new Error('Unexpected fixture endpoint: '+target.pathname);
  };
  const context={console,URL,URLSearchParams,TextEncoder,TextDecoder,structuredClone,btoa,crypto:webcrypto,localStorage,sessionStorage,fetch:send,CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail}},dispatchEvent:event=>events.push(event)};
  vm.createContext(context);vm.runInContext(sessionSource,context);
  const api=context.CivweaveHostNodeSessionV1;
  globalThis.localStorage=localStorage;globalThis.fetch=send;globalThis.CivweaveHostNodeSessionV1=api;
  return{api,localStorage,sessionStorage,requests,events,members,response,setFailure:fn=>{fail=fn}};
}

test('the explicit Guild creation anchor stays on its installer while ordinary browser entry remains direct',()=>{
  const source=installer.match(/<script>\s*([\s\S]*?)\s*<\/script>/)[1];
  function redirect(hash){let target=null;vm.runInNewContext(source,{URL,URLSearchParams,document:{documentElement:{dataset:{}}},location:{origin:'https://civweave.example',search:'',hash,replace:value=>{target=value}}});return target}
  assert.equal(redirect('#mobile-guild-create'),null);
  assert.equal(new URL(redirect('')).pathname,'/app/working-campus-v440.html');
});

test('first-Guild continuation admits only on explicit demand, verifies its member, and selects the returned starter node',async()=>{
  const h=fixture();
  assert.equal(h.requests.length,0);
  const result=await mobile.continueMobileGuild();
  assert.equal(result.guildId,guildId);
  assert.equal(result.memberReady,true);
  assert.equal(h.api.selectedOrigin(),origin);
  const selection=JSON.parse(h.localStorage.getItem('civweave.host-node.selection.v1'));
  assert.equal(selection.nodeId,nodeId);
  assert.equal(selection.displayName,foundingState.displayName);
  assert.deepEqual(h.requests.map(row=>[row.options.method||'GET',row.url.pathname]),[['GET','/api/guild/status'],['POST','/api/ai/node/session'],['GET','/api/ai/node/session']]);
  for(const row of h.requests){
    assert.equal(row.url.origin,origin);
    assert.ok(!JSON.stringify(row.options).includes(foundingState.ownerKey));
    assert.ok(!JSON.stringify(row.options).includes(foundingState.membershipKey));
  }
  assert.ok(!JSON.stringify(result).includes('session-token'),'A navigation result must not expose the member bearer token.');
  assert.equal(h.localStorage.getItem(stateKey),JSON.stringify(foundingState),'Signing in must not rewrite the founding identity.');
  const firstMember=[...h.members.keys()][0];
  h.sessionStorage.clear();
  await mobile.continueMobileGuild();
  assert.equal(h.members.size,1,'Retry/reload reuses the saved device login rather than consuming a second seat.');
  assert.equal(h.api.sessionFor(nodeId).userId,firstMember);
});

test('an unpaired local Guild remains local and cannot silently join the download Guild',async()=>{
  const h=fixture({state:{...foundingState,cloudAttached:false,primaryOrigin:null}});
  await assert.rejects(()=>mobile.continueMobileGuild(),/pair|connect|public edge/i);
  assert.equal(h.requests.length,0);
  assert.equal(h.api.selectedOrigin(),'');
});

test('a mismatched Guild or founding device is rejected before resident admission',async()=>{
  for(const wrong of [{guildId:'other-guild'},{foundingDeviceId:'device:someone-else'}]){
    const h=fixture();h.setFailure(({url})=>url.pathname==='/api/guild/status'?h.response({ok:true,claimed:true,guildId,foundingDeviceId:deviceId,...wrong,infrastructure:{status:'ready',starterNodes:foundingState.cloudFabric.starterNodes}}):null);
    await assert.rejects(()=>mobile.continueMobileGuild(),/does not match|different Guild|founding device/i);
    assert.equal(h.requests.length,1);
    assert.equal(h.api.selectedOrigin(),'');
  }
});

test('old or unavailable member endpoints never become a legacy authenticated-ready claim and can be retried',async()=>{
  for(const status of [404,503]){
    const h=fixture();h.setFailure(({url,options})=>url.pathname==='/api/ai/node/session'&&options.method==='POST'?h.response({error:'Member service unavailable'},status):null);
    await assert.rejects(()=>mobile.continueMobileGuild(),/Member service unavailable|member sign-in|update/i);
    assert.equal(h.api.selectedOrigin(),'');
    assert.equal(h.api.sessionFor(nodeId),null);
    assert.equal(h.localStorage.getItem(stateKey),JSON.stringify(foundingState));
    h.setFailure(null);
    assert.equal((await mobile.continueMobileGuild()).memberReady,true);
  }
});

test('a mismatched sign-in response never installs or selects an unrelated member session',async()=>{
  for(const wrong of [{origin:'https://other-guild.example'},{nodeId:'other-guild-a'},{userId:'cwres:other-person'}]){
    const h=fixture();h.setFailure(({url,options})=>{
      if(url.pathname!=='/api/ai/node/session'||options.method!=='POST')return null;
      const {userId}=JSON.parse(options.body);
      return h.response({ok:true,member:{nodeId,userId,seatClass:'community'},capacitySession:{origin,nodeId,userId,token:'bad-session',...wrong}});
    });
    await assert.rejects(()=>mobile.continueMobileGuild(),/does not match|mismatch|member session/i);
    assert.equal(h.api.selectedOrigin(),'');
    assert.equal(h.api.publicStatus().sessions.length,0);
  }
});

test('readiness requires a fresh server-confirmed member; failure preserves local setup for retry',async()=>{
  const h=fixture();h.setFailure(({url,options})=>url.pathname==='/api/ai/node/session'&&options.method!=='POST'?h.response({error:'Session expired'},401):null);
  await assert.rejects(()=>mobile.continueMobileGuild(),/Session expired/i);
  assert.equal(h.api.selectedOrigin(),'');
  assert.equal(h.api.sessionFor(nodeId),null);
  assert.equal(h.localStorage.getItem(stateKey),JSON.stringify(foundingState));
  h.setFailure(null);await mobile.continueMobileGuild();
  assert.equal(h.members.size,1);
});

test('a Guild changed during sign-in is not selected by a stale continuation',async()=>{
  const h=fixture();h.setFailure(({url,options})=>{
    if(url.pathname==='/api/ai/node/session'&&options.method==='POST')h.localStorage.setItem(stateKey,JSON.stringify({...foundingState,guildId:'replaced-guild'}));
    return null;
  });
  await assert.rejects(()=>mobile.continueMobileGuild(),/changed|different Guild/i);
  assert.equal(h.api.selectedOrigin(),'');
});

test('resident admission never re-enrolls a founded Pocket Guild under its logical starter-node identity',async()=>{
  const h=fixture();h.localStorage.setItem('civweave.host-steward.v1','1');
  const original={guildId,selectedRoute:'pocket-node',pocketNodeEnrolled:true};
  h.localStorage.setItem('civweave.guild-host-onboarding.v1',JSON.stringify(original));
  await h.api.ensureGuildHostOnboarding({origin,nodeId,userId:'cwres:fixture'});
  assert.equal(h.events.filter(row=>row.type==='civweave:guild-host-onboarding-unavailable').length,0,'An existing founded mobile Guild needs no replacement host onboarding.');
  assert.equal(h.localStorage.getItem('civweave.guild-host-onboarding.v1'),JSON.stringify(original));
});

const controller=[...installer.matchAll(/<script>\s*([\s\S]*?)\s*<\/script>/g)].map(match=>match[1]).find(source=>source.includes("const card=q('guild-setup-card')"));
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function setupDOM(t,{saved=foundingState,api={},clipboardWrite=async()=>{},path='/app/index.html?manage=1'}={}){
  const dom=new JSDOM(installer,{url:'https://civweave.example'+path,runScripts:'outside-only'});t.after(()=>dom.window.close());
  const {document,localStorage,location}=dom.window;
  if(saved)localStorage.setItem(stateKey,JSON.stringify(saved));
  let navigated=null;
  const context={document,localStorage,URL,URLSearchParams,navigator:{clipboard:{writeText:clipboardWrite}},addEventListener:dom.window.addEventListener.bind(dom.window),
    CivweaveMobileGuildCreateV1:{prepareCloudflareEdge:()=>saved,...api},location:{origin:location.origin,search:location.search,hash:location.hash,assign:value=>{navigated=value},replace:value=>{navigated=value}}};
  const gate=[...installer.matchAll(/<script>\s*([\s\S]*?)\s*<\/script>/g)].map(match=>match[1]).find(source=>source.includes("browser-first-threshold-v1"));
  vm.runInNewContext(gate,context);vm.runInNewContext(controller,context);
  return {document,localStorage,q:id=>document.getElementById(id),navigated:()=>navigated};
}

test('paired phone opens the saved Guild card first, without exposing earlier steps or signing in automatically',async t=>{
  let attempts=0;
  const h=setupDOM(t,{api:{continueMobileGuild:async()=>{attempts++;if(attempts===1)throw Error('Unavailable');return {memberReady:true}}}});
  await settle();const {q,document}=h;
  const card=q('guild-setup-card'),enter=q('continue-mobile-guild');
  assert.equal(document.documentElement.dataset.guildFocus,'true');
  assert.equal(card.parentNode.firstElementChild,card);
  assert.equal(card.dataset.guildState,'paired');
  assert.equal(q('guild-host-title').textContent,foundingState.displayName);
  assert.equal(q('mobile-guild-create').hidden,true);
  assert.equal(q('mobile-guild-cloud-step').hidden,true);
  assert.equal(q('mobile-guild-member-step').hidden,false);
  assert.equal(card.querySelector('details.guild-tools').open,false);
  assert.match(enter.textContent,/Enter Guild/);
  assert.equal(attempts,0);
  enter.click();await settle();
  assert.equal(h.navigated(),null);assert.equal(enter.disabled,false);
  assert.match(q('mobile-guild-member-status').textContent,/still saved/);
  assert.equal(h.localStorage.getItem(stateKey),JSON.stringify(foundingState));
  enter.click();await settle();
  assert.equal(attempts,2);
  const destination=new URL(h.navigated(),'https://civweave.example');
  assert.equal(destination.pathname,'/app/persistent-system-shell-v1.html');
  assert.equal(destination.searchParams.get('nativePage'),'guild-quests');
});

test('fresh and local states show only the next action; pairing returns to Enter Guild',async t=>{
  const local={...foundingState,cloudAttached:false,cloudPairingCode:'synthetic-code',deployUrl:'https://deploy.example'};
  const h=setupDOM(t,{saved:null,path:'/app/index.html#mobile-guild-create',api:{
    createMobileGuild:async input=>{assert.equal(input.displayName,'Test Guild');return local},
    attachCloudflareEdge:async ({primaryOrigin})=>{assert.equal(primaryOrigin,origin);return foundingState}
  }});
  const {q,document}=h;await settle();
  const card=q('guild-setup-card');
  assert.equal(card.dataset.guildState,'new');assert.equal(q('mobile-guild-create').hidden,false);
  assert.equal(q('mobile-guild-member-step').hidden,true);assert.equal(q('open-mobile-guild-cloud').hidden,true);
  q('mobile-guild-name').value='Test Guild';
  q('mobile-guild-create').dispatchEvent(new document.defaultView.Event('submit',{cancelable:true}));await settle();
  assert.equal(card.dataset.guildState,'local');assert.equal(q('mobile-guild-create').hidden,true);
  assert.equal(q('mobile-guild-cloud-step').hidden,true);
  q('open-mobile-guild-cloud').click();
  assert.equal(q('mobile-guild-cloud-step').hidden,false);
  const deploy=q('deploy-mobile-guild-edge');
  assert.equal(deploy.getAttribute('href'),local.deployUrl);
  assert.match(deploy.textContent,/Create repo & deploy/);
  assert.match(q('mobile-guild-deploy-instructions').textContent,/Choose GitHub/i);
  const fork=q('fork-mobile-guild-edge');
  assert.equal(fork.href,'https://github.com/cerbanimo-dev/Civweave/fork');
  assert.equal(fork.closest('details').open,false);
  assert.equal(q('mobile-guild-pairing-code').textContent,'');
  q('back-mobile-guild-cloud').click();
  assert.equal(q('mobile-guild-cloud-step').hidden,true);
  q('open-mobile-guild-cloud').click();q('mobile-guild-edge-origin').value=origin;
  q('attach-mobile-guild-edge').click();await settle();
  assert.equal(card.dataset.guildState,'paired');assert.equal(q('mobile-guild-cloud-step').hidden,true);
  assert.equal(q('mobile-guild-member-step').hidden,false);
});

test('Connect highlights the next suggested step without treating a Cloudflare click as a deployment',async t=>{
  const saved={...foundingState,cloudAttached:false,cloudPairingCode:'only-a-fixture',deployUrl:'https://deploy.example'};
  const copied=[];let pairAttempts=0;
  const {q,document,localStorage}=setupDOM(t,{saved,clipboardWrite:async value=>copied.push(value),api:{attachCloudflareEdge:async()=>{pairAttempts++;throw Error('fixture network failure')}}});
  await settle();
  const cloud=q('mobile-guild-cloud-step');
  q('open-mobile-guild-cloud').click();
  assert.equal(cloud.dataset.cloudNext,'copy');
  assert.equal(cloud.querySelector('[aria-current="step"]').dataset.cloudStep,'copy');
  q('copy-mobile-guild-pairing-code').click();await settle();
  assert.deepEqual(copied,['only-a-fixture']);
  assert.equal(cloud.dataset.cloudNext,'deploy');
  const deployment=q('deploy-mobile-guild-edge');
  deployment.addEventListener('click',event=>event.preventDefault());
  deployment.click();
  assert.equal(cloud.dataset.cloudNext,'url');
  assert.equal(pairAttempts,0);
  assert.equal(localStorage.getItem(stateKey),JSON.stringify(saved));
  assert.equal(q('mobile-guild-pairing-code').textContent,'');
  assert.doesNotMatch(q('guild-connect-next').textContent,/only-a-fixture|paired|online/i);
  q('mobile-guild-edge-origin').value=origin;
  q('mobile-guild-edge-origin').dispatchEvent(new document.defaultView.Event('input',{bubbles:true}));
  assert.equal(cloud.dataset.cloudNext,'url');
  q('attach-mobile-guild-edge').click();await settle();
  assert.equal(pairAttempts,1);
  assert.equal(q('guild-setup-card').dataset.guildState,'local');
  assert.equal(q('attach-mobile-guild-edge').disabled,false);
  assert.equal(localStorage.getItem(stateKey),JSON.stringify(saved));
});

test('an unreadable saved Guild never falls back to a fresh creation form',async t=>{
  const h=setupDOM(t,{api:{prepareCloudflareEdge:()=>{throw Error('Temporary error')}}});await settle();
  assert.equal(h.q('guild-setup-card').dataset.guildState,'unavailable');
  assert.equal(h.q('mobile-guild-create').hidden,true);
  assert.equal(h.q('retry-mobile-guild').hidden,false);
  assert.equal(h.localStorage.getItem(stateKey),JSON.stringify(foundingState));
});
