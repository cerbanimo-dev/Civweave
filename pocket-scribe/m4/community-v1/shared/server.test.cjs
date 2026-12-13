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
 assert.equal((await command(eve,'acceptInvite',{code:invite,accept:true})).status,404);
 assert.equal((await good(call('invite-preview',{code:invite},bob))).name,'Local Fellowship');
 assert.equal((await command(bob,'acceptInvite',{code:invite,accept:false})).status,400);
 await good(command(bob,'acceptInvite',{code:invite,accept:true}));
 assert.equal((await command(bob,'acceptInvite',{code:invite,accept:true})).status,404);
 assert.equal((await command(bob,'invite',{fellowship:f,username:'eve'})).status,403);
 const ci=(await good(command(alice,'invite',{fellowship:f,username:'cara'}))).code;await good(command(cara,'acceptInvite',{code:ci,accept:true}));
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
 await stop();await start();
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships[0].commitments[0].status,'confirmed');
 await good(command(alice,'revokeMember',{fellowship:f,userId:bobId,confirm:true}));
 assert.equal((await good(call('snapshot',undefined,bob))).fellowships.length,0);
 await good(call('logout',{},bob));assert.equal((await call('snapshot',undefined,bob)).status,401);
 }finally{await stop();rmSync(dir,{recursive:true,force:true});}
});
