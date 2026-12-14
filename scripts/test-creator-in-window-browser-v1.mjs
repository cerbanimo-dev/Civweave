import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const guide=await readFile(new URL('../public/app/guide-chat-surface-v350.js',import.meta.url),'utf8');
const suite=await readFile(new URL('../public/creator-suite/creator-suite-v1.js',import.meta.url),'utf8');
const html=await readFile(new URL('../public/creator-suite/index.html',import.meta.url),'utf8');
const runtime=await readFile(new URL('../public/app/shared/civweave-model-runtime.js',import.meta.url),'utf8');
const helper=guide.slice(guide.indexOf('function creatorPageHost(){'),guide.indexOf('function ensureCreatorDock(){'));
const markup=guide.match(/creatorDock\.innerHTML=`([^\n]+)`;/)?.[1];
assert.ok(helper.includes('showModal')&&markup,'Use actual launcher and panel implementation');
assert.doesNotMatch(markup,/target="_blank"/);
assert.match(html,/id="cs-return-civweave"/);
assert.match(html,/href="\/creator-suite\/full-craft\.html" target="_top"/);
const returnHelper=suite.slice(suite.indexOf('function creatorReturnHandling(){'),suite.indexOf('function installHandling(){'));
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/runtime.js'){res.setHeader('content-type','application/javascript');res.end(runtime);return}
  res.setHeader('content-type','text/html; charset=utf-8');
  if(path.startsWith('/creator-suite/')){
    res.end('<!doctype html><a id="cs-return-civweave" href="/app/" target="_top">Return</a><input id="draft"><script src="/runtime.js"></script><script>'+returnHelper+';creatorReturnHandling();</script>');return;
  }
  res.end('<!doctype html><main><input id="main-draft"><div id="launcher">'+markup+'</div></main><script src="/runtime.js"></script><script>'+helper+';document.querySelector("[data-creator-tray]").hidden=false;document.querySelector("[data-creator-tray]").addEventListener("click",e=>{const a=e.target.closest("a");if(a&&openCreatorPage(a.href,document.querySelector("[data-creator-launch]")))e.preventDefault()});</script>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1280]){
  const context=await browser.newContext({viewport:{width,height:800}});
  try{
   const page=await context.newPage();let popups=0;page.on('popup',()=>popups++);
   await page.goto(origin+'/app/?system=civweave');
   await page.evaluate(()=>{
    CivweaveModelRuntime.saveSharedConfig({provider:'openai-compatible',model:'fixture-model',endpoint:'http://127.0.0.1:8080/v1',apiKey:'fixture-session-only',externalConsent:true});
    localStorage.setItem('civweave.local-ai.selection.v266',JSON.stringify({active:true,id:'fixture-local'}));
    document.querySelector('#main-draft').value='main screen state';
   });
   await page.getByRole('link',{name:'✎ Document',exact:true}).click();
   const frame=page.frameLocator('#cw-creator-page-v1 iframe');
   await frame.locator('#draft').waitFor();
   const config=await frame.locator('#draft').evaluate(()=>({profile:CivweaveModelRuntime.readSharedConfig('agentic'),selection:JSON.parse(localStorage.getItem('civweave.local-ai.selection.v266'))}));
   assert.equal(config.profile.model,'fixture-model');assert.equal(config.profile.apiKey,'fixture-session-only');assert.equal(config.profile.externalConsent,true);assert.equal(config.selection.id,'fixture-local');
   await frame.locator('#draft').fill('creator unsaved state');
   await page.getByRole('button',{name:'‹ Return to Civweave'}).click();
   assert.equal(await page.locator('#main-draft').inputValue(),'main screen state');
   await page.getByRole('link',{name:'✎ Document',exact:true}).click();
   assert.equal(await frame.locator('#draft').inputValue(),'creator unsaved state');
   await frame.getByRole('link',{name:'Return',exact:true}).click();
   assert.equal(await page.evaluate(()=>CivweaveCreatorPageV1.isOpen()),false);
   assert.equal(await page.evaluate(()=>openCreatorPage('https://example.com/creator-suite/index.html')),false);
   assert.equal(popups,0);assert.equal(context.pages().length,1);
   assert.equal(new URL(page.url()).pathname,'/app/');
   console.log('PASS same-window Creator navigation and session-only model settings at '+width+'px');
  }finally{await context.close()}
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
