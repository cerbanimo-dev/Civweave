'use strict';
const {randomUUID}=require('node:crypto');
const KIND='kingdom.neutral.agreement.v1';
const id=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const txt=(v,max)=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=max;
const node=v=>typeof v==='string'&&/^cw:[A-Za-z0-9._:-]{1,150}$/.test(v);
const stages={propose:1,accept:2,decline:2,report:3,confirm:4,dispute:4};
function validate(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).sort().join(',')!=='agreement,operation,recipient,revision,schema,share,statement,terms')return false;
 return p.schema===KIND&&id(p.agreement)&&id(p.share)&&node(p.recipient)&&Object.hasOwn(stages,p.operation)&&stages[p.operation]===p.revision&&txt(p.statement,1000)&&(p.terms===null||txt(p.terms,500));
}
function packet(row,operation,statement){return {schema:KIND,agreement:row.id,share:row.share,recipient:row.peer,revision:stages[operation],operation,statement,terms:row.terms};}
const schema=`
CREATE TABLE IF NOT EXISTS cross_inbox(peer TEXT NOT NULL,fingerprint TEXT NOT NULL,object_id TEXT NOT NULL,revision INTEGER NOT NULL,packet TEXT NOT NULL,PRIMARY KEY(peer,fingerprint,object_id));
CREATE TABLE IF NOT EXISTS cross_agreements(id TEXT PRIMARY KEY,share TEXT NOT NULL,side TEXT NOT NULL CHECK(side IN ('origin','helper')),actor TEXT NOT NULL REFERENCES users(id),peer TEXT NOT NULL,fingerprint TEXT NOT NULL,local_node TEXT NOT NULL,title TEXT NOT NULL,summary TEXT NOT NULL,terms TEXT,need_id TEXT REFERENCES needs(id),status TEXT NOT NULL,revision INTEGER NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cross_history(agreement TEXT NOT NULL REFERENCES cross_agreements(id),revision INTEGER NOT NULL,operation TEXT NOT NULL,statement TEXT NOT NULL,direction TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(agreement,revision));
CREATE TABLE IF NOT EXISTS cross_queue(id TEXT PRIMARY KEY,agreement TEXT NOT NULL REFERENCES cross_agreements(id),revision INTEGER NOT NULL,peer TEXT NOT NULL,fingerprint TEXT NOT NULL,local_node TEXT NOT NULL,packet TEXT NOT NULL,delivery TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,event_id TEXT,created INTEGER NOT NULL,UNIQUE(agreement,revision));
CREATE UNIQUE INDEX IF NOT EXISTS cross_one_active_need ON cross_agreements(need_id) WHERE side='origin' AND status IN ('accepted','reported','confirmed','disputed');
`;
function create({get,all,run,tx,requireThat,str,now,cfg,membership,withdrawRecord,audit,neutralValidate}){
 const ready=()=>cfg&&node(cfg.localNode)&&cfg.localNode!==cfg.peer;
 const ensure=()=>requireThat(ready(),409,'Cross-node agreements require a configured local node and trusted peer');
 const rowFor=(agreement,actor)=>{const r=get('SELECT * FROM cross_agreements WHERE id=? AND actor=?',agreement,actor);requireThat(r,404,'Agreement unavailable');requireThat(r.peer===cfg.peer&&r.fingerprint===cfg.fingerprint&&r.local_node===cfg.localNode,409,'Original peer binding required');if(r.side==='origin'){const n=get('SELECT * FROM needs WHERE id=?',r.need_id);membership(n.fellowship,actor);}return r;};
 function history(r,p,direction){run('INSERT INTO cross_history VALUES(?,?,?,?,?,?)',r.id,p.revision,p.operation,p.statement,direction,now());}
 function emit(r,operation,statement){
  const p=packet(r,operation,statement);requireThat(validate(p),400,'Invalid neutral agreement fields');
  history(r,p,'outbound');run("INSERT INTO cross_queue(id,agreement,revision,peer,fingerprint,local_node,packet,delivery,created) VALUES(?,?,?,?,?,?,?,'pending',?)",randomUUID(),r.id,p.revision,r.peer,r.fingerprint,r.local_node,JSON.stringify(p),now());
 }
 function status(r,operation,rev){const value={propose:'proposed',accept:'accepted',decline:'declined',report:'reported',confirm:'confirmed',dispute:'disputed'}[operation];run('UPDATE cross_agreements SET status=?,revision=?,updated=? WHERE id=?',value,rev,now(),r.id);}
 function local(actor,action,p){
  ensure();requireThat(p.confirm===true,400,'Explicit consent to share these agreement fields required');
  if(action==='crossPropose'){
   const share=str(p.shareId,100);const item=get('SELECT * FROM cross_inbox WHERE peer=? AND fingerprint=? AND object_id=?',cfg.peer,cfg.fingerprint,share);
   requireThat(item&&item.revision===1,409,'External record unavailable or withdrawn');const n=JSON.parse(item.packet);requireThat(n.operation==='publish'&&n.terms===null&&['mutual-aid','voluntary'].includes(n.mode),409,'External voluntary mutual aid record unavailable');requireThat(p.terms===n.terms,409,'Review exact paid terms');requireThat(p.title===n.title&&p.summary===n.summary,409,'Review exact shared scope');
   requireThat(!get("SELECT 1 FROM cross_agreements WHERE side='helper' AND share=? AND actor=? AND peer=? AND fingerprint=? AND status NOT IN ('declined')",share,actor,cfg.peer,cfg.fingerprint),409,'An agreement already exists');
   const r={id:randomUUID(),share,side:'helper',actor,peer:cfg.peer,fingerprint:cfg.fingerprint,local_node:cfg.localNode,title:n.title,summary:n.summary,terms:n.terms};
   run("INSERT INTO cross_agreements VALUES(?,?,?,?,?,?,?,?,?,?,NULL,'proposed',1,?,?)",r.id,r.share,r.side,r.actor,r.peer,r.fingerprint,r.local_node,r.title,r.summary,r.terms,now(),now());
   emit(r,'propose',str(p.statement,1000));return {id:r.id,status:'proposed'};
  }
  const r=rowFor(str(p.agreementId,100),actor),operation={crossAccept:'accept',crossDecline:'decline',crossReport:'report',crossConfirm:'confirm',crossDispute:'dispute'}[action];
  requireThat(operation,400,'Unknown agreement command');requireThat(r.terms===null,409,'Legacy compensated agreement requires operator review');const statement=str(p.statement,1000);requireThat(p.terms===r.terms,409,'Review exact agreed terms');
  if(operation==='accept'||operation==='decline'){
   requireThat(r.side==='origin'&&r.status==='proposed',409,'Only the origin owner can decide a proposal');
   const n=get('SELECT * FROM needs WHERE id=?',r.need_id),s=get('SELECT * FROM federation_shares WHERE id=?',r.share);
   if(operation==='accept'){
    requireThat(n.status==='open'&&s.desired==='publish',409,'Original record no longer available');
    run("UPDATE needs SET status='committed' WHERE id=?",n.id);
    run("UPDATE commitments SET status='declined',updated=? WHERE need_id=? AND status='proposed'",now(),n.id);
    withdrawRecord(n.id,now());
    // Decline competing remote proposals with their own acknowledged messages.
    for(const other of all("SELECT * FROM cross_agreements WHERE need_id=? AND side='origin' AND status='proposed' AND id<>?",n.id,r.id)){emit(other,'decline','Another agreement was accepted.');status(other,'decline',2);}
   }
   audit(n.fellowship,actor,action,r.id);
  }
  if(operation==='report')requireThat(r.side==='helper'&&r.status==='accepted',409,'Only the responding participant may report accepted work');
  if(operation==='confirm'||operation==='dispute'){
   requireThat(r.side==='origin'&&r.status==='reported',409,'Only the origin owner can confirm or dispute a reported outcome');
   if(operation==='confirm')run("UPDATE needs SET status='fulfilled' WHERE id=?",r.need_id);
   const n=get('SELECT * FROM needs WHERE id=?',r.need_id);audit(n.fellowship,actor,action,r.id);
  }
  emit(r,operation,statement);status(r,operation,stages[operation]);return {id:r.id,status:operation};
 }
 function ingest(events){
  if(!ready())return 0;
  // Process only gateway-verified events from the configured peer. No caller-supplied browser events.
  const incoming=events.filter(e=>e?.schema==='civweave.federated-event.v1'&&e.origin===cfg.peer&&e.visibility==='federated'&&e.payload?.recipient===cfg.localNode);
  return tx(()=>{let count=0;
   for(const e of incoming){const p=e.payload;if(e.kind!=='kingdom.neutral.record.v1'||!neutralValidate(p))continue;
    const prior=get('SELECT revision FROM cross_inbox WHERE peer=? AND fingerprint=? AND object_id=?',cfg.peer,cfg.fingerprint,p.objectId);if(prior&&prior.revision>=p.revision)continue;
    run('INSERT INTO cross_inbox VALUES(?,?,?,?,?) ON CONFLICT(peer,fingerprint,object_id) DO UPDATE SET revision=excluded.revision,packet=excluded.packet',cfg.peer,cfg.fingerprint,p.objectId,p.revision,JSON.stringify(p));count++;
   }
   // Per-agreement causal revisions; duplicate transport IDs have no domain effect.
   for(const e of incoming.filter(e=>e.kind===KIND&&validate(e.payload)&&e.payload.terms===null).sort((a,b)=>a.payload.revision-b.payload.revision)){
    const p=e.payload;let r=get('SELECT * FROM cross_agreements WHERE id=?',p.agreement);
    if(r&&(r.peer!==cfg.peer||r.fingerprint!==cfg.fingerprint||r.local_node!==cfg.localNode||r.share!==p.share||r.terms!==p.terms||r.revision>=p.revision))continue;
    if(p.operation==='propose'&&!r){
     const s=get('SELECT * FROM federation_shares WHERE id=? AND peer=? AND fingerprint=?',p.share,cfg.peer,cfg.fingerprint);if(!s||s.terms!==null||s.terms!==p.terms)continue;
     const n=get('SELECT * FROM needs WHERE id=?',s.need_id);if(!n)continue;
     r={id:p.agreement,share:p.share,side:'origin',actor:s.actor,peer:cfg.peer,fingerprint:cfg.fingerprint,local_node:cfg.localNode,title:s.title,summary:s.summary,terms:s.terms,need_id:n.id};
     run("INSERT INTO cross_agreements VALUES(?,?,?,?,?,?,?,?,?,?,?,'proposed',1,?,?)",r.id,r.share,r.side,r.actor,r.peer,r.fingerprint,r.local_node,r.title,r.summary,r.terms,r.need_id,now(),now());
     history(r,p,'inbound');count++;
     const member=get('SELECT active FROM members WHERE fellowship=? AND user_id=?',n.fellowship,s.actor);
     if(n.status!=='open'||s.desired!=='publish'||member?.active!==1){emit(r,'decline','The original shared record is no longer available.');status(r,'decline',2);}
     continue;
    }
    if(!r||p.revision!==r.revision+1)continue;
    const valid=(r.side==='helper'&&r.status==='proposed'&&['accept','decline'].includes(p.operation))||(r.side==='origin'&&r.status==='accepted'&&p.operation==='report')||(r.side==='helper'&&r.status==='reported'&&['confirm','dispute'].includes(p.operation));
    if(!valid)continue;history(r,p,'inbound');status(r,p.operation,p.revision);count++;
   }return count;
  });
 }
 function snapshot(actor){if(!ready())return {enabled:false,inbox:[],agreements:[]};
  const inbox=all('SELECT packet FROM cross_inbox WHERE peer=? AND fingerprint=? AND revision=1',cfg.peer,cfg.fingerprint).map(x=>JSON.parse(x.packet)).filter(neutralValidate);
  const agreements=all("SELECT a.id,a.share,a.side,a.title,a.summary,a.terms,a.status,a.revision FROM cross_agreements a LEFT JOIN needs n ON n.id=a.need_id WHERE a.actor=? AND a.peer=? AND a.fingerprint=? AND a.local_node=? AND (a.side='helper' OR EXISTS (SELECT 1 FROM members m WHERE m.fellowship=n.fellowship AND m.user_id=a.actor AND m.active=1)) ORDER BY a.created DESC",actor,cfg.peer,cfg.fingerprint,cfg.localNode).map(r=>({...r,history:all('SELECT revision,operation,statement,direction FROM cross_history WHERE agreement=? ORDER BY revision',r.id),pending:!!get("SELECT 1 FROM cross_queue WHERE agreement=? AND delivery='pending'",r.id)}));
  return {enabled:true,label:cfg.label,inbox,agreements};
 }
 function pending(){if(!ready())return null;return get("SELECT * FROM cross_queue q WHERE peer=? AND fingerprint=? AND local_node=? AND delivery='pending' AND json_extract(q.packet,'$.terms') IS NULL AND next_attempt<=? AND NOT EXISTS (SELECT 1 FROM cross_queue p WHERE p.agreement=q.agreement AND p.revision<q.revision AND p.delivery='pending') ORDER BY created LIMIT 1",cfg.peer,cfg.fingerprint,cfg.localNode,now());}
 function sent(q,event){run("UPDATE cross_queue SET delivery='acknowledged',event_id=? WHERE id=?",event,q.id);}
 function failed(q){const t=now();run('UPDATE cross_queue SET attempts=attempts+1,next_attempt=? WHERE id=?',t+Math.min(3600000,5000*2**Math.min(q.attempts+1,10)),q.id);}
 function blockRevocation(fid,actor){requireThat(!get("SELECT 1 FROM cross_agreements a JOIN needs n ON n.id=a.need_id WHERE n.fellowship=? AND a.actor=? AND a.status IN ('accepted','reported','disputed')",fid,actor),409,'Resolve active cross-node agreements before revocation');}
 return {local,ingest,snapshot,pending,sent,failed,blockRevocation};
}
module.exports={KIND,schema,validate,create};
