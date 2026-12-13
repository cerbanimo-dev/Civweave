'use strict';
const {DatabaseSync}=require('node:sqlite');
const {randomUUID,randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const hash=v=>createHash('sha256').update(v).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const now=()=>Date.now();
class Fault extends Error{constructor(status,message){super(message);this.status=status;}}
const requireThat=(condition,status,message)=>{if(!condition)throw new Fault(status,message);};
function str(value,max,min=1){requireThat(typeof value==='string',400,'Text required');const s=value.trim();requireThat(s.length>=min&&s.length<=max,400,'Invalid text length');return s;}
function password(v){requireThat(typeof v==='string'&&v.length>=12&&v.length<=256,400,'Password must contain 12–256 characters');return v;}
function username(v){const s=str(v,40).toLowerCase();requireThat(/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(s),400,'Use 3–40 letters, digits, dots, hyphens or underscores');return s;}
function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function community(dbPath, options={}){
 const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
 db.exec(`
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,digest TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS fellowships(id TEXT PRIMARY KEY,name TEXT NOT NULL,covenant TEXT NOT NULL,owner TEXT NOT NULL REFERENCES users(id));
 CREATE TABLE IF NOT EXISTS members(fellowship TEXT NOT NULL REFERENCES fellowships(id),user_id TEXT NOT NULL REFERENCES users(id),role TEXT NOT NULL CHECK(role IN ('owner','member')),accepted INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(fellowship,user_id));
 CREATE TABLE IF NOT EXISTS invites(digest TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),target TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS needs(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),owner TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('need','service','resource')),title TEXT NOT NULL,detail TEXT NOT NULL,mode TEXT NOT NULL CHECK(mode IN ('mutual-aid','voluntary','paid')),terms TEXT,status TEXT NOT NULL CHECK(status IN ('open','committed','fulfilled','closed')),created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS commitments(id TEXT PRIMARY KEY,need_id TEXT NOT NULL REFERENCES needs(id),helper TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL CHECK(status IN ('proposed','active','reported','confirmed','disputed','released','declined')),mode TEXT NOT NULL,terms TEXT,note TEXT,confirmation TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS one_live_commitment ON commitments(need_id) WHERE status IN ('active','reported','disputed','confirmed');
 CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,fellowship TEXT NOT NULL REFERENCES fellowships(id),actor TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,object_id TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(actor TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,digest TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,request_id));
 `);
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
 function command(actor,input){const action=str(input.action,40),requestId=str(input.requestId,100);requireThat(input.expectedActor===undefined||input.expectedActor===actor,403,'Queued command belongs to a different account');requireThat(/^[a-zA-Z0-9-]{16,100}$/.test(requestId),400,'Invalid request ID');const p=input.payload||{};requireThat(p&&typeof p==='object'&&!Array.isArray(p),400,'Invalid payload');
  const signature=hash(JSON.stringify([action,p]));
  return tx(()=>{const prior=get('SELECT * FROM requests WHERE actor=? AND request_id=?',actor,requestId);if(prior){requireThat(prior.digest===signature,409,'Request ID already used for different content');return JSON.parse(prior.result);}
   let result;const id=randomUUID(),t=now();
   switch(action){
    case 'createFellowship':{
     const name=str(p.name,120),covenant=str(p.covenant,2000);requireThat(p.accept===true,400,'Explicit covenant acceptance required');
     run('INSERT INTO fellowships VALUES(?,?,?,?)',id,name,covenant,actor);run('INSERT INTO members VALUES(?,?,?,?,1)',id,actor,'owner',t);audit(id,actor,action,id);result={id};break;}
    case 'invite':{
     const fid=str(p.fellowship,100);owner(fid,actor);const target=get('SELECT id FROM users WHERE username=?',username(p.username));requireThat(target&&target.id!==actor,400,'Invite an existing distinct account');requireThat(!get('SELECT 1 FROM members WHERE fellowship=? AND user_id=? AND active=1',fid,target.id),409,'Already a member');
     const code=token();run('INSERT INTO invites VALUES(?,?,?,?,0)',hash(code),fid,target.id,t+48*3600000);audit(fid,actor,action,target.id);
     // Deliver code directly once; do not retain a plaintext invite in replay logs.
     result={code,expires:t+48*3600000};break;}
    case 'acceptInvite':{
     const i=get('SELECT * FROM invites WHERE digest=?',hash(str(p.code,100)));requireThat(i&&i.target===actor&&!i.used&&i.expires>t,404,'Invitation invalid or expired');requireThat(p.accept===true,400,'Explicit covenant acceptance required');
     run('INSERT INTO members VALUES(?,?,?,?,1) ON CONFLICT(fellowship,user_id) DO UPDATE SET active=1,accepted=excluded.accepted',i.fellowship,actor,'member',t);run('UPDATE invites SET used=1 WHERE digest=?',i.digest);audit(i.fellowship,actor,action,actor);result={id:i.fellowship};break;}
    case 'revokeMember':{
     requireThat(p.confirm===true,400,'Explicit revocation confirmation required');const fid=str(p.fellowship,100),target=str(p.userId,100);owner(fid,actor);requireThat(target!==actor,400,'Owner cannot revoke themselves');membership(fid,target);
     requireThat(!get("SELECT 1 FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (c.helper=? OR n.owner=?) AND c.status IN ('active','reported','disputed')",fid,target,target),409,'Resolve active commitments before revocation');
     run("UPDATE commitments SET status='declined',updated=? WHERE status='proposed' AND need_id IN (SELECT id FROM needs WHERE fellowship=?) AND (helper=? OR need_id IN (SELECT id FROM needs WHERE fellowship=? AND owner=?))",t,fid,target,fid,target);
     run("UPDATE needs SET status='closed' WHERE fellowship=? AND owner=? AND status='open'",fid,target);
     run('UPDATE invites SET used=1 WHERE fellowship=? AND target=?',fid,target);run('UPDATE members SET active=0 WHERE fellowship=? AND user_id=?',fid,target);audit(fid,actor,action,target);result={id:target};break;}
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
     const {c,n}=commitment(str(p.commitmentId,100),actor);let status,recordStatus=n.status,note=c.note,confirmation=c.confirmation;
     if(action==='accept'){requireThat(actor===n.owner&&c.status==='proposed'&&n.status==='open',409,'Proposal cannot be accepted');membership(n.fellowship,c.helper);requireThat(p.accept===true,400,'Confirm agreement');status='active';recordStatus='committed';run("UPDATE commitments SET status='declined',updated=? WHERE need_id=? AND id<>? AND status='proposed'",t,n.id,c.id);}
     if(action==='decline'){requireThat(p.confirm===true,400,'Explicit decline confirmation required');requireThat(c.status==='proposed',409,'Proposal is no longer pending');status='declined';}
     if(action==='report'){requireThat(actor===c.helper&&c.status==='active',409,'Only the helper can report an active outcome');note=str(p.note,1000);status='reported';}
     if(action==='confirm'){requireThat(actor===n.owner&&c.status==='reported'&&actor!==c.helper,409,'Only the other participant may confirm a reported outcome');confirmation=str(p.note,1000);status='confirmed';recordStatus='fulfilled';}
     if(action==='dispute'){requireThat(actor===n.owner&&c.status==='reported',409,'Only the other participant may dispute a reported outcome');confirmation=str(p.note,1000);status='disputed';}
     if(action==='release'){requireThat(c.status==='active',409,'Only an active commitment may be released; reported or disputed outcomes require separate review');confirmation=str(p.note,1000);status='released';recordStatus='open';}
     run('UPDATE commitments SET status=?,note=?,confirmation=?,updated=? WHERE id=?',status,note,confirmation,t,c.id);run('UPDATE needs SET status=? WHERE id=?',recordStatus,n.id);audit(n.fellowship,actor,action,c.id);result={id:c.id,status};break;}
    case 'close':{
     requireThat(p.confirm===true,400,'Explicit closure confirmation required');const n=need(str(p.needId,100),actor);requireThat(n.owner===actor&&n.status==='open',409,'Only owner can close an open record');run("UPDATE commitments SET status='declined',updated=? WHERE need_id=? AND status='proposed'",t,n.id);run("UPDATE needs SET status='closed' WHERE id=?",n.id);audit(n.fellowship,actor,action,n.id);result={id:n.id};break;}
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
   commitments:all('SELECT c.* FROM commitments c JOIN needs n ON n.id=c.need_id WHERE n.fellowship=? AND (n.owner=? OR c.helper=?) ORDER BY c.created DESC',f.id,actor,actor)}));
 }
 return {register,login,identify,logout,command,snapshot,invitePreview,close:()=>db.close()};
}
function createApp({dbPath,origin,joinCode,secure=false}){
 const service=community(dbPath,{joinCode});const rates=new Map();
 const server=createServer(async(req,res)=>{
  const reply=(status,payload,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(payload));};
  const cookie=secret=>'koh_session='+secret+'; Path=/; HttpOnly; SameSite=Strict; '+(secure?'Secure; ':'')+'Max-Age='+(secret?604800:0);
  try{
   const url=new URL(req.url,'http://local');const route=url.pathname;
   if(req.method==='GET'&&['/','/app.js','/outbox.js','/sw.js'].includes(route)){
    const file=route==='/'?'index.html':route.slice(1);res.writeHead(200,{'Content-Type':route==='/'?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(readFileSync(path.join(__dirname,file)));
   }
   requireThat(route.startsWith('/api/'),404,'Not found');
   const secret=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('koh_session='))?.slice('koh_session='.length);
   if(req.method==='GET'&&route==='/api/snapshot'){const u=service.identify(secret);return reply(200,{user:u,fellowships:service.snapshot(u.id)});}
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
 createApp({dbPath:process.env.KOH_DB||'kingdom-community.sqlite',origin,joinCode:process.env.KOH_JOIN_CODE,secure}).listen(port,host,()=>console.log('Community listening on '+host+':'+port));
}
