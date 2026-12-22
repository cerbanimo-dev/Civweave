'use strict';
const {community}=require('./server.cjs');
const {config,gateway,project}=require('./federation.cjs');
const fs=require('node:fs');
const path=require('node:path');
async function main(){
 const cfg=config();if(!cfg)throw Error('Federation peer not configured');
 const mode=process.argv[2]||'dispatch';
 if(mode==='dispatch'){
  const db=process.env.KOH_DB;if(!db)throw Error('Set KOH_DB explicitly to the existing community database');if(!fs.existsSync(db))throw Error('Community database not found');
  const service=community(db,{federation:cfg});try{if(cfg.localNode){const transport=gateway(cfg);if(!await transport.trusted())throw Error('Peer no longer trusted');const inbox=await transport.events();console.log('Ingested',service.ingestBridge(inbox.events||[]));}for(let i=0;i<100;i++){const r=await service.dispatchBridge();console.log(r.status,r.id||'');if(r.status==='idle'||r.status==='busy')break;}}finally{service.close();}
 }else if(mode==='project'){
  const dest=process.env.KOH_FED_RECEIVER_ID,store=process.env.KOH_FED_PROJECTION;
  if(!dest||!store)throw Error('Set receiving node ID and private projection path');const transport=gateway(cfg);if(!await transport.trusted())throw Error('Sender not trusted with configured pinned key');
  const old=fs.existsSync(store)?JSON.parse(fs.readFileSync(store,'utf8')):[];
  // Explicitly bind projection file to this sender/recipient; prevent cross-node mixing.
  if(!Array.isArray(old)&&(old.sender!==cfg.peer||old.recipient!==dest))throw Error('Projection belongs to another peer pair');
  const events=await transport.events(),rows=project(events.events||[],{sender:cfg.peer,recipient:dest},Array.isArray(old)?old:old.rows);
  const tmp=store+'.tmp-'+process.pid;fs.writeFileSync(tmp,JSON.stringify({sender:cfg.peer,recipient:dest,rows},null,2),{mode:0o600,flag:'wx'});fs.renameSync(tmp,store);
  console.log('Projected '+rows.filter(r=>!r.withdrawn).length+' current neutral records; '+rows.filter(r=>r.withdrawn).length+' withdrawal tombstones.');
 }else throw Error('Use dispatch or project');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
