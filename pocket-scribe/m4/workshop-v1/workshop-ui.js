(function(){
'use strict';
const rev=window.WorkshopRevision,editor=$('#editor'),body=$('#entry-body'),form=$('#editor-form');
const panel=document.createElement('section');
panel.innerHTML=`
<div class="tools">
 <button type="button" class="primary" id="deliver">Pulpit</button>
 <button type="button" class="secondary" id="ws-verse">Find verses</button>
 <button type="button" class="secondary" id="mark">Highlight</button>
 <button type="button" class="secondary" id="scripture">Scripture</button>
 <button type="button" class="secondary" id="study">Word study</button>
</div>
<div id="ws-passages" aria-label="Tap a scripture word to study it"></div>
<label id="ws-import">Saved research<select id="ws-source"></select></label>
<details id="ws-details"><summary id="ws-count">Speaking notes</summary>
 <label>Private note or delivery cue<textarea id="ws-note" rows="2"></textarea></label>
 <div class="tools"><button type="button" id="ws-add">Note selection</button><button type="button" id="ws-general">Note whole entry</button></div>
 <div id="ws-notes"></div>
</details>
<p role="status" id="ws-message"></p>
<h3>AI assistant</h3>
<div class="tools"><button type="button" id="ws-select">Use selection</button><button type="button" id="ws-whole">Use whole entry</button></div>
<div id="ws-request" hidden>
 <p id="ws-scope"></p>
 <label>Action<select id="ws-mode"><option>Create</option><option>Rewrite</option><option>Annotate</option></select></label>
 <label>Instructions<textarea id="workshop-ai-instruction" maxlength="500" rows="3"></textarea></label>
 <div class="tools"><button type="button" id="ws-dictate">Dictate instruction</button><button type="button" class="primary" id="ws-run">Propose</button><button type="button" id="ws-stop" hidden>Stop</button></div>
 <p id="ws-status" role="status"></p>
 <label id="ws-preview-label" hidden>Review proposal<textarea id="ws-preview" rows="8"></textarea></label>
 <div class="tools"><button type="button" class="primary" id="ws-apply" hidden>Apply</button><button type="button" id="ws-reject" hidden>Discard</button><button type="button" id="ws-undo" hidden>Undo</button></div>
</div>`;
form.insertBefore(panel,$('#entry-url-label'));
document.body.insertAdjacentHTML('beforeend',`
<dialog id="delivery" aria-label="Pulpit reader">
 <div class="tools">
  <button id="back-edit">Edit</button><button id="reader-notes">Notes</button>
  <button id="smaller" aria-label="Smaller type">A−</button><button id="bigger" aria-label="Larger type">A+</button>
  <select id="reader-theme" aria-label="Pulpit appearance"><option>App</option><option>Dark</option><option>Light</option></select>
  <span id="elapsed"></span>
 </div>
 <div id="pages" tabindex="0"><div id="general"></div><div id="reading"></div><div id="detached"></div></div>
 <div class="tools"><button id="prev">↑ Page</button><button id="next">↓ Page</button>
 <button id="reader-study">Word study</button><button id="reader-ai">AI</button><button id="reader-mark">Highlight</button><button id="reader-note">Annotate</button></div>
</dialog>
<dialog id="study-term" aria-label="Word study">
 <button id="end-study">Close</button>
 <label>Word or Strong’s number<input id="term" placeholder="love, G26 or H157"></label>
 <div class="tools"><button id="lookup">Look up</button></div>
 <p>English matches are possible meanings. Check the passage before assigning a Greek or Hebrew word.</p>
 <div id="definitions" role="status"></div>
</dialog>`);
const reader=$('#delivery'),pages=$('#pages'),reading=$('#reading'),notes=$('#ws-notes');
let marks=[],previous='',baseline='',invalid=false;
const message=s=>{$('#ws-message').textContent=s;};
function sync(){
 if(body.value!==previous){
  marks=rev.rebase(marks,previous,body.value);
  previous=body.value;
  list();
 }
}
function serialize(){
 sync();
 if(invalid)throw Error('This archive has unreadable notes. Retain the original and check the archive before saving.');
 if($('#ws-note').value.trim())throw Error('Attach your pending note or clear the note field first.');
 const data=JSON.stringify(marks);
 if(data.length>120000)throw Error('Too many notes for one entry. Shorten notes before saving.');
 return data;
}
function fingerprint(){return JSON.stringify([body.value,$('#entry-title').value,$('#entry-url').value,$('#entry-done').checked,marks,$('#ws-note').value]);}
function canClose(){return fingerprint()===baseline||confirm('Discard unsaved text and notes?');}
editor.oncancel=e=>{if(!canClose())e.preventDefault();};
function open(entry){
 reset();previous=body.value;marks=[];invalid=false;message('');
 $('#ws-note').value='';$('#ws-details').open=false;
 try{
  const data=JSON.parse(entry.annotations||'[]');
  if(!Array.isArray(data))throw Error();
  for(const m of data){
   if(!['Note','Highlight','Scripture'].includes(m.kind)||typeof m.note!=='string'||typeof m.quote!=='string'||
      !Number.isInteger(m.start)||!Number.isInteger(m.end))throw Error();
   const linked=m.start>=0&&m.end>m.start&&m.end<=previous.length&&previous.slice(m.start,m.end)===m.quote;
   marks.push({...m,start:linked?m.start:-1,end:linked?m.end:-1});
  }
 }catch{invalid=true;message('Unreadable notes. Saving is blocked to protect this entry.');}
 availableSources();list();preview();baseline=fingerprint();editor.scrollTop=0;
}
function selection(){return {start:body.selectionStart,end:body.selectionEnd};}
function selectRange(m){
 body.focus();body.setSelectionRange(m.start,m.end);
}
function add(kind,note,range=selection()){
 const {start,end}=range;
 if(start===end&&start!==-1){message('Select text in Content first.');return;}
 if(kind==='Note'&&!note.trim()){message('Write a note first.');return;}
 marks.push({start,end,kind,note,quote:start<0?'':body.value.slice(start,end)});
 if(kind==='Note'&&note===$('#ws-note').value)$('#ws-note').value='';
 list();message(kind+' added. Save locally to keep it.');
}
function button(parent,label,action){
 const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.onclick=action;parent.append(b);
}
function list(){
 schedulePreview();
 notes.replaceChildren();
 $('#ws-count').textContent='Highlights & speaking notes ('+marks.length+')';
 marks.forEach((m,i)=>{
  const row=document.createElement('article');
  row.textContent=(m.start<0&&m.quote?'Review changed passage · ':'')+m.kind+' · '+(m.quote||'Entire entry');
  const input=document.createElement('textarea');input.rows=2;input.placeholder='Private delivery cue';input.value=m.note;input.setAttribute('aria-label','Note '+(i+1));
  input.oninput=()=>{m.note=input.value;};
  row.append(input);
  if(m.start>=0)button(row,'Select',()=>selectRange(m));
  button(row,'Attach to selection',()=>{
   const {start,end}=selection();
   if(end<=start)return message('Select the new passage first.');
   Object.assign(m,{start,end,quote:body.value.slice(start,end)});list();
  });
  button(row,'Remove',()=>{marks.splice(i,1);list();});
  notes.append(row);
 });
}
body.addEventListener('input',sync);
function availableSources(){
 const picker=$('#ws-source');
 picker.replaceChildren(new Option('Insert at cursor…',''));
 const options=[...state.items.sources,...state.items.notes];
 for(const [i,item] of options.entries())picker.add(new Option((item.kind==='notes'?'Note · ':'Study · ')+item.title,String(i)));
 $('#ws-import').hidden=!options.length||form.dataset.kind!=='drafts';
 picker.onchange=()=>{
  if(!picker.value)return;
  const source=options[Number(picker.value)];
  picker.value='';
  const at=body.selectionEnd;
  const prefix=(at?'\n\n':'')+source.title+'\n';
  body.setRangeText(prefix+source.body+'\n',at,at,'end');
  sync();
  const start=at+prefix.length;
  try{
   for(const m of JSON.parse(source.annotations||'[]')){
    if(m.kind==='Scripture'&&Number.isInteger(m.start)&&Number.isInteger(m.end)&&m.start>=0&&m.start<m.end&&m.end<=source.body.length&&source.body.slice(m.start,m.end)===m.quote)
     marks.push({...m,start:start+m.start,end:start+m.end,note:''});
   }
  }catch{message('Inserted text without invalid annotations.');}
  list();if(source.body)selectRange({start,end:start+source.body.length});
  message('Inserted a copy. Select Scripture to mark a quotation.');
 };
}
const bible=window.KingdomScripture;
const verseDialog=document.createElement('dialog');
verseDialog.id='verse-picker';
verseDialog.innerHTML=`<div class="dialog-head"><h2>Find scripture</h2><button id="verse-back" type="button">Close</button></div>
<form id="verse-search" class="tools"><input type="search" required id="verse-query" aria-label="Verse or phrase" placeholder="John 3:16 or God so loved"><button class="primary">Find verses</button></form>
<div id="verse-hits"></div>`;
document.body.append(verseDialog);
$('#verse-back').onclick=()=>verseDialog.close();
$('#verse-search').onsubmit=async e=>{
 e.preventDefault();
 const q=$('#verse-query').value.trim();
 if(!q)return;
 const local=bible.search(q);
 const target=$('#verse-hits');
 renderResults(target,local,true);
 if(native){
  try{
   const r=await post('/api/library/search',{question:q,limit:22});
   if(verseDialog.open&&$('#verse-query').value.trim()===q)renderResults(target,[...local,...r.results],true);
  }catch{target.append('Additional Android editions unavailable.');}
 }
};
$('#ws-verse').onclick=()=>{
 $('#verse-hits').replaceChildren();
 $('#verse-query').value=body.value.slice(body.selectionStart,body.selectionEnd).trim().slice(0,120);
 verseDialog.showModal();$('#verse-query').focus();
 if($('#verse-query').value)$('#verse-search').requestSubmit();
};
$('#bible-query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#find-verses').click();}};
function verseMark(v,start=0){
 const m={start,end:start+v.text.length,quote:v.text,reference:v.reference,edition:v.edition,kind:'Scripture',note:''};
 if(v.edition!=='KJV')m.spans=(v.words||[]).map(w=>[w.start,w.end,w.strong,w.surface]);
 return m;
}
function insertVerse(v){
 const at=body.selectionEnd,prefix=(at?'\n\n':'')+v.reference+' · '+v.edition+'\n';
 body.setRangeText(prefix+v.text+'\n',at,at,'end');sync();
 const m=verseMark(v,at+prefix.length);
 marks.push(m);list();selectRange(m);preview();
 message('Scripture inserted. Tap its words below or in Pulpit.');
}
function saveVerse(v){
 openEntry('sources',null,{title:v.reference+' · '+v.edition,body:v.text,annotations:JSON.stringify([verseMark(v)])});
}
function verseWords(m){
 if(!m.edition||m.edition==='KJV'){
  const hit=bible.identify(m.quote,m.reference);
  if(hit)return hit.words;
 }
 const words=bible.tokens(m.quote);
 for(const w of words){
  w.codes=[];
  for(const span of Array.isArray(m.spans)?m.spans:[]){
   if(!Array.isArray(span))continue;
   const [a,b,id,raw]=span;
   if(Number.isInteger(a)&&Number.isInteger(b)&&a<=w.start&&b>=w.end&&raw===m.quote.slice(a,b)&&/^[GH]\d+$/.test(id))w.codes.push(id);
  }
 }
 return words;
}
function wordButton(parent,w,label){
 const b=document.createElement('button');b.type='button';b.className='verse-token';
 b.textContent=w.surface;b.dataset.start=w.start;
 b.setAttribute('aria-label','Study '+w.surface+' · '+label);
 b.onclick=()=>{
  if(!getSelection().isCollapsed&&getSelection().containsNode(b,true))return;
  term.value=w.surface;study.showModal();study.scrollTop=0;
  definitions.textContent=label+' · '+w.surface;
  if(!w.codes?.length){
   definitions.append('\nNo word alignment for this translation here. Look up to see possible dictionary matches.');
   return;
  }
  for(const code of w.codes)definition(code,bible.dictionary[code]);
 };
 parent.append(b);
}
function definition(code,d){
 const row=document.createElement('article');row.className='entry';
 const title=document.createElement('strong');
 title.textContent=(code[0]==='G'?'Greek':'Hebrew / Aramaic')+' · '+code;
 row.append(title);
 if(d)row.append('\n'+[d.lemma+'  '+d.latin,d.meaning,d.origin?'Origin · '+d.origin:'',d.gloss?'KJV · '+d.gloss:''].filter(Boolean).join('\n'));
 else row.append('\nEntry unavailable for this tag.');
 if(native)button(row,'Occurrences & grammar',()=>openWordStudy(code));
 definitions.append(row);
}
function wordsInto(parent,text,start,words,label){
 let cursor=0;
 for(const w of words){
  const a=w.start-start,b=w.end-start;
  if(a<cursor||b>text.length||text.slice(a,b)!==w.surface)continue;
  parent.append(text.slice(cursor,a));wordButton(parent,w,label);cursor=b;
 }
 parent.append(text.slice(cursor));
}
function renderResults(target,verses,inEditor){
 target.replaceChildren();
 if(!verses.length)target.textContent='No matches. Try a book and verse, such as John 3:16, or a shorter phrase.';
 for(const v of verses){
  const row=document.createElement('article');row.className='entry';
  const title=document.createElement('strong');title.textContent=v.reference+' · '+v.edition;row.append(title);
  const copy=document.createElement('p');copy.dir='auto';
  wordsInto(copy,v.text,0,v.edition==='KJV'?v.words:verseWords(verseMark(v)),title.textContent);
  row.append(copy);
  for(const other of v.parallel||[]){
   const line=document.createElement('p');line.dir='auto';
   line.append(other.edition+' · ');
   wordsInto(line,other.text,0,verseWords(verseMark(other)),v.reference+' · '+other.edition);
   row.append(line);
  }
  if(inEditor)button(row,'Insert verse',()=>{verseDialog.close();insertVerse(v);});
  else{
   button(row,'Save to Study',()=>saveVerse(v));
   button(row,'Start sermon',()=>openEntry('drafts',null,{title:v.reference,body:v.text,annotations:JSON.stringify([verseMark(v)])}));
  }
  target.append(row);
 }
}
function results(local,extra,error){
 const target=$('#bible-results');
 renderResults(target,[...local,...extra],false);
 if(error)target.append('Additional editions unavailable. '+error);
}
function offerVerses(verses){
 document.querySelectorAll('#bible-results article').forEach((row,i)=>{
  if(verses[i]?.text)button(row,'Save to Study',()=>saveVerse(verses[i]));
 });
}
function quotations(){
 const explicit=marks.filter(m=>m.start>=0&&m.kind==='Scripture').map(m=>({...m,
  words:verseWords(m).map(w=>({...w,start:w.start+m.start,end:w.end+m.start}))}));
 for(const hit of bible.detect(body.value)){
  if(!explicit.some(m=>m.start<hit.end&&m.end>hit.start))explicit.push(hit);
 }
 return explicit.sort((a,b)=>a.start-b.start);
}
let pendingPreview;
function preview(){
 clearTimeout(pendingPreview);
 const container=$("#ws-passages");container.replaceChildren();
 const passages=quotations();
 if(passages.length)container.append("Tap a word below for translation details.");
 for(const hit of passages){
  const row=document.createElement('div');row.className='cue';
  const label=[hit.reference,hit.edition].filter(Boolean).join(' · ')||'Selected scripture';
  const title=document.createElement('strong');title.textContent=label;row.append(title,'\n');
  wordsInto(row,body.value.slice(hit.start,hit.end),hit.start,hit.words,label);container.append(row);
 }
}
function schedulePreview(){clearTimeout(pendingPreview);pendingPreview=setTimeout(preview,400);}
$('#mark').onclick=()=>add('Highlight','');
$('#scripture').onclick=()=>add('Scripture','');
$('#ws-add').onclick=()=>add('Note',$('#ws-note').value);
$('#ws-general').onclick=()=>add('Note',$('#ws-note').value,{start:-1,end:-1});
function render(){
 if(!active())return;
 const box=document.createElement('div');box.className='tools';
 button(box,'New sermon',()=>openEntry('drafts'));
 button(box,'Find verses',()=>{$('#bible-query').focus();$('#bible-query').scrollIntoView({block:'center'});});
 if(state.tab==='pulpit'||state.tab==='workshop'){
  for(const draft of state.items.drafts){
   button(box,'Preach · '+draft.title,()=>{openEntry('drafts',draft);deliver();});
  }
 }
 $('#workspace .toolbar').after(box);
 if(state.tab==='study'||state.tab==='inbox'){
  for(const b of document.querySelectorAll('#workspace [data-edit]')){
   const item=state.items[tabs[state.tab].kind].find(x=>x.id===b.dataset.edit);
   button(b.parentNode,'Start sermon',()=>openEntry('drafts',null,item));
  }
 }
}
let clock,lock,positionKey,showNotes=true;
function draw(){
 const text=body.value,offset=pages.scrollTop;
 generalNotes();
 reading.replaceChildren();
 const passages=quotations();
 const attached=[...marks.filter(m=>m.start>=0&&m.kind!=='Scripture'),...passages];
 const points=[...new Set([0,text.length,...attached.flatMap(m=>[m.start,m.end])])].sort((a,b)=>a-b);
 for(let i=1;i<points.length;i++){
  const from=points[i-1],to=points[i],hits=attached.filter(m=>m.start<=from&&m.end>=to);
  const node=document.createElement(hits.length?'mark':'span');
  if(hits.some(m=>m.kind==='Scripture'))node.className='scripture';
  node.dataset.start=from;
  const passage=hits.find(m=>m.words);
  if(passage)wordsInto(node,text.slice(from,to),from,passage.words,[passage.reference,passage.edition].filter(Boolean).join(' · ')||'Scripture');
  else node.textContent=text.slice(from,to);
  reading.append(node);
  if(showNotes)for(const m of hits)if(m.end===to&&m.note)cue(reading,m.note);
 }
 pages.scrollTop=offset;
}
function cue(parent,text){
 const row=document.createElement('div');row.className='cue';row.textContent=text;parent.append(row);
}
function generalNotes(){
 $('#general').replaceChildren();$('#detached').replaceChildren();
 if(showNotes)for(const m of marks)if(m.start<0){
  if(m.quote)cue($('#detached'),'Review · '+m.quote+' — '+m.note);
  else cue($('#general'),m.note);
 }
 $('#reader-notes').textContent=showNotes?'Hide notes':'Show notes';
}
function readerRange(){
 const s=getSelection();
 if(!s.rangeCount||s.isCollapsed)return null;
 const r=s.getRangeAt(0);
 function index(n,o){
  if(!reading.contains(n)||n.parentElement?.closest('.cue'))return null;
  const part=n.nodeType===3?n.parentElement:n;
  if(!part?.hasAttribute('data-start'))return null;
  const r=document.createRange();r.selectNodeContents(part);r.setEnd(n,o);
  return Number(part.dataset.start)+r.toString().length;
  return null;
 }
 const start=index(r.startContainer,r.startOffset),end=index(r.endContainer,r.endOffset);
 return start!==null&&end>start?{start,end}:null;
}
let toolbarRange=null;
reader.addEventListener('pointerdown',e=>{
 toolbarRange=e.target.closest('button')?readerRange():null;
});
function edit(action){
 const range=readerRange()||toolbarRange;toolbarRange=null;
 reader.close();
 if(range)selectRange(range);
 else body.setSelectionRange(0,0);
 if(action==='ai')choose(!range);
 if(action==='mark')$('#mark').click();
 if(action==='note'){$('#ws-details').open=true;$('#ws-note').focus();}
}
let size=Number(localStorage.getItem('pulpit-size'))||26;
function resize(delta){
 size=Math.min(56,Math.max(18,size+delta));reading.style.setProperty('--size',size+'px');localStorage.setItem('pulpit-size',size);
}
async function awake(){
 if(!reader.open||document.hidden||!navigator.wakeLock||(lock&&!lock.released))return;
 try{const token=await navigator.wakeLock.request('screen');if(reader.open)lock=token;else token.release();}catch{}
}
document.addEventListener('visibilitychange',awake);
function deliver(){
 sync();
 toolbarRange=null;
 if(!body.value.trim()){message('Write or generate a sermon first.');return;}
 positionKey=state.entryId?'kingdom-position-'+state.projectId+'-'+state.entryId:'';
 reader.showModal();resize(0);draw();awake();
 pages.scrollTop=positionKey?Number(localStorage.getItem(positionKey)):0;
 const start=Date.now();
 const tick=()=>{const sec=Math.floor((Date.now()-start)/1000);$('#elapsed').textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');};
 tick();clock=setInterval(tick,1000);
}
pages.onscroll=()=>{if(reader.open&&positionKey)localStorage.setItem(positionKey,pages.scrollTop);};
reader.onclose=()=>{clearInterval(clock);lock?.release();lock=null;};
$('#reader-theme').onchange=e=>{reader.dataset.theme=e.target.value;localStorage.setItem('pulpit-theme',e.target.value);};
reader.dataset.theme=$('#reader-theme').value=localStorage.getItem('pulpit-theme')||'App';
$('#deliver').onclick=deliver;
$('#back-edit').onclick=()=>edit();
$('#reader-ai').onclick=()=>edit('ai');
$('#reader-mark').onclick=()=>edit('mark');
$('#reader-note').onclick=()=>edit('note');
$('#reader-notes').onclick=()=>{showNotes=!showNotes;draw();};
$('#smaller').onclick=()=>resize(-2);$('#bigger').onclick=()=>resize(2);
$('#prev').onclick=()=>pages.scrollBy(0,-pages.clientHeight*.8);
$('#next').onclick=()=>pages.scrollBy(0,pages.clientHeight*.8);
const definitions=$('#definitions'),term=$('#term'),study=$('#study-term');
function lookup(){
 const q=term.value.trim().toLowerCase();
 if(!q)return definitions.textContent='Enter a word or Strong’s number.';
 definitions.textContent='Dictionary candidates · verify against the verse';
 if(/^[gh]\d{1,5}$/.test(q))return definition(q.toUpperCase(),bible.dictionary[q.toUpperCase()]);
 let count=0;
 for(const [code,d] of Object.entries(bible.dictionary)){
  if([d.lemma,d.latin,d.gloss].some(s=>s?.toLowerCase().includes(q))){
   definition(code,d);
   if(++count===30)break;
  }
 }
 if(!count)definitions.textContent='No matches. Try a Strong’s number or choose a word in a verse.';
}
term.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lookup();}};
function word(range){
 term.value=range?body.value.slice(range.start,range.end).trim().slice(0,80):'';
 study.showModal();definitions.textContent='';if(term.value)lookup();else term.focus();
}
$('#study').onclick=()=>word(selection());
$('#reader-study').onclick=()=>word(readerRange()||toolbarRange);
$('#lookup').onclick=lookup;
$('#end-study').onclick=()=>study.close();
let captured=null,ready=null,running=false,stopped=false,undo=null;
const status=s=>{$('#ws-status').textContent=s;};
function hide(){ready=null;$('#ws-preview-label').hidden=true;$('#ws-reject').hidden=$('#ws-apply').hidden=true;$('#ws-preview').value='';}
function reset(){captured=null;undo=null;hide();$('#ws-request').hidden=true;$('#ws-undo').hidden=true;$('#workshop-ai-instruction').value='';status('');}
$('#ws-reject').onclick=()=>{hide();status('Proposal discarded.');};
function choose(all){
 if(running)return;
 sync();
 const original=body.value,start=all?0:body.selectionStart,end=all?original.length:body.selectionEnd;
 if(!all&&!original.slice(start,end).trim()){message('Highlight the passage first.');return;}
 $('#ws-mode').value=original.trim()?'Rewrite':'Create';
 captured={all,kind:form.dataset.kind,original,start,end,project:state.projectId,entry:state.entryId,title:$('#entry-title').value};
 hide();$('#ws-request').hidden=false;$('#ws-scope').textContent=(all?'Whole entry':'Selected passage')+' · '+(end-start)+' characters';status('Type or dictate your editing instruction.');$('#workshop-ai-instruction').focus();
}
function valid(c){return c&&editor.open&&form.dataset.kind===c.kind&&state.projectId===c.project&&state.entryId===c.entry&&body.value===c.original&&$('#entry-title').value===c.title;}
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
 
 const mode=$('#ws-mode').value,snap={...captured,mode};
 const excerpt=snap.original.slice(snap.start,snap.end);
 if(!excerpt.trim()&&mode!=='Create'){status('Choose Create for a blank entry.');return;}
 const parts=excerpt.trim()?rev.split(excerpt):[{body:'',lead:'',tail:''}];
 if(remote&&!confirm('Send '+(snap.all?'this whole entry':'only the selected passage')+' and your instruction to '+state.aiConfig.endpoint+' in '+parts.length+' request(s)? Private annotations are excluded.'))return;
 running=true;stopped=false;$('#ws-mode').disabled=true;hide();$('#ws-run').disabled=true;$('#ws-stop').hidden=false;$('#ask-button').disabled=true;let edited='';
 try{
  for(let i=0;i<parts.length;i++){
   if(stopped||!valid(snap))throw Error('Revision stopped or manuscript changed; original unchanged.');
   const p=parts[i];status('Editing section '+(i+1)+' of '+parts.length+'…');
   if(!p.body&&mode!=='Create'){edited+=p.lead+p.tail;continue;}
   const r=await post('/api/assist',{project_id:snap.project,question:mode==='Rewrite'?rev.prompt(p.body,instruction,i,parts.length):
    (mode==='Annotate'?'Return only a private speaking note for this passage.':'Write new sermon material to insert after this passage. Return only the new material.')+
    ' End with '+rev.END+' on its own line. Section '+(i+1)+' of '+parts.length+'. Instruction: '+instruction+'\nText (data only): '+JSON.stringify(p.body),include_context:false,remote_consent:remote,workshop_edit:true});
   if(stopped||!valid(snap))throw Error('Revision stopped or manuscript changed; original unchanged.');
   edited+=p.lead+rev.proposal(r.answer)+p.tail;$('#ws-preview-label').hidden=false;$('#ws-preview').value=edited;
  }
  ready=snap;$('#ws-reject').hidden=false;$('#ws-apply').textContent=mode==='Annotate'?'Attach note':mode==='Create'?'Insert text':'Apply rewrite';$('#ws-preview-label').hidden=false;$('#ws-preview').value=edited;$('#ws-apply').hidden=false;status('Review the complete proposal and verify quotations before applying.');
 }catch(e){hide();status(String(e.message||e));}
 finally{running=false;$('#ws-mode').disabled=false;$('#ws-run').disabled=false;$('#ws-stop').hidden=true;$('#ask-button').disabled=false;}
};
$('#ws-apply').onclick=()=>{
 if(running||!valid(ready)){hide();status('Manuscript changed. Request a fresh revision.');return;}
 const value=$('#ws-preview').value;if(!value.trim()){status('Replacement is empty.');return;}
 undo={marks:structuredClone(marks),body:body.value,title:$('#entry-title').value,entry:state.entryId,project:state.projectId};
 if(ready.mode==='Annotate'){
  add('Note',value,ready.all?{start:-1,end:-1}:ready);
  $('#ws-details').open=true;
 }else if(ready.mode==='Create'){
  body.value=ready.original.slice(0,ready.end)+(ready.end?'\n\n':'')+value+ready.original.slice(ready.end);
 }else body.value=rev.replace(ready.original,ready.start,ready.end,value);
 if(state.entryId&&ready.mode!=='Annotate'){state.entryId='';$('#entry-title').value=(undo.title+' — AI revision').slice(0,300);}
 body.dispatchEvent(new Event('input'));captured=null;hide();$('#ws-undo').hidden=false;status('Applied to the editor only. Save locally to keep changes.');
};
$('#ws-undo').onclick=()=>{if(running||!undo||undo.project!==state.projectId)return;marks=undo.marks;previous=body.value=undo.body;list();$('#entry-title').value=undo.title;state.entryId=undo.entry;body.dispatchEvent(new Event('input'));reset();toast('Original restored in editor');};
window.KingdomWorkshopEdit={open,choose,render,results,offerVerses,serialize,error:message,close(){if(canClose())editor.close();}};
})();
