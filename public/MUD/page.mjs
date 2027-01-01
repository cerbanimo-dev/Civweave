import {start,act,view,odds,moves} from '../app/shared/mud/engine.mjs';
import {graph,places,roomAt} from '../app/shared/mud/world.mjs';
import {improvise} from '../app/shared/mud/actor.mjs';
import {advance,validate,syncGuilds,freshKey,seal} from '../app/shared/mud/sync.mjs';
import {paint} from './sky.mjs';

const $=id=>document.getElementById(id);
const text=(id,value)=>$(id).textContent=value;
function node(tag,value,cls=''){
  const el=document.createElement(tag);el.textContent=value;el.className=cls;return el;
}
function button(label,fn,cls=''){
  const b=node('button',label,cls);b.type='button';b.onclick=fn;return b;
}
const store='civweave.mud.save.v1',settings='civweave.mud.links.v1';
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const sessions=globalThis.CivweaveHostNodeSessionV1;
let record=null,game=start(seed()),links=null,conflict=null,ai=false,flight=null,syncing=false,consent='',writable=true,ready=false;
try{
  const raw=localStorage.getItem(store);
  if(raw){record=validate(JSON.parse(raw));game=record.game;}
  links=JSON.parse(localStorage.getItem(settings)||'null');
}catch{writable=false;}
function save(next){
  if(!writable)return false;
  try{
    if((JSON.parse(localStorage.getItem(store)||'null')?.id||null)!==(record?.id||null)){
      writable=false;text('saved','Changed in another tab · reload');return false;
    }
    localStorage.setItem(store,JSON.stringify(next));
    record=next;game=next.game;return true;
  }catch{writable=false;text('saved','Save blocked · session only');return false;}
}
function commit(state){
  const next=advance(state,...(record?[record]:[]));
  if(!save(next))game=state;
  render();
}
function map(v){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 276 153');svg.setAttribute('aria-label','Map of the two worlds');svg.setAttribute('role','img');
  function draw(tag,attrs,value=''){
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,val] of Object.entries(attrs))el.setAttribute(k,val);
    el.textContent=value;svg.append(el);
  }
  const pos=id=>[30+(places[id].x+1)*43,22+(2-places[id].y)*36];
  for(const r of graph.rooms){
    const [x1,y1]=pos(r.id);
    for(const c of r.choices)if(r.id<c.target){
      const [x2,y2]=pos(c.target);
      draw('line',{x1,y1,x2,y2,stroke:game.visited.includes(r.id)&&game.visited.includes(c.target)?'#9ce1d7':'#435773','stroke-dasharray':'3 2'});
    }
  }
  for(const r of graph.rooms){
    const [cx,cy]=pos(r.id),here=v.id===r.id,known=game.visited.includes(r.id);
    if(here)draw('circle',{cx,cy,r:11,fill:'none',stroke:'#ffcf89'});
    draw('circle',{cx,cy,r:here?6:4,fill:here?'#ffcf89':known?'#9ce1d7':'#34475e',stroke:known?'#ffe2ac':'#627997'});
    if(known)draw('text',{x:cx,y:cy+17,'font-size':8,fill:'#d2e0f1','text-anchor':'middle'},r.id);
  }
  return svg;
}
function cmd(label,c,cls=''){return button(label,()=>play(c),cls);}
function render(){
  const v=view(game);
  text('zone',v.zone+'  /  '+v.hero);text('title',v.title);paint($('sky'),v.scene);
  text('switch','⇄  '+game.hero);text('mood',v.frame+' · '+v.strain+'/8 strain'+(v.penalty?'  −'+v.penalty:''));text('turn','Turn '+game.turn);
  text('description',v.description);text('vision',v.vision);text('reading',v.reading?'In my notebook · '+v.reading:'');text('who',game.solved.includes(v.id)?'Afterward':v.tactic?v.actor+'  ·  '+v.tactic:v.actor);text('line',v.line);
  $('line').style.quotes=game.solved.includes(v.id)?'none':'';
  const feedback=$('feedback'),r=game.check;
  feedback.replaceChildren();
  if(game.speech)feedback.append(node('p',game.hero+' · “'+game.speech+'”'));
  if(r)feedback.append(node('small',moves[r.skill][0]+' · d20 '+r.roll+' + '+r.rank+' skill'+(r.insight?' +3 insight':'')+(r.evidence?' +2 evidence':'')+(r.support?' +'+r.support+' support':'')+(r.penalty?' −'+r.penalty+' strain':'')+' = '+r.total+' vs '+r.dc+' · '+r.result));
  const last=game.log.at(-1);
  if(last){
    const result=last.line.startsWith(v.line)?last.line.slice(v.line.length).trim():
      v.reading&&last.line.startsWith(v.reading)?last.line.slice(v.reading.length).trim():last.line;
    if(result)feedback.append(node('p',result));
  }
  $('event').replaceChildren();
  if(game.event){
    $('event').append(node('p','Detour '+game.event.stage+'/2 · '+game.event.scene),...game.event.choices.map((x,i)=>cmd(x.label+' · '+moves[x.move][0],String(i+1),'wide')),cmd('Let it pass','pass','wide'));
  }
  $('actions').replaceChildren(...v.actions.map(([label,c],i)=>cmd(label.replace('Talk to The ','Talk to the '),c,i===0?'accent':'')),cmd('Wander','wander'));
  $('routes').replaceChildren(...v.exits.map(c=>cmd(({north:'↑',south:'↓',east:'→',west:'←'})[c.label]+' '+c.label[0].toUpperCase()+' · '+c.title,c.label)));
  $('map').replaceChildren(map(v));text('explored',game.visited.length+' / '+graph.rooms.length);
  const g=(game.hero==='Magnus'&&!v.quests[1].done?v.quests[1]:v.quests.find(q=>!q.done));
  text('quest',game.ending||g?.title||'Free roam');text('hint',g?.hint||'Follow any road, or write your own next move.');
  if(writable)text('saved',(record?'Saved':'Local')+(ready?' · Offline ready':'')+(ai?' · AI on':''));
  if(!links)text('network','Guild sync off');
}
function stop(){
  flight?.abort();flight=null;$('cancel').hidden=true;text('model','');
}
async function play(c){
  $('sheet').close();
  if(['counter','skills','help','journal','map','inventory'].includes(c.toLowerCase()))return show(({counter:'skills',map:'atlas',inventory:'journal'})[c.toLowerCase()]||c.toLowerCase());
  stop();
  const before=game.turn;
  commit(act(game,c));
  if(game.turn!==before){
    const anchor=game.speech||game.check||game.event?$('feedback'):$('title');
    const bounds=anchor.getBoundingClientRect();
    if(bounds.top<0||bounds.bottom>document.querySelector('.dock').getBoundingClientRect().top)anchor.scrollIntoView({block:'start'});
  }
  if(game.turn===before||!ai||!game.speech)return;
  const controller=flight=new AbortController(),snapshot=game;
  $('cancel').hidden=false;text('model','Waiting for selected AI…');
  let received=0;
  try{
    const revised=await improvise(snapshot,{signal:controller.signal,onToken:chunk=>{
      if(controller===flight)text('model','Writing a reply · '+(received+=String(chunk).length)+' characters');
    },allow:(route,config)=>{
      const label=[route.provider,route.model,config.endpoint,config.guildOrigin,config.guildNodeId].filter(Boolean).join(' · ');
      if(consent!==label&&confirm('Send the current scene, recent actions, your words and roll to '+label+' for this session? Provider charges may apply.'))consent=label;
      return consent===label;
    }});
    if(flight===controller&&game===snapshot){stop();commit(revised);}
  }catch(e){
    if(flight===controller){stop();text('model','Scripted result kept. '+String(e.message).slice(0,160));}
  }
}
const body=$('body');
function add(tag,value){const el=node(tag,value);body.append(el);return el;}
function show(id){
  const v=view(game);
  text('heading',({skills:'Counter pressure',journal:'Field journal',atlas:'Atlas',settings:'Adventure settings',help:'Ways to play'})[id]);
  body.replaceChildren();if(!$('sheet').open)$('sheet').showModal();$('sheet').scrollTop=0;
  if(id==='atlas'){
    body.append(map(v));add('p','Gold marks your position. Mint marks familiar places. Move one passage at a time.');
    v.exits.forEach(x=>body.append(cmd(x.label+' · '+x.title,x.label,'wide')));
    add('h3','Places visited');add('p',game.visited.map(x=>roomAt(x).title).join(' · '));
  }else if(id==='skills'){
    add('p','Use a move as written or supply your exact words. Both use the same d20. A near miss within three succeeds with strain. You can always walk away.');
    const field=add('input','');field.placeholder='Your words (optional)';field.maxLength=240;field.setAttribute('aria-label','Your words');
    for(const [k,[label,line]] of Object.entries(moves)){
      const o=odds(game,k,v.tactic?13:11);
      body.append(button(label+' · Lv '+o.rank+' · '+o.chance+'% clear',()=>play('counter '+k+' '+field.value.trim()),'wide'));
      add('p','“'+line+'”');
    }
    body.append(cmd('Walk away · no roll','leave','wide'));
  }else if(id==='journal'){
    add('h3',game.hero+' · '+v.frame);
    add('p','Strain subtracts '+v.penalty+' from checks. Ground yourself or talk with friends to recover. Practice improves each skill.');
    add('h3','Shared clues');add('p',game.bag.join(' · ')||'Examine the scene to gather evidence.');
    add('h3','Allies');add('p',game.friends.join(' · ')||'Talk with people to find support.');
    for(const q of v.quests){add('h3',(q.done?'✓ ':q.side?'Side story · ':'')+q.title);add('p',q.hint);}
    if(game.memories.length)add('h3','Off the path');
    for(const m of [...game.memories].reverse())add('p',roomAt(m.room).title+' · '+m.idea+' → '+m.choice+' · '+m.outcome);
    add('h3','Recent turns');
    for(const e of [...game.log].reverse())add('p',e.hero+' · '+e.line);
  }else if(id==='help'){
    add('p','Play as Landry or Magnus. Tap their name to switch. They carry different strain and share discoveries. Your choices can depart from the books.');
    add('p','Move with n, s, e, w. Look, examine, talk, rest, switch, map, journal and skills also work. Use ↑ and ↓ to recall commands.');
    add('p','Type “say I want Jess here” or “counter ally I want Jess here” to respond. The Skills panel lets you pick a move and write the line yourself.');
    add('p','Use “try” with any plan. With AI enabled, your selected model can invent a complication and two approaches. Offline, Wander draws from authored events. Type 1 or 2 to choose.');
    add('p','Mirror & Blade by Cami Ryn Tharp · An alternate path through the saga.');
  }else preferences();
}
function toggle(label,checked,change){
  const box=node('input','');box.type='checkbox';box.checked=checked;box.onchange=()=>change(box.checked);
  const l=add('label',label);l.prepend(box);
}
function preferences(){
  const config=globalThis.CivweaveModelRuntime?.readSharedConfig?.('interactive');
  add('h3','Civweave AI · '+(config?.model||config?.provider||'No model selected'));
  toggle('Improvise dialogue and events this session',ai,val=>{ai=val;if(!ai){stop();consent='';}render();});
  add('p','The selected model receives the scene, recent turns, words and roll. External requests need permission. You can keep playing during generation.');
  const launch=add('a','Open Civweave settings and Guild login ↗');launch.href='/app/index.html';
  add('h3','Private Guild saves');
  add('p','While this window is open, sync every minute and on reconnect. Your device copies the encrypted adventure between checked Guilds. Keep your key to resume on another device with the same membership.');
  const available=(sessions?.publicStatus?.().sessions||[]).filter(s=>s.active);
  const chosen=[];
  const code=add('input','');code.type='password';code.autocomplete='off';code.placeholder='Existing key or leave blank for a new one';code.setAttribute('aria-label','Adventure sync key');code.value=links?.code||'';
  toggle('Show sync key',false,on=>code.type=on?'text':'password');
  for(const {nodeId,userId,origin} of available){
    const peer={nodeId,userId,origin};
    const enabled=links?.peers.some(p=>p.nodeId===nodeId&&p.userId===userId&&p.origin===origin);
    if(enabled)chosen.push(peer);
    toggle(nodeId+' · '+origin,enabled,on=>on?chosen.push(peer):chosen.splice(chosen.indexOf(peer),1));
  }
  if(!available.length)add('p','No active Guild login here. Restore your selected Guild or sign in through Civweave.');
  body.append(button('Restore selected Guild',async()=>{
    try{if(!await sessions.ensureSelected())throw Error('Sign in to your Guild in Civweave first.');show('settings');}
    catch(e){add('p',e.message);}
  },'wide'));
  if(available.length)body.append(button('Save links & sync now',async()=>{
    try{
      if(!chosen.length||chosen.length>8)throw Error('Choose one to eight Guilds.');
      const next={code:code.value.trim()||freshKey(),peers:[...chosen]};
      await seal(record||advance(game),next.code);
      localStorage.setItem(settings,JSON.stringify(next));links=next;conflict=null;
      show('settings');await sync();
      if($('sheet').open)body.append(node('p',$('network').textContent));
    }catch(e){add('p',e.message);}
  },'wide'));
  if(links)body.append(button('Pause sync and forget key here',()=>{
    if(confirm('Save your key before disconnecting. Encrypted Guild copies will remain. Continue?')){
      localStorage.removeItem(settings);links=null;conflict=null;render();show('settings');
    }
  },'wide'));
  if(conflict){
    add('h3','Separate timelines');add('p','Choose a timeline to continue. The other is kept as a local backup.');
    for(const item of [record,conflict])body.append(button((item===record?'Device':'Guild')+' · turn '+item.game.turn+' · '+view(item.game).title,()=>{
      localStorage.setItem(store+'.backup',JSON.stringify(item===record?conflict:record));
      if(save(advance(item.game,record,conflict))){conflict=null;render();show('settings');void sync();}
    },'wide'));
  }
  body.append(button('Start a new journey',()=>{
    if(!confirm('Begin again? The current save becomes your local backup. Linked Guilds will receive the new journey.'))return;
    if(record)localStorage.setItem(store+'.backup',JSON.stringify(record));
    stop();commit(start(seed()));$('sheet').close();
  },'wide'));
  if(localStorage.getItem(store+'.backup'))body.append(button('Swap with local backup',()=>{
    const back=validate(JSON.parse(localStorage.getItem(store+'.backup')));
    if(record)localStorage.setItem(store+'.backup',JSON.stringify(record));
    stop();commit(back.game);$('sheet').close();
  },'wide'));
}
async function sync(){
  if(!links||syncing||!writable||flight||conflict||document.hidden)return;
  if(!navigator.onLine){text('network','Offline · sync pending');return;}
  const original=record,config=links;
  const active=()=>config===links&&record===original&&localStorage.getItem(settings)===JSON.stringify(config)&&!flight;
  syncing=true;text('network','Syncing…');
  try{
    const result=await syncGuilds(config.peers,record,config.code,undefined,active);
    if(!active()){text('network',links?'Sync pending':'Guild sync off');return;}
    if(result.current&&result.current!==record&&save(result.current))render();
    conflict=result.conflict||null;
    text('network',conflict?'Two saves · open settings':result.failures.length?'Sync incomplete · check login & key':'Synced · '+config.peers.length+' Guild(s)');
    if(conflict&&$('sheet').open)show('settings');
  }catch{text('network','Sync pending');}finally{syncing=false;}
}
const history=[];let cursor=0;
$('command').onsubmit=e=>{
  e.preventDefault();const c=$('words').value.trim();if(!c)return;
  history.push(c);if(history.length>40)history.shift();cursor=history.length;
  $('words').value='';void play(c);
};
$('words').onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();cursor=Math.min(history.length,Math.max(0,cursor+(e.key==='ArrowUp'?-1:1)));
  $('words').value=history[cursor]||'';
};
for(const el of document.querySelectorAll('[data-show],#settings,#help,#atlas,#journal,#skills'))el.onclick=()=>show(el.dataset.show||el.id);
$('switch').onclick=()=>play('switch');$('close').onclick=()=>$('sheet').close();$('cancel').onclick=stop;
render();
if(!writable)text('saved','Save unavailable · session only');
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{
  ready=true;render();
}).catch(()=>text('saved','Offline install unavailable'));
window.addEventListener('online',sync);
document.addEventListener('visibilitychange',sync);
setInterval(sync,60000);
void sync();
