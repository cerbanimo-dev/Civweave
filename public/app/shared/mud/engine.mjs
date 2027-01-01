import {graph,places,roomAt,between,dialogue,trials} from './world.mjs';

export const moves={
  name:['Name the tactic','That puts all the pressure on me. What happens if I take my time?'],
  boundary:['Set a boundary','I’m saying no. If you keep pushing, I’ll leave.'],
  facts:['Check the facts','Let’s compare what we each remember.'],
  ally:['Bring in an ally','I want someone I trust here with me.'],
  notice:['Look closer','What can I actually see?'],
  weave:['Change the pattern','Let’s try something nobody offered us.']
};
const actors=['Landry','Magnus'],directions={n:'north',s:'south',e:'east',w:'west'};
const skills=()=>Object.fromEntries(Object.keys(moves).map(k=>[k,0]));
const clamp=n=>Math.max(0,Math.min(8,n));
const key=s=>s.at[s.hero];
const has=(s,id)=>s.found.includes(id);
const frame=n=>n>=6?'Overwhelmed':n>=4?'On edge':n>=2?'Watchful':'Steady';
const level=xp=>Math.min(6,1+Math.floor(Math.sqrt(xp)));
const domain=id=>between.includes(id)?'In-Between':'Waking world';
export function start(seed=1){
  return {schema:1,seed:seed>>>0,hero:'Landry',turn:0,rolls:0,
    at:{Landry:graph.start,Magnus:'window'},previous:{Landry:null,Magnus:null},
    strain:{Landry:0,Magnus:0},xp:{Landry:skills(),Magnus:skills()},
    visited:[graph.start,'window'],bag:[],found:[],solved:[],friends:[],flags:[],
    log:[],speech:'',check:null,event:null,ending:'',wanders:0,memories:[]};
}
// No wall clock or ambient randomness in a turn. Inspecting a view never advances a die.
function die(s){
  let x=(s.seed+Math.imul(++s.rolls,0x9e3779b9))>>>0;
  x=Math.imul(x^(x>>>16),0x21f0aaad);
  x=Math.imul(x^(x>>>15),0x735a2d97);
  return 1+((x^(x>>>15))>>>0)%20;
}
function target(s,id=key(s)){return trials[id]&&!s.solved.includes(id)?trials[id]:null;}
export function odds(s,skill,dc=13){
  const hero=s.hero,id=key(s),n=s.strain[hero],rank=level(s.xp[hero][skill]);
  const penalty=Math.floor(n/2);
  const evidence=has(s,id)?2:0;
  const insight=target(s)?.[1]===skill?3:0;
  const support=(skill==='ally'?Math.min(3,s.friends.length):0)+(has(s,'archive')?1:0);
  const modifier=rank+evidence+insight+support-penalty;
  return {skill,rank,penalty,evidence,insight,support,modifier,dc,chance:Math.max(0,Math.min(100,5*(21+modifier-dc)))};
}
function check(s,skill,dc){
  const data=odds(s,skill,dc),roll=die(s),total=roll+data.modifier;
  const result=total>=data.dc?'clear':total>=data.dc-3?'mixed':'setback';
  s.check={...data,roll,total,result};
  s.xp[s.hero][skill]++;
  s.strain[s.hero]=clamp(s.strain[s.hero]+({clear:-1,mixed:1,setback:2})[result]);
  return result;
}
function goals(s){
  const list=[
    ['A line in pencil','Examine the notebook in class, then trace the carving at the shrine.',has(s,'class')&&has(s,'shrine')],
    ['A borrowed frequency','Examine the headset at the window and the tape in the sound booth.',has(s,'window')&&has(s,'booth')],
    ['Two sides of the signal','With the rubbing and tape, send a signal from Beacon Hill.',s.flags.includes('signal')],
    ['A third answer','Answer the reflection at the glass, then choose what to do with the signal.',!!s.ending],
    ['The later bus','Find the timetable at the stop, then help Juno in the ward.',s.flags.includes('ride')],
    ['Leave the mic on','Resolve the lobby pressure and talk to Jess at the window.',s.flags.includes('mic')],
    ['A quieter crossing','Take the reed and glow seed to the stone house. Help the tenants.',s.flags.includes('garden')]
  ];
  return list.map(([title,hint,done],i)=>({title,hint,done,side:i>=4}));
}
export function view(s){
  const id=key(s),room=roomAt(id),p=places[id],n=s.strain[s.hero],trial=target(s);
  const vision=s.hero==='Landry'?(n>=4?p.strain:p.sight):
    (between.includes(id)?'The latency here is backwards. I hear the next footstep before I move.':'I count exits the way I count lives in a game. Then I catch myself doing it.');
  const cue=dialogue[room.cues[0]-1];
  const actions=[['Examine '+p.object,'examine'],['Talk to '+p.actor,'talk'],['Ground myself','ground']];
  if(trial)actions.unshift(['Counter pressure','counter'],['Walk away','leave']);
  if(id==='ridge')actions.unshift(['Send signal','signal']);
  if(['ward','shelter'].includes(id))actions.unshift(['Offer help','help out']);
  if(id==='mirror'&&!s.ending&&s.flags.includes('signal')&&!trial)actions.unshift(['Open both sides','open'],['Keep the signal private','hide']);
  if(id==='mirror'&&s.ending)actions.unshift(['Revisit the choice','revisit']);
  return {id,hero:s.hero,zone:domain(id),title:room.title,description:room.description,
    frame:frame(n),strain:n,penalty:Math.floor(n/2),vision,actor:p.actor,
    line:s.solved.includes(id)?trials[id][2]:cue.text,
    reading:s.hero==='Landry'&&has(s,id)?p.detail:'',
    detail:has(s,id)?p.detail:'',tactic:trial?.[0]||'',actions,quests:goals(s),
    exits:room.choices.map(c=>({...c,title:roomAt(c.target).title})),
    levels:Object.fromEntries(Object.entries(s.xp[s.hero]).map(([k,x])=>[k,level(x)])),
    scene:{schema:'civweave.mud.scene.v1',id,position:[p.x,p.y,p.z],light:domain(id),turn:s.turn,
      entities:[{id:s.hero,role:'player'},{id:p.actor,role:'speaker'},{id:p.object,role:'prop',examined:has(s,id)}],
      connections:room.choices.map(c=>({...c})),perception:{vision,frame:frame(n)}}};
}
function note(s,line){s.log=[...s.log,{hero:s.hero,room:key(s),line:line.slice(0,750)}].slice(-18);return s;}
function add(list,item){if(!list.includes(item))list.push(item);}
function travel(s,to){
  const h=s.hero,from=key(s),p=places[to];
  s.previous[h]=from;s.at[h]=to;
  const stress=p.pressure+(target(s)?1:0);
  s.strain[h]=clamp(s.strain[h]+stress);
  add(s.visited,to);
  return note(s,'Entered '+roomAt(to).title+(stress?' · +'+stress+' strain':''));
}
function attempt(s,skill,spoken){
  const id=key(s),trial=target(s),p=places[id];
  s.speech=spoken||moves[skill][1];
  const result=check(s,skill,trial?13:11);
  if(trial&&result!=='setback'){
    add(s.solved,id);
    return note(s,trial[2]+(result==='mixed'?' My hands are still shaking.':''));
  }
  if(result==='setback')return note(s,trial?'The pressure holds. My answer still stands. I can leave, find evidence or try another approach.':'I lose the thread. I can pause, or ask '+p.actor+' for another perspective.');
  add(s.friends,p.actor);
  return note(s,p.actor+' makes room for my idea. '+p.detail+(result==='mixed'?' The effort takes something out of me.':''));
}
const sideScenes=[
  ['A lost voice calls from the wrong side of a phone. It knows the road home.',['Ask for a landmark','facts'],['Invite a witness','ally']],
  ['A paper boat drifts up a drain carrying a message signed tomorrow.',['Follow the wet ink','notice'],['Write back','weave']],
  ['A stranger offers to erase the hardest five minutes of today. The offer expires in ten seconds.',['Refuse the timer','boundary'],['Ask why the hurry','name']],
  ['A shadow at the crossing refuses to follow its owner. Both want me to take sides.',['Hear them separately','facts'],['Offer a third path','weave']]
];
const crossroads={
  ally:['Someone I trust gets a different version of the story. The two accounts disagree on who asked for help.',['Compare notes in private','facts'],['Bring everyone to the same table','weave']],
  facts:['One time stamp is eleven seconds ahead. The discrepancy points to somebody who has been trying to warn us.',['Listen for the missing beat','notice'],['Invite the sender in','ally']],
  boundary:['The other party accepts my refusal, then asks me to give an answer on someone else’s behalf.',['Let them speak for themselves','ally'],['Refuse to decide for them','boundary']],
  notice:['My shadow has drawn a door on the pavement. There are voices on both sides.',['Ask who drew the door','facts'],['Leave a sign for the next traveler','weave']],
  weave:['The pattern changes. A dozen strangers can now see the opening I made. Somebody wants to charge admission.',['Question the new rule','name'],['Hold the door for everyone','ally']],
  name:['The offer changes as soon as I say it aloud. Now they want my silence in exchange for safe passage.',['Insist on my own terms','boundary'],['Ask for the promise in writing','facts']]
};
function detour(s,idea){
  const [scene,...choices]=sideScenes[(s.seed+(s.wanders++)+places[key(s)].x+2*places[key(s)].y+4)%sideScenes.length];
  s.speech=idea;
  s.event={scene,stage:1,origin:idea,choices:choices.map(([label,move])=>({label,move}))};
  return note(s,'Off the path · '+idea);
}
const instructions='Use n, s, e, w or go east. Try examine, talk, ground, switch, leave, wander, counter facts <your words>, say <your words>, or try <any idea>.';
export function act(state,command){
  const s=structuredClone(state),raw=String(command).trim().slice(0,300),c=raw.toLowerCase();
  const id=key(s),h=s.hero,p=places[id],trial=target(s);
  if(!raw||['look','l'].includes(c))return s;
  if(c==='help'||c==='?')return note(s,instructions);
  if(['i','inventory'].includes(c))return note(s,s.bag.join(' · ')||'My pockets are empty.');
  if(c==='quests'||c==='journal')return note(s,goals(s).find(g=>!g.done)?.hint||'All threads resolved.');
  const dir=c.replace(/^go /,''),exit=roomAt(id).choices.find(x=>x.label===(directions[dir]||dir)||roomAt(x.target).title.toLowerCase()===dir);
  if(!exit&&Object.values(directions).includes(directions[dir]||dir))return note(s,'No passage that way. Check the exits.');
  const pending=s.event;
  s.check=null;s.speech='';s.event=null;s.turn++;
  if(c==='pass')return note(s,'I let the moment pass.');
  if(exit)return travel(s,exit.target);
  if(c==='leave'||c==='back')return travel(s,s.previous[h]||roomAt(id).choices[0].target);
  if(c==='switch'||c==='landry'||c==='magnus'){
    s.hero=c==='switch'?actors.find(a=>a!==h):actors.find(a=>a.toLowerCase()===c);
    return note(s,'Through '+s.hero+'’s eyes · '+roomAt(key(s)).title);
  }
  if(['ground','rest','breathe'].includes(c)){
    s.strain[h]=clamp(s.strain[h]-(s.friends.includes(p.actor)?5:3));
    return note(s,h==='Landry'?'Feet on the floor. One breath, then another. I write down what happened and leave space for what it might mean.':'I mute the channel. Count four beats. Unmute when I’m ready.');
  }
  if(/^(examine|look at|inspect|search|take|get|x)( |$)/.test(c)){
    if(has(s,id))return note(s,p.detail);
    const result=check(s,'notice',10);
    if(result==='setback')return note(s,'I can’t pick out the detail yet. A pause might help. Notice gained practice.');
    add(s.found,id);add(s.bag,p.object);
    return note(s,p.detail+' Found '+p.object+'.'+(trial?' A useful angle: '+moves[trial[1]][0].toLowerCase()+'.':''));
  }
  if(/^(talk|greet|ask)( |$)/.test(c)){
    s.speech=raw.replace(/^(talk|greet|ask)\s*/i,'')||'What do you see from where you are?';
    if(id==='window'&&s.solved.includes('arcade')){
      add(s.flags,'mic');add(s.friends,'Rodge');
      return note(s,'Jess patches Rodge through. He asks to run the next map with us. We wait for his ready signal.');
    }
    if(trial)return note(s,p.actor+' waits for an answer. The pressure feels like '+trial[0]+'. I could '+moves[trial[1]][0].toLowerCase()+' or leave.');
    add(s.friends,p.actor);
    return note(s,p.actor+' stays a while. '+p.detail+' Grounding here now relieves more strain.');
  }
  if(c==='help out'&&id==='ward'){
    if(!has(s,'stop'))return note(s,'Juno needs the revised timetable from the bus stop to the west.');
    add(s.flags,'ride');add(s.friends,'Juno');s.strain[h]=0;
    return note(s,'We catch the late bus together. Juno saves the seat by the heater for me.');
  }
  if(c==='help out'&&id==='shelter'){
    if(!has(s,'pipes')||!has(s,'fern'))return note(s,'The tenants need a reed from the monument and a glow seed from the ferns.');
    add(s.flags,'garden');add(s.friends,p.actor);
    return note(s,'The reed becomes a whistle. The garden lights a quiet trail home for the little tenants.');
  }
  if(c==='signal'&&id==='ridge'){
    if(!has(s,'booth')||!has(s,'shrine'))return note(s,'Two parts are missing from the circuit. Check the shrine rubbing and the sound booth tape.');
    add(s.flags,'signal');return note(s,'The wire plays three notes of light. Someone in the other world answers with a fourth. The glass to the east stirs.');
  }
  if(id==='mirror'&&c==='revisit'){s.ending='';return note(s,'The glass remembers both possibilities.');}
  if(id==='mirror'&&['open','hide'].includes(c)&&!s.ending&&!trial&&s.flags.includes('signal')){
    s.ending=c==='open'?'The open door':'The quiet frequency';
    return note(s,(c==='open'?'Landry and Magnus unfasten both catches. A hundred lost voices get directions home.':'We keep a private channel. Nobody has to reveal where they are to ask for help.')+
      (s.flags.includes('ride')?' Juno takes the first watch.':'')+(s.flags.includes('mic')?' Rodge records the reply.':'')+' The roads stay open.');
  }
  if(pending&&/^([12]|choose [12])$/.test(c)){
    const choice=pending.choices[Number(c.at(-1))-1];
    const result=check(s,choice.move,12);s.speech=choice.label;
    if(result==='clear'){add(s.friends,p.actor);s.strain[h]=clamp(s.strain[h]-1);}
    if(pending.stage===1){
      const [scene,...choices]=crossroads[choice.move];
      s.event={stage:2,origin:pending.origin,scene,choices:choices.map(([label,move])=>({label,move}))};
    }else{
      const outcome={clear:'Won support',mixed:'Paid a cost',setback:'Left unresolved'}[result];
      s.memories=[...s.memories,{room:id,hero:h,idea:pending.origin,choice:choice.label,outcome}].slice(-12);
    }
    return note(s,pending.scene+' → '+choice.label+'. '+({clear:p.actor+' backs my plan. I feel steadier.',mixed:'I manage it, but carry the tension with me.',setback:'The opening closes. I keep the lesson.'})[result]);
  }
  if(/^(say|counter|use)( |$)/.test(c)||Object.hasOwn(moves,c)){
    let words=raw.replace(/^(say|counter|use)\s*/i,''),first=words.split(/\s/)[0].toLowerCase(),skill='boundary';
    if(Object.hasOwn(moves,first)&&!c.startsWith('say ')){skill=first;words=words.slice(first.length).trim();}
    else if(/friend|together|witness|jess|ally/i.test(words))skill='ally';
    else if(/proof|evidence|check|remember/i.test(words))skill='facts';
    else if(/pressure|isolat|guilt|manipulat/i.test(words))skill='name';
    return attempt(s,skill,words);
  }
  return detour(s,c==='wander'?'Follow a side street.':raw.replace(/^try /i,''));
}
// Actor output is inert dialogue plus two player offers. No arbitrary commands,
// inventory, target changes, rolls or automatic model follow-up.
export function respond(state,data){
  if(typeof data?.reply!=='string'||!data.reply.trim())throw Error('Missing character reply.');
  const s=structuredClone(state),e=data.event;
  if(typeof e?.scene==='string'&&e.scene.trim()&&Array.isArray(e.choices)&&e.choices.length===2&&
    e.choices.every(x=>typeof x?.label==='string'&&x.label.trim()&&Object.hasOwn(moves,x.move)&&typeof x.move==='string')){
    s.event={stage:s.event?.stage||1,origin:s.event?.origin||s.speech,scene:e.scene.slice(0,350),choices:e.choices.map(x=>({label:x.label.slice(0,80),move:x.move}))};
  }
  return note(s,places[key(s)].actor+' · '+data.reply.trim().slice(0,520));
}
export function restore(s){
  const bad=()=>{throw Error('Unrecognized adventure save.');};
  if(s?.schema!==1||!actors.includes(s.hero)||![s.seed,s.turn,s.rolls,s.wanders].every(n=>Number.isSafeInteger(n)&&n>=0))bad();
  for(const h of actors){
    if(!Object.hasOwn(places,s.at[h])||s.previous[h]!==null&&!Object.hasOwn(places,s.previous[h])||!Number.isInteger(s.strain[h])||s.strain[h]!==clamp(s.strain[h]))bad();
    for(const k in moves)if(!Number.isSafeInteger(s.xp[h][k])||s.xp[h][k]<0)bad();
  }
  for(const k of ['found','solved','visited','bag','friends','flags'])if(!Array.isArray(s[k])||s[k].some(x=>typeof x!=='string'))bad();
  if(!Array.isArray(s.log)||s.log.length>18||s.log.some(x=>typeof x?.line!=='string')||typeof s.speech!=='string'||typeof s.ending!=='string')bad();
  if(!Array.isArray(s.memories)||s.memories.length>12||s.memories.some(m=>!Object.hasOwn(places,m?.room)||typeof m.idea!=='string'||typeof m.choice!=='string'||typeof m.outcome!=='string'))bad();
  if(s.event&&(![1,2].includes(s.event.stage)||typeof s.event.origin!=='string'||typeof s.event.scene!=='string'||!Array.isArray(s.event.choices)||s.event.choices.length!==2||s.event.choices.some(x=>!Object.hasOwn(moves,x?.move)||typeof x.label!=='string')))bad();
  if(s.check&&!Object.hasOwn(moves,s.check.skill))bad();
  view(s);return structuredClone(s);
}
