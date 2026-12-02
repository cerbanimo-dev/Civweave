import {
  newGovernanceState,normalizeGovernanceState,audit,createCredential,createChangeSet,reviseChangeSet,applyRails,
  transitionChangeSet,createGroup,openBallot,castBallot,closeBallot,tallyBallot,recordConsent,createDissent,
  createNodeOutcome,verifyNodeOutcome,issueExecutionAuthorization,createExecutionPacket,validateExecutionPacket
} from './anarchadia-governance-kernel-v145.js';
import {loadGovernanceState,saveGovernanceState,putPrivateKey,getPrivateKey} from './anarchadia-governance-store-v145.js';

const app=document.querySelector('#app');
const VIEWS=new Set(['overview','identity','changes','ballots','federation','execution']);
const initialView=location.hash.slice(1);
let state=normalizeGovernanceState(await loadGovernanceState()||newGovernanceState()),view=VIEWS.has(initialView)?initialView:'overview';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const by=(list,id)=>list.find(x=>x.id===id);
const slug=v=>String(v||'change').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'change';
const ask=(label,value='')=>prompt(label,value);
const VOTE_CHOICES=Object.freeze({approve:'✓ Approve',reject:'× Reject',abstain:'○ Abstain','request-amendment':'↻ Request amendment'});
let voteReview;
function eligibleSigners(ballot){
  const local=ballot.kind==='federation'?[state.node]:state.credentials;
  return local.filter(cred=>cred&&ballot.electorate.some(member=>member.actorId===cred.id));
}
function reviewVote(ballotId,choice,launcher){
  const ballot=by(state.ballots,ballotId);
  if(voteReview||ballot?.status!=='open'||!Object.hasOwn(VOTE_CHOICES,choice))return;
  const available=eligibleSigners(ballot),change=by(state.changeSets,ballot.changeSetId);
  const dialog=document.createElement('dialog');
  dialog.className='ag-vote-review';
  dialog.setAttribute('aria-labelledby','ag-vote-title');
  dialog.innerHTML=`<h2 id="ag-vote-title">Review your vote</h2><p class="ag-vote-choice">${esc(VOTE_CHOICES[choice])}</p><p>${esc(change?.title||'App change ballot')}</p><form><label>Sign as<select name="signer" required><option value="">Choose your name</option>${available.map(cred=>`<option value="${esc(cred.id)}">${esc(cred.label||'Local signer')}</option>`).join('')}</select></label><label>Optional note<textarea name="note" rows="2"></textarea></label><p class="ag-vote-status" role="status">${available.length?'':'No eligible local credential.'}</p><div class="actions"><button type="button" data-cancel-vote>Cancel</button><button type="submit" class="primary" ${available.length?'':'disabled'}>Record vote</button></div></form>`;
  const status=dialog.querySelector('[role="status"]'),form=dialog.querySelector('form'),submit=form.querySelector('button[type="submit"]');
  const pending={dialog,ballotId,choice,revision:ballot.revisionHash,busy:false,committing:false};
  const cancel=dialog.querySelector('[data-cancel-vote]');
  voteReview=pending;
  function dismiss(restore=true){
    if(voteReview!==pending)return;
    voteReview=null;
    if(dialog.open)dialog.close();
    dialog.remove();
    if(restore)launcher.focus({preventScroll:true});
  }
  cancel.addEventListener('click',()=>{if(!pending.committing)dismiss();});
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!pending.committing)dismiss();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(voteReview!==pending||pending.busy)return;
    const signer=form.elements.signer.value,note=form.elements.note.value;
    const original=by(state.ballots,ballotId);
    const current=()=>voteReview===pending&&original&&by(state.ballots,ballotId)===original&&original.status==='open'&&original.revisionHash===pending.revision;
    if(!current()){status.textContent='This ballot changed. Close and open it again.';return;}
    const cred=by(eligibleSigners(original),signer);
    if(!cred){status.textContent='Choose an eligible signer first.';return;}
    pending.busy=true;submit.disabled=true;
    try{
      const key=await getPrivateKey(cred.id);
      if(!current())return;
      if(!key)throw new Error('This device does not have the selected signing key.');
      // Sign into a copy so dismissal during asynchronous signing cannot alter the stored vote.
      const next=structuredClone(original);
      await castBallot(next,cred,key,choice,note);
      if(!current())return;
      pending.committing=true;cancel.disabled=true;status.textContent='Recording your signed vote…';
      const updated={...state,ballots:state.ballots.map(item=>item===original?next:item),audit:[...state.audit]};
      audit(updated,'ballot.cast',{ballotId,actorId:cred.id,choice});
      await saveGovernanceState(updated);
      state=updated;
      dismiss(false);render();app.focus({preventScroll:true});
    }catch(error){
      if(voteReview===pending)status.textContent=String(error?.message||'Vote was not recorded.');
    }finally{
      if(voteReview===pending){pending.busy=false;pending.committing=false;cancel.disabled=false;submit.disabled=false;}
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

function download(name,value){const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),800)}
async function save(action,detail={}){audit(state,action,detail);await saveGovernanceState(state);render()}
function tags(value,kind=''){return `<span class="tag ${kind}">${esc(value)}</span>`}
function rails(change){return (change.rails||[]).map(x=>`<div class="rail"><b>${tags(x.status,x.status)} ${esc(x.label)}</b><div>${esc(x.note)}</div></div>`).join('')}
function hero(icon,title,caption,detail='',actions=''){
  return `<section class="hero"><div class="ag-hero-heading"><span class="ag-tile-icon" aria-hidden="true">${icon}</span><div><h2>${title}</h2><p>${caption}</p></div></div>${actions?`<div class="actions">${actions}</div>`:''}${detail?`<details class="ag-disclosure"><summary>How it works</summary><div>${detail}</div></details>`:''}</section>`;
}
function empty(icon,label,next=''){return `<div class="empty"><span class="ag-tile-icon" aria-hidden="true">${icon}</span><strong>${label}</strong>${next}</div>`}
function overviewTile(view,icon,label,info){return `<button type="button" class="ag-tool" data-view="${view}"><span class="ag-tile-icon" aria-hidden="true">${icon}</span><span><b>${label}</b><small>${info}</small></span><i aria-hidden="true">›</i></button>`}
function overview(){
  return hero('⚖','Review a change','People decide. This workspace keeps the record.',
    'A vote follows one exact revision. Consent is separate, dissent stays attached, and a packet can only prepare an isolated branch.',
    '<button class="primary" data-action="import-console">Import latest console preview</button>')+`<section class="ag-tools" aria-label="Governed change tools">
    ${overviewTile('identity','♙','People',state.node?'Node key ready':'No node key')}
    ${overviewTile('changes','✎','Changes',state.changeSets.length+' revisions')}
    ${overviewTile('ballots','☑','Ballots',state.ballots.filter(b=>b.status==='open').length+' open')}
    ${overviewTile('federation','⬡','Federation',state.nodeOutcomes.length+' signed outcomes')}
    ${overviewTile('execution','▣','Packets',state.executionPackets.length+' prepared')}
  </section>`;
}
function identity(){
  return hero('♙','People & nodes','Prepare the keys and groups that can vote.',
    'Each member key stays on this device. A ballot freezes eligibility when it opens. Keys do not establish a person’s identity.',
    `${state.node?'':'<button class="primary" data-action="create-node">Create node key</button>'}<button data-action="create-member">Add member key</button><button data-action="create-group">Create group</button><button data-action="trust-node">Trust node card</button>${state.node?'<button data-action="export-node">Export node card</button>':''}`)+`<section class="grid">
  <article class="card"><h2>Members</h2>${state.credentials.map(x=>`<div class="row"><div><b>${esc(x.label)}</b><div class="mono">${esc(x.id)}</div></div>${tags(x.status)}</div>`).join('')||'<div class="empty">No member credentials.</div>'}</article>
  <article class="card"><h2>Groups</h2>${state.groups.map(x=>`<div class="row"><div><b>${esc(x.name)}</b><small>${x.memberIds.length} members · quorum ${Math.round(x.procedure.quorum*100)}%</small></div>${tags(x.status)}</div>`).join('')||'<div class="empty">No groups.</div>'}</article>
  <article class="card"><h2>Nodes</h2>${[...(state.node?[state.node]:[]),...state.trustedNodes].map(x=>`<div class="row"><div><b>${esc(x.label)}</b><div class="mono">${esc(x.id)}</div></div></div>`).join('')||'<div class="empty">No nodes.</div>'}</article>
</section>`;
}
function changeCard(c){
  const ballot=state.ballots.find(x=>x.changeSetId===c.id&&x.revisionHash===c.revisionHash),auth=state.authorizations.find(x=>x.changeSetId===c.id&&x.changeHash===c.revisionHash);
  return `<article class="card"><div class="row"><div><small>${esc(c.area)} · revision ${c.revision}</small><h2>${esc(c.title)}</h2></div>${tags(c.state)}</div><p>${esc(c.request)}</p><details class="ag-disclosure"><summary>Revision details</summary><div class="mono">hash ${esc(c.revisionHash)}<br>base ${esc(c.baseCommit||'[exact SHA required]')}<br>target ${esc(c.targetBranch)}</div></details><div class="actions">
  <button data-action="edit-change" data-id="${c.id}">Revise</button><button data-action="run-rails" data-id="${c.id}">Run rails</button>
  ${c.state==='rails-checked'?`<button data-action="advance" data-next="deliberating" data-id="${c.id}">Deliberate</button>`:''}
  ${c.state==='deliberating'?`<button data-action="advance" data-next="frozen" data-id="${c.id}">Freeze hash</button>`:''}
  ${c.state==='frozen'?`<button class="primary" data-action="open-ballot" data-id="${c.id}">Open ballot</button>`:''}
  ${c.state==='outcome-declared'?`<button data-action="consent" data-id="${c.id}">Consent</button><button class="primary" data-action="authorize" data-id="${c.id}">Authorize branch</button>`:''}
  ${auth?`<button class="primary" data-action="packet" data-id="${c.id}">Build packet</button>`:''}
  <button data-action="dissent" data-id="${c.id}">Dissent</button>${ballot?'<button data-view="ballots">Ballot</button>':''}</div>${rails(c)}</article>`;
}
function changes(){return hero('✎','Changes','Review and freeze a change before voting.',
  'Code, tests, risk, consent, rollback, base commit, and branch are tied to a revision. Older votes cannot authorize a new revision.',
  '<button class="primary" data-action="new-change">New change</button><button data-action="import-console">Import console preview</button>')+
  `<section class="grid">${state.changeSets.map(changeCard).join('')||empty('✎','No governed changes yet.')}</section>`}
function ballotCard(b){
  const c=by(state.changeSets,b.changeSetId),t=tallyBallot(b);
  return `<article class="card"><div class="row"><div><small>${esc(b.kind)} ballot</small><h2>${esc(c?.title||b.changeSetId)}</h2></div>${tags(b.status)}</div><details class="ag-disclosure"><summary>Ballot details</summary><div class="mono">${esc(b.revisionHash)}<br>snapshot ${esc(b.snapshotHash)}</div></details><div class="meter" role="meter" aria-label="Participation" aria-valuenow="${Math.round(t.participation*100)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.round(t.participation*100)}%"></span></div><p>${t.cast}/${t.eligible} cast · ${Math.round(t.approval*100)}% approval · ${esc(b.outcome?.outcome||'open')}</p><div class="actions">${b.status==='open'?`<button data-action="vote" data-choice="approve" data-id="${b.id}"><span aria-hidden="true">✓</span> Approve</button><button data-action="vote" data-choice="reject" data-id="${b.id}"><span aria-hidden="true">×</span> Reject</button><button data-action="vote" data-choice="abstain" data-id="${b.id}"><span aria-hidden="true">○</span> Abstain</button><button data-action="vote" data-choice="request-amendment" data-id="${b.id}"><span aria-hidden="true">↻</span> Amend</button><button class="primary" data-action="close-ballot" data-id="${b.id}">Close</button>`:`<button data-action="export-outcome" data-id="${b.id}">Export node outcome</button>`}</div>${b.votes.map(v=>`<div class="row"><div><b>${esc(v.actorId)}</b><small>${esc(v.choice)} · seq ${v.sequence}</small></div></div>`).join('')}</article>`;
}
function ballots(){return hero('☑','Ballots','Cast or review a signed group or federation vote.',
  'Silence is not approval. You can replace a vote until the ballot closes. Eligibility, quorum, and threshold are fixed at opening.')+
  `<section class="grid">${state.ballots.map(ballotCard).join('')||empty('☑','No ballots yet.','<button data-view="changes">Review changes</button>')}</section>`}
function federation(){
  return hero('⬡','Federation','Review signed outcomes and dissent.','An imported outcome carries a revision, electorate, tally, and node key. Import does not adopt or run code.','<button data-action="import-outcome">Import node outcome</button>')+`<section class="grid"><article class="card"><h2>Node outcomes</h2>${state.nodeOutcomes.map(o=>`<div class="row"><div><b>${esc(o.nodeId)}</b><small>${esc(o.outcome?.outcome)} · ${esc(o.revisionHash)}</small></div>${tags('verified','pass')}</div>`).join('')||'<div class="empty">No signed node outcomes.</div>'}</article><article class="card"><h2>Dissent</h2>${state.dissents.map(d=>`<div class="row"><div><b>${esc(d.disclosure)}${d.blocking?' · stop condition':''}</b><small>${esc(d.text)}</small></div></div>`).join('')||'<div class="empty">No dissent records.</div>'}</article></section>`;
}
function execution(){
  return hero('▣','Execution packets','Verify or download a branch-only packet.',
    'The executor uses a clean Civweave checkout and a separate worktree. It tests before committing. A packet cannot push, merge, deploy, spend, delete external data, or contact people.<pre>npm run anarchadia:execute -- --packet /path/to/anarchadia-execution-….json</pre>')+
  `<section class="grid">${state.executionPackets.map(p=>`<article class="card"><h2>${esc(p.changeSet.title)}</h2><details class="ag-disclosure"><summary>Packet details</summary><div class="mono">${esc(p.id)}<br>${esc(p.authorization.targetBranch)}<br>${esc(p.packetHash)}</div></details><div class="actions"><button data-action="download-packet" data-id="${p.id}">Download</button><button data-action="verify-packet" data-id="${p.id}">Verify</button></div></article>`).join('')||'<div class="empty">No execution packets.</div>'}</section>`;
}
function render(){document.querySelectorAll('[data-view]').forEach(x=>{const active=x.dataset.view===view;x.classList.toggle('active',active);if(x.closest('nav')){if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')}});app.innerHTML=({overview,identity,changes,ballots,federation,execution}[view]||overview)()}
function returnToConsole(){
  try{
    const parent=globalThis.parent,shell=parent&&parent!==globalThis?parent.CivweavePersistentSystemShellV1:null;
    if(shell?.navigate?.('anarchadia',{replace:true,source:'anarchadia-governance-v145'}))return;
  }catch{}
  const target=new URL('/app/anarchadia-console-v139.html',location.href),current=new URLSearchParams(location.search);target.searchParams.set('cabinet','1');
  for(const key of ['installed','embed','persistentShell'])if(current.get(key))target.searchParams.set(key,current.get(key));
  location.assign(target.href);
}
async function importConsole(proposalId=''){
  const source=JSON.parse(localStorage.getItem('civweave.anarchadia.citizen-console.v139')||'null'),p=(source?.proposals||[]).find(x=>!proposalId||x.id===proposalId)||(source?.proposals||[]).at(-1);
  if(!p)throw new Error('No Citizen Console preview is available.');
  const prefix=`public/app/generated/anarchadia/${slug(p.id)}`,files=(p.patch?.files||[]).map(f=>({path:f.path.startsWith('preview/')?`${prefix}/${f.path.slice(8)}`:f.path,content:f.content}));
  const c=await createChangeSet({id:`change-${p.id}`,title:p.title,request:`${p.problem}\n\nExpected: ${p.expected}`,area:p.area,baseCommit:'',targetBranch:`agent/anarchadia-${slug(p.title)}`,files,acceptance:p.acceptance||[],rollback:'Revert the prepared commit and preserve the previous installed package.',risk:p.risk||'Review privacy, accessibility, offline continuity, and affected people.',consentRequirements:[]});
  state.changeSets=state.changeSets.filter(x=>x.id!==c.id);state.changeSets.unshift(c);view='changes';await save('console.change-imported',{proposalId:p.id,changeSetId:c.id});
}
document.addEventListener('click',async e=>{
  const v=e.target.closest('[data-view]');if(v){view=VIEWS.has(v.dataset.view)?v.dataset.view:'overview';history.replaceState(null,'',`#${view}`);render();if(!v.closest('nav'))app.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});return}
  const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action,id=b.dataset.id;
  try{
    if(action==='back')returnToConsole();
    else if(action==='create-node'){const x=await createCredential(ask('Node label','Local Anarchadia node'),'node','federation');state.node=x.record;await putPrivateKey(x.record.id,x.privateKey);await save('node.created',{nodeId:x.record.id})}
    else if(action==='export-node')download(`anarchadia-node-${state.node.id}.json`,state.node);
    else if(action==='create-member'){const x=await createCredential(ask('Member or role label'),'member','community');state.credentials.push(x.record);await putPrivateKey(x.record.id,x.privateKey);await save('credential.created',{credentialId:x.record.id})}
    else if(action==='create-group'){const name=ask('Group name'),ids=ask(`Member IDs, comma separated\n${state.credentials.map(x=>`${x.label}: ${x.id}`).join('\n')}`,'').split(',').map(x=>x.trim()).filter(Boolean);state.groups.push(createGroup({name,charter:ask('Group charter'),memberIds:ids,quorum:Number(ask('Quorum 0-1','.5')),threshold:Number(ask('Approval threshold 0-1','.5'))}));await save('group.created',{name,members:ids.length})}
    else if(action==='trust-node'){const n=JSON.parse(ask('Paste node card JSON'));if(n.kind!=='node'||!n.publicKey)throw new Error('Invalid node card.');state.trustedNodes=state.trustedNodes.filter(x=>x.id!==n.id);state.trustedNodes.push(n);await save('node.trusted',{nodeId:n.id})}
    else if(action==='import-console')await importConsole();
    else if(action==='new-change'){const title=ask('Title'),path=ask('File path','public/app/generated/anarchadia/change.js'),content=ask('Complete file content','// bounded change\n');const c=await createChangeSet({title,request:ask('User request'),area:ask('Area','Anarchadia'),baseCommit:ask('Exact 40-character base commit'),targetBranch:ask('Branch',`agent/anarchadia-${slug(title)}`),files:[{path,content}],acceptance:ask('Acceptance criteria, one per line').split('\n'),rollback:ask('Rollback path','Revert the prepared commit.'),risk:ask('Risk and affected-party notes'),consentRequirements:ask('Required consent scopes, one per line','').split('\n').filter(Boolean)});state.changeSets.unshift(c);await save('change.created',{changeSetId:c.id,hash:c.revisionHash})}
    else if(action==='edit-change'){const c=by(state.changeSets,id),next=await reviseChangeSet(c,{baseCommit:ask('Exact base commit',c.baseCommit),targetBranch:ask('Target branch',c.targetBranch),risk:ask('Risk notes',c.risk),rollback:ask('Rollback',c.rollback)});state.changeSets=state.changeSets.map(x=>x.id===id?next:x);await save('change.revised',{changeSetId:id,revision:next.revision,hash:next.revisionHash})}
    else if(action==='run-rails'){const c=by(state.changeSets,id),r=applyRails(c);await save('rails.checked',{changeSetId:id,blocking:r.blocking.length,review:r.review.length})}
    else if(action==='advance'){const c=by(state.changeSets,id);transitionChangeSet(c,b.dataset.next);await save('change.transitioned',{changeSetId:id,state:c.state})}
    else if(action==='open-ballot'){const c=by(state.changeSets,id),kind=ask('Ballot kind: group or federation','group');let electorate,constituencyId;if(kind==='group'){const g=by(state.groups,ask(`Group ID\n${state.groups.map(x=>`${x.name}: ${x.id}`).join('\n')}`));if(!g)throw new Error('Group not found.');constituencyId=g.id;electorate=state.credentials.filter(x=>g.memberIds.includes(x.id))}else{constituencyId='nodes';electorate=[state.node,...state.trustedNodes].filter(Boolean)}const ballot=await openBallot(c,{kind,constituencyId,electorate,quorum:Number(ask('Quorum 0-1','.5')),threshold:Number(ask('Threshold 0-1','.5'))});state.ballots.unshift(ballot);await save('ballot.opened',{ballotId:ballot.id,changeSetId:id,kind})}
    else if(action==='vote')reviewVote(id,b.dataset.choice,b);
    else if(action==='close-ballot'){const ballot=by(state.ballots,id),c=by(state.changeSets,ballot.changeSetId),o=await closeBallot(ballot,c);await save('ballot.closed',{ballotId:id,outcome:o.outcome})}
    else if(action==='consent'){const c=by(state.changeSets,id),cred=by(state.credentials,ask(`Credential ID\n${state.credentials.map(x=>`${x.label}: ${x.id}`).join('\n')}`)),key=await getPrivateKey(cred.id),scope=ask('Exact consent scope');state.consents.push(await recordConsent({changeSetId:id,revisionHash:c.revisionHash,scope,decision:ask('Decision: granted or denied','granted'),conditions:ask('Conditions','')},cred,key));await save('consent.recorded',{changeSetId:id,scope})}
    else if(action==='dissent'){const c=by(state.changeSets,id),credId=ask('Credential ID or blank to withhold',''),cred=credId?by(state.credentials,credId):null,key=cred?await getPrivateKey(cred.id):null;state.dissents.push(await createDissent({changeSetId:id,revisionHash:c.revisionHash,disclosure:ask('Disclosure mode','anonymous-summary'),text:ask('Dissent or objection'),conditions:ask('Conditions',''),blocking:confirm('Is this a declared stop condition?')},cred,key));await save('dissent.preserved',{changeSetId:id})}
    else if(action==='authorize'){const c=by(state.changeSets,id),ballot=state.ballots.find(x=>x.changeSetId===id&&x.revisionHash===c.revisionHash&&x.status==='closed'),key=state.node&&await getPrivateKey(state.node.id);if(!key)throw new Error('Create a local node key first.');const auth=await issueExecutionAuthorization(c,ballot,state.consents,state.node,key);state.authorizations.push(auth);await save('execution.authorized',{changeSetId:id,authorizationId:auth.id})}
    else if(action==='packet'){const c=by(state.changeSets,id),ballot=state.ballots.find(x=>x.changeSetId===id&&x.revisionHash===c.revisionHash&&x.status==='closed'),auth=state.authorizations.find(x=>x.changeSetId===id&&x.changeHash===c.revisionHash),p=await createExecutionPacket(c,ballot,auth,state.dissents);state.executionPackets.push(p);c.state='queued';await save('execution.packet-created',{packetId:p.id});download(`anarchadia-execution-${p.id}.json`,p)}
    else if(action==='download-packet'){const p=by(state.executionPackets,id);download(`anarchadia-execution-${p.id}.json`,p)}
    else if(action==='verify-packet'){const r=await validateExecutionPacket(by(state.executionPackets,id));alert(r.valid?'Packet valid and branch-only.':r.errors.join('\n'))}
    else if(action==='export-outcome'){if(!state.node)throw new Error('Create a local node key.');const ballot=by(state.ballots,id),key=await getPrivateKey(state.node.id),o=await createNodeOutcome(ballot,state.node,key);state.nodeOutcomes.push(o);await save('node-outcome.created',{outcomeId:o.id});download(`anarchadia-node-outcome-${o.id}.json`,o)}
    else if(action==='import-outcome'){const o=JSON.parse(ask('Paste signed node outcome JSON')),trusted=state.trustedNodes.find(x=>x.id===o.nodeId);if(!trusted||!await verifyNodeOutcome(o,trusted))throw new Error('Outcome is unsigned, invalid, or from an untrusted node.');state.nodeOutcomes.push(o);await save('node-outcome.imported',{outcomeId:o.id,nodeId:o.nodeId})}
  }catch(error){alert(error.message)}
});
const proposal=new URLSearchParams(location.search).get('proposal');if(proposal&&!state.changeSets.some(x=>x.id===`change-${proposal}`)){try{await importConsole(proposal)}catch(error){console.warn(error)}}render();
