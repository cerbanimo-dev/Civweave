import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';

const family=await readFile(new URL('../public/app/family-ai-loader-v105.js',import.meta.url),'utf8');
const localChat=await readFile(new URL('../public/app/local-chat-runtime-v295.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
function fixture(route='downloaded-local',{failFirst=false}={}){
  const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://fixture.test/app/commons-between.html',runScripts:'outside-only'}),win=dom.window,requests=[];
  // The existing loader's economic-core boot is outside this dependency test.
  win.CivweaveBasicValueV1={};win.CivweaveEconomicPolicyV1={};
  win.CivweaveSettingsV320={readState:()=>({route})};
  win.localStorage.setItem('civweave.local-ai.selection.v266',JSON.stringify({active:true,id:'fixture-downloaded-model'}));
  win.localStorage.setItem('civweave-model-profiles-v1',JSON.stringify({interactive:{route,provider:route}}));
  const append=win.document.head.append.bind(win.document.head);
  win.document.head.append=(...nodes)=>{
    append(...nodes);
    for(const node of nodes){
      if(node.tagName!=='SCRIPT')continue;
      const path=new URL(node.src).pathname;requests.push(path);
      queueMicrotask(()=>{
        if(failFirst&&requests.length===1){node.onerror?.();return}
        if(path!=='/app/local-chat-runtime-v295.js'){node.onerror?.();return}
        // Execute the real existing owner; no stub is substituted for V295.
        win.eval(localChat);node.onload?.();
      });
    }
  };
  win.eval(family);
  return{win,requests,close:()=>win.close()};
}

test('local generation dependency is idle on mount and loads the real chat owner once on explicit demand',async()=>{
  const f=fixture();try{
    await flush();assert.deepEqual(f.requests,[]);assert.equal(f.win.CivweaveLocalChatRuntimeV295,undefined);
    const loader=f.win.CivweaveFamilyAILoaderV105;
    assert.equal(await loader.ensureLocalChatRuntime(),true);
    assert.equal(typeof f.win.CivweaveLocalChatRuntimeV295.generate,'function');
    assert.equal(f.win.CivweaveLocalChatRuntimeV295.inferenceCoreFirst,true);
    assert.deepEqual(f.requests,['/app/local-chat-runtime-v295.js']);
    assert.equal(f.win.CivweaveLocalModelRuntimeV266,undefined,'loading the wrapper must not start inference-core loading');
    assert.equal(f.win.CivweaveLocalAIBootstrapV266,undefined,'full auxiliary bootstrap must not gate the structured local request');
    assert.equal(await loader.ensureLocalChatRuntime(),true);assert.equal(f.requests.length,1);
  }finally{f.close()}
});

test('a stale downloaded selection does not load local generation code for a hosted or manual route',async()=>{
  for(const route of['cloudflare-workers-ai','gemini','ollama','deterministic']){
    const f=fixture(route);try{
      assert.equal(await f.win.CivweaveFamilyAILoaderV105.ensureLocalChatRuntime(),false,route);
      await flush();assert.deepEqual(f.requests,[],route);
    }finally{f.close()}
  }
});

test('an older loaded local wrapper cannot skip the cancellable generation dependency',async()=>{
  const f=fixture();try{
    f.win.CivweaveLocalChatRuntimeV295={generate(){throw new Error('old wrapper');}};
    await f.win.CivweaveFamilyAILoaderV105.ensureLocalChatRuntime();
    assert.deepEqual(f.requests,['/app/local-chat-runtime-v295.js']);
    assert.equal(f.win.CivweaveLocalChatRuntimeV295.abortSignalGeneration,true);
  }finally{f.close()}
});

test('a failed local runtime load is visible and can be retried without a duplicate owner',async()=>{
  const f=fixture('downloaded-local',{failFirst:true});try{
    await assert.rejects(f.win.CivweaveFamilyAILoaderV105.ensureLocalChatRuntime(),/Could not load/);
    assert.equal(f.win.CivweaveLocalChatRuntimeV295,undefined);
    assert.equal(await f.win.CivweaveFamilyAILoaderV105.ensureLocalChatRuntime(),true);
    assert.equal(f.win.document.querySelectorAll('script[src*="local-chat-runtime-v295.js"]').length,1);
    assert.equal(f.win.CivweaveLocalModelRuntimeV266,undefined);
  }finally{f.close()}
});
