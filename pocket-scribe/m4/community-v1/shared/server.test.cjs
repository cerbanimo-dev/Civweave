'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createApp}=require('./server.cjs');
test('two separate authenticated people: Fellowship, Need, agreement, independent confirmation and restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'koh-community-')),dbPath=join(dir,'test.sqlite');
 const origin='http://127.0.0.1:8787';let app,base;
 async function start(){app=createApp({dbPath,origin,joinCode:'local-test-code'});await new Promise(r=>app.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+app.address().port;}
 async function stop(){if(app?.listening)await new Promise(r=>app.close(r));}
 async function call(route,body,cookie,opts={}){const headers={};if(cookie)headers.Cookie=cookie;if(body!==undefined){headers.Origin=opts.origin||origin;headers['Content-Type']='application/json';}const r=await fetch(base+'/api/'+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const command=(cookie,action,payload,requestId=randomUUID())=>call('command',{action,payload,requestId},cookie);
 const good=async p=>{const r=await p;assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 try{await start();
 const accounts={};for(const name of ['alice','bob','eve','cara']){const r=await call('register',{username:name,name,password:'A-long-test-password-'+name,joinCode:'local-test-code'});assert.equal(r.status,200,JSON.stringify(r.body));accounts[name]=r.cookie;}
 const {alice,bob,eve,cara}=accounts;
 assert.equal((await call('snapshot')).status,401);
 assert.equal((await call('login',{username:'alice',password:'wrong-password-here'})).status,401);
 assert.equal((await call('command',{action:'createFellowship',payload:{name:'x',covenant:'x',accept:true},requestId:randomUUID()},alice,{origin:'https://evil.invalid'})).status,403);
 const f=(await good(command(alice,'createFellowship',{name:'Local Fellowship',covenant:'Care freely and protect privacy',accept:true}))).id;
 const invite=(await good(command(alice,'invite',{fellowship:f,username:'bob'}))).code;
 assert.equal((await call('invite-preview',{code:invite},eve)).status,404);
 assert.equal((await command(eve,'acceptInvite',{code:invite,accept:true,covenant:'Care freely and protect privacy'})).status,404);
 assert.equal((await good(call('invite-preview',{code:invite},bob))).name,'Local Fellowship');
 assert.equal((await command(bob,'acceptInvite',{code:invite,accept:false})).status,400);
 await good(command(bob,'acceptInvite',{code:invite,accept:true,covenant:'Care freely and protect privacy'}));
 assert.equal((await command(bob,'acceptInvite',{code:invite,accept:true,covenant:'Care freely and protect privacy'})).status,404);
 assert.equal((await command(bob,'invite',{fellowship:f,username:'eve'})).status,403);
 const ci=(await good(command(alice,'invite',{fellowship:f,username:'cara'}))).code;await good(command(cara,'acceptInvite',{code:ci,accept:true,covenant:'Care freely and protect privacy'}));
 assert.equal((await good(call('snapshot',undefined,eve))).fellowships.length,0);
 const payload={fellowship:f,kind:'service',title:'Repair',detail:'Repair table',mode:'paid',terms:'$100; materials separate',share:true},rid=randomUUID();
 assert.equal((await command(alice,'post',{...payload,terms:''})).status,400);
 assert.equal((await command(alice,'post',{...payload,share:false})).status,400);
 assert.equal((await command(eve,'post',payload)).status,404);
 const aliceId=(await good(call('snapshot',undefined,alice))).user.id;
 assert.equal((await call('command',{action:'post',payload,requestId:randomUUID(),expectedActor:aliceId},bob)).status,403);
 const n=(await good(command(alice,'post',payload,rid))).id;
 assert.equal((await good(command(alice,'post',payload,rid))).id,n);
 assert.equal((await command(alice,'post',{...payload,title:'changed'},rid)).status,409);
 assert.equal((await command(alice,'propose',{needId:n,accept:true})).status,409);
 assert.equal((await command(eve,'propose',{needId:n,accept:true})).status,404);
 const c=(await good(command(bob,'propose',{needId:n,accept:true}))).id;
 const other=(await good(command(cara,'propose',{needId:n,accept:true}))).id;
 assert.equal((await command(bob,'accept',{commitmentId:c,accept:true})).status,409);
 await good(command(alice,'accept',{commitmentId:c,accept:true}));
 assert.equal((await command(alice,'accept',{commitmentId:other,accept:true})).status,409);
 assert.equal((await command(alice,'close',{needId:n,confirm:true})).status,409);
 const b=(await good(call('snapshot',undefined,bob))).fellowships[0];
 assert.equal(b.commitments[0].terms,payload.terms);assert.equal(b.commitments.length,1);
 const bobId=(await good(call('snapshot',undefined,bob))).user.id;
 assert.equal((await command(alice,'revokeMember',{fellowship:f,userId:bobId,confirm:true})).status,409);
 await good(command(bob,'report',{commitmentId:c,note:'Repair finished'}));
 assert.equal((await command(bob,'confirm',{commitmentId:c,note:'self confirmation'})).status,409);
 assert.equal((await command(cara,'confirm',{commitmentId:c,note:'unrelated'})).status,403);
 await good(command(alice,'confirm',{commitmentId:c,note:'Table checked'}));
 assert.equal((await good(call('snapshot',undefined,alice))).fellowships[0].needs[0].status,'fulfilled');

 const caraId=(await good(call('snapshot',undefined,cara))).user.id;
 const witness=(await good(command(alice,'requestWitness',{commitmentId:c,userId:caraId,summary:'Repair finished',confirm:true}))).id;
 assert.equal((await good(call('snapshot',undefined,cara))).fellowships[0].witnesses.length,0);
 assert.equal((await command(alice,'approveWitness',{witnessId:witness,summary:'Repair finished',confirm:true})).status,403);
 await good(command(bob,'approveWitness',{witnessId:witness,summary:'Repair finished',confirm:true}));
 assert.equal((await good(call('snapshot',undefined,cara))).fellowships[0].witnesses.length,1);
 assert.equal((await command(bob,'attestWitness',{witnessId:witness,note:'Observed',confirm:true})).status,403);
 await good(command(cara,'attestWitness',{witnessId:witness,note:'I saw the repaired table',confirm:true}));
 const role=(await good(command(alice,'offerRole',{fellowship:f,userId:caraId,scope:'moderation-review',purpose:'Review concerns',days:7,confirm:true}))).id;
 const concern=(await good(command(bob,'reportConcern',{fellowship:f,detail:'A concern',confirm:true}))).id;
 assert.equal((await good(call('snapshot',undefined,cara))).fellowships[0].moderation.length,0);
 await good(command(cara,'acceptRole',{roleId:role,confirm:true}));
 assert.equal((await good(call('snapshot',undefined,cara))).fellowships[0].moderation.length,1);
 await good(command(cara,'resolveConcern',{caseId:concern,note:'Review recorded',confirm:true}));
 await good(command(alice,'revokeRole',{roleId:role,confirm:true}));
 assert.equal((await good(call('snapshot',undefined,cara))).fellowships[0].moderation.length,0);
 const revision='Care freely; protect privacy and consent';
 const cv=(await good(command(alice,'proposeCovenant',{fellowship:f,body:revision,confirm:true}))).id;
 await good(command(bob,'voteCovenant',{proposalId:cv,body:revision,decision:'accept',confirm:true}));
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships[0].covenant,'Care freely and protect privacy');
 await good(command(cara,'voteCovenant',{proposalId:cv,body:revision,decision:'accept',confirm:true}));
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships[0].covenant,revision);
 const n2=(await good(command(alice,'post',{...payload,title:'Second repair'}))).id;
 const c2=(await good(command(bob,'propose',{needId:n2,accept:true}))).id;
 await good(command(alice,'accept',{commitmentId:c2,accept:true}));
 assert.equal((await command(bob,'release',{commitmentId:c2,note:'Cancel'})).status,409);
 const j=(await good(command(bob,'proposeJubilee',{commitmentId:c2,kind:'release',note:'Mutually release future work; existing payment rights unchanged',confirm:true}))).id;
 assert.equal((await command(bob,'decideJubilee',{reviewId:j,note:'Mutually release future work; existing payment rights unchanged',decision:'accept',confirm:true})).status,403);
 await good(command(alice,'decideJubilee',{reviewId:j,note:'Mutually release future work; existing payment rights unchanged',decision:'accept',confirm:true}));
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships[0].commitments.find(x=>x.id===c2).status,'released');
 await stop();await start();
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships[0].commitments.find(x=>x.id===c).status,'confirmed');
 await good(command(alice,'revokeMember',{fellowship:f,userId:bobId,confirm:true}));
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships.length,0);
 await good(call('logout',{},bob));assert.equal((await call('snapshot',undefined,bob)).status,401);
 }finally{await stop();rmSync(dir,{recursive:true,force:true});}
});

test('organiser coordination is scoped to the owner and exposes no notes or rewards',()=>{
 const {community}=require('./server.cjs'),s=community(':memory:');
 try{
 const account=username=>s.identify(s.register({username,name:username,password:'long-test-password'})).id;
 const a=account('owner'),b=account('helper'),c=account('member'),d=account('outsider');
 const cmd=(u,action,payload)=>s.command(u,{action,payload,requestId:randomUUID()});
 const f=cmd(a,'createFellowship',{name:'Fellowship',covenant:'Serve freely',accept:true}).id;
 for(const [u,username] of [[b,'helper'],[c,'member']]){
  const inv=cmd(a,'invite',{fellowship:f,username}).code;cmd(u,'acceptInvite',{code:inv,covenant:'Serve freely',accept:true});
 }
 const n=cmd(c,'post',{fellowship:f,kind:'need',title:'Groceries',detail:'Private detail',share:true}).id;
 const commitment=cmd(b,'propose',{needId:n,accept:true}).id;cmd(c,'accept',{commitmentId:commitment,accept:true});
 const row=s.snapshot(a)[0].organiserService[0];assert.equal(row.helper,b);assert.equal(row.status,'active');
 assert.deepEqual(Object.keys(row).sort(),['helper','id','need_id','status','title','updated']);
 assert.deepEqual(s.snapshot(b)[0].organiserService,[]);assert.deepEqual(s.snapshot(c)[0].organiserService,[]);assert.deepEqual(s.snapshot(d),[]);
 }finally{s.close();}
});

test('founding Fellowship is reserved, claimed once by an authenticated consenting founder, and survives restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'koh-founding-')),dbPath=join(dir,'test.sqlite');
 const origin='http://127.0.0.1:8787',founderCode='test-owner-secret-1234567890',name='Kingdom of Heaven — Watertown';
 let app,base;
 async function start(){app=createApp({dbPath,origin,founderCode});await new Promise(r=>app.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+app.address().port;}
 async function stop(){if(app?.listening)await new Promise(r=>app.close(r));}
 async function call(route,body,cookie){const headers={};if(cookie)headers.Cookie=cookie;if(body!==undefined){headers.Origin=origin;headers['Content-Type']='application/json';}const r=await fetch(base+'/api/'+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const command=(cookie,action,payload,requestId=randomUUID())=>call('command',{action,payload,requestId},cookie);
 try{await start();
  const founder=(await call('register',{username:'founder',name:'Founder',password:'a-test-password-1234'})).cookie;
  const other=(await call('register',{username:'other',name:'Other',password:'a-test-password-5678'})).cookie;
  const payload={covenant:'Care freely, protect privacy, and serve without coercion.',accept:true,founderCode};
  assert.equal((await call('snapshot',undefined,founder)).body.founding.available,true);
  assert.equal((await command(undefined,'foundWatertown',payload)).status,401);
  assert.equal((await command(other,'createFellowship',{name:name.toUpperCase(),covenant:payload.covenant,accept:true})).status,403);
  assert.equal((await command(other,'foundWatertown',{...payload,founderCode:'incorrect'})).status,403);
  assert.equal((await command(founder,'foundWatertown',{...payload,accept:false})).status,400);
  const requestId=randomUUID(),created=await command(founder,'foundWatertown',payload,requestId);
  assert.equal(created.status,200,JSON.stringify(created.body));assert.ok(created.body.id);
  assert.deepEqual((await command(founder,'foundWatertown',payload,requestId)).body,created.body);
  assert.equal((await command(other,'foundWatertown',payload)).status,409);
  assert.equal((await call('snapshot',undefined,other)).body.fellowships.length,0);
  await stop();await start();
  const snap=(await call('snapshot',undefined,founder)).body;
  assert.equal(snap.founding.available,false);assert.equal(snap.fellowships.length,1);
  assert.equal(snap.fellowships[0].name,name);assert.equal(snap.fellowships[0].role,'owner');
  assert.equal(snap.fellowships[0].covenant,payload.covenant);
  assert.equal(JSON.stringify(snap).includes(founderCode),false);
 }finally{await stop();rmSync(dir,{recursive:true,force:true});}
});
