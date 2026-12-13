'use strict';
/* Each record is encrypted independently. No account password or session token is stored. */
function createOutbox(storage,cryptoImpl){
 const prefix='koh.outbox.v1:', encoder=new TextEncoder(),decoder=new TextDecoder();
 const actions=new Set(['post','propose','accept','decline','report','confirm','dispute','release','close']);
 const bytes=n=>cryptoImpl.getRandomValues(new Uint8Array(n));
 const hex=a=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('');
 function unhex(s){if(typeof s!=='string'||s.length%2||!/^[a-f0-9]+$/.test(s))throw Error('Invalid encrypted entry');return Uint8Array.from(s.match(/../g),v=>parseInt(v,16));}
 function accountPrefix(actor){if(!/^[0-9a-f-]{36}$/i.test(actor))throw Error('Invalid account');return prefix+actor+':';}
 function entryKey(actor,id){if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Invalid request ID');return accountPrefix(actor)+id;}
 async function key(pass,salt){if(typeof pass!=='string'||pass.length<12)throw Error('Use an outbox passphrase of at least 12 characters');const base=await cryptoImpl.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);return cryptoImpl.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
 function ids(actor){const p=accountPrefix(actor),out=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(p))out.push(k.slice(p.length));}return out.sort();}
 async function put(actor,pass,command){if(!actions.has(command.action)||command.expectedActor!==actor)throw Error('Command cannot be queued');const id=command.requestId,k=entryKey(actor,id);if(storage.getItem(k)!==null){const old=await get(actor,pass,id);if(JSON.stringify(old)!==JSON.stringify(command))throw Error('Request ID already queued with different content');return;}
 if(ids(actor).length>=100)throw Error('Outbox full; review queued actions');
 const salt=bytes(16),iv=bytes(12),secret=await key(pass,salt);const cipher=await cryptoImpl.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(k)},secret,encoder.encode(JSON.stringify(command)));storage.setItem(k,JSON.stringify({salt:hex(salt),iv:hex(iv),cipher:hex(cipher)}));}
 async function get(actor,pass,id){const k=entryKey(actor,id),raw=storage.getItem(k);if(raw===null)throw Error('Queued action no longer exists');const v=JSON.parse(raw),secret=await key(pass,unhex(v.salt));let command;try{const plain=await cryptoImpl.subtle.decrypt({name:'AES-GCM',iv:unhex(v.iv),additionalData:encoder.encode(k)},secret,unhex(v.cipher));command=JSON.parse(decoder.decode(plain));}catch{throw Error('Wrong passphrase or damaged outbox entry');}if(command.expectedActor!==actor||command.requestId!==id||!actions.has(command.action))throw Error('Invalid queued command');return command;}
 function remove(actor,id){storage.removeItem(entryKey(actor,id));}
 return {ids,put,get,remove,canQueue:action=>actions.has(action)};
}
if(typeof module!=='undefined')module.exports=createOutbox;
