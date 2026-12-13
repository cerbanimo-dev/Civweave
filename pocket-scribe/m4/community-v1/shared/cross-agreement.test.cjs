'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {community}=require('./server.cjs'),cross=require('./cross-agreement.cjs'),fed=require('./federation.cjs');
test('two independent databases, reciprocal agreements, exact terms, duplicate and authority boundaries',async()=>{
 const config=(localNode,peer)=>({localNode,peer,fingerprint:'pinned-'+peer,label:peer});
 const A=community(':memory:',{federation:config('cw:a','cw:b')}),B=community(':memory:',{federation:config('cw:b','cw:a')});
 try{
 const account=(s,username)=>s.identify(s.register({username,name:'private '+username,password:'a-long-test-password'})).id;
 const alice=account(A,'alice'),bob=account(B,'bob'),eve=account(B,'eve');
 const cmd=(s,a,action,payload)=>s.command(a,{action,payload,requestId:randomUUID()});
 const f=cmd(A,alice,'createFellowship',{name:'private fellowship',covenant:'private faith',accept:true}).id;
 const n=cmd(A,alice,'post',{fellowship:f,kind:'service',title:'private title',detail:'private detail',mode:'paid',terms:'$100',share:true}).id;
 const share=cmd(A,alice,'publishFederation',{needId:n,peer:'cw:b',fingerprint:'pinned-cw:b',title:'Repair',summary:'Fix table',terms:'$100',confirm:true}).id;
 const events=[],pump=async(s,d,origin)=>{const outcome=await s.dispatchBridge({send:async p=>{assert.ok(cross.validate(p)||fed.validate(p));assert.ok(!JSON.stringify(p).includes('private'));const e={schema:'civweave.federated-event.v1',kind:p.schema,origin,visibility:'federated',payload:p};events.push(e);d.ingestBridge([e,e]);return 'event:'+randomUUID();}});assert.equal(outcome.status,'acknowledged');};
 await pump(A,B,'cw:a');assert.equal(B.crossSnapshot(bob).inbox[0].objectId,share);
 assert.throws(()=>cmd(B,bob,'crossPropose',{shareId:share,title:'Repair',summary:'Fix table',terms:null,statement:'I can help',confirm:true}));
 const agreement=cmd(B,bob,'crossPropose',{shareId:share,title:'Repair',summary:'Fix table',terms:'$100',statement:'I can help',confirm:true}).id;
 assert.equal(B.crossSnapshot(eve).agreements.length,0);await pump(B,A,'cw:b');
 assert.equal(A.crossSnapshot(alice).agreements[0].status,'proposed');
 const base={agreementId:agreement,terms:'$100',confirm:true};
 assert.throws(()=>cmd(B,bob,'crossAccept',{...base,statement:'I accept'}));
 cmd(A,alice,'crossAccept',{...base,statement:'Agreed'});assert.equal(A.snapshot(alice)[0].needs[0].status,'committed');
 await pump(A,B,'cw:a');await pump(A,B,'cw:a');assert.equal(B.crossSnapshot(bob).inbox.length,0);
 assert.equal(B.crossSnapshot(bob).agreements[0].status,'accepted');
 assert.throws(()=>cmd(B,eve,'crossReport',{...base,statement:'I did it'}));
 cmd(B,bob,'crossReport',{...base,statement:'Table fixed'});await pump(B,A,'cw:b');
 assert.throws(()=>cmd(B,bob,'crossConfirm',{...base,statement:'Self confirmation'}));
 cmd(A,alice,'crossConfirm',{...base,statement:'Checked the table'});await pump(A,B,'cw:a');
 assert.equal(B.crossSnapshot(bob).agreements[0].status,'confirmed');assert.equal(A.snapshot(alice)[0].needs[0].status,'fulfilled');
 assert.equal(B.ingestBridge(events),0);assert.equal(B.crossSnapshot(bob).agreements[0].history.length,4);
 }finally{A.close();B.close();}
});
