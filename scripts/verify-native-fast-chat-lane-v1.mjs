#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const native=readFileSync('public/app/local-ai/native-server-guide-fastpath-v1.js','utf8');
const chat=readFileSync('public/app/guide-chat-surface-v350.js','utf8');
const moss=readFileSync('public/app/unified-chat-system-v1.js','utf8');
const runtime=readFileSync('public/app/shared/civweave-model-runtime.js','utf8');
const campus=readFileSync('public/app/working-campus-v440.html','utf8');
const shell=readFileSync('public/app/persistent-system-shell-v1.js','utf8');
const diagnostic=readFileSync('public/native-server-diagnostic.html','utf8');
const source=native.replace(/\bexport\s+(?=(?:const|async function|function)\b)/g,'');
new vm.Script(source);
new vm.Script(chat);
new vm.Script(moss);
new vm.Script(runtime);
const mossVersion=moss.match(/const VERSION='([^']+)'/)?.[1];
const chatVersion=chat.match(/const VERSION='([^']+)'/)?.[1];
assert.ok(mossVersion&&chatVersion,'Canonical Moss and shared guide must declare runtime versions.');
assert.ok(native.includes("CivweaveUnifiedChatSystemV1?.version==='"+mossVersion+"'"),'The native lane must check the actual planner readiness version.');
const stageData=new Map();
const storage={setItem:(k,v)=>stageData.set(k,v),getItem:k=>stageData.get(k)||null};
const selected={provider:'openai-compatible',model:'qwen35-4b-native',endpoint:'http://127.0.0.1:8080/v1'};
let requested=0,req=null,planArgs=null,assistants=0;
const globals={
  CivweaveSettingsV320:{readState:()=>selected},
  CivweaveModelRuntime:{nativeDirectTermuxNoStream:true,nativeDirectTermuxStreamV2:true,nativeMossVisibleStreamV3:true,nativeFormalPipelineStageEventsV1:true,nativeFinishReasonGuardV1:true,generate:async()=>{throw Error('unexpected runtime call')}},
  CivweaveUnifiedChatSystemV1:{
    version:mossVersion,
    handleNativeLivingSchoolRequest:async args=>{planArgs=args;return{response:{answer:args.text==='approve'?'Approved Learning Journey': 'Learning Journey plan: Tarot',choice:{nextAction:'Review first'}},provider:'openai-compatible',model:'qwen35-4b-native'}}
  },
  CivweaveFamilyAILoaderV105:{ensure:async()=>{assistants++;throw Error('full assistant bootstrap should be skipped')}}
};
const scope={globalThis:globals,localStorage:storage,Date,JSON,String,Object,Array,Promise,Error,AbortController,
  setTimeout,clearTimeout,document:{createElement(){throw Error('Should not need script loader')}},
  fetch:async(url,options)=>{requested++;req={url,options};return {ok:true,status:200,json:async()=>({choices:[{message:{content:'READY'}}],usage:{completion_tokens:2}})}}
};
const api=vm.runInNewContext(source+';({respondNative,markNativeStage})',scope);
let reply=await api.respondNative({text:'Say READY',system:'civweave'});
assert.equal(reply.response.answer,'READY');
assert.equal(reply.provider,'openai-compatible');
assert.equal(requested,1);
assert.equal(req.url,'http://127.0.0.1:8080/v1/chat/completions');
assert.equal(req.options.mode,'cors');
const body=JSON.parse(req.options.body);
assert.equal(body.stream,true);
assert.equal(body.max_tokens,512);
assert.equal(body.model,'qwen35-4b-native');
assert.equal(assistants,0);
assert.equal(JSON.parse(stageData.get('civweave.native-server.last-request.v1')).stage,'native-text-complete');

const oldTopic=[
  {role:'user',text:'Can you teach me tarot?'},
  {role:'assistant',text:'Tarot is a card system for readings.'},
  {role:'user',text:'Reply with exactly READY'}
];
let lastIsolatedRequest=null;
const isolatedFetch=async(_url,options)=>{
  lastIsolatedRequest=JSON.parse(options.body);
  return{ok:true,status:200,json:async()=>({
    choices:[{finish_reason:'stop',message:{role:'assistant',content:'READY'}}],
    usage:{completion_tokens:2}
  })};
};
reply=await api.respondNative({text:'Reply with exactly READY',history:oldTopic,fetcher:isolatedFetch});
assert.equal(reply.response.answer,'READY');
assert.equal(lastIsolatedRequest.messages.length,2,'Explicit check must not inherit old tarot conversation');
assert.equal(lastIsolatedRequest.messages.at(-1).content,'Reply with exactly READY');
assert.equal(lastIsolatedRequest.max_tokens,512,'Raise low emergency 192-token cap');

const cutOffFetch=async(_url,options)=>{
  lastIsolatedRequest=JSON.parse(options.body);
  return{ok:true,status:200,json:async()=>({
    choices:[{finish_reason:'length',message:{role:'assistant',content:'Partial answer'}}],
    usage:{completion_tokens:512}
  })};
};
reply=await api.respondNative({
  text:'Continue',
  history:[{role:'user',text:'Explain tarot'}, {role:'assistant',text:'A'.repeat(1400)}],
  fetcher:cutOffFetch
});
assert.equal(lastIsolatedRequest.messages.length,2,'Continuation must not resend full old chat');
assert.match(lastIsolatedRequest.messages.at(-1).content,/Write ONLY new material/);
assert.match(lastIsolatedRequest.messages.at(-1).content,/A{900}/,
  'Continuation needs the bounded tail of the prior answer, not a reset to the original introduction');
assert.match(reply.response.answer,/Response reached the generation limit/);
assert.match(JSON.parse(stageData.get('civweave.native-server.last-request.v1')).detail,/finish:length/);
assert.match(chat,/const pastHistory=recentHistory\.at\(-1\)/,
  'Visible current user turn must be excluded from the history passed to the model');

const repeated='Welcome to the path of Tarot. '+('Major Arcana basics and symbols. ').repeat(15);
await assert.rejects(api.respondNative({
  text:'Continue',
  history:[{role:'user',text:'Teach me about the tarot'}, {role:'assistant',text:repeated}],
  fetcher:async()=>({ok:true,status:200,json:async()=>({
    choices:[{finish_reason:'length',message:{role:'assistant',content:repeated}}],
    usage:{completion_tokens:512}
  })})
}),/repeated the previous answer/i,
  'Duplicated complete replies must not be accepted as new continuation');


reply=await api.respondNative({text:'Can you teach me how to read and memorize the tarot?',system:'living-school'});
assert.match(reply.response.answer,/Learning Journey/);
assert.equal(planArgs.nativeFastLane,true);
assert.equal(requested,1,'Moss routes to existing planner, not a separate unvalidated text prompt');
assert.equal(assistants,0);
reply=await api.respondNative({text:'Can you teach me how to read and memorize the tarot?',system:'civweave'});
assert.match(reply.response.answer,/Learning Journey/);
assert.equal(planArgs.nativeFastLane,true);
assert.equal(planArgs.text,'Can you teach me how to read and memorize the tarot?');
assert.equal(requested,1,'Weaveling must route teaching request into Moss instead of generic model');
reply=await api.respondNative({text:'Approve Learning Journey',system:'civweave'});
assert.equal(planArgs.text,'approve learning journey');
assert.equal(requested,1,'Learning approval must go through the Moss state machine');
reply=await api.respondNative({text:'approve',system:'living-school'});
assert.match(reply.response.answer,/Approved Learning Journey/);
assert.equal(planArgs.text,'approve');
assert.equal(requested,1,'Moss approval controls must not be answered by generic chat');
selected.provider='server-auto';
await assert.rejects(api.respondNative({text:'Say READY'}),/route changed/);
assert.equal(requested,1);
assert.match(moss,/options\.nativeFastLane&&nativePhoneServer\(config\)/);
assert.match(moss,/handleNativeLivingSchoolRequest/);
assert.match(chat,/await direct\.respondNative/);
assert.match(chat,/guide:respondingSystem,responderSystem:respondingSystem/);
assert.match(chat,/await verifyNativePhoneServerTransport/);
assert.match(runtime,/const useStream = aiLocal \|\| Boolean\(config\.stream \|\| lineup\)/, 'Native direct requests must honor the passed streaming setting');
assert.match(runtime,/nativeDirectTermuxNoStream: true/);
assert.ok(campus.includes('/app/guide-chat-surface-v350.js?v='+chatVersion),'Campus must reference the actual canonical chat version.');
assert.ok(shell.includes('/app/guide-chat-surface-v350.js?v='+chatVersion),'Shell must reference the actual canonical chat version.');
assert.match(diagnostic,/Show last Civweave native-request stage/);
console.log('PASS: direct native HTTP, Moss review planner fast entry, no second model, no heavy bootstrap, stage diagnostics and invalid route rejection');


// A pasted, clipped plan is context for completion, not an instruction to
// physically build anything or to launch a new Quest via historical keywords.
selected.provider='openai-compatible';
const pasted='Excellent progress on energy independence. Solar generation and storage can be scaled gradually. '+
  ('Panel sizing and load inventory are important for a realistic build. ').repeat(25)+
  '#### Battery Storage (The Buffer)\n* Recommendation: Lithium Iron Phosphate (Li';
let pastedBody=null;
const continued=await api.respondNative({
 text:'Just finish your plan:\n'+pasted,system:'civweave',history:[],
 fetcher:async(url,options)=>{
   pastedBody=JSON.parse(options.body);
   assert.equal(url,'http://127.0.0.1:8080/v1/chat/completions');
   return{ok:true,status:200,json:async()=>({
     choices:[{finish_reason:'stop',message:{role:'assistant',content:'Continue battery sizing with a daily energy budget and qualified installation review.'}}]
   })};
 }
});
assert.match(continued.response.answer,/Continue battery sizing/);
assert.equal(pastedBody.messages.length,2,'Pasted continuation must bypass a new Quest and old chat history');
assert.ok(pastedBody.messages[1].content.length<1600,'Long model output must be reduced to a bounded context tail');
assert.match(pastedBody.messages[1].content,/request for INFORMATION/);
assert.match(pastedBody.messages[1].content,/Lithium Iron Phosphate/);
console.log('PASS: pasted partial plan continuation uses bounded native chat, not a duplicate Quest or a physical-task disclaimer');
