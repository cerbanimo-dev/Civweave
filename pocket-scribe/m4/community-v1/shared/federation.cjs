'use strict';
// Kingdom uses the existing Civweave federation administrator API as a transport.
// This module never reads the community database or user identity.
const KIND='kingdom.neutral.record.v1', SCHEMA='kingdom.neutral.record.v1';
const agreement=require('./cross-agreement.cjs');
const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const nodeId=x=>typeof x==='string'&&/^cw:[A-Za-z0-9._:-]{1,150}$/.test(x);
const text=(x,max)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=max;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');
function config(env=process.env){
 if(!env.KOH_FED_PEER_ID)return null;
 const peer=env.KOH_FED_PEER_ID,fingerprint=env.KOH_FED_PEER_FINGERPRINT,label=env.KOH_FED_PEER_LABEL,adminToken=env.KOH_FED_ADMIN_TOKEN;
 const u=new URL(env.KOH_FED_GATEWAY||'http://127.0.0.1:8787');
 if(!nodeId(peer)||!text(fingerprint,128)||!text(label,120)||!text(adminToken,512)||adminToken.length<24||u.username||u.password||u.pathname!=='/'||u.search||u.hash||!(u.protocol==='https:'||(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname))))throw Error('Invalid federation operator configuration');
 const localNode=env.KOH_FED_RECEIVER_ID||null;if(localNode&&(!nodeId(localNode)||localNode===peer))throw Error('Invalid local federation node ID');
 return {peer,fingerprint,label,adminToken,origin:u.origin,localNode};
}
function packet(row,operation){
 const common={schema:SCHEMA,objectId:row.id,recipient:row.peer,revision:operation==='withdraw'?2:1,operation};
 if(operation==='withdraw')return common;
 if(operation!=='publish')throw Error('Invalid bridge operation');
 return {...common,kind:row.kind,title:row.title,summary:row.summary,mode:row.mode,terms:row.terms};
}
function validate(p){
 const common=['schema','objectId','recipient','revision','operation'];
 if(!p||p.schema!==SCHEMA||!validId(p.objectId)||!nodeId(p.recipient))return false;
 if(p.operation==='withdraw')return p.revision===2&&exact(p,common);
 return p.operation==='publish'&&p.revision===1&&exact(p,[...common,'kind','title','summary','mode','terms'])&&['need','service','resource'].includes(p.kind)&&text(p.title,120)&&text(p.summary,500)&&['mutual-aid','voluntary','paid'].includes(p.mode)&&(p.kind==='service'||p.mode==='mutual-aid')&&(p.mode==='paid'?text(p.terms,500):p.terms===null);
}
function rewardFree(p){return validate(p)&&(p.operation==='withdraw'||(p.terms===null&&['mutual-aid','voluntary'].includes(p.mode)));}
function gateway(cfg,fetcher=fetch){
 async function request(route,body){const r=await fetcher(cfg.origin+route,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+cfg.adminToken,...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('Federation gateway HTTP '+r.status);return r.json();}
 async function trusted(){const result=await request('/api/federation/peers');return Array.isArray(result.peers)&&result.peers.some(x=>x.nodeId===cfg.peer&&x.keyFingerprint===cfg.fingerprint&&x.status==='trusted');}
 async function send(p){if(!(rewardFree(p)||(agreement.validate(p)&&p.terms===null))||p.recipient!==cfg.peer)throw Error('Invalid or misdirected neutral packet');if(!await trusted())throw Error('Configured peer is not trusted with the pinned fingerprint');
  const result=await request('/api/federation/events',{kind:agreement.validate(p)?agreement.KIND:KIND,visibility:'federated',subject:agreement.validate(p)?'Shared agreement event':p.operation==='withdraw'?'Withdrawal of shared record':'Shared community record',payload:p,targets:[cfg.peer]});
  const delivered=result.ok===true&&Array.isArray(result.deliveries)&&result.deliveries.length===1&&result.deliveries[0].nodeId===cfg.peer&&result.deliveries[0].ok===true&&result.deliveries[0].accepted===true;
  if(!delivered)throw Error('Remote node did not acknowledge receipt');if(typeof result.event?.id!=='string')throw Error('Missing transport event ID');return result.event.id;
 }
 return {send, trusted, events:()=>request('/api/federation/events')};
}
// Receiving operator projects only explicitly targeted, schema-valid events from the selected trusted origin.
// Gateway has already verified signatures; this does not grant authority to the origin.
function project(events,{sender,recipient},previous=[]){
 const rows=new Map(previous.map(x=>[x.objectId,x]));
 for(const e of events){const p=e?.payload;if(e?.schema!=='civweave.federated-event.v1'||e.kind!==KIND||e.visibility!=='federated'||e.origin!==sender||!rewardFree(p)||p.recipient!==recipient)continue;
  const current=rows.get(p.objectId);
  if(current&&current.revision>=p.revision)continue;
  rows.set(p.objectId,p.operation==='withdraw'?{objectId:p.objectId,revision:2,withdrawn:true}:{...p,withdrawn:false});
 }return [...rows.values()];
}
module.exports={KIND,config,packet,validate,rewardFree,gateway,project};
