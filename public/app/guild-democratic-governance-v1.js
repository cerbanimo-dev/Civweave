(()=>{
'use strict';
const ID='cw-guild-democratic-council-v1',VERSION='1.4.0-scoped-council';
if(globalThis.CivweaveGuildGovernanceV1)return;
const clean=(value,max=500)=>String(value??'').trim().slice(0,max);
const esc=value=>clean(value,2000).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let root=null,view=null,packet=null,busy=false,lastCount=null,badgeRevision=0,badgeScope=null;
const sameIdentity=(a,b,key)=>a===b||Boolean(a&&b&&['origin','nodeId','userId',key].every(field=>a[field]===b[field]));
const sameSession=(a,b)=>sameIdentity(a,b,'token');
const sameAppeal=(a,b)=>sameIdentity(a,b,'credential');
const regions=['summary','notices','appeals','form-area','cases','work','ballots','nearby'];
const views=Object.freeze([
 ['ballots','✓','Votes',['ballots']],['cases','!','Cases',['notices','cases']],
 ['work','✦','Contributions',['work']],['form-area','＋','Propose',['form-area']],
 ['appeals','↶','Appeals',['appeals']],['nearby','◎','Nearby',['nearby']]
]);
function selectView(name,focus=false){
  const choice=views.find(row=>row[0]===name);if(!choice||!root)return;
  root.dataset.gcView=name;
  for(const region of regions.slice(1))root.querySelector('[data-gc-'+region+']').hidden=!choice[3].includes(region);
  root.querySelectorAll('[data-gc-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.gcView===name)));
  if(focus){
    const heading=root.querySelector('[data-gc-'+choice[3][0]+'] h3');
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
  }
}

function selectedNode(){
  let saved={};try{saved=JSON.parse(localStorage.getItem('civweave.host-node.selection.v1')||'{}')||{}}catch{}
  return {origin:globalThis.CivweaveHostNodeSessionV1?.selectedOrigin?.()||'',nodeId:clean(saved.nodeId,180)};
}
function session(){
  const api=globalThis.CivweaveHostNodeSessionV1,{origin,nodeId}=selectedNode();
  const row=api?.sessionFor?.(nodeId||origin);
  if(!row?.token||!row?.userId||row.origin!==origin||(nodeId&&nodeId!==row.nodeId))return null;
  return {origin:row.origin,nodeId:row.nodeId,userId:row.userId,token:row.token,expiresAt:row.expiresAt};
}
function captureView(){
  const selected=selectedNode(),active=session();
  return {selected,active,appeal:savedAppealIdentity(),expiryTimer:0};
}
function isCurrent(expected){
  if(!expected||view!==expected||!root||root.hidden)return false;
  const selected=selectedNode();
  const matches=selected.origin===expected.selected.origin&&selected.nodeId===expected.selected.nodeId&&
    sameSession(expected.active,session())&&sameAppeal(expected.appeal,savedAppealIdentity());
  if(!matches)close();
  return matches;
}
function clearView(){
  packet=null;busy=false;
  if(!root)return;
  for(const name of regions)root.querySelector('[data-gc-'+name+']').replaceChildren();
  root.querySelector('.gc-views').hidden=true;selectView('ballots');
  say('');
}
function close(){
  clearTimeout(view?.expiryTimer);
  view=null;
  if(root)root.hidden=true;
  clearView();
}
function ensure(){
  if(root?.isConnected)return root;
  const style=document.createElement('style');style.id=ID+'-style';
  style.textContent='#'+ID+'[hidden],#'+ID+' [hidden]{display:none!important}#'+ID+'{position:fixed;inset:0;z-index:2147482300;background:#030b13df;display:grid;place-items:center;padding:12px;color:#effff7}#'+ID+' .gc-shell{width:min(760px,100%);max-height:calc(100dvh - 24px);overflow:auto;background:linear-gradient(145deg,#123137,#101a2d);padding:18px;border:1px solid #73cbb95e;border-radius:18px}#'+ID+' header{display:flex;justify-content:space-between;align-items:start;gap:10px}#'+ID+' h2{margin:0;font-size:1.3rem}#'+ID+' h3{margin:18px 0 7px;font-size:1rem}#'+ID+' p{font:.83rem/1.5 system-ui;color:#cce5df}#'+ID+' label{display:block;font:.82rem/1.5 system-ui;margin:10px 0}#'+ID+' input,#'+ID+' select,#'+ID+' textarea{display:block;width:100%;margin-top:5px;padding:9px;background:#081d27;color:white;border:1px solid #80cfb75b;border-radius:8px;min-height:42px}#'+ID+' button{min-height:40px;padding:8px 12px;background:#164b49;color:#effff6;border:1px solid #76d8ae;border-radius:9px;cursor:pointer}#'+ID+' button:disabled{opacity:.5}#'+ID+' .gc-actions{display:flex;flex-wrap:wrap;gap:8px}#'+ID+' .gc-item{padding:12px;margin-top:10px;border:1px solid #80cdb23b;border-radius:11px;background:#081d26}#'+ID+' .gc-muted{color:#afcbc6}#'+ID+' .gc-done{color:#aeffcc;font-weight:800}';
  style.textContent+=`
#${ID} .gc-shell{padding:clamp(12px,3vw,22px);border-color:#97dfda;background:radial-gradient(ellipse at 5% 0,#24394c,#101a2d 68%)}
#${ID} h2{font:850 clamp(1.4rem,5vw,2rem)/1.1 system-ui}#${ID} h2 span{color:#9cf5df}
#${ID} button,#${ID} select,#${ID} input,#${ID} summary{min-height:48px}#${ID} summary{padding:12px 0;cursor:pointer}
#${ID} :is(button,select,input,textarea,summary):focus-visible{outline:3px solid #ffe099;outline-offset:3px}
#${ID} .gc-views{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}
#${ID} .gc-views button{display:grid;justify-items:center;gap:4px;min-height:65px;padding:5px 2px;background:#132640;overflow-wrap:anywhere}
#${ID} .gc-views button span{color:#bfffea;font-size:1.3rem}#${ID} .gc-views button[aria-pressed=true]{background:#adebd7;color:#101b27;border-color:#d3fff1}#${ID} .gc-views button[aria-pressed=true] span{color:#233b3a}
#${ID} .gc-summary-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#${ID} .gc-summary-cards span{padding:8px 4px;border:1px solid #88b4b3;border-radius:8px;text-align:center;font:600 .75rem/1.3 system-ui;overflow-wrap:anywhere}
#${ID} .gc-summary-cards b{display:block;color:#c7ffe5;font-size:1rem}#${ID} [data-gc-message]:empty{display:none}
#${ID} [data-gc-vote=yes]{background:#235444;color:#dcffed}#${ID} [data-gc-vote=no]{background:#542c48;color:#ffe2f1;border-color:#ffaccc}
`;
  document.head.append(style);
  root=document.createElement('aside');root.id=ID;root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','gc-title');
  root.innerHTML='<div class="gc-shell"><header><div><small>ACTIVE GUILD</small><h2 id="gc-title"><span aria-hidden="true">⛨</span> Guild Council</h2></div><button type="button" data-gc-close>Close</button></header><p data-gc-message role="status" aria-live="polite"></p><div data-gc-summary></div><nav class="gc-views" aria-label="Council choices" hidden>'+views.map(([id,icon,label])=>'<button type="button" data-gc-view="'+id+'" aria-pressed="false"><span aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')+'</nav>'+regions.slice(1).map(name=>'<section data-gc-'+name+' hidden></section>').join('')+'</div>';
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!root.hidden){event.preventDefault();close();}});
  root.addEventListener('click',event=>{
    if(event.target.closest('[data-gc-close]')){close();return}
    const tab=event.target.closest('button[data-gc-view]');
    if(tab){selectView(tab.dataset.gcView,true);return;}
    const vote=event.target.closest('[data-gc-vote]');if(vote)void cast(vote.dataset.gcVote,vote.dataset.ballotId);
    if(event.target.closest('[data-gc-refresh]'))void refresh();
    const ack=event.target.closest('[data-gc-ack-notice]');if(ack)void acknowledgeNotice(ack.dataset.kind,ack.dataset.refId);
    const sponsor=event.target.closest('[data-gc-sponsor-appeal]');if(sponsor)void sponsorAppeal(sponsor.dataset.gcSponsorAppeal);
    const restore=event.target.closest('[data-gc-sponsor-removal]');if(restore)void sponsorRemovalAppeal(restore.dataset.gcSponsorRemoval);
    const start=event.target.closest('[data-gc-start-ballot]');if(start)void startBallot(start.dataset.gcStartBallot);
    const review=event.target.closest('[data-gc-review-work]');if(review)void reviewWork(review.dataset.gcReviewWork,review.dataset.proofId);
  });
  root.addEventListener('submit',event=>{
    if(event.target.matches('[data-gc-form]')){event.preventDefault();void propose(event.target)}
    if(event.target.matches('[data-gc-case-response]')){event.preventDefault();void respondCase(event.target)}
    if(event.target.matches('[data-gc-work-form]')){event.preventDefault();void submitWork(event.target)}
    if(event.target.matches('[data-gc-appeal-form]')){event.preventDefault();void submitAppeal(event.target)}
  });
  document.body.append(root);return root;
}
function say(value){if(root)root.querySelector('[data-gc-message]').textContent=clean(value)}
async function request(active,method='GET',body=null,part=''){
  if(!active)throw new Error('Log in to your selected Guild before using Council.');
  const url=new URL('/api/guild/governance'+part,active.origin);url.searchParams.set('nodeId',active.nodeId);
  const result=await fetch(url,{method,cache:'no-store',headers:{authorization:'Bearer '+active.token,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const packet=await result.json().catch(()=>({}));
  if(!result.ok||packet.ok===false)throw new Error(packet.error||'Guild governance request failed.');
  return packet;
}
function render(expected){
  if(!isCurrent(expected)||!packet)return;
  const eligible=packet.eligible||[],members=packet.members||[],ballots=packet.ballots||[];
  const notices=packet.notices||[],appeals=packet.appeals||[],removalAppeals=packet.removalAppeals||[];
  root.querySelector('[data-gc-notices]').innerHTML='<h3>My Council notices · '+Number(packet.unreadNoticeCount||0)+' unread</h3>'+
    '<p>Notices are available when you open the Guild Council. Acknowledging a notice records that you viewed it; it never casts a vote or waives your rights. No push delivery is claimed.</p>'+
    (notices.length?notices.map(n=>'<article class="gc-item"><strong>'+esc(n.label)+'</strong><p class="gc-muted">'+esc(n.createdAt)+' · '+(n.readAt?'Acknowledged '+esc(n.readAt):'Not yet acknowledged')+'</p>'+
      (!n.readAt?'<button type="button" data-gc-ack-notice data-kind="'+esc(n.kind)+'" data-ref-id="'+esc(n.refId)+'">Acknowledge notice</button>':'')+'</article>').join(''):'<p>No Council notices for this member.</p>');
  root.querySelector('[data-gc-appeals]').innerHTML='<h3>Ban appeals</h3><p>A banned resident can appeal using their original device credential even after Guild access ends. Eligible Guild contributors may open a democratic reconsideration vote. Filing an appeal does not automatically revoke a sanction.</p>'+
    (appeals.length?appeals.map(a=>'<article class="gc-item"><strong>Ban appeal · '+esc(a.status)+'</strong><p>Member '+esc(a.targetUserId)+' · '+esc(a.statement)+'</p><p class="gc-muted">Original sanction: '+esc(a.banBallotId)+'</p>'+
      (packet.actorEligible&&a.status==='pending'?'<button type="button" data-gc-sponsor-appeal="'+esc(a.id)+'">Open majority reconsideration vote</button>':'')+
      (a.ballotId?'<p>Reconsideration vote: '+esc(a.ballotId)+'</p>':'')+'</article>').join(''):'<p>No ban appeals filed.</p>')+
    '<h3>Removal appeals</h3><p>A majority may restore an approved removed member when a Citizen seat is available. This never creates a login session or bypasses capacity.</p>'+
    (removalAppeals.length?removalAppeals.map(a=>'<article class="gc-item"><strong>Removal appeal · '+esc(a.status)+'</strong><p>Member '+esc(a.targetUserId)+' · '+esc(a.statement)+'</p>'+
      (packet.actorEligible&&a.status==='pending'?'<button type="button" data-gc-sponsor-removal="'+esc(a.id)+'">Open membership restoration vote</button>':'')+
      (a.ballotId?'<p>Decision: '+esc(a.ballotId)+'</p>':'')+'</article>').join(''):'<p>No removal appeals filed.</p>');
  root.querySelector('[data-gc-summary]').innerHTML='<div class="gc-summary-cards"><span><b>'+Number(packet.activeCount||0)+'</b>Active voters</span><span><b>'+Number(packet.majority||1)+'</b>Yes to pass</span><span><b>'+esc(packet.actorRole||'member')+'</b>Your role</span></div><details><summary>How Council works</summary><p>Eligible voters were active in the last 30 days. Only a verified physical check-in or independently accepted work qualifies you to propose. Votes last seven days. A passing vote applies the decision automatically.</p></details>';
  root.querySelector('.gc-views').hidden=false;selectView(root.dataset.gcView||'ballots');
  if(packet.actorEligible){
    const banned=(packet.bans||[]).filter(row=>!members.some(member=>member.userId===row.userId));
    const options=members.map(member=>'<option value="'+esc(member.userId)+'">'+esc(member.userId)+(member.role==='guildkeeper'?' · Guildkeeper':'')+'</option>').join('')+
      banned.map(row=>'<option value="'+esc(row.userId)+'">'+esc(row.userId)+' · currently banned</option>').join('');
    const reasons=['harassment','threats','fraud','impersonation','safety','repeated-disruption','other'].map(code=>'<option value="'+code+'">'+code.replaceAll('-',' ')+'</option>').join('');
    root.querySelector('[data-gc-form-area]').innerHTML='<h3>Propose a decision</h3><form data-gc-form><label>Action<select name="kind"><option value="transfer-role">Transfer delegated Guildkeeper role</option><option value="remove">Remove member</option><option value="ban">Ban member for 90 days</option><option value="lift-ban">Lift an existing ban</option><option value="report">Report to neighbouring Guilds</option></select></label><label>Member<select required name="targetUserId">'+options+'</select></label><label>Role after a transfer<select name="role"><option value="guildkeeper">Guildkeeper</option><option value="member">Member</option></select></label><label>Reason for a nearby report<select name="reasonCode">'+reasons+'</select></label><label>Why should the Guild consider this action?<textarea name="statement" minlength="20" maxlength="1000" required placeholder="Explain the circumstances fairly, and distinguish observations from assumptions."></textarea></label><p>Sanctions and reports first open a 24-hour notice for the member to respond. The later ballot casts your yes vote. No Guildkeeper can skip the majority.</p><button type="submit">Submit proposal and my vote</button></form>';
  }else root.querySelector('[data-gc-form-area]').innerHTML='<h3>Propose a decision</h3><p>Only Guild members with a recent verified contribution may open proposals. Complete independently reviewed Quest work or a verified physical-node check-in to become eligible.</p>';
  const identity=expected.active?.userId||'',cases=packet.cases||[],workProofs=packet.workProofs||[];
  root.querySelector('[data-gc-cases]').innerHTML='<h3>Member cases and right to respond</h3><p>Every removal, ban or nearby report begins with a private Guild notice. Voting can start after 24 hours; the targeted member can supply a response for voters to consider.</p>'+
    (cases.length?cases.map(c=>{
      const ready=Date.now()>=Date.parse(c.noticeUntil);
      const canOpen=packet.actorEligible&&!c.ballotId&&ready;
      const response=c.targetUserId===identity&&(!c.ballotId||ballots.some(b=>b.id===c.ballotId&&b.status==='open'))?'<form data-gc-case-response data-case-id="'+esc(c.id)+'"><label>Your response<textarea name="response" minlength="20" maxlength="2000" required placeholder="Give your account of the circumstances."></textarea></label><button type="submit">Submit my response</button></form>':'';
      return '<article class="gc-item"><strong>'+esc(c.action)+' · '+esc(c.targetUserId)+'</strong><p>'+esc(c.statement)+'</p><p>Opened: '+esc(c.createdAt)+' · response period until '+esc(c.noticeUntil)+'</p>'+(c.response?'<p><strong>Member response:</strong> '+esc(c.response)+'</p>':'<p class="gc-muted">No response recorded yet.</p>')+response+
        (canOpen?'<button type="button" data-gc-start-ballot="'+esc(c.id)+'">Start majority ballot</button>':'')+
        (c.ballotId?'<p>Ballot opened · '+esc(c.ballotId)+'</p>':!ready?'<p class="gc-muted">Waiting for the response period to finish.</p>':'')+'</article>';
    }).join(''):'<p>No active disciplinary cases.</p>');
  root.querySelector('[data-gc-work]').innerHTML='<h3>Completed-work verification</h3><p>Publishing a Quest alone does not earn governance proposal eligibility. Submit a real published Guild Quest for independent review. One reviewer is required in a two-member Guild; two independent reviewers in larger Guilds. A one-member Guild cannot self-award work credit.</p>'+
    '<form data-gc-work-form><label>Published Guild Quest ID<input name="questId" required placeholder="guild-quest:..." maxlength="76"></label><label>Work completion summary<textarea name="statement" required minlength="20" maxlength="1000" placeholder="What was actually completed? Provide verifiable details for your peers."></textarea></label><button type="submit">Submit work for peer review</button></form>'+
    (workProofs.length?workProofs.map(p=>{
      const approve=p.status==='pending'&&p.authorId!==identity;
      return '<article class="gc-item"><strong>'+esc(p.authorId)+' · '+esc(p.status)+'</strong><p>'+esc(p.statement)+'</p><p class="gc-muted">Quest: '+esc(p.questId)+' · independent approvals required: '+Number(p.requiredApprovals)+'</p>'+
        (approve?'<div class="gc-actions"><button type="button" data-gc-review-work="accept" data-proof-id="'+esc(p.id)+'">Verify completed work</button><button type="button" data-gc-review-work="reject" data-proof-id="'+esc(p.id)+'">Reject claim</button></div>':'')+'</article>';
    }).join(''):'<p>No completed-work claims yet.</p>');
  root.querySelector('[data-gc-ballots]').innerHTML='<h3>Open and recent votes</h3>'+(ballots.length?ballots.map(b=>{
    const actions=b.status==='open'&&eligible.includes(identity)?'<div class="gc-actions"><button type="button" data-gc-vote="yes" data-ballot-id="'+esc(b.id)+'">Vote yes</button><button type="button" data-gc-vote="no" data-ballot-id="'+esc(b.id)+'">Vote no</button></div>':'';
    return '<article class="gc-item"><strong>'+esc(b.action)+' · '+esc(b.targetUserId)+'</strong><p>Proposal: '+esc(b.statement||'No rationale provided')+'</p><p>Status: '+esc(b.displayedStatus||b.status)+' · '+Number(b.yes||0)+' yes / '+Number(b.no||0)+' no · majority '+Number(b.requiredYes||1)+' · closes '+esc(b.expiresAt)+'</p>'+(b.status==='approved'?'<p class="gc-done">Approved: action automatically applied.</p>':'')+actions+'</article>';
  }).join(''):'<p>No votes have been opened yet.</p>')+'<p><button type="button" data-gc-refresh>Refresh Guild Council</button></p>';
  root.querySelector('[data-gc-nearby]').innerHTML='<h3>Nearby Guild reports</h3><p>Approved reports are sent to registered Guilds within 25 km. Reports carry only a reason category and a pseudonymous reference; a receiving Guild must investigate independently before taking action.</p><p>Awaiting relay: '+Number(packet.reportQueuedCount||0)+'</p>'+(packet.outboundReports||[]).map(row=>'<p class="gc-muted">Approved report '+esc(row.ballotId)+' · '+esc(row.state)+(row.state==='delivered'?' · '+Number(row.recipients||0)+' nearby Guild recipients':' · retry pending')+'</p>').join('')+
    (packet.nearbyReports||[]).map(row=>'<article class="gc-item"><strong>'+esc(row.receipt?.reasonCode||'unspecified')+'</strong><p>Reporting Guild: '+esc(row.sourceGuildId)+' · '+esc(row.receivedAt)+' · unverified community allegation</p></article>').join('');
}
function broadcastNoticeCount(value){
  const count=Math.max(0,Math.floor(Number(value)||0));
  if(lastCount===count)return;
  lastCount=count;
  dispatchEvent(new CustomEvent('civweave:guild-council-notices',{detail:{unreadCount:count}}));
}
async function refreshNoticeCount(){
  const active=session(),revision=++badgeRevision;
  if(!sameSession(active,badgeScope)){badgeScope=active;broadcastNoticeCount(0)}
  if(!active)return;
  try{
    const status=await request(active);
    if(revision===badgeRevision&&sameSession(active,session()))broadcastNoticeCount(status.unreadNoticeCount);
  }catch{
    if(revision===badgeRevision&&sameSession(active,session()))broadcastNoticeCount(0);
  }
}
async function refresh(expected=view){
  if(!isCurrent(expected)||busy)return;
  busy=true;
  try{
    const record=await request(expected.active);
    if(!isCurrent(expected))return;
    try{
      const nearby=await request(expected.active,'GET',null,'/nearby');
      record.nearbyReports=nearby.reports||[];
    }catch{record.nearbyReports=[]}
    if(!isCurrent(expected))return;
    packet=record;render(expected);
    ++badgeRevision;badgeScope=expected.active;
    broadcastNoticeCount(packet.unreadNoticeCount||0);say('Council records synchronized.');
  }catch(error){
    if(!isCurrent(expected))return;
    packet=null;
    showAppealFallback(expected);
    say('Guild Council unavailable: '+clean(error.message)+'. A previously banned member can still file an appeal below.');
  }finally{if(view===expected)busy=false}
}
async function submitAction(input,success,failed){
  const expected=view;
  if(!isCurrent(expected)||busy||!packet||!expected.active)return;
  busy=true;
  try{
    const result=await request(expected.active,'POST',input);
    if(isCurrent(expected))say(success(result));
  }catch(error){
    if(isCurrent(expected))say(failed+clean(error.message));
  }finally{
    if(isCurrent(expected)){busy=false;void refresh(expected)}
  }
}
function propose(form){
  const data=new FormData(form);
  const input={action:'propose',kind:clean(data.get('kind'),30),targetUserId:clean(data.get('targetUserId'),180),
    role:clean(data.get('role'),30),reasonCode:clean(data.get('reasonCode'),50),statement:clean(data.get('statement'),1000)};
  if(['remove','ban','report'].includes(input.kind))input.action='open-case';
  return submitAction(input,result=>result.case?'Case opened. Voting begins after 24 hours of notice and the right to respond.':result.ballot?.status==='approved'?'Majority reached; the action executed automatically.':'Proposal recorded and your yes vote cast.','Proposal rejected: ');
}
function startBallot(caseId){
  if(!isCurrent(view)||busy||!packet)return;
  const existing=(packet.cases||[]).find(c=>c.id===caseId);if(!existing)return say('This case is no longer available.');
  return submitAction({action:'propose',kind:existing.action,targetUserId:existing.targetUserId,
    reasonCode:existing.reasonCode,statement:existing.statement,caseId},
    result=>result.ballot?.status==='approved'?'Majority reached; the action executed automatically.':'The response window has closed. Majority ballot opened.','Unable to start vote: ');
}
function respondCase(form){
  return submitAction({action:'respond-case',caseId:form.dataset.caseId,response:new FormData(form).get('response')},
    ()=>'Your response was recorded for Guild members to review.','Unable to submit response: ');
}
function submitWork(form){
  const values=new FormData(form);
  return submitAction({action:'submit-work',questId:clean(values.get('questId'),90),statement:clean(values.get('statement'),1000)},
    ()=>'Work completion submitted. Independent Guild reviewers must verify it.','Work submission rejected: ');
}
function reviewWork(decision,proofId){
  return submitAction({action:'review-work',proofId,decision},
    result=>result.proof?.status==='accepted'?'Independent review quorum reached. Verified contribution recorded.':'Your review is recorded.','Review rejected: ');
}
function sponsorRemovalAppeal(appealId){
  return submitAction({action:'sponsor-removal-appeal',appealId},
    result=>result.ballot?.status==='approved'?'Majority restored this membership, subject to available Citizen capacity.':'Restoration ballot opened for the active Guild electorate.','Restoration sponsorship failed: ');
}
function acknowledgeNotice(kind,refId){
  return submitAction({action:'ack-notice',kind,refId},
    ()=>'Notice acknowledged. Voting and appeal rights are unchanged.','Acknowledgment failed: ');
}
function sponsorAppeal(appealId){
  return submitAction({action:'sponsor-appeal',appealId},
    result=>result.ballot?.status==='approved'?'Majority reached: the ban was automatically lifted.':'Reconsideration ballot opened for member votes.','Appeal sponsorship failed: ');
}
function savedAppealIdentity(){
  const api=globalThis.CivweaveHostNodeSessionV1,origin=api?.selectedOrigin?.();
  if(!origin)return null;
  let selected={},credentials={};
  try{
    selected=JSON.parse(localStorage.getItem(api.selectionKey)||'{}')||{};
    credentials=JSON.parse(localStorage.getItem(api.credentialKey)||'{}')||{};
  }catch{return null}
  const identity=credentials[origin+'#'+clean(selected.nodeId,180)]||credentials[origin];
  return identity?.userId&&identity?.credential?{...identity,origin,nodeId:clean(selected.nodeId,180)}:null;
}
function showAppealFallback(expected){
  if(!isCurrent(expected))return;
  const area=root.querySelector('[data-gc-appeals]');
  for(const name of regions)root.querySelector('[data-gc-'+name+']').replaceChildren();
  root.querySelector('.gc-views').hidden=true;selectView('appeals');
  area.innerHTML='<h3>Appeal a Guild sanction</h3><p>A member removed or banned by Council can submit one credential-verified appeal from their original device. Appeal submission never automatically restores a seat or lifts a ban.</p>'+
    (expected.appeal?'<form data-gc-appeal-form><label>Decision to appeal<select name="kind"><option value="ban">90-day ban</option><option value="remove">Removal without ban</option></select></label><label>Your explanation<textarea name="statement" minlength="20" maxlength="2000" required placeholder="Explain why the community should reconsider this decision."></textarea></label><button type="submit">Submit a formal appeal</button></form>':'<p>Original Guild device credentials are unavailable. This browser cannot authenticate an appeal.</p>');
}
async function submitAppeal(form){
  const expected=view;
  if(!isCurrent(expected)||busy||!expected.appeal)return;
  busy=true;
  try{
    const identity=expected.appeal;
    const url=new URL('/api/guild/governance/appeal',identity.origin);
    if(identity.nodeId)url.searchParams.set('nodeId',identity.nodeId);
    const response=await fetch(url,{method:'POST',cache:'no-store',headers:{'content-type':'application/json'},
      body:JSON.stringify({userId:identity.userId,credential:identity.credential,kind:new FormData(form).get('kind'),statement:new FormData(form).get('statement')})});
    const answer=await response.json().catch(()=>({}));
    if(!response.ok||answer.ok===false)throw Error(answer.error||'Appeal request failed.');
    if(!isCurrent(expected))return;
    form.reset();say('Appeal filed. An active Guild contributor can sponsor a reconsideration vote; filing alone does not revoke the ban.');
  }catch(error){if(isCurrent(expected))say('Unable to file appeal: '+clean(error.message))}
  finally{if(view===expected)busy=false}
}
function cast(choice,ballotId){
  return submitAction({action:'vote',choice,ballotId},
    result=>result.ballot?.status==='approved'?'Majority reached; the action executed automatically.':'Your vote is recorded.','Vote rejected: ');
}
async function open(){
  ensure();
  close();
  root.hidden=false;root.querySelector('[data-gc-close]')?.focus({preventScroll:true});
  const expected=view=captureView();
  const expiry=Date.parse(expected.active?.expiresAt||'');
  if(Number.isFinite(expiry)){
    const delay=expiry-Date.now();
    if(delay<2147483647)expected.expiryTimer=setTimeout(()=>{isCurrent(expected);void refreshNoticeCount()},Math.max(0,delay));
  }
  say('Checking your active Guild session…');
  await refresh(expected);
  return isCurrent(expected);
}
function scopeChanged(){
  if(view)isCurrent(view);
  if(!sameSession(badgeScope,session()))void refreshNoticeCount();
}
globalThis.CivweaveGuildGovernanceV1=Object.freeze({version:VERSION,open,refresh,refreshNoticeCount,unreadCount:()=>lastCount||0,close});
for(const event of ['civweave:host-node-session-ready','civweave:host-node-selected','civweave:host-node-logged-in',
  'civweave:capacity-session-ready','civweave:capacity-session-cleared','civweave:host-node-left',
  'civweave:host-node-signed-out','civweave:passport-account','civweave:passport-account-linked'])addEventListener(event,scopeChanged);
addEventListener('storage',event=>{
  const api=globalThis.CivweaveHostNodeSessionV1;
  if(!event.key||[api?.selectionKey,api?.credentialKey,api?.sessionKey].includes(event.key))scopeChanged();
});
addEventListener('pagehide',()=>{close();++badgeRevision});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(view)isCurrent(view);void refreshNoticeCount()}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>void refreshNoticeCount(),{once:true});
else void refreshNoticeCount();
})();
