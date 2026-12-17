import test from 'node:test';
import assert from 'node:assert/strict';
import {PassportPairing,claimMessage,redeemMessage,deviceMessage} from './passport-device-pairing-v1.mjs';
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

test('device-scoped identity proof, single-use challenge and account-authorized revocation',async()=>{
 const s=new PassportPairing(new Storage()),d=await device(),other=await device(),a='hubacct:source',p=await s.create(a,'passport:old');
 const c=await s.claim(p.code,'passport:new',d.key,await d.sign(claimMessage(p.code,'passport:new')));
 await s.approve(p.code,a,'passport:old',c.confirmation);
 const q=await s.receivingChallenge(p.code);
 const linked=await s.redeem(p.code,await d.sign(redeemMessage(q.challenge,q.targetPassportId)));
 assert.equal((await s.list(a))[0].deviceId,linked.deviceId);
 assert.equal((await s.list('hubacct:other')).length,0);
 const ch=await s.beginDeviceAuth(linked.deviceId),msg=deviceMessage(ch.challenge,linked.deviceId);
 await assert.rejects(s.finishDeviceAuth(linked.deviceId,ch.challengeId,await other.sign(msg)),/proof failed/i);
 const sig=await d.sign(msg);
 const verified=await s.finishDeviceAuth(linked.deviceId,ch.challengeId,sig);
 assert.equal(verified.scope,'passport-device-identity');assert.equal(verified.accountId,a);
 await assert.rejects(s.finishDeviceAuth(linked.deviceId,ch.challengeId,sig),/challenge/);
 await assert.rejects(s.revoke('hubacct:other',linked.deviceId),/unavailable/);
 const pending=await s.beginDeviceAuth(linked.deviceId);
 await s.revoke(a,linked.deviceId);
 await assert.rejects(s.finishDeviceAuth(linked.deviceId,pending.challengeId,await d.sign(deviceMessage(pending.challenge,linked.deviceId))),/revoked/);
 await assert.rejects(s.beginDeviceAuth(linked.deviceId),/revoked/);
 assert.notEqual((await s.list(a))[0].revokedAt,null);
 const p2=await s.create('hubacct:other','passport:another');
 const c2=await s.claim(p2.code,'passport:new',d.key,await d.sign(claimMessage(p2.code,'passport:new')));
 await s.approve(p2.code,'hubacct:other','passport:another',c2.confirmation);
 const q2=await s.receivingChallenge(p2.code);
 await assert.rejects(s.redeem(p2.code,await d.sign(redeemMessage(q2.challenge,q2.targetPassportId))),/already linked/);
});
