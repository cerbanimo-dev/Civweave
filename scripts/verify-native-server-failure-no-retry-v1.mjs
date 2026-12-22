#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const guide=readFileSync('public/app/guide-chat-surface-v350.js','utf8');
const loader=readFileSync('public/app/family-ai-loader-v105.js','utf8');
const campus=readFileSync('public/app/working-campus-v440.html','utf8');
for(const [name,src] of [['guide',guide],['loader',loader]])new Function(src);

function segment(src,start,end){
  const i=src.indexOf(start),j=src.indexOf(end,i);
  assert(i>=0&&j>i,'Missing source segment '+start);
  return src.slice(i,j);
}
const state={route:'openai-compatible',model:'qwen35-4b-native'};
const saved={active:true,id:'gemma4-e4b-it-litert-web'};
const storage={getItem:key=>key==='civweave.local-ai.selection.v266'?JSON.stringify(saved):null};
const globalObject={CivweaveSettingsV320:{readState:()=>state}};
const helpers=segment(guide,'function configuredRoute()','\nfunction voiceState()');
const api=new Function('globalThis','localStorage','clean','parse','LOCAL_SELECTION_KEY',helpers+';return {selectedLocal,nativeApiRoute}')(globalObject,storage,x=>String(x||''),(v,d)=>{try{return JSON.parse(v)||d}catch{return d}},'civweave.local-ai.selection.v266');
assert.equal(api.nativeApiRoute(),true);
assert.equal(api.selectedLocal(),null,'Legacy E4B must not be selected while native Qwen server is primary');

state.route='downloaded-local';
assert.equal(api.nativeApiRoute(),false);
assert.equal(api.selectedLocal()?.id,saved.id,'Explicit downloaded-local still available');

let secondGeneration=0,assistantCalls=0,nativePreflights=0,ollamaCalls=0,thread={messages:[]};
let useNativePhone=false;
const root={querySelector:()=>({disabled:false,value:''})};
const mock={
  busy:false,activeSystem:'living-school',pageSystem:'civweave',SYSTEMS:['living-school'],root,nativeAbortController:null,
  clean:(s,n=12000)=>String(s||'').trim().slice(0,n),
  ensureRoot(){},append(system,row){thread.messages.push({...row});return thread},uid:()=>String(thread.messages.length+1),render(){},emitAvatar(){},
  guide:()=>({name:'Moss'}),historyFor:()=>[],readThread:()=>thread,writeThread:(system,value)=>{thread=value},now:()=>Date.now(),
  emitState(){},nativeApiRoute:api.nativeApiRoute,configuredRoute:()=>state.route,activeNativePhoneServer:()=>useNativePhone,browserGGUFRequested:()=>false,
  ensureGenerationTracker:async()=>{},verifyNativePhoneServerTransport:async()=>{nativePreflights++;throw new Error('Native server returned HTTP 503')},
  fallbackReply:async()=>{secondGeneration++;return{text:'Unexpected fallback',provider:'downloaded-local'}},
  realmApi:()=>null,explicitHandoffTarget:()=>'',dispatchEvent(){},CustomEvent:class{},
  globalThis:{
    CivweaveFamilyAILoaderV105:{ensure:async()=>true,respondOllama:async()=>{ollamaCalls++;throw new Error('Ollama returned HTTP 503')}},
    CivweaveAssistantV141:{respond:async()=>{assistantCalls++;throw new Error('Native server returned HTTP 503')}}
  }
};
const submit=new Function(...Object.keys(mock),segment(guide,'async function submitActive(text){','\nfunction switchGuide(')+';return submitActive')(...Object.values(mock));
async function failedRoute({route,nativePhone=false,model='qwen35-4b-native'}){
  state.route=route;state.model=model;useNativePhone=nativePhone;thread={messages:[]};
  await submit('Fixture local-server request');
  assert.equal(secondGeneration,0,'Selected local server failure must not trigger hidden second generation');
  assert.equal(thread.messages.length,2);
  const failure=thread.messages.at(-1);
  assert.equal(failure.provider,'model-error');
  assert.match(failure.text,/HTTP 503/);
  assert.match(failure.text,/No second model was started/);
}
await failedRoute({route:'openai-compatible'});
await failedRoute({route:'openai-compatible',nativePhone:true});
await failedRoute({route:'ollama'});
assert.deepEqual({assistantCalls,nativePreflights,ollamaCalls},{assistantCalls:1,nativePreflights:1,ollamaCalls:1},'Each chosen request reaches exactly its own route; native preflight failure never reaches assistant or a second model');
assert.match(guide,/function selectedLocal\(\)/);
assert.match(loader,/function localRequested\(\)/);
assert.match(loader,/if\(primary&&!\['downloaded-local'/);
assert.equal((campus.match(/<script\b[^>]*\bsrc="\/app\/guide-chat-surface-v350\.js\?v=[^"]+"[^>]*>/g)||[]).length,1,'Working Campus must load exactly one versioned canonical guide owner');
console.log('PASS: native server failure does not retry through stale Gemma, explicit downloaded-local route remains supported');
