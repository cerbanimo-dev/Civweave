import test from 'node:test';
import assert from 'node:assert/strict';
import {PassportPairing,claimMessage,redeemMessage} from './passport-device-pairing-v1.mjs';
class Storage {
 map=new Map();queue=Promise.resolve();
 async get(k){return this.map.get(k);}
 async put(k,v){this.map.set(k,structuredClone(v));}
 async delete(k){this.map.delete(k);}
 transaction(fn){const p=this.queue.then(()=>fn(this));this.queue=p.catch(()=>{});return p;}
}
const enc=new TextEncoder();
async function device(){const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);return {key:await crypto.subtle.exportKey('jwk',keys.publicKey),sign:async message=>Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,enc.encode(message))).toString('base64url')};}
test('proof, source approval, replay and concurrent redemption',async()=>{
 const s=new PassportPairing(new Storage()),d=await device(),other=await device();
 const p=await s.create('hubacct:source','passport:old');
 await assert.rejects(s.claim(p.code,'passport:new',d.key,await other.sign(claimMessage(p.code,'passport:new'))),/proof failed/i);
 const c=await s.claim(p.code,'passport:new',d.key,await d.sign(claimMessage(p.code,'passport:new')));
 await assert.rejects(s.receivingChallenge(p.code),/not approved/);
 await assert.rejects(s.approve(p.code,'hubacct:other','passport:old',c.confirmation),/Wrong/);
 await assert.rejects(s.approve(p.code,'hubacct:source','passport:old','wrong'),/confirmation/);
 await s.approve(p.code,'hubacct:source','passport:old',c.confirmation);
 const q=await s.receivingChallenge(p.code),sig=await d.sign(redeemMessage(q.challenge,q.targetPassportId));
 await assert.rejects(s.redeem(p.code,await other.sign(redeemMessage(q.challenge,q.targetPassportId))),/proof failed/i);
 const out=await Promise.allSettled([s.redeem(p.code,sig),s.redeem(p.code,sig)]);
 assert.equal(out.filter(x=>x.status==='fulfilled').length,1);assert.equal(out.find(x=>x.status==='fulfilled').value.accountId,'hubacct:source');
 await assert.rejects(s.redeem(p.code,sig),/expired or invalid/);
});
test('expiry and cancellation fail closed',async()=>{
 let now=100;const s=new PassportPairing(new Storage(),()=>now),d=await device(),p=await s.create('hubacct:source','passport:old');now=p.expiresAt;
 await assert.rejects(s.claim(p.code,'passport:new',d.key,await d.sign(claimMessage(p.code,'passport:new'))),/expired/);
 const p2=await s.create('hubacct:source','passport:old');await s.cancel(p2.code,'hubacct:source','passport:old');
 await assert.rejects(s.inspect(p2.code,'hubacct:source','passport:old'),/invalid/);
});
