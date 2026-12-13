'use strict';
const root=document.getElementById('app'),status=document.getElementById('status');
let state=null,waiting=false;
const e=(tag,text,parent)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(parent)parent.append(x);return x;};
function card(parent,title,description){const x=e('section',undefined,parent);e('h2',title,x);if(description)e('p',description,x);return x;}
async function api(route,data){const r=await fetch('/api/'+route,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok){const err=new Error(j.error||'Request failed');err.status=r.status;throw err;}return j;}
async function refresh(){try{state=await api('snapshot');}catch(err){if(err.status!==401)throw err;state=null;}render();}
function button(parent,label,fn){const b=e('button',label,parent);b.type='button';b.onclick=()=>work(fn);return b;}
async function work(fn){if(waiting)return;waiting=true;status.textContent='Working…';try{await fn();status.textContent='Confirmed by server.';}catch(err){status.textContent=err.message||'Connection failed. No confirmation received.';}finally{waiting=false;}}
function form(parent,defs,label,fn){const f=e('form',undefined,parent);for(const d of defs){const l=e('label',d.label,f);const x=e(d.options?'select':d.multi?'textarea':'input',undefined,l);x.name=d.name;if(d.options){for(const v of d.options){const o=e('option',v,x);o.value=v;}}else if(!d.multi)x.type=d.type||'text';x.required=d.required!==false;if(d.max)x.maxLength=d.max;}
 const b=e('button',label,f);b.type='submit';let pending=null;
 f.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(f),data=Object.fromEntries(fd);for(const d of defs)if(d.type==='checkbox')data[d.name]=fd.has(d.name);const fingerprint=JSON.stringify(data);if(!pending||pending.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};work(async()=>{await fn(data,pending.id);pending=null;});};
 return f;}
async function command(action,payload,id){return api('command',{action,payload,requestId:id||crypto.randomUUID()});}
const check=(name,label)=>({name,label,type:'checkbox'}),field=(name,label,max,extra={})=>({name,label,max,...extra});
function commandForm(p,defs,label,action,extra){return form(p,defs,label,async(data,id)=>{await command(action,{...extra,...data},id);await refresh();});}
function render(){root.replaceChildren();if(!state){const a=card(root,'Sign in','This shared community account is separate from your private Research Companion and local Passport.');form(a,[field('username','Username',40),field('password','Password',256,{type:'password'})],'Sign in',async d=>{await api('login',d);await refresh();});
 const b=card(root,'Create account','Use a unique password of at least 12 characters.');form(b,[field('username','Username',40),field('name','Display name',80),field('password','Password',256,{type:'password'}),field('joinCode','Server registration code (if required)',256,{required:false,type:'password'})],'Create account',async d=>{await api('register',d);await refresh();});return;}
 e('p','Signed in as '+state.user.name,root);button(root,'Refresh',refresh);button(root,'Sign out',async()=>{await api('logout',{});state=null;render();});
 const create=card(root,'Start a Fellowship');commandForm(create,[field('name','Fellowship name',120),field('covenant','Covenant',2000,{multi:true}),check('accept','I accept this covenant')],'Create Fellowship','createFellowship',{});
 const join=card(root,'Join by invitation','An invitation is issued to a specific account.');form(join,[field('code','Invitation code',100)],'Read covenant',async d=>{const preview=await api('invite-preview',d);const review=card(join,preview.name,preview.covenant);commandForm(review,[check('accept','I accept this covenant')],'Join Fellowship','acceptInvite',{code:d.code});});
 for(const f of state.fellowships){const p=card(root,f.name,f.covenant);e('p','Role: '+f.role,p);const members=e('ul',undefined,p);for(const m of f.members){const li=e('li',m.name+' (@'+m.username+') · '+m.role,members);if(f.role==='owner'&&m.id!==state.user.id)commandForm(li,[check('confirm','Confirm revocation')],'Revoke membership','revokeMember',{fellowship:f.id,userId:m.id});}
 if(f.role==='owner')form(p,[field('username','Invite an existing username',40)],'Create invitation',async(d,id)=>{const result=await command('invite',{fellowship:f.id,username:d.username},id);e('pre',result.code?'Give this single-use code privately to the invited person: '+result.code:'Invitation was already issued. Create another if the code was lost.',p);});
 const post=e('article',undefined,p);e('h3','Post a Need, Service or Resource',post);commandForm(post,[{name:'kind',label:'Kind',options:['need','service','resource']},field('title','Title',120),field('detail','Details visible to Fellowship members',1200,{multi:true}),{name:'mode',label:'Service terms',options:['mutual-aid','voluntary','paid']},field('terms','Compensation and scope for paid service',500,{required:false}),check('share','Share these details with this Fellowship')],'Post','post',{fellowship:f.id});
 for(const n of f.needs){const x=e('article',undefined,p);e('h3',n.title,x);e('p',n.kind+' · '+n.status+' · '+n.mode,x);e('p',n.detail,x);if(n.terms)e('p','Agreed paid terms: '+n.terms,x);const mine=n.owner===state.user.id,cs=f.commitments.filter(c=>c.need_id===n.id);
 if(n.status==='open'&&!mine&&!cs.some(c=>c.status==='proposed'))commandForm(x,[check('accept','I accept the scope and terms')],'Offer to help','propose',{needId:n.id});
 if(n.status==='open'&&mine)commandForm(x,[check('confirm','Confirm closure')],'Close record','close',{needId:n.id});
 for(const c of cs){const y=e('article',undefined,x),helper=f.members.find(m=>m.id===c.helper);e('h3',(helper?.name||'Former member')+' · '+c.status,y);if(c.terms)e('p','Terms: '+c.terms,y);if(c.note)e('p','Reported outcome: '+c.note,y);if(c.confirmation)e('p','Confirmation or resolution: '+c.confirmation,y);const extra={commitmentId:c.id};
 if(c.status==='proposed'){if(mine)commandForm(y,[check('accept','I accept this agreement')],'Accept proposal','accept',extra);commandForm(y,[check('confirm','Confirm decline')],'Decline / withdraw proposal','decline',extra);}
 if(c.status==='active'){if(!mine)commandForm(y,[field('note','Describe what was done',1000,{multi:true})],'Report completion','report',extra);commandForm(y,[field('note','Reason for release',1000,{multi:true})],'Release commitment','release',extra);}
 if(c.status==='reported'&&mine){commandForm(y,[field('note','What you independently confirm',1000,{multi:true})],'Confirm outcome','confirm',extra);commandForm(y,[field('note','What remains disputed',1000,{multi:true})],'Dispute outcome','dispute',extra);}
 if(c.status==='confirmed')e('p','Outcome confirmed by the other participant. Not third-party verified.',y);
 if(c.status==='disputed')e('p','Dispute recorded. No verified completion; separate review required.',y);
 }}}
}
work(refresh);
