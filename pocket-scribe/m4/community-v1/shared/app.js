'use strict';
const root=document.getElementById('app'),status=document.getElementById('status');
let state=null,waiting=false,queuePass=null;
const outbox=typeof createOutbox==='function'&&globalThis.crypto?.subtle?createOutbox(localStorage,crypto):null;
let queueActor=null;
const e=(tag,text,parent)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(parent)parent.append(x);return x;};
function card(parent,title,description){const x=e('section',undefined,parent);e('h2',title,x);if(description)e('p',description,x);return x;}
async function api(route,data){const r=await fetch('/api/'+route,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok){const err=new Error(j.error||'Request failed');err.status=r.status;throw err;}return j;}
async function refresh(){try{state=await api('snapshot');}catch(err){if(err.status!==401)throw err;state=null;}if(state?.user.id!==queueActor){queuePass=null;queueActor=state?.user.id||null;}render();}
function button(parent,label,fn){const b=e('button',label,parent);b.type='button';b.onclick=()=>work(fn);return b;}
async function work(fn){if(waiting)return;waiting=true;status.textContent='Working…';try{await fn();if(status.textContent==='Working…')status.textContent='Confirmed by server.';}catch(err){status.textContent=err.message||'Connection failed. No confirmation received.';}finally{waiting=false;}}
function form(parent,defs,label,fn){const f=e('form',undefined,parent);for(const d of defs){const l=e('label',d.label,f);const x=e(d.options?'select':d.multi?'textarea':'input',undefined,l);x.name=d.name;if(d.options){for(const v of d.options){const o=e('option',v,x);o.value=v;}}else if(!d.multi)x.type=d.type||'text';x.required=d.required!==false;if(d.max)x.maxLength=d.max;}
 const b=e('button',label,f);b.type='submit';let pending=null;
 f.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(f),data=Object.fromEntries(fd);for(const d of defs)if(d.type==='checkbox')data[d.name]=fd.has(d.name);const fingerprint=JSON.stringify(data);if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};work(async()=>{await fn(data,pending.id);pending=null;});};
 return f;}
async function command(action,payload,id){const actor=state?.user.id;if(!actor)throw Error('Sign in first');const cmd={action,payload,requestId:id||crypto.randomUUID(),expectedActor:actor};const durable=outbox&&queuePass&&outbox.canQueue(action);if(durable)await outbox.put(actor,queuePass,cmd);let result;try{result=await api('command',cmd);}catch(err){if(durable){render();throw Error(err.status&&err.status<500?'Server rejected this action; review or discard it in the outbox. '+err.message:'Delivery unconfirmed. Encrypted action kept in the outbox for manual retry.');}throw err;}if(durable)outbox.remove(actor,cmd.requestId);return result;}
const check=(name,label)=>({name,label,type:'checkbox'}),field=(name,label,max,extra={})=>({name,label,max,...extra});
function commandForm(p,defs,label,action,extra){return form(p,defs,label,async(data,id)=>{await command(action,{...extra,...data},id);try{await refresh();}catch{status.textContent='Server accepted the action; refresh failed. Reconnect to see the current state.';render();}});}
function outboxPanel(p){
 const c=card(p,'Offline outbox','Optional: encrypt pending community actions on this device. The app never sends them automatically. Only retry after reviewing; signing out locks the outbox. Shared snapshots are not stored offline.');
 if(!outbox){e('p','Encrypted outbox unavailable; use HTTPS and a supported browser.',c);return;}
 const actor=state.user.id;let ids;try{ids=outbox.ids(actor);}catch{e('p','Browser storage unavailable.',c);return;}
 e('p',ids.length+' pending action(s)',c);
 if(!queuePass){form(c,[field('pass','Outbox passphrase (at least 12 characters, separate from account password)',256,{type:'password'})],'Enable / unlock',async d=>{if(d.pass.length<12)throw Error('Passphrase must have at least 12 characters');if(ids.length)await outbox.get(actor,d.pass,ids[0]);queuePass=d.pass;queueActor=actor;render();status.textContent='Outbox unlocked locally. No action sent.';});return;}
 button(c,'Lock outbox',async()=>{queuePass=null;render();status.textContent='Outbox locked.';});
 for(const id of ids){const item=e('article',undefined,c);e('p','Pending request '+id.slice(0,8),item);button(item,'Review action',async()=>{const cmd=await outbox.get(actor,queuePass,id);const detail=e('pre',JSON.stringify({action:cmd.action,payload:cmd.payload},null,2),item);detail.setAttribute('aria-label','Queued action');button(item,'Retry this action',async()=>{if(state?.user.id!==actor)throw Error('Sign in as the original account');await api('command',cmd);outbox.remove(actor,id);try{await refresh();}catch{render();status.textContent='Server acknowledged action; refresh failed.';}});status.textContent='Local preview only. No action sent.';});button(item,'Discard local copy',async()=>{if(!confirm('Discard this queued copy? An earlier attempt may already have reached the server.')){status.textContent='Kept pending action.';return;}outbox.remove(actor,id);render();status.textContent='Local copy discarded; server history unchanged.';});}
}

function governance(p,f){
 const me=state.user.id,own=f.role==='owner',name=id=>f.members.find(m=>m.id===id)?.name||'Former member';
 const g=card(p,'Covenant & entrusted roles','No spiritual rank. Roles grant only the named responsibility and expire.');
 if(own&&!f.covenants.some(v=>v.status==='pending'))commandForm(g,[field('body','Proposed covenant text',2000,{multi:true}),check('confirm','Propose this exact revision')],'Propose covenant','proposeCovenant',{fellowship:f.id});
 for(const v of f.covenants){const x=card(g,'Covenant revision · '+v.status,v.body);e('p',v.votes.filter(k=>k.decision==='accept').length+' acceptance(s)',x);if(v.status==='pending')commandForm(x,[{name:'decision',label:'Your decision',options:['accept','decline']},check('confirm','I reviewed the exact text')],'Record decision','voteCovenant',{proposalId:v.id,body:v.body});}
 if(own)for(const m of f.members.filter(m=>m.id!==me)){commandForm(g,[field('purpose','Responsibility for '+m.name,300),{name:'days',label:'Duration in days',options:['7','30','60','90']},check('confirm','Offer limited moderation review')],'Offer role','offerRole',{fellowship:f.id,userId:m.id,scope:'moderation-review'});}
 for(const r of f.roles){const x=card(g,name(r.holder)+' · '+r.scope,r.purpose);e('p',r.status+' · review/expiry '+new Date(r.expires).toLocaleDateString(),x);if(r.status==='offered'&&r.holder===me&&r.expires>Date.now())commandForm(x,[check('confirm','I voluntarily accept this limited role')],'Accept responsibility','acceptRole',{roleId:r.id});if(['offered','active'].includes(r.status)&&(own||r.holder===me))commandForm(x,[check('confirm','Confirm revocation or resignation')],'Revoke / resign','revokeRole',{roleId:r.id});}
 const moderation=card(p,'Care & moderation','Reports are visible to you and authorized reviewers; avoid unnecessary identifying details.');commandForm(moderation,[field('detail','Describe your concern',1000,{multi:true}),check('confirm','Share with authorized reviewers')],'Submit concern','reportConcern',{fellowship:f.id});
 const reviewer=own||f.roles.some(r=>r.holder===me&&r.scope==='moderation-review'&&r.status==='active'&&r.expires>Date.now());
 for(const m of f.moderation){const x=card(moderation,'Concern · '+m.status,m.detail);if(m.resolution)e('p',m.resolution,x);if(reviewer&&m.reporter!==me&&m.status==='open')commandForm(x,[field('note','Factual review and next steps',1000,{multi:true}),check('confirm','Record review')],'Record moderation review','resolveConcern',{caseId:m.id});}
 const w=card(p,'Witnessed receipts','A witness sees only the exact mutually approved summary. A witness statement is not independent proof of all facts.');
 for(const r of f.witnesses){const x=card(w,r.title+' · '+r.status,r.summary);e('p','Witness: '+name(r.witness),x);if(r.attestation)e('p','Witness statement: '+r.attestation,x);const participant=f.commitments.some(c=>c.id===r.commitment);
 if(participant&&r.requester!==me&&r.status==='proposed')commandForm(x,[check('confirm','Consent to share this exact summary with the named witness')],'Approve witness request','approveWitness',{witnessId:r.id,summary:r.summary});
 if(r.witness===me&&r.status==='approved')commandForm(x,[field('note','What you personally observed',1000,{multi:true}),check('confirm','I attest only to my own observations')],'Record witness statement','attestWitness',{witnessId:r.id});
 if(['proposed','approved'].includes(r.status)&&(participant||r.witness===me))commandForm(x,[check('confirm','Withdraw this pending request')],'Withdraw','withdrawWitness',{witnessId:r.id});}
}
function commitmentReview(y,f,c,n){
 const me=state.user.id;
 if(c.status==='confirmed')for(const member of f.members.filter(m=>m.id!==n.owner&&m.id!==c.helper&&!f.witnesses.some(w=>w.commitment===c.id&&w.witness===m.id&&['proposed','approved','attested'].includes(w.status))))commandForm(y,[field('summary','Summary to share with '+member.name,500,{multi:true}),check('confirm','Request witness with this exact summary')],'Request witness','requestWitness',{commitmentId:c.id,userId:member.id});
 const reviews=f.jubilee.filter(j=>j.commitment===c.id);
 for(const j of reviews){const x=card(y,'Jubilee · '+j.kind+' · '+j.status,j.note);if(j.status==='pending'&&j.proposer!==me)commandForm(x,[{name:'decision',label:'Your decision',options:['accept','decline']},check('confirm','I reviewed the exact proposal voluntarily')],'Record Jubilee decision','decideJubilee',{reviewId:j.id,note:j.note});}
 if(['active','reported','disputed'].includes(c.status)&&!reviews.some(j=>j.status==='pending'))commandForm(y,[{name:'kind',label:'Jubilee review type',options:c.status==='active'?['release','rework','addendum']:['release','rework']},field('note','Proposed release, rework or non-payment addendum (original paid terms remain)',1000,{multi:true}),check('confirm','Propose voluntary review; not yet effective')],'Propose Jubilee','proposeJubilee',{commitmentId:c.id});
 for(const h of f.history.filter(h=>h.commitment===c.id)){if(h.note||h.confirmation)e('p','History · '+h.action+': '+[h.note,h.confirmation].filter(Boolean).join(' / '),y);}
}
function federationPanel(p,f,n){
 const cfg=f.federationPeer,shares=f.shares.filter(s=>s.need_id===n.id);
 const x=card(p,'Federation','Share only manually written neutral fields. The selected receiving node may retain copies. Never include private faith data, names, contacts or sensitive details.');
 if(cfg&&n.status==='open'&&n.owner===state.user.id&&n.terms===null&&['mutual-aid','voluntary'].includes(n.mode)&&!shares.some(s=>s.desired==='publish'&&s.peer===cfg.peer)){
  e('p','Destination: '+cfg.label+' · '+cfg.peer,x);e('small','Pinned fingerprint: '+cfg.fingerprint,x);
  e('p','Voluntary mutual aid only. No spendable rewards or public contribution score.',x);
  commandForm(x,[field('title','Public title',120),field('summary','Public summary',500,{multi:true}),check('confirm','I approve these neutral fields for this specific FellowFare node')],'Queue federation publication','publishFederation',{needId:n.id,peer:cfg.peer,fingerprint:cfg.fingerprint,terms:n.terms});
 }else if(!cfg)e('p','No receiving peer configured. Nothing can be transmitted.',x);else if(n.terms!==null||!['mutual-aid','voluntary'].includes(n.mode))e('p','Compensated services stay local; FellowFare federation is voluntary mutual aid only.',x);
 for(const s of shares){const v=card(x,s.title,s.summary);e('p',s.label+' · '+(s.desired==='publish'?'Publication':'Withdrawal')+' · '+(s.delivery==='acknowledged'?'Remote node acknowledged receipt':'Awaiting remote acknowledgement'),v);if(s.attempts)e('p','Retry attempts: '+s.attempts,v);if(s.desired==='publish')commandForm(v,[check('confirm','Withdraw consent; remote copies may still exist')],'Queue withdrawal','withdrawFederation',{shareId:s.id});}
}
function crossPanel(p){
 const c=state.cross;if(!c?.enabled)return;
 const x=card(p,'FellowFare mutual aid','These neutral listings come from the configured trusted node. Agreements require separate authenticated participants; no Guild role, payment, or faith profile crosses. Delivery acknowledgment is not consent.');
 e('p','Connected peer: '+c.label,x);
 for(const n of c.inbox){const v=card(x,n.title,n.summary);e('p',n.kind+' · '+n.mode,v);if(n.terms)e('p','Exact paid terms: '+n.terms,v);
 if(!c.agreements.some(a=>a.share===n.objectId&&a.side==='helper'&&a.status!=='declined'))commandForm(v,[field('statement','Neutral proposal visible to the other participant',1000,{multi:true}),check('confirm','I reviewed this exact voluntary scope and consent to sharing my proposal')],'Propose agreement','crossPropose',{shareId:n.objectId,title:n.title,summary:n.summary,terms:n.terms});}
 for(const a of c.agreements){const v=card(x,a.title,a.summary);e('p',(a.side==='origin'?'Origin owner':'Responding participant')+' · '+a.status+(a.pending?' · awaiting remote delivery':''),v);if(a.terms)e('p','Original paid terms: '+a.terms,v);
 for(const h of a.history)e('p',h.operation+' · '+(h.direction==='inbound'?'Received from trusted node':'Submitted locally')+': '+h.statement,v);
 const defs=[field('statement','Neutral statement to share',1000,{multi:true}),check('confirm','I consent to this exact statement and the original terms')],extra={agreementId:a.id,terms:a.terms};
 if(a.side==='origin'&&a.status==='proposed'){commandForm(v,defs,'Accept proposal','crossAccept',extra);commandForm(v,defs,'Decline proposal','crossDecline',extra);}
 if(a.side==='helper'&&a.status==='accepted')commandForm(v,defs,'Report completion','crossReport',extra);
 if(a.side==='origin'&&a.status==='reported'){commandForm(v,defs,'Confirm outcome','crossConfirm',extra);commandForm(v,defs,'Dispute outcome','crossDispute',extra);}
 if(a.status==='confirmed')e('p','Counterparty confirmation recorded. Not a third-party witness or payment receipt.',v);
 if(a.status==='disputed')e('p','Dispute remains open; operator-assisted resolution required.',v);}
}
function render(){root.replaceChildren();if(!state){const a=card(root,'Sign in','This shared community account is separate from your private Research Companion and local Passport.');form(a,[field('username','Username',40),field('password','Password',256,{type:'password'})],'Sign in',async d=>{await api('login',d);await refresh();});
 const b=card(root,'Create account','Use a unique password of at least 12 characters.');form(b,[field('username','Username',40),field('name','Display name',80),field('password','Password',256,{type:'password'}),field('joinCode','Server registration code (if required)',256,{required:false,type:'password'})],'Create account',async d=>{await api('register',d);await refresh();});return;}
 e('p','Signed in as '+state.user.name,root);button(root,'Refresh',refresh);button(root,'Sign out',async()=>{await api('logout',{});state=null;queuePass=null;queueActor=null;render();});
 outboxPanel(root);
 crossPanel(root);
 if(state.founding?.available){
  const founding=card(root,state.founding.name,'Found the Watertown Fellowship using the private operator code. Review and write your covenant before accepting. The signed-in account becomes the administrator; this pilot is not yet linked to a verified Civweave Passport.');
  commandForm(founding,[field('founderCode','Private founding code',256,{type:'password'}),field('covenant','Covenant (review and write before accepting)',2000,{multi:true}),check('accept','I voluntarily accept this exact covenant and the administrator responsibility')],'Found Fellowship','foundWatertown',{});
 }
 const create=card(root,'Start a Fellowship');commandForm(create,[field('name','Fellowship name',120),field('covenant','Covenant',2000,{multi:true}),check('accept','I accept this covenant')],'Create Fellowship','createFellowship',{});
 const join=card(root,'Join by invitation','An invitation is issued to a specific account.');form(join,[field('code','Invitation code',100)],'Read covenant',async d=>{const preview=await api('invite-preview',d);const review=card(join,preview.name,preview.covenant);commandForm(review,[check('accept','I accept this covenant')],'Join Fellowship','acceptInvite',{code:d.code,covenant:preview.covenant});});
 for(const f of state.fellowships){const p=card(root,f.name,f.covenant);e('p','Role: '+f.role,p);const members=e('ul',undefined,p);for(const m of f.members){const li=e('li',m.name+' (@'+m.username+') · '+m.role,members);if(f.role==='owner'&&m.id!==state.user.id)commandForm(li,[check('confirm','Confirm revocation')],'Revoke membership','revokeMember',{fellowship:f.id,userId:m.id});}
 if(f.role==='owner')form(p,[field('username','Invite an existing username',40)],'Create invitation',async(d,id)=>{const result=await command('invite',{fellowship:f.id,username:d.username},id);e('pre',result.code?'Give this single-use code privately to the invited person: '+result.code:'Invitation was already issued. Create another if the code was lost.',p);});
 governance(p,f);
 const post=e('article',undefined,p);e('h3','Post a Need, Service or Resource',post);commandForm(post,[{name:'kind',label:'Kind',options:['need','service','resource']},field('title','Title',120),field('detail','Details visible to Fellowship members',1200,{multi:true}),{name:'mode',label:'Service terms',options:['mutual-aid','voluntary','paid']},field('terms','Compensation and scope for paid service',500,{required:false}),check('share','Share these details with this Fellowship')],'Post','post',{fellowship:f.id});
 if(f.role==='owner'&&Array.isArray(f.organiserService)&&f.organiserService.length){const oversight=card(p,'Private organiser coordination','Active or confirmed service records for this Fellowship. No rankings, totals or rewards.');for(const record of f.organiserService)e('p',record.title+' · '+(f.members.find(m=>m.id===record.helper)?.name||'Fellowship member')+' · '+record.status,oversight);}
 for(const n of f.needs){const x=e('article',undefined,p);e('h3',n.title,x);e('p',n.kind+' · '+n.status+' · '+n.mode,x);e('p',n.detail,x);if(n.terms)e('p','Agreed paid terms: '+n.terms,x);const mine=n.owner===state.user.id,cs=f.commitments.filter(c=>c.need_id===n.id);if(mine)federationPanel(x,f,n);
 if(n.status==='open'&&!mine&&!cs.some(c=>c.status==='proposed'))commandForm(x,[check('accept','I accept the scope and terms')],'Offer to help','propose',{needId:n.id});
 if(n.status==='open'&&mine)commandForm(x,[check('confirm','Confirm closure')],'Close record','close',{needId:n.id});
 for(const c of cs){const y=e('article',undefined,x),helper=f.members.find(m=>m.id===c.helper);e('h3',(helper?.name||'Former member')+' · '+c.status,y);if(c.terms)e('p','Terms: '+c.terms,y);if(c.note)e('p','Reported outcome: '+c.note,y);if(c.confirmation)e('p','Confirmation or resolution: '+c.confirmation,y);const extra={commitmentId:c.id};
 if(c.status==='proposed'){if(mine)commandForm(y,[check('accept','I accept this agreement')],'Accept proposal','accept',extra);commandForm(y,[check('confirm','Confirm decline')],'Decline / withdraw proposal','decline',extra);}
 if(c.status==='active'){if(!mine)commandForm(y,[field('note','Describe what was done',1000,{multi:true})],'Report completion','report',extra);if(c.mode!=='paid')commandForm(y,[field('note','Reason for release',1000,{multi:true})],'Release commitment','release',extra);}
 if(c.status==='reported'&&mine){commandForm(y,[field('note','What you independently confirm',1000,{multi:true})],'Confirm outcome','confirm',extra);commandForm(y,[field('note','What remains disputed',1000,{multi:true})],'Dispute outcome','dispute',extra);}
 commitmentReview(y,f,c,n);
 if(c.status==='confirmed')e('p','Outcome confirmed by the other participant. Not third-party verified.',y);
 if(c.status==='disputed')e('p','Dispute recorded. No verified completion; propose a mutual Jubilee review.',y);
 }}}
}
if('serviceWorker' in navigator&&globalThis.isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>{});
work(refresh);
