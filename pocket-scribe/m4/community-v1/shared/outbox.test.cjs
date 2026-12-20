'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {webcrypto,randomUUID}=require('node:crypto');const factory=require('./outbox.js');
test('encrypted outbox persists, binds account and request, rejects wrong password and conflicting replay',async()=>{
 const map=new Map(),storage={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const actor=randomUUID(),other=randomUUID(),id=randomUUID(),pass='a different long passphrase';
 const command={action:'post',payload:{title:'private draft'},requestId:id,expectedActor:actor};
 let q=factory(storage,webcrypto);await q.put(actor,pass,command);assert.equal(map.size,1);assert.ok(![...map.values()][0].includes('private draft'));assert.deepEqual(q.ids(other),[]);
 q=factory(storage,webcrypto);assert.deepEqual(await q.get(actor,pass,id),command);await assert.rejects(q.get(actor,'wrong passphrase',id));await assert.rejects(q.put(other,pass,command));await assert.rejects(q.put(actor,pass,{...command,payload:{title:'changed'}}));await assert.rejects(q.put(actor,pass,{...command,action:'invite',requestId:randomUUID()}));q.remove(actor,id);assert.deepEqual(q.ids(actor),[]);
});
