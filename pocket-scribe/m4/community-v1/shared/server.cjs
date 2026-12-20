'use strict';
const {DatabaseSync}=require('node:sqlite');
const {randomUUID,randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const federation=require('./federation.cjs');
const crossAgreement=require('./cross-agreement.cjs');
const hash=v=>createHash('sha256').update(v).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const now=()=>Date.now();
const FOUNDING_NAME='Kingdom of Heaven — Watertown';
class Fault extends Error{constructor(status,message){super(message);this.status=status;}}
const requireThat=(condition,status,message)=>{if(!condition)throw new Fault(status,message);};
function str(value,max,min=1){requireThat(typeof value==='string',400,'Text required');const s=value.trim();requireThat(s.length>=min&&s.length<=max,400,'Invalid text length');return s;}
function password(v){requireThat(typeof v==='string'&&v.length>=12&&v.length<=256,400,'Password must contain 12–256 characters');return v;}
function username(v){const s=str(v,40).toLowerCase();requireThat(/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(s),400,'Use 3–40 letters, digits, dots, hyphens or underscores');return s;}
function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function community(dbPath, options={}){
 if(options.founderCode!==undefined&&(!options.founderCode||options.founderCode.length<24||options.founderCode===options.joinCode))throw Error('Founding requires a distinct private code of at least 24 characters');
 const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
 db.exec(`
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,digest TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS fellowships(id TEXT PRIMARY KEY,name TEXT NOT NULL,covenant TEXT NOT NULL,owner TEXT NOT NULL REFERENCES users(id));
 CREATE TABLE IF NOT EXISTS kingdom_founding(slot INTEGER PRIMARY KEY CHECK(slot=1),fellowship TEXT NOT NULL UNIQUE REFERENCES fellowships(id));
 CREATE TABLE IF NOT EXISTS members(fellowship TEXT NOT NULL REFERENCES fellowships(id),user_id TEXT NOT NULL REFERENCES users(id),role TEXT NOT NULL CHECK(role IN ('owner','member')),accepted INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(fellowship,user_id));
 CREATE TABLE IF NOT EXISTS invites(digest TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),target TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS needs(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),owner TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('need','service','resource')),title TEXT NOT NULL,detail TEXT NOT NULL,mode TEXT NOT NULL CHECK(mode IN ('mutual-aid','voluntary','paid')),terms TEXT,status TEXT NOT NULL CHECK(status IN ('open','committed','fulfilled','closed')),created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS commitments(id TEXT PRIMARY KEY,need_id TEXT NOT NULL REFERENCES needs(id),helper TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL CHECK(status IN ('proposed','active','reported','confirmed','disputed','released','declined')),mode TEXT NOT NULL,terms TEXT,note TEXT,confirmation TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_live_commitment ON commitments(need_id) WHERE status IN ('active','reported','disputed','confirmed');
 CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),actor TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,object_id TEXT NOT NULL,created INTEGER NOT NULL);

 CREATE TABLE IF NOT EXISTS commitment_history(id TEXT PRIMARY KEY,commitment TEXT NOT NULL REFERENCES commitments(id),actor TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,note TEXT,confirmation TEXT,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS covenant_proposals(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),author TEXT NOT NULL REFERENCES users(id),body TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_pending_covenant ON covenant_proposals(fellowship) WHERE status='pending';
 CREATE TABLE IF NOT EXISTS covenant_votes(proposal TEXT NOT NULL REFERENCES covenant_proposals(id),actor TEXT NOT NULL REFERENCES users(id),decision TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(proposal,actor));
 CREATE TABLE IF NOT EXISTS entrustments(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),holder TEXT NOT NULL REFERENCES users(id),scope TEXT NOT NULL,purpose TEXT NOT NULL,expires INTEGER NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS witness_requests(id TEXT PRIMARY KEY,commitment TEXT NOT NULL REFERENCES commitments(id),requester TEXT NOT NULL REFERENCES users(id),witness TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL,summary TEXT NOT NULL,attestation TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_witness_per_receipt ON witness_requests(commitment,witness) WHERE status IN ('proposed','approved','attested');
 CREATE TABLE IF NOT EXISTS jubilee(id TEXT PRIMARY KEY,commitment TEXT NOT NULL REFERENCES commitments(id),proposer TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,note TEXT NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_pending_jubilee ON jubilee(commitment) WHERE status='pending';
 CREATE TABLE IF NOT EXISTS moderation(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),reporter TEXT NOT NULL REFERENCES users(id),detail TEXT NOT NULL,status TEXT NOT NULL,resolution TEXT,reviewer TEXT REFERENCES users(id),created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS federation_shares(id TEXT PRIMARY KEY,need_id TEXT NOT NULL REFERENCES needs(id),actor TEXT NOT NULL REFERENCES users(id),peer TEXT NOT NULL,fingerprint TEXT NOT NULL,label TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,summary TEXT NOT NULL,mode TEXT NOT NULL,terms TEXT,desired TEXT NOT NULL,delivery TEXT NOT NULL,event_id TEXT,attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_live_federation_share ON federation_shares(need_id,peer) WHERE desired='publish';
 CREATE TABLE IF NOT EXISTS federation_leases(name TEXT PRIMARY KEY,owner TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(actor TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,digest TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,request_id));
 `);
 db.exec(crossAgreement.schema);
 const get=(q,...args)=>db.prepare(q).get(...args),all=(q,...args)=>db.prepare(q).all(...args),run=(q,...args)=>db.prepare(q).run(...args);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
 function session(userId){const secret=token();run('DELETE FROM sessions WHERE expires<=?',now());run('INSERT INTO sessions VALUES(?,?,?)',hash(secret),userId,now()+7*86400000);return secret;}
 function register(input){const handle=username(input.username),name=str(input.name,80),pw=password(input.password);
  if(options.joinCode)requireThat(typeof input.joinCode==='string'&&equal(input.joinCode,options.joinCode),403,'Registration code required');
  const salt=randomBytes(16).toString('hex'),digest=scryptSync(pw,salt,64).toString('hex'),id=randomUUID();
  return tx(()=>{requireThat(!get('SELECT id FROM users WHERE username=?',handle),409,'Username unavailable');run('INSERT INTO users VALUES(?,?,?,?,?)',id,handle,name,salt,digest);return session(id);});
 }
 function login(input){const handle=username(input.username),pw=password(input.password),u=get('SELECT * FROM users WHERE username=?',handle);
  const computed=scryptSync(pw,u?.salt||'00000000000000000000000000000000',64).toString('hex');
  requireThat(u&&equal(computed,u.digest),401,'Invalid credentials');return tx(()=>session(u.id));}
 function identify(secret){requireThat(typeof secret==='string'&&secret.length<=100,401,'Sign in first');const u=get('SELECT u.id,u.username,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.digest=? AND s.expires>?',hash(secret),now());requireThat(u,401,'Session expired or invalid');return u;}
 function logout(secret){if(typeof secret==='string')run('DELETE FROM sessions WHERE digest=?',hash(secret));}
 function membership(fid,actor){const m=get('SELECT * FROM members WHERE fellowship=? AND user_id=? AND active=1',fid,actor);requireThat(m,404,'Fellowship not available');return m;}
 function owner(fid,actor){requireThat(membership(fid,actor).role==='owner',403,'Fellowship owner permission required');}
 function need(nid,actor){const n=get('SELECT * FROM needs WHERE id=?',nid);requireThat(n,404,'Record not available');membership(n.fellowship,actor);return n;}
 function commitment(cid,actor){const c=get('SELECT * FROM commitments WHERE id=?',cid);requireThat(c,404,'Commitment not available');const n=need(c.need_id,actor);requireThat(actor===n.owner||actor===c.helper,403,'Participant permission required');return {c,n};}
 function audit(fid,actor,action,id){run('INSERT INTO audit VALUES(?,?,?,?,?,?)',randomUUID(),fid,actor,action,id,now());}
 function scope(fid,actor,permission){const m=membership(fid,actor);return m.role==='owner'||!!get("SELECT 1 FROM entrustments WHERE fellowship=? AND holder=? AND scope=? AND status='active' AND expires>?",fid,actor,permission,now());}
 function currentCovenant(fid){return get('SELECT covenant FROM fellowships WHERE id=?',fid).covenant;}
 function reviewCovenant(fid,t){const v=get("SELECT * FROM covenant_proposals WHERE fellowship=? AND status='pending'",fid);if(!v)return;
  if(!get("SELECT 1 FROM members m WHERE m.fellowship=? AND m.active=1 AND NOT EXISTS (SELECT 1 FROM covenant_votes cv WHERE cv.proposal=? AND cv.actor=m.user_id AND cv.decision='accept')",fid,v.id)){
   run('UPDATE fellowships SET covenant=? WHERE id=?',v.body,fid);run("UPDATE covenant_proposals SET status='adopted' WHERE id=?",v.id);run('UPDATE invites SET used=1 WHERE fellowship=? AND used=0',fid);audit(fid,v.author,'covenantAdopted',v.id);
  }
 }
 function withdrawRecord(nid,t){run("UPDATE federation_shares SET desired='withdraw',delivery='pending',attempts=0,next_attempt=0,updated=? WHERE need_id=? AND desired='publish'",t,nid);}
 const cross=crossAgreement.create({get,all,run,tx,requireThat,str,now,cfg:options.federation,membership,withdrawRecord,audit,neutralValidate:federation.rewardFree});
 function founded(){return get('SELECT fellowship FROM kingdom_founding WHERE slot=1');}
 function foundingStatus(){return options.founderCode||founded()?{name:FOUNDING_NAME,available:!!options.founderCode&&!founded()&&!get('SELECT id FROM fellowships WHERE lower(name)=lower(?)',FOUNDING_NAME)}:null;}
 function command(actor,input){const action=str(input.action,40),requestId=str(input.requestId,100);requireThat(input.expectedActor===undefined||input.expectedActor===actor,403,'Queued command belongs to a different account');requireThat(/^[a-zA-Z0-9-]{16,100}$/.test(requestId),400,'Invalid request ID');const p=input.payload||{};requireThat(p&&typeof p==='object'&&!Array.isArray(p),400,'Invalid payload');
  const signature=hash(JSON.stringify([action,p]));
  return tx(()=>{const prior=get('SELECT * FROM requests WHERE actor=? AND request_id=?',actor,requestId);if(prior){requireThat(prior.digest===signature,409,'Request ID already used for different content');return JSON.parse(prior.result);}
   let result;const id=randomUUID(),t=now();
   switch(action){
    case 'createFellowship':case 'foundWatertown':{
     const founding=action==='foundWatertown',name=founding?FOUNDING_NAME:str(p.name,120),covenant=str(p.covenant,2000);requireThat(p.accept===true,400,'Explicit covenant acceptance required');
     if(founding){
      requireThat(typeof options.founderCode==='string'&&typeof p.founderCode==='string'&&p.founderCode.length<=256&&equal(p.founderCode,options.founderCode),403,'Private founding code required');
      requireThat(foundingStatus()?.available,409,'Founding Fellowship already exists or requires operator review');
     }else if(options.founderCode||founded())requireThat(name.toLowerCase()!==FOUNDING_NAME.toLowerCase(),403,'Use the protected founding setup');
     run('INSERT INTO fellowships VALUES(?,?,?,?)',id,name,covenant,actor);run('INSERT INTO members VALUES(?,?,?,?,1)',id,actor,'owner',t);
     if(founding)run('INSERT INTO kingdom_founding VALUES(1,?)',id);
     audit(id,actor,action,id);result={id};break;}
    case 'invite':{
     const fid=str(p.fellowship,100);owner(fid,actor);const target=get('SELECT id FROM users WHERE username=?',username(p.username));requireThat(target&&target.id!==actor,400,'Invite an existing distinct account');requireThat(!get('SELECT 1 FROM members WHERE fellowship=? AND user_id=? AND active=1',fid,target.id),409,'Already a member');
     const code=token();run('INSERT INTO invites VALUES(?,?,?,?,0)',hash(code),fid,target.id,t+48*3600000);audit(fid,actor,action,target.id);
     // Deliver code directly once; do not retain a plaintext invite in replay logs.
     result={code,expires:t+48*3600000};break;}
    case 'acceptInvite':{
     const i=get('SELECT * FROM invites WHERE digest=?',hash(str(p.code,100)));requireThat(i&&i.target===actor&&!i.used&&i.expires>t,404,'Invitation invalid or expired');requireThat(p.accept===true,400,'Explicit covenant acceptance required');requireThat(p.covenant===currentCovenant(i.fellowship),409,'Read and accept the current covenant');
     run('INSERT INTO members VALUES(?,?,?,?,1) ON CONFLICT(fellowship,user_id) DO UPDATE SET active=1,accepted=excluded.accepted',i.fellowship,actor,'member',t);run('UPDATE invites SET used=1 WHERE digest=?',i.digest);run("UPDATE covenant_proposals SET status='withdrawn' WHERE fellowship=? AND status='pending'",i.fellowship);audit(i.fellowship,actor,action,actor);result={id:i.fellowship};break;}
    case 'revokeMember':{
     requireThat(p.confirm===true,400,'Explicit revocation confirmation required');const fid=str(p.fellowship,100),target=str(p.userId,100);owner(fid,actor);requireThat(target!==actor,400,'Owner cannot revoke themselves');membership(fid,target);cross.blockRevocation(fid,target);
     requireThat(!get("SELECT 1 FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (c.helper=? OR n.owner=?) AND c.status IN ('active','reported','disputed')",fid,target,target),409,'Resolve active commitments before revocation');
     run("UPDATE commitments SET status='declined',updated=? WHERE status='proposed' AND need_id IN (SELECT id FROM needs WHERE fellowship=?) AND (helper=? OR need_id IN (SELECT id FROM needs WHERE fellowship=? AND owner=?))",t,fid,target,fid,target);
     for(const row of all("SELECT id FROM needs WHERE fellowship=? AND owner=? AND status='open'",fid,target))withdrawRecord(row.id,t);run("UPDATE needs SET status='closed' WHERE fellowship=? AND owner=? AND status='open'",fid,target);
     run('UPDATE invites SET used=1 WHERE fellowship=? AND target=?',fid,target);run('UPDATE members SET active=0 WHERE fellowship=? AND user_id=?',fid,target);run("UPDATE entrustments SET status='revoked' WHERE fellowship=? AND holder=? AND status IN ('offered','active')",fid,target);run("UPDATE covenant_proposals SET status='withdrawn' WHERE fellowship=? AND status='pending'",fid);run("UPDATE witness_requests SET status='withdrawn',updated=? WHERE witness=? AND status IN ('proposed','approved') AND commitment IN (SELECT c.id FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=?)",t,target,fid);audit(fid,actor,action,target);result={id:target};break;}
    case 'post':{
     const fid=str(p.fellowship,100);membership(fid,actor);requireThat(p.share===true,400,'Confirm sharing with this Fellowship');
     requireThat(['need','service','resource'].includes(p.kind),400,'Invalid record kind');
     const mode=p.kind==='service'?p.mode:'mutual-aid';requireThat(['mutual-aid','voluntary','paid'].includes(mode),400,'Invalid service mode');
     const terms=mode==='paid'?str(p.terms,500):null;
     run('INSERT INTO needs(id,fellowship,owner,kind,title,detail,mode,terms,status,created) VALUES(?,?,?,?,?,?,?,?,?,?)',id,fid,actor,p.kind,str(p.title,120),str(p.detail,1200),mode,terms,'open',t);audit(fid,actor,action,id);result={id};break;}
    case 'propose':{
     const n=need(str(p.needId,100),actor);requireThat(n.owner!==actor&&n.status==='open',409,'Only another member may answer an open record');requireThat(p.accept===true,400,'Confirm displayed terms');
     requireThat(!get("SELECT 1 FROM commitments WHERE need_id=? AND helper=? AND status='proposed'",n.id,actor),409,'Already proposed');
     run('INSERT INTO commitments VALUES(?,?,?,?,?,?,?,?,?,?)',id,n.id,actor,'proposed',n.mode,n.terms,null,null,t,t);audit(n.fellowship,actor,action,id);result={id};break;}
    case 'accept':case 'decline':case 'report':case 'confirm':case 'dispute':case 'release':{
     const {c,n}=commitment(str(p.commitmentId,100),actor);let status,recordStatus=n.status,note=c.note,confirmation=c.confirmation;requireThat(!get("SELECT 1 FROM jubilee WHERE commitment=? AND status='pending'",c.id),409,'Resolve pending Jubilee review first');
     if(action==='accept'){requireThat(actor===n.owner&&c.status==='proposed'&&n.status==='open',409,'Proposal cannot be accepted');membership(n.fellowship,c.helper);requireThat(p.accept===true,400,'Confirm agreement');status='active';recordStatus='committed';run("UPDATE commitments SET status='declined',updated=? WHERE need_id=? AND id<>? AND status='proposed'",t,n.id,c.id);}
     if(action==='decline'){requireThat(p.confirm===true,400,'Explicit decline confirmation required');requireThat(c.status==='proposed',409,'Proposal is no longer pending');status='declined';}
     if(action==='report'){requireThat(actor===c.helper&&c.status==='active',409,'Only the helper can report an active outcome');note=str(p.note,1000);status='reported';}
     if(action==='confirm'){requireThat(actor===n.owner&&c.status==='reported'&&actor!==c.helper,409,'Only the other participant may confirm a reported outcome');confirmation=str(p.note,1000);status='confirmed';recordStatus='fulfilled';}
     if(action==='dispute'){requireThat(actor===n.owner&&c.status==='reported',409,'Only the other participant may dispute a reported outcome');confirmation=str(p.note,1000);status='disputed';}
     if(action==='release'){requireThat(c.status==='active'&&c.mode!=='paid',409,'Paid or disputed obligations require mutual Jubilee review');confirmation=str(p.note,1000);status='released';recordStatus='open';}
     run('INSERT INTO commitment_history VALUES(?,?,?,?,?,?,?)',id,c.id,actor,action,note,confirmation,t);run('UPDATE commitments SET status=?,note=?,confirmation=?,updated=? WHERE id=?',status,note,confirmation,t,c.id);run('UPDATE needs SET status=? WHERE id=?',recordStatus,n.id);if(recordStatus!=='open')withdrawRecord(n.id,t);audit(n.fellowship,actor,action,c.id);result={id:c.id,status};break;}
    case 'close':{
     requireThat(p.confirm===true,400,'Explicit closure confirmation required');const n=need(str(p.needId,100),actor);requireThat(n.owner===actor&&n.status==='open',409,'Only owner can close an open record');run("UPDATE commitments SET status='declined',updated=? WHERE need_id=? AND status='proposed'",t,n.id);run("UPDATE needs SET status='closed' WHERE id=?",n.id);withdrawRecord(n.id,t);audit(n.fellowship,actor,action,n.id);result={id:n.id};break;}

    case 'proposeCovenant':{
     const fid=str(p.fellowship,100);owner(fid,actor);requireThat(p.confirm===true,400,'Confirm proposal');const body=str(p.body,2000);requireThat(body!==currentCovenant(fid),400,'Covenant unchanged');requireThat(!get("SELECT 1 FROM covenant_proposals WHERE fellowship=? AND status='pending'",fid),409,'A proposal is already pending');
     run("INSERT INTO covenant_proposals VALUES(?,?,?,?,'pending',?)",id,fid,actor,body,t);run("INSERT INTO covenant_votes VALUES(?,?,'accept',?)",id,actor,t);audit(fid,actor,action,id);reviewCovenant(fid,t);result={id};break;}
    case 'voteCovenant':{
     const v=get("SELECT * FROM covenant_proposals WHERE id=?",str(p.proposalId,100));requireThat(v,404,'Proposal not available');membership(v.fellowship,actor);requireThat(v.status==='pending',409,'Proposal closed');requireThat(['accept','decline'].includes(p.decision)&&p.confirm===true,400,'Explicit decision required');
     requireThat(p.body===v.body,409,'Read the exact proposed covenant');run('INSERT INTO covenant_votes VALUES(?,?,?,?) ON CONFLICT(proposal,actor) DO UPDATE SET decision=excluded.decision,created=excluded.created',v.id,actor,p.decision,t);
     if(p.decision==='decline')run("UPDATE covenant_proposals SET status='declined' WHERE id=?",v.id);else reviewCovenant(v.fellowship,t);audit(v.fellowship,actor,action,v.id);result={id:v.id};break;}
    case 'offerRole':{
     const fid=str(p.fellowship,100),holder=str(p.userId,100);owner(fid,actor);membership(fid,holder);requireThat(holder!==actor&&p.scope==='moderation-review',400,'Only a limited moderation-review role may be entrusted');const days=Number(p.days);requireThat(Number.isInteger(days)&&days>=1&&days<=90,400,'Role must expire within 1–90 days');requireThat(p.confirm===true,400,'Confirm role offer');
     run("INSERT INTO entrustments VALUES(?,?,?,?,?,?,'offered',?)",id,fid,holder,p.scope,str(p.purpose,300),t+days*86400000,t);audit(fid,actor,action,id);result={id};break;}
    case 'acceptRole':case 'revokeRole':{
     const v=get('SELECT * FROM entrustments WHERE id=?',str(p.roleId,100));requireThat(v,404,'Role not available');membership(v.fellowship,actor);requireThat(p.confirm===true,400,'Confirm role decision');let status;
     if(action==='acceptRole'){requireThat(v.holder===actor&&v.status==='offered'&&v.expires>t,403,'Role offer not available');status='active';}
     else{requireThat(actor===v.holder||scope(v.fellowship,actor,'owner-only'),403,'Role revocation not permitted');requireThat(['offered','active'].includes(v.status),409,'Role already closed');status='revoked';}
     run('UPDATE entrustments SET status=? WHERE id=?',status,v.id);audit(v.fellowship,actor,action,v.id);result={id:v.id,status};break;}
    case 'requestWitness':{
     const {c,n}=commitment(str(p.commitmentId,100),actor);requireThat(c.status==='confirmed',409,'Outcome must first be confirmed by both participants');const witness=str(p.userId,100);membership(n.fellowship,witness);requireThat(witness!==c.helper&&witness!==n.owner,400,'Witness must be a third member');requireThat(p.confirm===true,400,'Consent to share the exact witness summary');requireThat(!get("SELECT 1 FROM witness_requests WHERE commitment=? AND witness=? AND status IN ('proposed','approved','attested')",c.id,witness),409,'Witness already requested');
     run("INSERT INTO witness_requests VALUES(?,?,?,?,'proposed',?,NULL,?,?)",id,c.id,actor,witness,str(p.summary,500),t,t);audit(n.fellowship,actor,action,id);result={id};break;}
    case 'approveWitness':case 'attestWitness':case 'withdrawWitness':{
     const w=get('SELECT * FROM witness_requests WHERE id=?',str(p.witnessId,100));requireThat(w,404,'Witness request unavailable');const c=get('SELECT * FROM commitments WHERE id=?',w.commitment),n=need(c.need_id,actor);const participant=actor===n.owner||actor===c.helper;let status,attestation=w.attestation;requireThat(p.confirm===true,400,'Explicit consent required');
     if(action==='approveWitness'){requireThat(participant&&actor!==w.requester&&w.status==='proposed',403,'Only the other participant may approve');membership(n.fellowship,w.witness);requireThat(p.summary===w.summary,409,'Review the exact summary');status='approved';}
     if(action==='attestWitness'){requireThat(actor===w.witness&&w.status==='approved',403,'Only the invited independent witness may attest');attestation=str(p.note,1000);status='attested';}
     if(action==='withdrawWitness'){requireThat((participant||actor===w.witness)&&['proposed','approved'].includes(w.status),403,'Request cannot be withdrawn');status='withdrawn';}
     run('UPDATE witness_requests SET status=?,attestation=?,updated=? WHERE id=?',status,attestation,t,w.id);audit(n.fellowship,actor,action,w.id);result={id:w.id,status};break;}
    case 'proposeJubilee':{
     const {c,n}=commitment(str(p.commitmentId,100),actor);requireThat(['active','disputed','reported'].includes(c.status),409,'Obligation is not reviewable');requireThat(['release','rework','addendum'].includes(p.kind)&&p.confirm===true,400,'Confirm the proposed review');requireThat(p.kind!=='addendum'||c.status==='active',409,'Only an active agreement can receive an addendum');requireThat(!get("SELECT 1 FROM jubilee WHERE commitment=? AND status='pending'",c.id),409,'Review already pending');
     run("INSERT INTO jubilee VALUES(?,?,?,?,?,'pending',?,?)",id,c.id,actor,p.kind,str(p.note,1000),t,t);audit(n.fellowship,actor,action,id);result={id};break;}
    case 'decideJubilee':{
     const j=get('SELECT * FROM jubilee WHERE id=?',str(p.reviewId,100));requireThat(j,404,'Review unavailable');const {c,n}=commitment(j.commitment,actor);requireThat(j.status==='pending'&&actor!==j.proposer,403,'Only the other participant may decide');requireThat(['accept','decline'].includes(p.decision)&&p.confirm===true&&p.note===j.note,400,'Review and explicitly decide on the exact proposal');
     if(p.decision==='accept'){requireThat(['active','reported','disputed'].includes(c.status),409,'Agreement changed');if(j.kind==='release'){run("UPDATE commitments SET status='released',updated=? WHERE id=?",t,c.id);run("UPDATE needs SET status='open' WHERE id=?",n.id);}if(j.kind==='rework'){run('INSERT INTO commitment_history VALUES(?,?,?,?,?,?,?)',id,c.id,actor,'rework',c.note,c.confirmation,t);run("UPDATE commitments SET status='active',note=NULL,confirmation=NULL,updated=? WHERE id=?",t,c.id);}if(j.kind==='addendum')requireThat(c.status==='active',409,'Agreement changed');}
     const status=p.decision==='accept'?'accepted':'declined';run('UPDATE jubilee SET status=?,updated=? WHERE id=?',status,t,j.id);audit(n.fellowship,actor,action,j.id);result={id:j.id,status};break;}
    case 'reportConcern':{
     const fid=str(p.fellowship,100);membership(fid,actor);requireThat(p.confirm===true,400,'Confirm sharing with authorized reviewers');run("INSERT INTO moderation VALUES(?,?,?,?,'open',NULL,NULL,?,?)",id,fid,actor,str(p.detail,1000),t,t);audit(fid,actor,action,id);result={id};break;}
    case 'resolveConcern':{
     const m=get('SELECT * FROM moderation WHERE id=?',str(p.caseId,100));requireThat(m,404,'Case unavailable');requireThat(scope(m.fellowship,actor,'moderation-review')&&actor!==m.reporter,403,'Independent authorized reviewer required');requireThat(m.status==='open'&&p.confirm===true,409,'Confirm an open case');run("UPDATE moderation SET status='reviewed',resolution=?,reviewer=?,updated=? WHERE id=?",str(p.note,1000),actor,t,m.id);audit(m.fellowship,actor,action,m.id);result={id:m.id};break;}

    case 'publishFederation':{
     const n=need(str(p.needId,100),actor),cfg=options.federation;
     requireThat(cfg,409,'No federation peer configured by this server operator');
     requireThat(n.owner===actor&&n.status==='open',403,'Only the owner of an open record may publish');
     requireThat(n.terms===null&&['mutual-aid','voluntary'].includes(n.mode),400,'FellowFare federation is voluntary mutual aid only; no compensation or spendable rewards');
     requireThat(p.peer===cfg.peer&&p.fingerprint===cfg.fingerprint&&p.confirm===true,400,'Explicit consent to the selected peer and fields required');
     requireThat(p.terms===n.terms,409,'Review exact compensation terms before sharing');
     requireThat(!get("SELECT 1 FROM federation_shares WHERE need_id=? AND peer=? AND desired='publish'",n.id,cfg.peer),409,'A share already exists for this peer');
     run("INSERT INTO federation_shares(id,need_id,actor,peer,fingerprint,label,kind,title,summary,mode,terms,desired,delivery,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,'publish','pending',?,?)",id,n.id,actor,cfg.peer,cfg.fingerprint,cfg.label,n.kind,str(p.title,120),str(p.summary,500),n.mode,n.terms,t,t);
     audit(n.fellowship,actor,action,id);result={id,status:'pending'};break;}
    case 'withdrawFederation':{
     const s=get('SELECT * FROM federation_shares WHERE id=?',str(p.shareId,100));requireThat(s,404,'Share unavailable');const n=need(s.need_id,actor);
     requireThat(s.actor===actor&&s.desired==='publish'&&p.confirm===true,403,'Only the publisher may withdraw with consent');
     run("UPDATE federation_shares SET desired='withdraw',delivery='pending',attempts=0,next_attempt=0,updated=? WHERE id=?",t,s.id);
     audit(n.fellowship,actor,action,s.id);result={id:s.id,status:'pending'};break;}
    case 'crossPropose':case 'crossAccept':case 'crossDecline':case 'crossReport':case 'crossConfirm':case 'crossDispute':result=cross.local(actor,action,p);break;
    default:throw new Fault(400,'Unknown command');
   }
   const saved=action==='invite'?{issued:true,expires:result.expires}:result;run('INSERT INTO requests VALUES(?,?,?,?)',actor,requestId,signature,JSON.stringify(saved));return result;
  });
 }
 function invitePreview(actor,code){const i=get('SELECT i.target,i.expires,i.used,f.id,f.name,f.covenant FROM invites i JOIN fellowships f ON f.id=i.fellowship WHERE i.digest=?',hash(str(code,100)));requireThat(i&&i.target===actor&&!i.used&&i.expires>now(),404,'Invitation invalid or expired');return {id:i.id,name:i.name,covenant:i.covenant};}
 function snapshot(actor){
  const fellowships=all('SELECT f.*,m.role FROM fellowships f JOIN members m ON m.fellowship=f.id WHERE m.user_id=? AND m.active=1',actor);
  return fellowships.map(f=>({...f,members:all('SELECT u.id,u.username,u.name,m.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.fellowship=? AND m.active=1',f.id),
   needs:all('SELECT * FROM needs WHERE fellowship=? ORDER BY created DESC',f.id),
   commitments:all('SELECT c.* FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (n.owner=? OR c.helper=?) ORDER BY c.created DESC',f.id,actor,actor),
   history:all('SELECT h.* FROM commitment_history h JOIN commitments c ON c.id=h.commitment JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (n.owner=? OR c.helper=?) ORDER BY h.created DESC',f.id,actor,actor),
   covenants:all('SELECT * FROM covenant_proposals WHERE fellowship=? ORDER BY created DESC',f.id).map(v=>({...v,votes:all('SELECT actor,decision FROM covenant_votes WHERE proposal=?',v.id)})),
   roles:all('SELECT * FROM entrustments WHERE fellowship=? ORDER BY created DESC',f.id),
   witnesses:all("SELECT w.*,n.title AS title FROM witness_requests w JOIN commitments c ON c.id=w.commitment JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (n.owner=? OR c.helper=? OR (w.witness=? AND w.status IN ('approved','attested'))) ORDER BY w.created DESC",f.id,actor,actor,actor),
   jubilee:all('SELECT j.* FROM jubilee j JOIN commitments c ON c.id=j.commitment JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (n.owner=? OR c.helper=?) ORDER BY j.created DESC',f.id,actor,actor),
   organiserService: f.role==='owner'?all("SELECT c.id,c.need_id,n.title,c.helper,c.status,c.updated FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND c.status IN ('active','reported','confirmed','disputed') ORDER BY c.updated DESC",f.id):[],
   federationPeer:options.federation?{peer:options.federation.peer,fingerprint:options.federation.fingerprint,label:options.federation.label}:null,
   shares:all('SELECT s.id,s.need_id,s.peer,s.fingerprint,s.label,s.title,s.summary,s.mode,s.terms,s.desired,s.delivery,s.event_id,s.attempts FROM federation_shares s JOIN needs n ON n.id=s.need_id WHERE n.fellowship=? AND s.actor=? ORDER BY s.created DESC',f.id,actor),
   moderation:all('SELECT * FROM moderation WHERE fellowship=? AND (reporter=? OR ?=1) ORDER BY created DESC',f.id,actor,scope(f.id,actor,'moderation-review')?1:0)}));
 }

 // Operator-only worker functions. No HTTP route exposes the administrator token or dispatch control.
 function acquireBridge(worker){return tx(()=>{const t=now(),lease=get("SELECT * FROM federation_leases WHERE name='dispatch'");if(lease&&lease.expires>t)return false;run("INSERT INTO federation_leases VALUES('dispatch',?,?) ON CONFLICT(name) DO UPDATE SET owner=excluded.owner,expires=excluded.expires",worker,t+120000);return true;});}
 function releaseBridge(worker){run("DELETE FROM federation_leases WHERE name='dispatch' AND owner=?",worker);}
 function pendingBridge(){const cfg=options.federation;if(!cfg)return null;return get("SELECT * FROM federation_shares WHERE peer=? AND fingerprint=? AND delivery='pending' AND (desired='withdraw' OR (terms IS NULL AND mode IN ('mutual-aid','voluntary'))) AND next_attempt<=? ORDER BY CASE desired WHEN 'withdraw' THEN 0 ELSE 1 END,created LIMIT 1",cfg.peer,cfg.fingerprint,now());}
 function completeBridge(row,eventId){return tx(()=>{const current=get('SELECT * FROM federation_shares WHERE id=?',row.id);if(current?.desired!==row.desired)return false;run("UPDATE federation_shares SET delivery='acknowledged',event_id=?,updated=? WHERE id=?",eventId,now(),row.id);return true;});}
 function failBridge(row){return tx(()=>{const current=get('SELECT * FROM federation_shares WHERE id=?',row.id);if(current?.desired!==row.desired)return false;const t=now(),attempt=current.attempts+1;run('UPDATE federation_shares SET attempts=?,next_attempt=?,updated=? WHERE id=?',attempt,t+Math.min(3600000,5000*2**Math.min(attempt,10)),t,row.id);return true;});}
 async function dispatchBridge(transport=federation.gateway(options.federation)){const worker=randomUUID();if(!acquireBridge(worker))return {status:'busy'};try{const q=cross.pending();if(q){try{const event=await transport.send(JSON.parse(q.packet));cross.sent(q,event);return {status:'acknowledged',id:q.id};}catch{cross.failed(q);return {status:'retry-pending',id:q.id};}}const row=pendingBridge();if(!row)return {status:'idle'};try{const event=await transport.send(federation.packet(row,row.desired));return {status:completeBridge(row,event)?'acknowledged':'superseded',id:row.id};}catch{failBridge(row);return {status:'retry-pending',id:row.id};}}finally{releaseBridge(worker);}}
 return {register,login,identify,logout,command,snapshot,foundingStatus,invitePreview,dispatchBridge,crossSnapshot:cross.snapshot,ingestBridge:cross.ingest,close:()=>db.close()};
}
function createApp({dbPath,origin,joinCode,founderCode,secure=false,federationConfig=null,webRoot=null,webFiles=[]}){
 const service=community(dbPath,{joinCode,founderCode,federation:federationConfig});const rates=new Map();const webAllow=new Set(webFiles);
 const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json'};
 const server=createServer(async(req,res)=>{
  const reply=(status,payload,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(payload));};
  const cookie=secret=>'koh_session='+secret+'; Path=/; HttpOnly; SameSite=Strict; '+(secure?'Secure; ':'')+'Max-Age='+(secret?604800:0);
  try{
   const url=new URL(req.url,'http://local');const route=url.pathname;
   if(req.method==='GET'&&webRoot&&(route==='/Kingdom'||route.startsWith('/Kingdom/'))){
    if(route==='/Kingdom'){res.writeHead(302,{Location:'/Kingdom/','Cache-Control':'no-store'});return res.end();}
    if(route==='/Kingdom/research'){res.writeHead(302,{Location:'/Kingdom/research/','Cache-Control':'no-store'});return res.end();}
    const name=route==='/Kingdom/'?'index.html':route==='/Kingdom/research/'?'research/index.html':route.slice('/Kingdom/'.length);
    requireThat(webAllow.has(name)&&mime[path.extname(name)],404,'Not found');
    const bytes=readFileSync(path.join(webRoot,name));
    res.writeHead(200,{'Content-Type':mime[path.extname(name)],'Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(bytes);
   }
   if(req.method==='GET'&&['/','/app.js','/outbox.js','/sw.js'].includes(route)){
    const file=route==='/'?'index.html':route.slice(1);res.writeHead(200,{'Content-Type':route==='/'?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(readFileSync(path.join(__dirname,file)));
   }
   requireThat(route.startsWith('/api/'),404,'Not found');
   const secret=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('koh_session='))?.slice('koh_session='.length);
   if(req.method==='GET'&&route==='/api/snapshot'){const u=service.identify(secret);return reply(200,{user:u,fellowships:service.snapshot(u.id),cross:service.crossSnapshot(u.id),founding:service.foundingStatus()});}
   requireThat(req.method==='POST',405,'Method not allowed');
   requireThat(req.headers.origin===origin,403,'Origin not allowed');
   requireThat((req.headers['content-type']||'').split(';')[0]==='application/json',415,'JSON required');
   let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;requireThat(size<=16384,413,'Request too large');chunks.push(chunk);}
   let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Fault(400,'Invalid JSON');}
   requireThat(input&&typeof input==='object'&&!Array.isArray(input),400,'Invalid input');
   if(route==='/api/register'||route==='/api/login'){
    const ip=req.socket.remoteAddress||'unknown',t=now();if(rates.size>10000){for(const [k,v] of rates)if(v.until<=t)rates.delete(k);}
    requireThat(rates.has(ip)||rates.size<10000,429,'Try again later');let r=rates.get(ip);if(!r||r.until<=t)r={count:0,until:t+15*60000};r.count++;rates.set(ip,r);requireThat(r.count<=20,429,'Too many sign-in attempts');
    const s=route.endsWith('register')?service.register(input):service.login(input);return reply(200,{ok:true},{'Set-Cookie':cookie(s)});
   }
   const u=service.identify(secret);
   if(route==='/api/logout'){service.logout(secret);return reply(200,{ok:true},{'Set-Cookie':cookie('')});}
   if(route==='/api/invite-preview')return reply(200,service.invitePreview(u.id,input.code));
   if(route==='/api/command')return reply(200,service.command(u.id,input));
   throw new Fault(404,'Not found');
  }catch(e){if(!(e instanceof Fault))console.error('Community request failed:',e.code||e.name);if(!res.headersSent)reply(e.status||500,{error:e.status?e.message:'Internal server error'});else res.end();}
 });
 server.on('close',()=>service.close());return server;
}
module.exports={createApp,community};
if(require.main===module){
 const port=Number(process.env.PORT||8787),host=process.env.HOST||'127.0.0.1',origin=process.env.KOH_ORIGIN||'http://127.0.0.1:'+port;
 const url=new URL(origin),secure=url.protocol==='https:';if(host!=='127.0.0.1'&&host!=='::1'&&(!secure||!process.env.KOH_JOIN_CODE||process.env.KOH_JOIN_CODE.length<24))throw Error('Non-loopback binding requires HTTPS origin and strong registration code');
 const webManifest=path.join(__dirname,'web-manifest.json');const packaged=require('node:fs').existsSync(webManifest);
 createApp({webRoot:packaged?path.join(__dirname,'web'):null,webFiles:packaged?JSON.parse(readFileSync(webManifest,'utf8')):[],dbPath:process.env.KOH_DB||'kingdom-community.sqlite',origin,joinCode:process.env.KOH_JOIN_CODE,founderCode:process.env.KOH_FOUNDER_CODE,secure,federationConfig:federation.config()}).listen(port,host,()=>console.log('Community listening on '+host+':'+port));
}
