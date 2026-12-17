import {paintPairingQr} from './passport-device-qr-v1.mjs';
const enc=new TextEncoder();
const b64=bytes=>{let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');};
const sign=async(key,message)=>b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(message)));
const valid=s=>/^[a-f0-9]{64}$/.test(s);
const claim=(code,id)=>'civweave-passport-pair-claim-v1\n'+code+'\n'+id;
const redeem=(challenge,id)=>'civweave-passport-pair-redeem-v1\n'+challenge+'\n'+id;
const auth=(challenge,id)=>'civweave-passport-device-auth-v1\n'+challenge+'\n'+id;
function db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('civweave-passport-device-pilot-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('devices');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function storage(authority,value){
 const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('devices',value===undefined?'readonly':'readwrite'),s=t.objectStore('devices'),r=value===undefined?s.get(authority):s.put(value,authority);let out;r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>resolve(out);t.onabort=t.onerror=()=>reject(t.error||Error('Device key storage failed'));});}finally{d.close();}
}
export function mountPairingPilot(root,getAccount,{receiverOnly=false}={}){
 const make=(tag,label,parent=root)=>{const e=document.createElement(tag);if(label)e.textContent=label;parent.append(e);return e;};
 const status=make('p','');status.setAttribute('role','status');
 make('p','Both devices must select the same trusted Guild authority first. This pilot links a new device identity only; it does not merge existing Passports, private data, or memberships.');
 const authorityText=make('p',''),owner=make('section',''),receiver=make('section','');
 make('h4','Existing device',owner);const qr=make('canvas','',owner);qr.hidden=true;qr.style.maxWidth='100%';qr.style.height='auto';qr.setAttribute('aria-label','One-time device pairing QR code');
 const codeText=make('p','',owner);codeText.style.overflowWrap='anywhere';
 make('h4','Receiving device',receiver);const input=make('input','',receiver);input.placeholder='64-character pairing code';input.maxLength=64;input.autocomplete='off';input.setAttribute('aria-label','Pairing code');
 const devices=make('section',''),controls=[];if(receiverOnly){owner.hidden=true;devices.hidden=true;}
 let busy=false,active=null,camera=null,stream=null;
 function clearOwner(){active=null;qr.hidden=true;qr.width=0;codeText.textContent='';}
 function stopCamera(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;if(camera){camera.remove();camera=null;}}
 const authority=async(expected)=>{const api=await getAccount(),host=api.host(),node=api.nodeId();if(!host||!node)throw Error('Select the same trusted Guild authority on both devices first.');const key=host+'#'+node;authorityText.textContent='Authority: '+key;if(expected&&key!==expected)throw Error('Authority changed; restart on the original authority.');return {api,key};};
 const button=(label,parent,fn)=>{const b=make('button',label,parent);b.type='button';controls.push(b);b.onclick=async()=>{if(busy)return;busy=true;controls.forEach(x=>x.disabled=true);try{await fn();}catch(e){status.textContent=e?.message||String(e);}finally{busy=false;controls.forEach(x=>x.disabled=false);}};return b;};
 button('Generate pairing QR',owner,async()=>{const {api,key}=await authority();clearOwner();const p=await api.pairingOwner('create');if(!valid(p.code))throw Error('Invalid pairing response');active={key,code:p.code,expiresAt:p.expiresAt};paintPairingQr(qr,p.code);qr.hidden=false;codeText.textContent=p.code;status.textContent='Scan or copy this code to your other device. Expires in five minutes.';const snapshot=active;setTimeout(()=>{if(active===snapshot){clearOwner();status.textContent='Pairing code expired.';}},Math.max(0,p.expiresAt-Date.now()));});
 button('Review receiving device',owner,async()=>{if(!active)throw Error('Generate a pairing code first.');const {api}=await authority(active.key);const p=await api.pairingOwner('inspect',{code:active.code});if(p.status!=='claimed')throw Error('Receiving device has not claimed the code.');active.confirmation=p.confirmation;status.textContent='Compare '+p.confirmation+' with the receiving device. Approve only if they match.';});
 button('Approve matching device',owner,async()=>{if(!active?.confirmation)throw Error('Review the receiving device first.');if(!confirm('Does the other device show '+active.confirmation+'?'))return;const {api}=await authority(active.key);await api.pairingOwner('approve',{code:active.code,confirmation:active.confirmation});status.textContent='Approved. Complete pairing on the receiving device.';});
 button('Cancel pairing',owner,async()=>{if(!active)return;const {api}=await authority(active.key);await api.pairingOwner('cancel',{code:active.code});clearOwner();status.textContent='Pairing cancelled.';});
 button('Scan QR with camera',receiver,async()=>{
  stopCamera();if(!globalThis.BarcodeDetector||!navigator.mediaDevices?.getUserMedia)throw Error('QR scanning unavailable here. Type or paste the displayed code instead.');
  const formats=await BarcodeDetector.getSupportedFormats();if(!formats.includes('qr_code'))throw Error('Use the typed code.');
  const detector=new BarcodeDetector({formats:['qr_code']});
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});camera=make('video','',receiver);camera.muted=true;camera.playsInline=true;camera.style.maxWidth='100%';camera.srcObject=stream;await camera.play();
   const deadline=Date.now()+20000;while(Date.now()<deadline&&camera&&root.isConnected&&root.open){const found=await detector.detect(camera);const code=found.map(x=>x.rawValue).find(valid);if(code){input.value=code;status.textContent='Code scanned. Confirm the selected authority, then claim the pairing.';return;}await new Promise(r=>setTimeout(r,250));}status.textContent='No pairing code detected; try again or enter it manually.';}finally{stopCamera();}
 });
 button('Claim pairing',receiver,async()=>{
  const {api,key}=await authority(),code=input.value.trim();if(!valid(code))throw Error('Enter the displayed 64-character code.');if(!confirm('Link a new device identity at '+key+'? Existing local data will not be merged.'))return;
  let d=await storage(key);if(d?.deviceId)throw Error('A device identity is already enrolled here. Existing identities are not overwritten.');
  if(!d||d.code!==code){const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);d={passportId:'PD-'+crypto.randomUUID(),privateKey:keys.privateKey,publicKey:await crypto.subtle.exportKey('jwk',keys.publicKey),code};await storage(key,d);}
  const p=await api.pairingDevice('claim',{code,passportId:d.passportId,publicKey:d.publicKey,signature:await sign(d.privateKey,claim(code,d.passportId))});
  status.textContent='Compare confirmation '+p.confirmation+' with the existing device. After approval, finish here.';
 });
 button('Finish approved pairing',receiver,async()=>{
  const {api,key}=await authority(),d=await storage(key);if(!d?.code||d.deviceId)throw Error('Claim a pairing first.');const p=await api.pairingDevice('receiving-challenge',{code:d.code});if(p.targetPassportId!==d.passportId)throw Error('Receiving identity mismatch.');
  const linked=await api.pairingDevice('redeem',{code:d.code,signature:await sign(d.privateKey,redeem(p.challenge,d.passportId))});
  if(linked.targetPassportId!==d.passportId||!linked.deviceId)throw Error('Invalid device registration response.');
  await storage(key,{passportId:d.passportId,privateKey:d.privateKey,publicKey:d.publicKey,deviceId:linked.deviceId});input.value='';status.textContent='Device identity enrolled. Existing Passport, memberships and documents remain unchanged.';
 });
 button('Verify this enrolled device',receiver,async()=>{const {api,key}=await authority(),d=await storage(key);if(!d?.deviceId)throw Error('No enrolled device at this authority.');const p=await api.pairingDevice('authenticate/begin',{deviceId:d.deviceId});const result=await api.pairingDevice('authenticate/finish',{deviceId:d.deviceId,challengeId:p.challengeId,signature:await sign(d.privateKey,auth(p.challenge,d.deviceId))});if(!result.ok)throw Error('Device verification failed.');status.textContent='Device key verified. No Guild or Fellowship login was granted.';});
 make('h4','My devices',devices);const list=make('div','',devices);
 button('Refresh registered devices',devices,async()=>{const {api,key}=await authority(),r=await api.pairingOwner('list');list.replaceChildren();for(const d of r.devices||[]){const p=make('p',d.targetPassportId+' · '+(d.revokedAt?'Revoked':'Active'),list);if(!d.revokedAt)button('Revoke device',p,async()=>{if(!confirm('Revoke this device’s pairing authorization?'))return;await authority(key);await api.pairingOwner('revoke',{deviceId:d.deviceId});p.textContent='Revoked';status.textContent='Device revoked; private local files were not deleted.';});}});
 root.addEventListener('toggle',()=>{if(!root.open){stopCamera();clearOwner();}});
 if(!receiverOnly)void authority().catch(e=>status.textContent=e.message);
}
