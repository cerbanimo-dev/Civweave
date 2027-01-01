import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JSDOM,VirtualConsole} from 'jsdom';
import {buildMudPage} from './build-mud-page.mjs';

test('published game starts without subrequests or canvas and uses the shared picker in place',async t=>{
  const root=await mkdtemp(join(tmpdir(),'mud-render-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for(const f of ['MUD','creator-suite/story-production-tools-v1.mjs','creator-suite/shared','app/shared/mud',
    'app/shared/civweave-model-runtime.js','app/host-node-session-v1.js','app/settings-gateway-v317.js','app/settings-direct-entry-v339.js']){
    await cp(join('public',f),join(root,f),{recursive:true});
  }
  await buildMudPage(root);
  const html=await readFile(join(root,'MUD/index.html'),'utf8');
  assert.doesNotMatch(html,/<script [^>]*src=|<link rel="stylesheet"/i);
  const errors=[];
  const virtualConsole=new VirtualConsole().on('jsdomError',e=>errors.push(e.message));
  const dom=new JSDOM(html,{url:'https://civweave.cc/MUD/',virtualConsole,runScripts:'dangerously',
    beforeParse(w){
      w.structuredClone=structuredClone;
      w.matchMedia=()=>({matches:false,addEventListener(){}});
      w.HTMLCanvasElement.prototype.getContext=()=>null;
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
      w.HTMLDialogElement.prototype.close=function(){this.open=false;};
      w.HTMLElement.prototype.scrollIntoView=()=>{};
      w.localStorage.setItem('civweave-model-profiles-v1',JSON.stringify({interactive:{
        provider:'ollama',model:'first-model',endpoint:'http://127.0.0.1:11434/api/chat'}}));
    }});
  t.after(()=>dom.window.close());
  const {document}=dom.window;
  const $=s=>document.querySelector(s);
  assert.equal($('#title').textContent,'The last bell',errors.join(' '));
  assert.ok(!document.documentElement.classList.contains('opening'));
  $('#actions button').click();
  const turn=$('#turn').textContent;
  $('#chooseAI').click();
  assert.equal($('.modelName').textContent,'first-model');
  $('#body .accent').click();
  const form=$('#cw-settings-v320 form');
  assert.equal(form?.dataset.activeSettingsTab,'general',errors.join(' '));
  assert.equal(form.elements.route.value,'ollama');
  form.elements.model.value='second-model';
  form.dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
  dom.window.CivweaveSettingsV320.close();
  assert.ok($('#sheet').open);
  assert.equal($('.modelName').textContent,'second-model');
  assert.equal(dom.window.CivweaveModelRuntime.readSharedConfig('interactive').model,'second-model');
  assert.equal($('#turn').textContent,turn);
  assert.deepEqual(errors,[]);
});
