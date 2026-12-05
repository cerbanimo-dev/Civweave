// Display preferences only. Callers supply already-visible rows and own all task writes.
export const PRIORITIES=Object.freeze([
  {id:'later',label:'Later',mark:'○'},{id:'soon',label:'Soon',mark:'◆'},{id:'now',label:'Now',mark:'▲'}
]);
const LANES=['tasks','learning'];
const KEY='civweave.task-lane-layout.v1:';
const limit=1200;
const laneOf=value=>value==='learning'?'learning':'tasks';
const priorityOf=value=>PRIORITIES.some(item=>item.id===value)?value:'later';
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=750;
const text=value=>String(value??'').trim().slice(0,300);
function savedRows(raw){
 return Array.isArray(raw)?raw.slice(0,limit).filter(item=>validId(item?.id)).map(item=>({id:item.id,lane:laneOf(item.lane),priority:priorityOf(item.priority)})):[];
}
export function projectLanes(rows,raw){
 const visible=new Map();
 for(const item of Array.isArray(rows)?rows.slice(0,limit):[]){
  if(validId(item?.id)&&text(item.title)&&!visible.has(item.id))
   visible.set(item.id,{id:item.id,title:text(item.title),lane:laneOf(item.lane),priority:'later'});
 }
 const out=[];
 for(const item of savedRows(raw)){
  if(!visible.has(item.id))continue;
  out.push({...visible.get(item.id),...item});visible.delete(item.id);
 }
 return [...out,...visible.values()];
}
export function readTaskLaneLayout(scope,storage){
 if(typeof scope!=='string'||!scope||scope.length>1800)return [];
 try{return savedRows(JSON.parse((storage||globalThis.localStorage)?.getItem(KEY+encodeURIComponent(scope))||'[]'))}catch{return []}
}
// Keep authoritative rows intact. Only the explicitly supplied visible rows can
// receive a saved position or display badge; off-page/private IDs add no rows.
export function orderTaskRows(rows,layout,idFor=row=>row.id){
 const source=Array.isArray(rows)?rows:[],byId=new Map(source.map(row=>[idFor(row),row]));
 return projectLanes(source.map(row=>({id:idFor(row),title:row.title,lane:row.lane})),layout).map(item=>({...byId.get(item.id),displayPriority:item.priority,displayLane:item.lane}));
}
export function editLanes(rows,raw,edit){
 const current=projectLanes(rows,raw),item=current.find(x=>x.id===edit?.id);
 if(!item)return null;
 if(edit.type==='priority'){
  const at=PRIORITIES.findIndex(x=>x.id===item.priority);
  item.priority=PRIORITIES[(at+1)%PRIORITIES.length].id;
 }else if(edit.type==='move'&&LANES.includes(edit.lane)){
  if(edit.before===item.id)return null;
  const target=edit.before==null?null:current.find(x=>x.id===edit.before&&x.lane===edit.lane);
  if(edit.before!=null&&!target)return null;
  current.splice(current.indexOf(item),1);
  item.lane=edit.lane;
  const last=current.findLastIndex(x=>x.lane===item.lane);
  current.splice(target?current.indexOf(target):last<0?current.length:last+1,0,item);
 }else return null;
 const seen=new Set(current.map(x=>x.id));
 const clean=current.map(({id,lane,priority})=>({id,lane,priority}));
 for(const prior of savedRows(raw)){
  if(!seen.has(prior.id)&&clean.length<limit){clean.push(prior);seen.add(prior.id)}
 }
 return clean;
}
const ART={
 tasks:'/app/assets/generated/cerbanimo-icons/state-new-task.png',
 learning:'/app/services/living-school/visual-assets/wave2/icons/lesson-book.png'
};
let active;
function element(tag,value,cls){
 const node=document.createElement(tag);
 if(value)node.textContent=value;
 if(cls)node.className=cls;
 return node;
}
function button(label){
 const b=element('button',label);b.type='button';return b;
}
function stylesheet(){
 if(document.getElementById('cw-lane-organizer-style'))return;
 const link=document.createElement('link');link.id='cw-lane-organizer-style';link.rel='stylesheet';link.href='/app/shared/task-lane-organizer-v1.css?v=2';
 document.head.append(link);
}
export function openTaskLaneOrganizer({snapshot,addCard,kind,launcher=document.activeElement,onClose}){
 if(active?.open)return false;
 const initial=snapshot();
 if(!initial?.scope)return false;
 const scope=initial.scope;
 const key=KEY+encodeURIComponent(scope);
 const getRows=()=>{const fresh=snapshot();return fresh?.scope===scope?fresh.rows:null};
 let node,live,grid,drag=null,moveId='';
 const load=()=>{
  const raw=localStorage.getItem(key);
  if(!raw)return [];
  const value=JSON.parse(raw);
  if(!Array.isArray(value))throw new Error('Saved layout could not be opened.');
  return value;
 };
 stylesheet();
 node=element('dialog','','cw-lane-organizer');
 node.setAttribute('aria-labelledby','cw-lane-organizer-title');
 const head=element('header','','cw-lane-head'),title=element('h2','Organize'),close=button('Done');
 title.id='cw-lane-organizer-title';head.append(title,close);
 const intro=element('p',kind==='guild'?'Sent tasks · layout stays on this device':'My plan · stays on this device','cw-lane-scope');
 const hint=element('p','Drag or tap the grip to move. Tap a priority to change it.','cw-lane-hint');
 const keyLegend=element('div','','cw-lane-key');keyLegend.setAttribute('aria-label','Priority key');
 for(const {id,label,mark} of PRIORITIES){
  const chip=element('span','','cw-lane-chip');chip.dataset.priority=id;
  const glyph=element('b',mark);glyph.setAttribute('aria-hidden','true');
  chip.append(glyph,element('span',label));keyLegend.append(chip);
 }
 grid=element('div','','cw-lane-grid');
 live=element('p','','cw-lane-live');live.setAttribute('role','status');live.setAttribute('aria-atomic','true');
 node.append(head,intro,hint,keyLegend,grid,live);
 document.body.append(node);active=node;
 close.addEventListener('click',()=>node.close());
 node.addEventListener('close',()=>{
  clearDrag();node.remove();if(active===node)active=null;
  if(typeof onClose==='function')onClose();
  if(launcher?.isConnected)launcher.focus({preventScroll:true});
  else if(kind==='guild')document.querySelector('[data-quest-action="organize-tasks"]')?.focus({preventScroll:true});
 },{once:true});
 function current(){
  const rows=getRows();
  if(!rows){node.close();return null}
  return {rows,raw:load()};
 }
 function put(edit,focusKind){
  try{
   const state=current();if(!state)return;
   const next=editLanes(state.rows,state.raw,edit);if(!next)return;
   localStorage.setItem(key,JSON.stringify(next));
   const saved=next.find(x=>x.id===edit.id);
   render(focusKind?{id:edit.id,control:focusKind}:null);
   const item=state.rows.find(x=>x.id===edit.id);
   live.textContent=edit.type==='priority'?`${item.title}: ${PRIORITIES.find(x=>x.id===saved.priority).label} priority`:`${item.title} moved to ${saved.lane==='learning'?'Learning':'Tasks'}`;
  }catch{live.textContent='Couldn’t save this layout. Your tasks were not changed.'}
 }
 function clearDrag(){
  if(drag?.pointer!=null&&drag.handle.hasPointerCapture?.(drag.pointer))drag.handle.releasePointerCapture(drag.pointer);
  drag?.handle.closest('.cw-lane-card')?.removeAttribute('data-dragging');
  grid?.querySelectorAll('[data-drop]').forEach(x=>x.removeAttribute('data-drop'));
  drag=null;
 }
 function dropTarget(event){
  const hit=document.elementFromPoint(event.clientX,event.clientY);
  const lane=hit?.closest('[data-lane]');
  if(!lane||!grid.contains(lane))return null;
  const peers=[...lane.querySelectorAll('[data-item]')].filter(x=>x.dataset.item!==drag.id);
  const before=peers.find(x=>{const r=x.getBoundingClientRect();return event.clientY<r.top+r.height/2});
  return {lane,node:before||lane,before:before?.dataset.item??null};
 }
 function reorder(handle,item){
  handle.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary||drag)return;
   drag={handle,id:item.id,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
   handle.setPointerCapture?.(e.pointerId);
  });
  handle.addEventListener('pointermove',e=>{
   if(drag?.pointer!==e.pointerId)return;
   if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
   drag.moved=true;handle.closest('.cw-lane-card').dataset.dragging='';
   grid.querySelectorAll('[data-drop]').forEach(x=>x.removeAttribute('data-drop'));
   dropTarget(e)?.node.setAttribute('data-drop','');
  });
  handle.addEventListener('pointerup',e=>{
   if(drag?.pointer!==e.pointerId)return;
   const target=drag.moved?dropTarget(e):null;
   const moved=drag.moved;
   clearDrag();
   if(moved){
    handle.dataset.suppressClick='1';
    setTimeout(()=>delete handle.dataset.suppressClick,0);
    if(target)put({type:'move',id:item.id,lane:target.lane.dataset.lane,before:target.before},'move');
   }
  });
  handle.addEventListener('pointercancel',clearDrag);
  handle.addEventListener('lostpointercapture',()=>{if(drag?.handle===handle)clearDrag()});
 }
 function render(focus=null){
  const state=current();if(!state)return;
  const all=projectLanes(state.rows,state.raw);
  grid.replaceChildren();
  for(const lane of LANES){
   const col=element('section','','cw-lane-column'),name=lane==='learning'?'Learning':'Tasks';
   col.dataset.lane=lane;col.setAttribute('aria-label',name);
   const heading=element('h3'),pic=element('img');pic.alt='';pic.src=ART[lane];pic.width=34;pic.height=34;
   const peers=all.filter(x=>x.lane===lane);
   const count=element('span',String(peers.length),'cw-lane-count');count.setAttribute('aria-hidden','true');
   heading.append(pic,document.createTextNode(name),count);col.append(heading);
   for(const [i,item] of peers.entries()){
    const card=element('article','','cw-lane-card');card.dataset.item=item.id;card.dataset.priority=item.priority;
    const h=element('h4',item.title),actions=element('div','','cw-lane-actions'),move=button('≡');
    move.setAttribute('aria-label','Move '+item.title);move.dataset.control='move';move.title='Drag or tap for move buttons';
    move.setAttribute('aria-expanded',String(moveId===item.id));reorder(move,item);
    move.addEventListener('click',()=>{
     if(move.dataset.suppressClick)return;
     moveId=moveId===item.id?'':item.id;render({id:item.id,control:'move'});
    });
    const order=PRIORITIES.find(p=>p.id===item.priority),priority=button(order.mark+' '+order.label);priority.dataset.control='priority';
    priority.setAttribute('aria-label',item.title+': '+order.label+' priority. Tap to change.');
    priority.addEventListener('click',()=>put({type:'priority',id:item.id},'priority'));
    actions.append(move,priority);card.append(h,actions);
    if(moveId===item.id){
     const options=element('div','','cw-lane-move-options'),other=lane==='tasks'?'learning':'tasks';
     const opts=[['↑','Move up',lane,peers[i-1]?.id,!i],['↓','Move down',lane,peers[i+2]?.id??null,i===peers.length-1],['↔',other==='learning'?'Move to Learning':'Move to Tasks',other,null,false]];
     for(const [symbol,label,to,before,disabled] of opts){
      const b=button(''),glyph=element('b',symbol);glyph.setAttribute('aria-hidden','true');
      b.append(glyph,element('span',to===lane?(symbol==='↑'?'Up':'Down'):to==='learning'?'Learning':'Tasks'));b.setAttribute('aria-label',label+' · '+item.title);b.title=label;b.disabled=disabled;
      b.addEventListener('click',()=>put({type:'move',id:item.id,lane:to,before},'move'));options.append(b);
     }card.append(options);
    }
    col.append(card);
   }
   if(!peers.length){
    const empty=element('p','','cw-lane-empty'),glyph=element('b','↓');glyph.setAttribute('aria-hidden','true');
    empty.append(glyph,element('span','Drop here'));col.append(empty);
   }
   if(addCard){
    const form=element('form','','cw-lane-add'),input=element('input'),submit=button('+ Add');
    submit.type='submit';input.required=true;input.maxLength=140;input.placeholder='Add '+(lane==='learning'?'learning':'task');
    input.setAttribute('aria-label',input.placeholder);form.append(input,submit);
    form.addEventListener('submit',e=>{
     e.preventDefault();
     const value=text(input.value);
     if(!value||!getRows())return;
     try{
      const id=addCard(value,lane);
      if(!id)throw new Error();
      render({id,control:'priority'});live.textContent='Added: '+value;
     }catch{live.textContent='Couldn’t add this card on this device.'}
    });col.append(form);
   }
   grid.append(col);
  }
  if(focus){const row=[...grid.querySelectorAll('[data-item]')].find(el=>el.dataset.item===focus.id);row?.querySelector('[data-control="'+focus.control+'"]')?.focus({preventScroll:true})}
 }
 for(const event of ['civweave:capacity-session-cleared','civweave:capacity-session-ready','civweave:host-node-selected']){
  const check=()=>{if(node.open&&!getRows())node.close()};
  window.addEventListener(event,check);
  node.addEventListener('close',()=>window.removeEventListener(event,check),{once:true});
 }
 try{node.showModal()}catch{node.remove();if(active===node)active=null;return false}
 try{render()}catch{live.textContent='Couldn’t open the saved layout. Your tasks were not changed.'}
 return true;
}
