// Canonical account-edge QR handshake and device-key authorization. No Guild credential or membership is issued here.
const enc=new TextEncoder(),TTL=5*60*1000;
const err=(status,message)=>Object.assign(new Error(message),{status});
const assert=(condition,status,message)=>{if(!condition)throw err(status,message);};
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const id=s=>typeof s==='string'&&/^[A-Za-z0-9:._-]{6,180}$/.test(s);
const codeValid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const keyValid=k=>k&&k.kty==='EC'&&k.crv==='P-256'&&/^[A-Za-z0-9_-]{43}$/.test(k.x||'')&&/^[A-Za-z0-9_-]{43}$/.test(k.y||'')&&!('d' in k);
const publicKey=k=>({kty:'EC',crv:'P-256',x:k.x,y:k.y});
export const claimMessage=(code,passportId)=>'civweave-passport-pair-claim-v1\n'+code+'\n'+passportId;
export const redeemMessage=(challenge,passportId)=>'civweave-passport-pair-redeem-v1\n'+challenge+'\n'+passportId;
export const deviceMessage=(challenge,deviceId)=>'civweave-passport-device-auth-v1\n'+challenge+'\n'+deviceId;
const deviceKey=id=>'passport-device-v1:'+id;
const deviceListKey=account=>'passport-devices-v1:'+account;
const authKey=id=>'passport-device-challenge-v1:'+id;
const aliasKey=id=>'passport-device-alias-v1:'+id;
async function proof(k,signature,message){
 assert(keyValid(k)&&typeof signature==='string'&&/^[A-Za-z0-9_-]{86}$/.test(signature),400,'Invalid device proof');
 try{const key=await crypto.subtle.importKey('jwk',publicKey(k),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),enc.encode(message)),403,'Device proof failed');}
 catch(e){if(e.status)throw e;throw err(403,'Device proof failed');}
}
export class PassportPairing {
 constructor(storage,now=()=>Date.now()){this.storage=storage;this.now=now;}
 async key(code){assert(codeValid(code),400,'Invalid pairing code');return 'passport-pair-v1:'+await digest(code);}
 check(r){assert(r&&r.expiresAt>this.now(),404,'Pairing expired or invalid');return r;}
 // Only called with account/passport IDs derived from a fresh verified passkey assertion.
 async create(accountId,sourcePassportId){
  assert(id(accountId)&&id(sourcePassportId),403,'Verified account required');
  const code=token(),key=await this.key(code),expiresAt=this.now()+TTL;
  await this.storage.put(key,{accountId,sourcePassportId,expiresAt,status:'open'});
  return {schema:'civweave.passport-pair.v1',code,expiresAt};
 }
 async claim(code,targetPassportId,jwk,signature){
  assert(id(targetPassportId),400,'Invalid receiving Passport');
  await proof(jwk,signature,claimMessage(code,targetPassportId));
  const key=await this.key(code),fingerprint=await digest(JSON.stringify(publicKey(jwk))),challenge=token();
  return this.storage.transaction(async tx=>{
   const r=this.check(await tx.get(key));assert(r.status==='open',409,'Pairing already claimed');
   assert(r.sourcePassportId!==targetPassportId,409,'Choose a different device Passport');
   const confirmation=fingerprint.slice(0,12).match(/.{4}/g).join('-');
   await tx.put(key,{...r,status:'claimed',targetPassportId,jwk:publicKey(jwk),fingerprint,challenge,confirmation});
   return {confirmation,expiresAt:r.expiresAt};
  });
 }
 async inspect(code,accountId,sourcePassportId){
  const r=this.check(await this.storage.get(await this.key(code)));
  assert(r.accountId===accountId&&r.sourcePassportId===sourcePassportId,403,'Wrong pairing owner');
  return {status:r.status,targetPassportId:r.targetPassportId||null,confirmation:r.confirmation||null,expiresAt:r.expiresAt};
 }
 async approve(code,accountId,sourcePassportId,confirmation){
  const key=await this.key(code);
  return this.storage.transaction(async tx=>{
   const r=this.check(await tx.get(key));assert(r.accountId===accountId&&r.sourcePassportId===sourcePassportId,403,'Wrong pairing owner');
   assert(r.status==='claimed'&&r.confirmation===confirmation,409,'Review the receiving device confirmation first');
   await tx.put(key,{...r,status:'approved'});return {approved:true,expiresAt:r.expiresAt};
  });
 }
 async receivingChallenge(code){
  const r=this.check(await this.storage.get(await this.key(code)));assert(r.status==='approved',409,'Pairing not approved');return {challenge:r.challenge,targetPassportId:r.targetPassportId};
 }
 async redeem(code,signature){
  const key=await this.key(code),r=this.check(await this.storage.get(key));assert(r.status==='approved',409,'Pairing not approved');
  const deviceId='device:'+token();
  await proof(r.jwk,signature,redeemMessage(r.challenge,r.targetPassportId));
  return this.storage.transaction(async tx=>{
   const current=this.check(await tx.get(key));assert(current.status==='approved'&&current.challenge===r.challenge,409,'Pairing already consumed');
   // The device-local alias is not proof of ownership of an existing verified account.
   // Never overwrite an existing pairing or union account records.
   const alias=await tx.get(aliasKey(r.targetPassportId));
   assert(!alias,409,'This receiving Passport is already linked; reconcile it separately');
   const list=(await tx.get(deviceListKey(r.accountId)))||[];
   assert(list.length<64,409,'Device registry limit reached');
   const record={deviceId,accountId:r.accountId,targetPassportId:r.targetPassportId,sourcePassportId:r.sourcePassportId,jwk:r.jwk,fingerprint:r.fingerprint,createdAt:this.now(),revokedAt:null};
   await tx.put(deviceKey(deviceId),record);
   await tx.put(aliasKey(r.targetPassportId),deviceId);
   await tx.put(deviceListKey(r.accountId),[...list,deviceId]);
   await tx.delete(key);
   return {accountId:r.accountId,sourcePassportId:r.sourcePassportId,targetPassportId:r.targetPassportId,deviceKeyFingerprint:r.fingerprint,deviceId};
  });
 }
 async list(accountId){
  assert(id(accountId),403,'Verified account required');
  const ids=(await this.storage.get(deviceListKey(accountId)))||[];
  const rows=await Promise.all(ids.map(x=>this.storage.get(deviceKey(x))));
  return rows.filter(x=>x&&x.accountId===accountId).map(x=>({deviceId:x.deviceId,targetPassportId:x.targetPassportId,createdAt:x.createdAt,revokedAt:x.revokedAt}));
 }
 async beginDeviceAuth(deviceId){
  assert(id(deviceId),400,'Invalid device identifier');
  const challenge=token(),challengeId=token(),expiresAt=this.now()+120000;
  return this.storage.transaction(async tx=>{
   const r=await tx.get(deviceKey(deviceId));assert(r&&r.revokedAt===null,403,'Device unavailable or revoked');
   // Only one outstanding challenge per device. New requests invalidate older ones.
   await tx.put(authKey(deviceId),{challenge,challengeId,expiresAt});
   return {challenge,challengeId,expiresAt};
  });
 }
 async finishDeviceAuth(deviceId,challengeId,signature){
  assert(id(deviceId)&&codeValid(challengeId),400,'Invalid device challenge');
  const r=await this.storage.get(deviceKey(deviceId)),c=await this.storage.get(authKey(deviceId));
  assert(r&&r.revokedAt===null,403,'Device unavailable or revoked');
  assert(c&&c.challengeId===challengeId&&c.expiresAt>this.now(),409,'Device challenge invalid or expired');
  await proof(r.jwk,signature,deviceMessage(c.challenge,deviceId));
  return this.storage.transaction(async tx=>{
   const live=await tx.get(deviceKey(deviceId)),current=await tx.get(authKey(deviceId));
   assert(live&&live.revokedAt===null,403,'Device unavailable or revoked');
   assert(current&&current.challengeId===challengeId&&current.expiresAt>this.now(),409,'Device challenge consumed or expired');
   await tx.delete(authKey(deviceId));
   // Proof of device identity only. A relying app must verify this internally, never trust a client-posted assertion.
   return {accountId:live.accountId,deviceId,passportId:live.targetPassportId,verifiedAt:this.now(),scope:'passport-device-identity'};
  });
 }
 async revoke(accountId,deviceId){
  assert(id(accountId)&&id(deviceId),400,'Invalid device identifier');
  return this.storage.transaction(async tx=>{
   const r=await tx.get(deviceKey(deviceId));assert(r&&r.accountId===accountId,404,'Device unavailable');
   if(r.revokedAt===null)await tx.put(deviceKey(deviceId),{...r,revokedAt:this.now()});
   await tx.delete(authKey(deviceId));
   // Preserve the alias tombstone to prevent an unauthorized implicit account merge.
   return {revoked:true,deviceId};
  });
 }
 async cancel(code,accountId,sourcePassportId){
  const key=await this.key(code);
  return this.storage.transaction(async tx=>{const r=this.check(await tx.get(key));assert(r.accountId===accountId&&r.sourcePassportId===sourcePassportId,403,'Wrong pairing owner');await tx.delete(key);return {cancelled:true};});
 }
}
