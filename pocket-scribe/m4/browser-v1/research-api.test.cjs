'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{createResearchAPI}=require('./research-api.js');
test('browser research project, private notes, archive roundtrip and explicit streaming model consent',async()=>{
 let saved={projects:[],items:[],config:{endpoint:'',model:'local'}},calls=[],partial=[];
 const database=async(write,fn)=>{const next=structuredClone(saved),result=fn(next);if(write)saved=next;return structuredClone(result);};
 const api=createResearchAPI({database,uuid:randomUUID,stream:x=>partial.push(x),fetcher:async(url,opts)=>{calls.push({url,opts});return new Response('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});}});
 const req=(path,method='GET',body)=>api.request('/api/'+path,{method,body:body&&JSON.stringify(body)});
 const p=await req('projects','POST',{title:'Watertown sermon'});await req('notes','POST',{project_id:p.id,title:'Private note',body:'private material',annotations:'[]'});
 assert.equal((await req('search?q=private')).length,1);assert.equal(calls.length,0);
 const backup=await req('export?project_id='+p.id);assert.equal(backup.items[0].annotations,'[]');const imported=await req('import','POST',backup);assert.notEqual(imported.id,p.id);assert.equal((await req('notes?project_id='+imported.id))[0].body,'private material');
 await assert.rejects(req('config','POST',{endpoint:'https://user:pw@example.org/v1/chat/completions',model:'x'}));
 await req('config','POST',{endpoint:'http://127.0.0.1:11434/v1/chat/completions',model:'qwen3:8b'});
 await assert.rejects(req('assist','POST',{project_id:p.id,question:'What is grace?',remote_consent:false}));assert.equal(calls.length,0);
 const r=await req('assist','POST',{project_id:p.id,question:'What is grace?',remote_consent:true,include_context:false});
 assert.equal(r.answer,'Hello world');assert.deepEqual(partial,['Hello','Hello world']);assert.equal(r.verified_sources,false);assert.equal(calls[0].opts.credentials,'omit');assert.equal(calls[0].opts.redirect,'error');assert.ok(!calls[0].opts.body.includes('private material'));
 await req('assist','POST',{project_id:p.id,question:'Explain this',remote_consent:true,include_context:true});assert.ok(calls[1].opts.body.includes('private material'));
 await req('projects/'+p.id,'DELETE');assert.equal((await req('projects')).length,1);
});
