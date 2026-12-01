import test from 'node:test';
import assert from 'node:assert/strict';
import {starlingPveDirection,STARLING_PVE_PHASES,STARLING_PVE_RULES} from '../public/app/shared/starling-story-pve-v1.mjs';
import {createCollectiveTurnService} from '../public/app/shared/starling-collective-turns-v1.mjs';
import {STARLING_PERSONAS} from '../public/app/shared/starling-collective-v1.mjs';

const founder={guildId:'garden',deviceId:'device:founder',foundingIntention:{text:'Explore the botanical labyrinth with the Starling cast.'}};
function harness(){
  const items=[],requests=[];
  const mesh={
    deviceId:async()=> 'device:founder',
    getObject:async id=>id==='guild-genesis:garden'?{
      id,kind:'civweave.guild-genesis.v1',signature:'valid',
      origin:{nodeId:'device:founder'},payload:{guildId:'garden',foundingDeviceId:'device:founder',foundingIntention:founder.foundingIntention}
    }:items.find(x=>x.id===id)||null,
    validateObject:async x=>({ok:x?.signature==='valid'}),
    listObjects:async()=>items,
    createObject:async row=>{const result={...row,signature:'valid',origin:{nodeId:'device:founder'}};items.push(result);return result}
  };
  const model={
    readSharedConfig:()=>({provider:'ollama',model:'qwen3.5:4b',endpoint:'http://localhost:11434'}),
    normalizeConfig:x=>x,endpointLeavesDevice:()=>false,
    generate:async req=>{requests.push(req);return {status:'success',outputText:'SCENE: Lantern maze\nMOVE: I scout the roots\nENVIRONMENT REACTS: Thorns rise\nCOST / DISCOVERY: A map is lost\nNEXT HOOK: Follow the light',actual:{provider:'ollama'}}}
  };
  return {requests,items,mesh,model,service:createCollectiveTurnService({mesh,model,founder:()=>founder})};
}
test('PvE director only accepts a character, a Guildkeeper-authored premise and a supported phase',()=>{
  const basic={persona:STARLING_PERSONAS.kami,foundingIntention:founder.foundingIntention.text};
  assert.equal(STARLING_PVE_PHASES.length,3);
  assert.equal(STARLING_PVE_RULES.taskClaims,false);
  assert.throws(()=>starlingPveDirection({...basic,phase:'godmode'}),/phase/);
  assert.throws(()=>starlingPveDirection({...basic,foundingIntention:''}),/Intention/);
  assert.throws(()=>starlingPveDirection({...basic,persona:null}),/character/);
});
test('PvE prompt is a bounded improv encounter, never a real Guild action',()=>{
  const d=starlingPveDirection({persona:STARLING_PERSONAS.kami,foundingIntention:founder.foundingIntention.text,
    brief:'A crooked gate',phase:'complication',
    prior:[{personaId:'rosa',text:'Opened the gate at the cost of a compass'}]});
  assert.match(d.system,/PLAY THE ENVIRONMENT/);
  assert.match(d.system,/No real-world tool commands/);
  assert.match(d.user,/A crooked gate/);
  assert.match(d.user,/Opened the gate/);
  assert.match(d.user,/Yes-and/);
});
test('one PvE turn records a signed provisional scene in the canonical Guild mesh',async()=>{
  const h=harness();
  const row=await h.service.runOneTurn({guildId:'garden',personaId:'kami',storyMode:'pve',taskPrompt:'A singing mushroom'});
  assert.equal(row.kind,'civweave.starling-collective-turn.v1');
  assert.equal(row.payload.storyMode,'pve');
  assert.equal(row.payload.pvePhase,'encounter');
  assert.match(row.payload.pveSceneId,/^scene-/);
  assert.deepEqual(row.audience,['guild:garden']);
  assert.match(h.requests[0].purpose,/pve-improv/);
  assert.match(h.requests[0].messages[0].content,/Guildkeeper-authored premise/);
  assert.equal(row.payload.completionVerified,false);
  const [read]=await h.service.readTurns({guildId:'garden',verifyReader:()=>true});
  assert.equal(read.storyMode,'pve');assert.equal(read.pvePhase,'encounter');
});
test('three-character PvE round shares a scene ID and follows encounter, complication and consequence',async()=>{
  const h=harness();
  const round=await h.service.runRound({guildId:'garden',personas:['kami','rosa','farah'],storyMode:'pve',taskPrompt:'Run through the garden gate'});
  assert.equal(round.completed,3);
  assert.equal(round.storyMode,'pve');
  assert.deepEqual(h.items.map(x=>x.payload.pvePhase),['encounter','complication','consequence']);
  assert.equal(new Set(h.items.map(x=>x.payload.pveSceneId)).size,1);
  assert.equal(h.requests.length,3);
  assert.match(h.requests[1].messages[1].content,/Lantern maze/);
});
test('planning mode stays available to nonstory workflows; invalid story mode cannot run',async()=>{
  const h=harness();
  await h.service.runOneTurn({guildId:'garden',personaId:'kami'});
  assert.equal(h.items[0].payload.storyMode,'planning');
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'kami',storyMode:'unauthorized'}),/mode/);
  assert.equal(h.requests.length,1);
});

test('cloud PvE is opt-in, Guild scoped and limited to four signed beats per UTC day',async()=>{
  const h=harness(),calls=[];
  h.model.cloudGenerate=async request=>{
    calls.push(request);
    return {status:'success',outputText:'SCENE: A narrow passage. MOVE: We retreat. ENVIRONMENT REACTS: An echo follows. COST / DISCOVERY: We lose our map. NEXT HOOK: Find a lantern.',actual:{provider:'cloudflare-workers-ai',model:'@cf/test'}};
  };
  for(let i=0;i<4;i++)await h.service.runOneTurn({guildId:'garden',personaId:'kami',inference:'cloud',storyMode:'pve'});
  assert.equal(h.items.length,4);
  assert.equal(calls.length,4);
  assert.equal(calls.every(c=>c.guildId==='garden'&&c.maxTokens===440&&c.allowLifetimeCredits===false&&/^starling-collective-cloud-pve-v1$/.test(c.purpose)),true);
  assert.equal(h.items.every(x=>x.payload.source==='cloud-model'&&x.payload.completionVerified===false),true);
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'rosa',inference:'cloud',storyMode:'pve'}),/four Starling cloud/);
  assert.equal(calls.length,4);
});
test('cloud PvE refuses unspecified consent path, planning modes and non-Cloudflare fallback',async()=>{
  const h=harness(),calls=[];
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'kami',inference:'cloud',storyMode:'pve'}),/authorized Guild Cloudflare/);
  h.model.cloudGenerate=async request=>{calls.push(request);return {status:'success',outputText:'A response',actual:{provider:'ollama'}}};
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'kami',inference:'cloud',storyMode:'pve'}),/non-Cloudflare/);
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'kami',inference:'cloud',storyMode:'planning'}),/explicitly started PvE/);
  assert.equal(h.items.length,0);
  assert.equal(calls.length,1);
});

test('cloud scene budget covers every Quest while fictional continuity stays within its own Quest',async()=>{
  const h=harness(),calls=[];
  h.model.cloudGenerate=async request=>{
    calls.push(request);
    return {status:'success',outputText:'SCENE: Cloud marker '+calls.length+'\nNEXT HOOK: Follow this story only.',actual:{provider:'cloudflare-workers-ai'}};
  };
  await h.service.runOneTurn({guildId:'garden',personaId:'kami',questId:'quest-a',inference:'cloud',storyMode:'pve'});
  await h.service.runOneTurn({guildId:'garden',personaId:'rosa',questId:'quest-b',inference:'cloud',storyMode:'pve'});
  assert.doesNotMatch(calls[1].messages.map(x=>x.content).join('\n'),/Cloud marker 1/);
  await h.service.runOneTurn({guildId:'garden',personaId:'farah',questId:'quest-a',inference:'cloud',storyMode:'pve'});
  const continuation=calls[2].messages.map(x=>x.content).join('\n');
  assert.match(continuation,/Cloud marker 1/);
  assert.doesNotMatch(continuation,/Cloud marker 2/);
  assert.match(continuation,/Continue the previous unresolved encounter/);
  await h.service.runOneTurn({guildId:'garden',personaId:'sana',questId:'quest-c',inference:'cloud',storyMode:'pve'});
  await assert.rejects(()=>h.service.runOneTurn({guildId:'garden',personaId:'kit',questId:'quest-d',inference:'cloud',storyMode:'pve'}),/four Starling cloud/);
  assert.equal(calls.length,4);
});
