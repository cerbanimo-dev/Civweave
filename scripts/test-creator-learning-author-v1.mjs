import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
let seq=0;
const crypto={randomUUID:()=> 'fixture-'+(++seq)},g={};
new Function('globalThis','crypto','structuredClone',read('public/creator-suite/shared/structured-document-v1.js'))(g,crypto,structuredClone);
const builder=g.CivweaveStructuredDocumentV1;
const draft=builder.apply(builder.fresh('lesson-fixture'),[
  {op:'append',block:{type:'heading',level:2,text:'Explanation'}},
  {op:'append',block:{type:'paragraph',text:'Human explanation.'}},
  {op:'append',block:{type:'heading',level:3,text:'Example'}},
  {op:'append',block:{type:'paragraph',text:'Human example.'}},
  {op:'append',block:{type:'heading',level:2,text:'Assessment'}},
  {op:'append',block:{type:'paragraph',text:'Do not modify.'}}
],{expectedRevision:0}).document;
let doc=draft,requests=[],mode='ok',prompt='',calls=0;
g.CivweaveModelRuntime={generate(){},readSharedConfig:()=>({provider:'ollama',model:'qwen3.5:4b',maxTokens:4096})};
g.CivweaveCreatorTextV1={getSession:()=>({id:doc.sessionId}),getDocument:()=>structuredClone(doc),getDocumentStatus:()=>builder.status(doc),flush:async()=>{}};
g.CivweaveCreatorToolsV1={execute:async request=>{
  requests.push(request);
  if(request.action==='document.apply')doc=builder.apply(doc,request.args.edits,{expectedRevision:request.args.expectedRevision,requestId:request.args.batchId,maxEdits:3}).document;
  return {result:builder.status(doc)};
}};
const mocks={
  '/creator-suite/shared/code-inference-route-v1.mjs':{
    resolveCodeInferenceRoute:()=>({provider:'ollama'}),
    runCodeInference:async (cfg,msgs)=>{
      calls++;prompt=msgs[1].content;
      if(mode==='stale')doc=builder.apply(doc,[{op:'append',block:{text:'Concurrent human edit'}}],{expectedRevision:doc.revision}).document;
      return {status:'success',actual:{provider:'ollama',model:'qwen3.5:4b'},
        outputJson:mode==='bad'?{text:'## Unrelated heading'}:mode==='full'?(calls%2?{type:'edit',edits:[{op:'append',block:{type:'paragraph',text:'Complete lesson draft.'}}]}:{type:'done'}):{text:'Generated practice for this section.'}};
    }
  },
  '/creator-suite/shared/creator-inference-loaders-v1.mjs':{currentCreatorLocalSelection:()=>null,loadCreatorLocalRuntime(){},loadCreatorServerRuntime(){}}
};
// Replace imports only in this isolated fixture. The actual production agent,
// structured document operations, revision checks and tool arguments are tested.
const source=read('public/creator-suite/document-agent-v1.js').replace(/import\('([^']+)'\)/g,"load('$1')");
new Function('globalThis','document','crypto','AbortController','load','dispatchEvent','CustomEvent',source)(
  g,{readyState:'complete',getElementById:()=>null},crypto,AbortController,async key=>mocks[key],()=>{},class{}
);
const api=g.CivweaveCreatorDocumentAgentV1,selected=draft.blocks[0].id;
assert.equal(api.sectionTarget(doc,selected).afterId,draft.blocks[3].id);
await api.runSection({sectionId:selected,topic:'Fractions'});
assert.equal(doc.blocks[4].text,'Generated practice for this section.');
assert.equal(doc.blocks[5].id,draft.blocks[4].id);
assert.match(prompt,/beginner-friendly/);
await api.runSection({sectionId:selected,topic:'Fractions',custom:'Use pizza examples'});
assert.match(prompt,/Use pizza examples/);
assert.ok(requests.every(x=>x.provider==='ollama'&&x.action==='document.apply'));
const before=requests.length;
mode='bad';await assert.rejects(api.runSection({sectionId:selected}),/valid section prose/);
assert.equal(requests.length,before);
mode='stale';await assert.rejects(api.runSection({sectionId:selected}),/discarded/);
assert.equal(requests.length,before);
mode='full';calls=0;
const result=await api.run({objective:'Create a complete learning document',steps:4});
assert.equal(result.completed,true);
assert.equal(requests.length,before+1);
console.log('PASS: full and section learning authoring, default/custom prompts, scoped edits, attribution and stale revision protection (mock inference).');
