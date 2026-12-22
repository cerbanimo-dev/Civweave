'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {community}=require('./server.cjs'),{gateway,packet,validate,project,KIND}=require('./federation.cjs');
const cfg={peer:'cw:trusted-peer',fingerprint:'pinned-fingerprint',label:'Trusted Guild node',adminToken:'test-token-that-is-long-enough',origin:'http://127.0.0.1:8787'};
test('consent, neutral projection, delivery acknowledgment, automatic withdrawal and retry',async()=>{
 const s=community(':memory:',{federation:cfg});try{
 const actor=s.identify(s.register({username:'alice',name:'Private Alice',password:'long-test-password'})).id;
 const other=s.identify(s.register({username:'bob',name:'Private Bob',password:'long-test-password'})).id;
 const cmd=(a,action,payload)=>s.command(a,{action,payload,requestId:randomUUID()});
 const fid=cmd(actor,'createFellowship',{name:'Private Fellowship',covenant:'Private covenant',accept:true}).id;
 const i=cmd(actor,'invite',{fellowship:fid,username:'bob'}).code;cmd(other,'acceptInvite',{code:i,covenant:'Private covenant',accept:true});
 const n=cmd(actor,'post',{fellowship:fid,kind:'service',mode:'voluntary',title:'Private title',detail:'Private detail',terms:null,share:true}).id;
 const payload={needId:n,peer:cfg.peer,fingerprint:cfg.fingerprint,title:'Table repair',summary:'Repair needed',terms:null,confirm:true};
 assert.throws(()=>cmd(other,'publishFederation',payload));assert.throws(()=>cmd(actor,'publishFederation',{...payload,peer:'cw:wrong'}));assert.throws(()=>cmd(actor,'publishFederation',{...payload,terms:'$100'}));assert.throws(()=>cmd(actor,'publishFederation',{...payload,confirm:false}));
 const paid=cmd(actor,'post',{fellowship:fid,kind:'service',mode:'paid',title:'Paid work',detail:'Paid work',terms:'$100',share:true}).id;
 assert.throws(()=>cmd(actor,'publishFederation',{...payload,needId:paid,terms:'$100'}),/voluntary mutual aid/);
 const share=cmd(actor,'publishFederation',payload).id;assert.equal(s.snapshot(actor)[0].shares[0].delivery,'pending');assert.equal(s.snapshot(other)[0].shares.length,0);
 let published;const ok={send:async p=>{published=p;return 'event:accepted';}};
 assert.equal((await s.dispatchBridge(ok)).status,'acknowledged');assert.equal(s.snapshot(actor)[0].shares[0].delivery,'acknowledged');assert.ok(validate(published));assert.ok(!JSON.stringify(published).includes('Private'));assert.equal(published.objectId,share);assert.equal(published.terms,null);
 const c=cmd(other,'propose',{needId:n,accept:true}).id;cmd(actor,'accept',{commitmentId:c,accept:true});
 assert.equal(s.snapshot(actor)[0].shares[0].desired,'withdraw');let withdrawn;
 assert.equal((await s.dispatchBridge({send:async p=>{withdrawn=p;return 'event:withdrawn';}})).status,'acknowledged');assert.equal(withdrawn.revision,2);
 const event=p=>({schema:'civweave.federated-event.v1',origin:'cw:kingdom',kind:KIND,visibility:'federated',payload:p});
 const opts={sender:'cw:kingdom',recipient:cfg.peer};const rows=project([event(withdrawn),event(published),event(published)],opts);assert.deepEqual(rows,[{objectId:share,revision:2,withdrawn:true}]);assert.equal(project([event({...published,recipient:'cw:wrong'})],opts).length,0);assert.equal(project([event({...published,privateField:'secret'})],opts).length,0);
 const n2=cmd(actor,'post',{fellowship:fid,kind:'need',title:'Food',detail:'Private detail',share:true}).id;cmd(actor,'publishFederation',{...payload,needId:n2,terms:null});
 assert.equal((await s.dispatchBridge({send:async()=>{throw Error('no ack');}})).status,'retry-pending');assert.equal(s.snapshot(actor)[0].shares.find(x=>x.need_id===n2).delivery,'pending');
 }finally{s.close();}
});
test('transport requires exact pinned trusted target and explicit accepted delivery',async()=>{
 const p=packet({id:randomUUID(),peer:cfg.peer,kind:'need',title:'Food',summary:'Groceries',mode:'mutual-aid',terms:null},'publish');
 let calls=[],accepted=false,trust=true;
 const mock=async(url,opt)=>{calls.push({url,opt});return {ok:true,json:async()=>url.endsWith('/peers')?{peers:[{nodeId:cfg.peer,keyFingerprint:trust?cfg.fingerprint:'wrong',status:'trusted'}]}:{ok:accepted,event:{id:'event:receipt'},deliveries:[{nodeId:cfg.peer,ok:accepted,accepted}]}}};
 const g=gateway(cfg,mock);await assert.rejects(g.send(p),/acknowledge/);accepted=true;assert.equal(await g.send(p),'event:receipt');
 const body=JSON.parse(calls.at(-1).opt.body);assert.deepEqual(body.targets,[cfg.peer]);assert.equal(body.visibility,'federated');trust=false;await assert.rejects(g.send(p),/trusted/);assert.equal(calls.at(-1).url,cfg.origin+'/api/federation/peers');
});
