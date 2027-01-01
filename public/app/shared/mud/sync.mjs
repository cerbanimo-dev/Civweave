import {restore} from './engine.mjs';

const encode=bytes=>btoa(Array.from(bytes,n=>String.fromCharCode(n)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=str=>Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export const freshKey=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
function key(code){
  if(!/^[A-Za-z0-9_-]{43}$/.test(code)||encode(decode(code))!==code)throw Error('Use the 43-character sync key from this adventure.');
  return crypto.subtle.importKey('raw',decode(code),'AES-GCM',false,['encrypt','decrypt']);
}
const parameters=iv=>({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('civweave.mud.v1')});
export async function seal(record,code){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt(parameters(iv),await key(code),new TextEncoder().encode(JSON.stringify(record)));
  return encode([...iv,...new Uint8Array(ciphertext)]);
}
export function validate(record){
  const valid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
  if(!valid(record?.id)||!Array.isArray(record.parents)||record.parents.length>128||!record.parents.every(valid))throw Error('Invalid save history.');
  return {id:record.id,parents:record.parents,game:restore(record.game)};
}
export async function unseal(box,code){
  if(typeof box!=='string'||box.length>84000)throw Error('Invalid Guild checkpoint.');
  const bytes=decode(box);
  const raw=await crypto.subtle.decrypt(parameters(bytes.slice(0,12)),await key(code),bytes.slice(12));
  return validate(JSON.parse(new TextDecoder().decode(raw)));
}
export function advance(game,...roots){
  const parents=[...new Set([...roots.map(r=>r.id),...roots.flatMap(r=>r.parents)])].slice(0,128);
  return {game,id:crypto.randomUUID(),parents};
}
export const compare=(a,b)=>!b?'push':!a?'pull':a.id===b.id?'same':a.parents.includes(b.id)?'push':b.parents.includes(a.id)?'pull':'conflict';

async function request(peer,body){
  const {nodeId,userId,origin}=peer;
  const session=globalThis.CivweaveHostNodeSessionV1.sessionFor(nodeId);
  if(!session?.token||session.origin!==origin||session.nodeId!==nodeId||session.userId!==userId||new URL(origin).protocol!=='https:')throw Error('Sign into this Guild again.');
  const url=new URL('/api/node/quests/mud/save',origin);
  url.searchParams.set('nodeId',nodeId);
  const res=await fetch(url,{method:body?'POST':'GET',cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000),
    headers:{authorization:'Bearer '+session.token,'x-civweave-node-id':nodeId,...(body?{'content-type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined});
  if(!res.ok)throw Error(nodeId+' · HTTP '+res.status);
  const data=await res.json();
  if(data.ok!==true||(!body&&data.save!==null&&(!data.save?.box||!Number.isSafeInteger(data.save.revision)))||
      (body&&data.revision!==body.expectedRevision+1))throw Error('Guild did not confirm this save.');
  return data;
}
// Pull all readable replicas first. Never write to a server that failed to
// authenticate/decrypt. A stale or divergent history is a user choice.
export async function syncGuilds(peers,local,code,transport=request,active=()=>true){
  let current=local;
  const failures=[];
  const rows=await Promise.all(peers.map(async peer=>{
    try{
      const {save}=await transport(peer);
      return {peer,remote:save?await unseal(save.box,code):null,revision:save?.revision||0};
    }catch(e){failures.push(e.message);return null;}
  }));
  const live=rows.filter(Boolean);
  for(const {remote} of live){
    const action=compare(current,remote);
    if(action==='conflict')return {current,conflict:remote,failures};
    if(action==='pull')current=remote;
  }
  if(current&&active()){
    const box=await seal(current,code);
    await Promise.all(live.map(async({peer,remote,revision})=>{
      if(active()&&compare(current,remote)==='push'){
        try{await transport(peer,{box,expectedRevision:revision});}catch(e){failures.push(e.message);}
      }
    }));
  }
  return {current,failures};
}
