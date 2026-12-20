(function(){
'use strict';
const rev=window.WorkshopRevision,editor=$('#editor'),body=$('#entry-body'),form=$('#editor-form');
const panel=document.createElement('section');panel.hidden=true;
panel.innerHTML='<h3>AI manuscript revision</h3><p>Highlight a passage or edit the entire manuscript. Review changes before saving a new version.</p><div class="form-row"><button type="button" class="secondary" id="ws-select">Edit selection</button><button type="button" class="secondary" id="ws-whole">Edit whole manuscript</button></div><div id="ws-request" hidden><p id="ws-scope"></p><label>Requested change<textarea id="workshop-ai-instruction" maxlength="500" rows="3"></textarea></label><div class="form-row"><button type="button" class="secondary" id="ws-dictate">Dictate instruction</button><button type="button" class="primary" id="ws-run">Propose edit</button><button type="button" class="secondary" id="ws-stop" hidden>Stop</button></div><p id="ws-status" role="status" aria-live="polite"></p><label id="ws-preview-label" hidden>Proposed replacement<textarea id="ws-preview" rows="8"></textarea></label><div class="form-row"><button type="button" class="primary" id="ws-apply" hidden>Apply to new version</button><button type="button" class="secondary" id="ws-undo" hidden>Undo revision</button></div></div>';
form.insertBefore(panel,$('#entry-status-label'));
let captured=null,ready=null,running=false,stopped=false,undo=null;
const status=s=>{$('#ws-status').textContent=s;};
function hide(){ready=null;$('#ws-preview-label').hidden=true;$('#ws-apply').hidden=true;$('#ws-preview').value='';}
function reset(){captured=null;undo=null;hide();$('#ws-request').hidden=true;$('#ws-undo').hidden=true;$('#workshop-ai-instruction').value='';status('');}
function open(){if(running)return;reset();panel.hidden=form.dataset.kind!=='drafts';}
function choose(all){
 if(running)return;
 const original=body.value,start=all?0:body.selectionStart,end=all?original.length:body.selectionEnd;
 if(end<=start||!original.slice(start,end).trim()){toast(all?'Enter a manuscript first':'Highlight the passage first');return;}
 captured={original,start,end,project:state.projectId,entry:state.entryId,title:$('#entry-title').value};
 hide();$('#ws-request').hidden=false;$('#ws-scope').textContent=(all?'Whole manuscript':'Selected passage')+' · '+(end-start)+' characters';status('Type or dictate your editing instruction.');$('#workshop-ai-instruction').focus();
}
function valid(c){return c&&editor.open&&form.dataset.kind==='drafts'&&state.projectId===c.project&&state.entryId===c.entry&&body.value===c.original&&$('#entry-title').value===c.title;}
$('#ws-select').onclick=()=>choose(false);$('#ws-whole').onclick=()=>choose(true);
$('#ws-dictate').onclick=()=>dictate('workshop-ai-instruction');
$('#ws-stop').onclick=()=>{stopped=true;status('Stopping; original unchanged.');if(native)window.PocketNative.cancelAi();};
const oldStream=window.PocketMobile.stream;
window.PocketMobile.stream=function(full){if(running){$('#ws-preview-label').hidden=false;$('#ws-preview').value=String(full||'');}else oldStream.call(this,full);};
$('#ask-form').addEventListener('submit',e=>{if(running){e.preventDefault();e.stopImmediatePropagation();}},true);
form.addEventListener('submit',e=>{if(running){e.preventDefault();e.stopImmediatePropagation();toast('Finish or stop the revision first');}},true);
editor.addEventListener('close',()=>{if(running){stopped=true;if(native)window.PocketNative.cancelAi();}else reset();});
$('#ws-run').onclick=async()=>{
 if(running||$('#ask-button').disabled||!valid(captured)){status('Choose the current manuscript again or finish the other AI request.');return;}
 const instruction=$('#workshop-ai-instruction').value.trim();if(!instruction){status('Enter or dictate an instruction.');return;}
 if(!state.aiConfig.local_qwen&&!state.aiConfig.endpoint){status('Install a compatible local GGUF or configure an endpoint.');return;}
 const remote=!state.aiConfig.local_qwen&&state.aiConfig.endpoint.startsWith('https://');
 if(remote&&!confirm('Send the manuscript text and instruction to the configured external AI endpoint?'))return;
 const snap=captured,parts=rev.split(snap.original.slice(snap.start,snap.end));
 running=true;stopped=false;hide();$('#ws-run').disabled=true;$('#ws-stop').hidden=false;$('#ask-button').disabled=true;let edited='';
 try{
  for(let i=0;i<parts.length;i++){
   if(stopped||!valid(snap))throw Error('Revision stopped or manuscript changed; original unchanged.');
   const p=parts[i];status('Editing section '+(i+1)+' of '+parts.length+'…');
   if(!p.body){edited+=p.lead+p.tail;continue;}
   const r=await post('/api/assist',{project_id:snap.project,question:rev.prompt(p.body,instruction,i,parts.length),include_context:false,remote_consent:remote,workshop_edit:true});
   if(stopped||!valid(snap))throw Error('Revision stopped or manuscript changed; original unchanged.');
   edited+=p.lead+rev.proposal(r.answer)+p.tail;$('#ws-preview-label').hidden=false;$('#ws-preview').value=edited;
  }
  ready=snap;$('#ws-preview-label').hidden=false;$('#ws-preview').value=edited;$('#ws-apply').hidden=false;status('Review the complete proposal and verify quotations before applying.');
 }catch(e){hide();status(String(e.message||e));}
 finally{running=false;$('#ws-run').disabled=false;$('#ws-stop').hidden=true;$('#ask-button').disabled=false;}
};
$('#ws-apply').onclick=()=>{
 if(running||!valid(ready)){hide();status('Manuscript changed. Request a fresh revision.');return;}
 const value=$('#ws-preview').value;if(!value.trim()){status('Replacement is empty.');return;}
 if(!undo)undo={body:body.value,title:$('#entry-title').value,entry:state.entryId,project:state.projectId};
 body.value=rev.replace(ready.original,ready.start,ready.end,value);
 if(state.entryId){state.entryId='';$('#entry-title').value=(undo.title+' — AI revision').slice(0,300);}
 body.dispatchEvent(new Event('input'));captured=null;hide();$('#ws-undo').hidden=false;status('Applied to the editor only. Save locally as a new draft; the original remains.');
};
$('#ws-undo').onclick=()=>{if(running||!undo||undo.project!==state.projectId)return;body.value=undo.body;$('#entry-title').value=undo.title;state.entryId=undo.entry;body.dispatchEvent(new Event('input'));reset();toast('Original restored in editor');};
window.KingdomWorkshopEdit={open,choose};
})();
