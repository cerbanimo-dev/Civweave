// Canonical account-edge QR handshake. No Guild credential or session is issued here.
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
  await proof(r.jwk,signature,redeemMessage(r.challenge,r.targetPassportId));
  return this.storage.transaction(async tx=>{
   const current=this.check(await tx.get(key));assert(current.status==='approved'&&current.challenge===r.challenge,409,'Pairing already consumed');
   await tx.delete(key);
   // Internal authorization, NOT an app session, wallet entitlement, or permission grant.
   return {accountId:r.accountId,sourcePassportId:r.sourcePassportId,targetPassportId:r.targetPassportId,deviceKeyFingerprint:r.fingerprint};
  });
 }
 async cancel(code,accountId,sourcePassportId){
  const key=await this.key(code);
  return this.storage.transaction(async tx=>{const r=this.check(await tx.get(key));assert(r.accountId===accountId&&r.sourcePassportId===sourcePassportId,403,'Wrong pairing owner');await tx.delete(key);return {cancelled:true};});
 }
}
