'use strict';
function communityStore(storage, id, now) {
  'use strict';
  const key='koh.community.local.v1';
  const kinds=['need','service','resource','fellowship'];
  const modes=['mutual-aid','voluntary','paid'];
  const clean=(v,max=200)=>{if(typeof v!=='string')throw Error('Text required');v=v.trim();if(!v||v.length>max)throw Error('Enter 1–'+max+' characters');return v;};
  const copy=v=>JSON.parse(JSON.stringify(v));
  const initial=()=>({version:1,passport:null,records:[],commitments:[],outcomes:[],shares:[]});
  function read(){const raw=storage.getItem(key);if(raw===null)return initial();const s=JSON.parse(raw);if(s.version!==1||!Array.isArray(s.records)||!Array.isArray(s.commitments)||!Array.isArray(s.outcomes)||!Array.isArray(s.shares))throw Error('Local data cannot be read; preserve it for recovery.');return s;}
  function change(fn){const s=read(),result=fn(s);storage.setItem(key,JSON.stringify(s));return copy(result);}
  function actor(s){if(!s.passport)throw Error('Create your local Passport first');return s.passport.id;}
  function record(s,rid){const r=s.records.find(x=>x.id===rid);if(!r)throw Error('Record not found');return r;}
  function commitment(s,cid){const c=s.commitments.find(x=>x.id===cid);if(!c)throw Error('Commitment not found');return c;}
  return {
    snapshot:()=>copy(read()),
    passport(name,skills,capacity){return change(s=>{s.passport={id:s.passport?.id||id(),name:clean(name,80),skills:typeof skills==='string'?skills.trim().slice(0,300):'',capacity:typeof capacity==='string'?capacity.trim().slice(0,300):'',updatedAt:now()};return s.passport;});},
    create(input){return change(s=>{
      const owner=actor(s);if(!kinds.includes(input.kind))throw Error('Invalid record type');
      const mode=input.kind==='service'?input.mode:'mutual-aid';if(!modes.includes(mode))throw Error('Invalid service mode');
      const r={id:id(),owner,kind:input.kind,title:clean(input.title,120),detail:clean(input.detail,1200),mode,terms:mode==='paid'?clean(input.terms,500):null,status:'open',createdAt:now()};
      s.records.push(r);return r;
    });},
    close(rid){return change(s=>{const r=record(s,rid);if(r.owner!==actor(s)||r.status!=='open')throw Error('Only open owned records may close');if(s.commitments.some(c=>c.recordId===rid&&c.status==='active'))throw Error('Resolve active commitments first');r.status='closed';r.closedAt=now();return r;});},
    commit(rid,agreement){return change(s=>{
      const r=record(s,rid),owner=actor(s);if(r.status!=='open'||r.kind==='fellowship')throw Error('Record cannot accept commitments');
      if(agreement!==true)throw Error('Explicit consent required');
      if(s.commitments.some(c=>c.recordId===rid&&c.status==='active'))throw Error('An active local commitment already exists');
      const c={id:id(),recordId:rid,actor:owner,status:'active',mode:r.mode,terms:r.terms,createdAt:now()};s.commitments.push(c);return c;
    });},
    resolve(cid,action,note){return change(s=>{
      const c=commitment(s,cid);if(c.actor!==actor(s)||c.status!=='active')throw Error('Only active local commitments may resolve');
      if(!['completed','released'].includes(action))throw Error('Invalid transition');
      const description=clean(note,1000);c.status=action;c.resolvedAt=now();
      const o={id:id(),commitmentId:cid,recordId:c.recordId,author:c.actor,action,description,verification:'self-reported',createdAt:now()};
      s.outcomes.push(o);return o;
    });},
    prepareShare(rid,audience,publicTitle,publicSummary,consent){return change(s=>{
      const r=record(s,rid);if(r.owner!==actor(s)||r.status!=='open'||r.kind==='fellowship')throw Error('Only open owned non-fellowship records may be prepared');
      if(consent!==true)throw Error('Explicit sharing consent required');
      const packet={schema:'koh.neutral-preview.v1',id:id(),kind:r.kind,audience:clean(audience,120),title:clean(publicTitle,120),summary:clean(publicSummary,500),createdAt:now()};
      const entry={id:packet.id,recordId:rid,packet,status:'prepared-local',createdAt:packet.createdAt};s.shares.push(entry);return entry;
    });},
    revokeShare(sid){return change(s=>{actor(s);const e=s.shares.find(x=>x.id===sid);if(!e||e.status!=='prepared-local')throw Error('No active local preview');e.status='withdrawn-local';e.withdrawnAt=now();return e;});}
  };
}
if(typeof module!=='undefined')module.exports=communityStore;
