import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, webcrypto } from 'node:crypto';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const publicRoot=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
const scripts=['guide-chat-surface-v350.js','shared-chat-face-icons-v255.js','saved-chat-store-v295.js','saved-chat-ui-v295.js','mobile-ai-hardening-v302.js','mobile-chat-visual-viewport-v1.js','human-chat-standalone-v2.js','server-ai-router-v301.js'];
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/fixture'){
      const html='<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1"><button id="cw-human-message-launcher-v1" aria-label="Human chats">People</button>'+scripts.map(name=>`<script defer src="/app/${name}"></script>`).join('');
      res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html);return;
    }
    const file=resolve(publicRoot,'.'+(path.endsWith('/')?path+'index.html':path));
    if(!file.startsWith(publicRoot.endsWith(sep)?publicRoot:publicRoot+sep))throw Error('outside test fixture');
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file));
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
const origin='http://127.0.0.1:'+server.address().port;
const guildOrigin='https://lantern-test.invalid';
const guildId='fixture-lantern';
const executablePath=process.env.CIVWEAVE_CHROMIUM;
let browser;
try{
  browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
  for(const width of [320,390]){
    const context=await browser.newContext({viewport:{width,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
    const outbound=[];
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin)return route.continue();
      if(url.origin===guildOrigin&&url.pathname==='/api/ai/node/generate'&&req.method()==='POST'){
        outbound.push(req.postDataJSON());
        return route.fulfill({json:{ok:true,model:'@cf/fixture-model',text:'Try a second door.',usage:{chargedNeurons:1}}});
      }
      return route.abort();
    });
    await context.addInitScript(({guildId,guildOrigin})=>{
      const selectionKey='civweave.host-node.selection.v1';
      const session={nodeId:guildId,origin:guildOrigin,userId:'fixture-member',token:'fixture-token',authMode:'device'};
      localStorage.setItem(selectionKey,JSON.stringify({nodeId:guildId,origin:guildOrigin}));
      globalThis.CivweaveHostNodeSessionV1={verifiedMemberLogin:true,selectionKey,sessionFor:id=>id===guildId?session:null,selectedOrigin:()=>guildOrigin,publicStatus:()=>({sessions:[{...session,active:true}]}),status:async()=>({ok:true,nodeId:guildId,userId:session.userId,member:{nodeId:guildId,userId:session.userId}})};
      globalThis.CivweaveSafeModeV1={read:()=>({enabled:Boolean(window.safeModeFixture)}),deterministicSafetyCheck:text=>({decision:text.includes('blocked-fixture')?'block':'allow'})};
      const direct={kind:'direct',id:'direct:iona:remi',title:'Remi',username:'remi',members:['iona','remi']};
      const guild={kind:'guild',id:'guild:'+guildId,title:'Lantern Guild',members:['iona','remi']};
      window.sends=[];window.humanInbox=[];
      globalThis.CivweaveHumanChatNetworkV1={guardedDirectSend:true,contacts:()=>[{username:'remi',alias:'Remi'}],threads:async()=>[guild,direct],messages:async()=>window.humanInbox,send:async(destination,text,options)=>{if(options&&!options.stillCurrent())throw Error('changed scope');if(window.failSend)throw Error('Could not send. Your draft was kept.');window.sends.push({id:destination.id,text});return{sent:1,meshed:window.queueSend?0:1}}};
      document.addEventListener('DOMContentLoaded',()=>{Object.assign(document.documentElement.dataset,{civweaveNodeId:guildId,civweaveGuildOrigin:guildOrigin})},{once:true});
    },{guildId,guildOrigin});
    const page=await context.newPage();
    page.setDefaultTimeout(6000);page.on("pageerror",error=>console.error("fixture page error:",error.message));
    await page.goto(origin+'/fixture');
    const guide='#cw-persistent-guide-chat-v215',human='#cw-human-chat-standalone-surface-v2';
    const floatingCreator=page.locator('#cw-guide-creator-dock [data-creator-launch]');
    const floatingTray=page.locator('#cw-guide-creator-dock [data-creator-tray]');
    await floatingCreator.waitFor();
    const floatBox=await floatingCreator.boundingBox(),bubbleBox=await page.locator('#cwp215-launcher').boundingBox();
    assert.ok(floatBox.y+floatBox.height<=bubbleBox.y,'creative launcher belongs above the closed chat bubble');
    await floatingCreator.click();await floatingTray.waitFor();
    assert.equal(await page.locator(guide).isVisible(),false,'creating content must not require chat');
    // Creator pages now replace the visible campus inside one same-origin dialog.
    // Open through the actual launch controls and return without losing chat state.
    const creatorPanel=page.locator('#cw-creator-page-v1');
    async function openCreator(link,expected){
      const count=context.pages().length;
      await link.click();await creatorPanel.waitFor({state:'visible'});
      const iframe=creatorPanel.locator('iframe');
      await iframe.waitFor({state:'visible'});
      const frame=await (await iframe.elementHandle()).contentFrame();
      await frame.waitForURL(url=>url.pathname==='/creator-suite/index.html'&&url.search===expected);
      assert.equal(context.pages().length,count,'Creator must stay inside the existing browsing context');
      return frame;
    }
    async function returnCreator(){await creatorPanel.getByRole('button',{name:'‹ Return to Civweave'}).click();await creatorPanel.waitFor({state:'hidden'});}
    const learningPage=await openCreator(floatingTray.getByRole('link',{name:'▣ Learning content',exact:true}),'?tool=text&mode=learning');
    await learningPage.locator('#cs-simple-advanced').click();
    await learningPage.locator('[data-new-session="text"]').click();
    if(!await learningPage.locator('#cs-learning-author').evaluate(node=>node.open))await learningPage.locator('#cs-learning-author summary').click();
    await learningPage.locator('#cs-learning-author[open]').waitFor();
    await learningPage.waitForFunction(()=>Boolean(window.CivweaveCreatorSuiteV1?.getSession()?.id));
    assert.equal(await learningPage.locator('[data-learning-generate]:enabled').count(),0);
    await learningPage.locator('#cs-learning-topic').fill('Fractions fixture');
    assert.equal(await learningPage.locator('[data-learning-generate]:enabled').count(),12,'core prompt alone enables every field');
    await learningPage.locator('#cs-learning-manual').click();
    await learningPage.waitForFunction(()=>window.CivweaveCreatorTextV1?.getDocument()?.blocks?.some(block=>block.text==='Learning objectives'));
    assert.equal(await learningPage.locator('[data-learning-generate]').count(),12);
    assert.equal(await learningPage.locator('[data-learning-generate]:enabled').count(),12);
    assert.equal(await learningPage.locator('body').getAttribute('data-creator-mode'),'learning');
    const authored=await learningPage.evaluate(()=>window.CivweaveCreatorTextV1.getSession());
    assert.equal(authored.title,'Fractions fixture');
    assert.equal(authored.artifactType,'learning-document');
    await learningPage.goto(origin+'/creator-suite/index.html?tool=text&mode=learning&view=projects');
    await learningPage.locator('.cs-project-dialog[open] .cs-project-card').filter({hasText:'Fractions fixture'}).waitFor();
    assert.equal(await learningPage.evaluate(()=>window.CivweaveCreatorSuiteV1.getSession()),null);
    await learningPage.locator('.cs-project-dialog .cs-project-card').filter({hasText:'Fractions fixture'}).click();
    await learningPage.waitForFunction(id=>window.CivweaveCreatorTextV1?.getSession()?.id===id,authored.id);
    assert.match(await learningPage.locator('#cs-text-editor').innerText(),/Worked examples/);
    assert.ok(authored.events.every(event=>event.actor.kind==='human'),'manual lesson must not be attributed to AI');
    // Keep the existing one-document-count test isolated from this fixture.
    await learningPage.evaluate(async id=>{await window.CivweaveCreatorStoreV1.deleteSession(id);await window.CivweaveCreatorStoreV1.deleteArtifact('document:'+id);await window.CivweaveCreatorStoreV1.deleteArtifact('journal:'+id)},authored.id);
    await returnCreator();
    assert.equal(outbound.length,0,'manual learning creation must not request Guild AI');
    await page.locator('#cwp215-launcher').click();
    await page.locator(guide+' [data-cw295-manager-toggle]').waitFor();
    await page.getByText('Hi, I’m Weaveling',{exact:true}).waitFor();
    async function verifyHeader(selector,close){
      const header=page.locator(selector),button=page.locator(close);
      const box=await header.boundingBox(),b=await button.boundingBox();
      assert.ok(b.height>=44&&b.width>=44,'close must be a large touch target');
      assert.ok(box.x+box.width-b.x-b.width<=14,'close must be on the right');
      assert.ok(b.y-box.y<=16,'close must stay at the top even with saved chats');
    }
    await verifyHeader(guide+' > header',guide+' [data-close]');
    assert.equal(await page.locator(guide+' .cw242-window-switcher button').count(),5);
    for(const button of await page.locator(guide+' .cw242-window-switcher button').all()){
      await button.click();
      const guideName=await page.locator(guide+' [data-guide-name]').textContent();
      assert.equal(await page.getByText('Hi, I’m '+guideName,{exact:true}).isVisible(),true);
      await verifyHeader(guide+' > header',guide+' [data-close]');
    }
    if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS){
      await page.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/helper-chat-'+width+'.png'});
    }
    assert.ok((await page.locator(guide+' [data-voice]').boundingBox()).height>=44);
    assert.ok((await page.locator(guide+' [data-send]').boundingBox()).height>=44);
    await page.setViewportSize({width,height:420});
    await page.waitForFunction(selector=>document.querySelector(selector).getBoundingClientRect().bottom<=visualViewport.height+1,guide+' [data-send]');
    await page.setViewportSize({width,height:740});
    // Actual same-origin Creator Suite entry: human-only creation and reopening.
    const creatorButton=page.locator(guide+' [data-creator-launch]');
    const creatorTray=page.locator(guide+' [data-creator-tray]');
    const creatorBox=await creatorButton.boundingBox();
    assert.ok(creatorBox.width>=44&&creatorBox.height>=44,'project launcher needs a touch-sized target');
    await page.locator(guide+' textarea').fill('Private chat draft stays in chat.');
    await creatorButton.click();
    assert.equal(await creatorButton.getAttribute('aria-expanded'),'true');
    assert.equal(await creatorTray.isVisible(),true);
    await page.keyboard.press('Escape');
    assert.equal(await creatorTray.isVisible(),false);
    assert.equal(await creatorButton.evaluate(node=>document.activeElement===node),true);
    await creatorButton.click();
    const editorPage=await openCreator(creatorTray.getByRole('link',{name:'✎ Document',exact:true}),'?tool=text');
    await editorPage.locator('#cs-simple-advanced').click();
    await editorPage.locator('[data-new-session="text"]').click();
    await editorPage.waitForFunction(()=>Boolean(window.CivweaveCreatorSuiteV1?.getSession()?.id));
    assert.equal(new URL(editorPage.url()).pathname,'/creator-suite/index.html');
    assert.equal(new URL(editorPage.url()).search,'?tool=text');
    assert.equal(await editorPage.evaluate(()=>window.parent!==window&&window.parent.location.origin===location.origin&&window.opener===null),true);
    await editorPage.locator('#cs-text-editor').fill('A human-written lesson without a model.');
    await editorPage.locator('#cs-document-name').fill('Local lesson fixture');
    await editorPage.locator('#cs-save-document-name').click();
    await editorPage.waitForFunction(()=>window.CivweaveCreatorTextV1?.getSession()?.title==='Local lesson fixture');
    const saved=await editorPage.evaluate(async()=>({
      id:window.CivweaveCreatorTextV1.getSession().id,
      count:(await window.CivweaveCreatorStoreV1.listSessions()).length
    }));
    assert.equal(saved.count,1,'opening one new document must not create unrelated blank media projects');
    await returnCreator();
    assert.equal(await page.locator(guide+' textarea').inputValue(),'Private chat draft stays in chat.');
    await creatorButton.click();
    const projectPage=await openCreator(creatorTray.getByRole('link',{name:'▤ Open saved documents',exact:true}),'?tool=text&view=projects');
    await projectPage.locator('.cs-project-dialog[open] .cs-project-card').filter({hasText:'Local lesson fixture'}).waitFor();
    assert.equal(await projectPage.evaluate(()=>window.CivweaveCreatorSuiteV1.getSession()),null,'browsing saved projects must not create a new document');
    assert.equal(await projectPage.evaluate(async()=> (await window.CivweaveCreatorStoreV1.listSessions()).length),saved.count);
    await projectPage.locator('.cs-project-dialog .cs-project-card').filter({hasText:'Local lesson fixture'}).click();
    await projectPage.waitForFunction(id=>window.CivweaveCreatorTextV1?.getSession()?.id===id,saved.id);
    assert.match(await projectPage.locator('#cs-text-editor').innerText(),/human-written lesson without a model/);
    await returnCreator();
    assert.equal(await page.locator(guide+' textarea').inputValue(),'Private chat draft stays in chat.');
    assert.equal(outbound.length,0,'launching, editing and reopening a local document must not request Guild AI');
    await page.locator(guide+' textarea').fill('Only this draft goes to Remi.');
    await page.locator(guide+' [data-handoff]').click();
    await page.locator(guide+' [data-handoff-tray] button').filter({hasText:'Remi'}).click();
    await page.locator(human+' textarea').waitFor();
    assert.equal(await page.locator(human+' textarea').inputValue(),'Only this draft goes to Remi.');
    assert.deepEqual(await page.evaluate(()=>window.sends),[],'mention picker must not send');
    assert.equal(outbound.length,0,'private draft must not touch provider');
    await verifyHeader(human+' .cwh2-toolbar',human+' [data-cwh2-close]');
    await page.evaluate(()=>window.CivweaveHumanChatStandaloneV2.render());
    assert.equal(await page.locator(human+' textarea').inputValue(),'Only this draft goes to Remi.','polling must preserve draft');
    await page.locator(human+' [data-cwh2-tab="guild:'+guildId+'"]').click();
    assert.equal(await page.locator(human+' textarea[name="message"]').inputValue(),'','switching rooms must not copy text');
    await page.locator(human+' [data-cwh2-ask]').click();
    for(const name of ['Weaveling','Moss','Kamiya','Rook','Merlin']){
      const choice=page.getByRole('button',{name:'@'+name,exact:true});
      assert.ok((await choice.boundingBox()).height>=44);
      await choice.click();
      assert.equal(await choice.getAttribute('aria-pressed'),'true');
    }
    await page.locator(human+' [data-cwh2-question]').fill('@Moss What should the tower have?');
    assert.equal(outbound.length,0,'opening helper and typing must not send');
    await page.locator(human+' [data-cwh2-ask-form] button[type=submit]').click();
    await page.getByText('Try a second door.',{exact:true}).waitFor();
    await page.locator(human+' [data-cwh2-use-reply]').click();
    assert.ok((await page.locator(human+' textarea[name="message"]').inputValue()).includes('Try a second door.'));
    assert.equal(outbound.length,1);
    assert.deepEqual(outbound[0].messages.map(m=>m.role),['system','user']);
    assert.equal(outbound[0].messages[1].content,'What should the tower have?');
    assert.match(outbound[0].messages[0].content,/You are Moss/);
    assert.equal(outbound[0].allowLifetimeCredits,false);
    assert.deepEqual(await page.evaluate(()=>window.sends),[],'AI reply must not post itself');
    await page.evaluate(()=>window.safeModeFixture=true);
    const safe=await page.evaluate(async guildId=>{try{await window.CivweaveGuideChatSurfaceV350.answerGuild('blocked-fixture',{nodeId:guildId});return false}catch(error){return error.message.includes('S.A.F.E.')}},guildId);
    assert.equal(safe,true);
    assert.equal(outbound.length,1);
    const scope=await page.evaluate(async guildId=>{
      const original=window.CivweaveHostNodeSessionV1.status;
      window.CivweaveHostNodeSessionV1.status=async()=>{const response=await original();localStorage.removeItem('civweave.host-node.selection.v1');return response};
      try{await window.CivweaveGuideChatSurfaceV350.answerGuild('Stay in the same room?',{nodeId:guildId});return false}catch{return true}
    },guildId);
    assert.equal(scope,true);
    assert.equal(outbound.length,1,'changed Guild must not send prompt to a provider');
    if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS){
      await page.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/guild-chat-'+width+'.png'});
    }
    await page.locator(human+' [data-cwh2-close]').click();
    await page.evaluate(()=>{
      localStorage.setItem('civweave.guide-thread.v350.civweave',JSON.stringify({system:'civweave',messages:[
        {role:'user',id:'left-out',text:'Do not share this private part.'},
        {role:'assistant',id:'approved',text:'A lantern hangs outside the tower.'}
      ]}));
      CivweaveGuideChatSurfaceV350.open({guide:'civweave',focus:false});
    });
    await page.locator(guide+' [data-handoff]').click();
    await page.locator(guide+' [data-handoff-tray] select').selectOption('copy');
    assert.equal(await page.locator(guide+' [data-send-chat-copy]').isEnabled(),false);
    await page.getByLabel('A lantern hangs outside the tower.',{exact:false}).check();
    await page.locator(guide+' [data-handoff-tray] button').filter({hasText:'Remi',visible:true}).first().click();
    assert.deepEqual(await page.evaluate(()=>window.sends),[],'selecting a contact must not send a private copy');
    await page.locator(guide+' [data-send-chat-copy]').click();
    await page.getByText('Chat copy sent to @remi',{exact:true}).waitFor();
    const copies=await page.evaluate(()=>window.sends);
    assert.equal(copies.length,1);
    assert.equal(copies[0].id,'direct:iona:remi');
    assert.match(copies[0].text,/A lantern hangs outside the tower/);
    assert.doesNotMatch(copies[0].text,/Do not share this private part|Only this draft goes to Remi/);
    await page.locator(guide+' [data-close]').click();
    await page.evaluate(({wire,guildId})=>{
      const at=new Date().toISOString();
      window.humanInbox=[
        {id:'copy-in',threadId:'direct:iona:remi',direction:'in',sender:'remi',raw:{from:'remi'},text:wire,at},
        {id:'copy-guild',threadId:'guild:'+guildId,direction:'in',sender:'remi',raw:{from:'remi'},text:wire,at}
      ];
      document.querySelector('#cw-persistent-guide-chat-v215 textarea').value='';
      return CivweaveHumanChatStandaloneV2.open('direct:iona:remi');
    },{wire:copies[0].text,guildId});
    await page.locator(human+' .cwh2-chat-copy summary').click();
    await page.locator(human).getByText('A lantern hangs outside the tower.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Start my own chat'}).click();
    await page.locator(guide+' textarea').waitFor();
    assert.match(await page.locator(guide+' textarea').inputValue(),/A lantern hangs outside the tower/);
    assert.doesNotMatch(await page.locator(guide+' textarea').inputValue(),/Do not share this private part/);
    assert.equal(outbound.length,1,'opening a received copy must not call a model');
    assert.equal((await page.evaluate(()=>window.sends)).length,1,'opening a received copy must not send a message');
    await page.locator(guide+' [data-close]').click();
    await page.evaluate(async id=>{await CivweaveHumanChatStandaloneV2.open('guild:'+id)},guildId);
    assert.equal(await page.locator(human+' .cwh2-chat-copy').count(),0,'Guild threads must not parse private chat copies');
    await page.evaluate(()=>{window.failSend=true;return CivweaveHumanChatStandaloneV2.open('direct:iona:remi')});
    const draft=page.locator(human+' textarea[name="message"]');
    await draft.fill('Try again later.');
    await page.locator(human+' [data-cwh2-send]').click();
    assert.equal(await draft.inputValue(),'Try again later.');
    await page.getByText('Could not send. Your draft was kept.',{exact:true}).waitFor();
    await page.evaluate(()=>{window.failSend=false;window.queueSend=true});
    await page.locator(human+' [data-cwh2-send]').click();
    await page.getByText('Queued on this device.',{exact:true}).waitFor();
    assert.equal(await draft.inputValue(),'');


    await context.close();
    console.log(width+'px: top-right Close, composer viewport, confirmed recipient draft, all five addressed helpers, S.A.F.E., recipient-only chat copy and local continuation');
  }
  const integrated=await browser.newContext({viewport:{width:390,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  await integrated.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const app=await integrated.newPage();
  app.setDefaultTimeout(12000);
  await app.goto(origin+'/app/persistent-system-shell-v1.html?system=civweave',{waitUntil:'domcontentloaded'});
  await app.locator('#cwp215-launcher').click();
  const closing=app.locator('#cw-persistent-guide-chat-v215 [data-close]');
  assert.ok((await closing.boundingBox()).x>(390-64),'real shell close button is not to the right');
  await closing.click();
  await app.locator('#cw-persistent-guide-chat-v215').waitFor({state:'hidden'});
  await integrated.close();
  console.log('Installed-family shell: real launcher → guide tray → top-right Close');
  const mediaContext=await browser.newContext({viewport:{width:390,height:740},isMobile:true,hasTouch:true,serviceWorkers:'block',acceptDownloads:true});
  await mediaContext.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const mediaPage=await mediaContext.newPage();mediaPage.setDefaultTimeout(15000);
  await mediaPage.goto(origin+'/creator-suite/index.html?tool=image&view=editor');
  await mediaPage.waitForFunction(()=>!!CivweaveCreatorImageV1.getSession());
  await mediaPage.locator('#cs-image-blank').click();
  await mediaPage.waitForFunction(()=>CivweaveCreatorImageV1.getClips().length===1);
  const imageId=await mediaPage.evaluate(()=>CivweaveCreatorImageV1.getSession().id);
  await mediaPage.locator('#cs-image-rotation').fill('90');
  await mediaPage.locator('#cs-image-apply').click();
  await mediaPage.waitForFunction(()=>CivweaveCreatorImageV1.getClips()[0].rotation===90);
  const [imageDownload]=await Promise.all([mediaPage.waitForEvent('download'),mediaPage.locator('#cs-image-export').click()]);
  const imageBytes=await readFile(await imageDownload.path());assert.equal(imageBytes.subarray(1,4).toString(),'PNG');
  await mediaPage.goto(origin+'/creator-suite/index.html?tool=image&view=projects');
  await mediaPage.locator('.cs-project-dialog[open] .cs-project-card').first().click();
  await mediaPage.waitForFunction(id=>CivweaveCreatorImageV1.getSession()?.id===id,imageId);
  assert.equal(await mediaPage.evaluate(()=>CivweaveCreatorImageV1.getClips()[0].rotation),90);
  await mediaPage.goto(origin+'/creator-suite/index.html?tool=audio&view=editor');
  await mediaPage.waitForFunction(()=>!!CivweaveCreatorAudioV1.getSession());
  await mediaPage.evaluate(async()=>{const samples=new Float32Array(44100).fill(.1);const blob=CivweaveMediaWorkbenchV1.wav([samples,samples],44100);await CivweaveCreatorAudioV1.importFile(new File([blob],'tone.wav',{type:'audio/wav'}));});
  await mediaPage.locator('#cs-audio-start').fill('0.2');await mediaPage.locator('#cs-audio-end').fill('0.7');await mediaPage.locator('#cs-audio-gain').fill('0.5');
  await mediaPage.locator('#cs-audio-apply').click();
  await mediaPage.waitForFunction(()=>CivweaveCreatorAudioV1.getClips()[0].gain===.5);
  const [audioDownload]=await Promise.all([mediaPage.waitForEvent('download'),mediaPage.locator('#cs-audio-export').click()]);
  const audioBytes=await readFile(await audioDownload.path());assert.equal(audioBytes.subarray(0,4).toString(),'RIFF');assert.equal(audioBytes.subarray(8,12).toString(),'WAVE');
  assert.ok(Math.abs(audioBytes.readUInt32LE(40)/(44100*4)-.5)<.01,'exported WAV matches trimmed duration');
  await mediaContext.close();
  console.log('Creator media: actual PNG and trimmed WAV downloads; persisted image reopen.');

  const people=await Promise.all(['iona','remi','bryn'].map(async username=>{
    const pair=await webcrypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
    const jwk=await webcrypto.subtle.exportKey('jwk',pair.publicKey);
    const publicKey={kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y,ext:true,key_ops:[]};
    const fingerprint=createHash('sha256').update('civweave.pm-key.v1\n'+JSON.stringify(publicKey)).digest('hex');
    return {username,publicKey,fingerprint,privateJwk:await webcrypto.subtle.exportKey('jwk',pair.privateKey)};
  }));
  async function mailPage(person,contacts=[]){
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    await context.addInitScript(()=>{
      Object.defineProperty(navigator,'onLine',{get:()=>false});
      window.CivweaveLocalMeshV146={createObject:async()=>true,listObjects:async()=>[],subscribe:()=>{}};
    });
    const page=await context.newPage();
    await page.goto(origin+'/fixture');
    await page.addScriptTag({url:origin+'/app/civweave-private-messaging-v1.js'});
    await page.evaluate(async ({person,contacts})=>{
      const {privateJwk,...identity}=person;
      identity.privateKey=await crypto.subtle.importKey('jwk',privateJwk,{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
      const db=await new Promise((ok,fail)=>{const req=indexedDB.open('civweave-private-messaging-v1',1);req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
      await new Promise((ok,fail)=>{
        const tx=db.transaction('kv','readwrite'),kv=tx.objectStore('kv');
        kv.put(identity,'identity');
        for(const {username,publicKey,fingerprint} of contacts)kv.put({username,publicKey,fingerprint,verifiedAt:new Date().toISOString()},'contact:'+username);
        tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);
      });
      db.close();
    },{person,contacts});
    return {context,page};
  }
  const [iona,remi,bryn]=people;
  const wire='CW_GUIDE_CHAT_COPY_V1:'+JSON.stringify({guide:'living-school',turns:[{role:'assistant',text:'Read a page together.'}]});
  const sender=await mailPage(iona,[remi]);
  const envelope=await sender.page.evaluate(async ({remi,iona,wire})=>{
    const api=CivweavePrivateMessagingV1,guard={expectedSender:iona.username,expectedSenderFingerprint:iona.fingerprint,expectedRecipientFingerprint:remi.fingerprint};
    let rejected=false;
    try{await api.send(remi.username,wire,{...guard,stillCurrent:()=>false})}catch{rejected=true}
    if(!rejected||(await api.conversations()).length!==0)throw Error('Canceled private copy entered outbox');
    await api.send(remi.username,wire,{...guard,stillCurrent:()=>true});
    return (await api.conversations())[0].envelope;
  },{remi,iona,wire});
  assert.equal(envelope.recipientFingerprint,remi.fingerprint);
  assert.ok(!JSON.stringify(envelope).includes('Read a page together.'));
  await sender.context.close();
  const other=await mailPage(bryn);
  assert.equal(await other.page.evaluate(envelope=>CivweavePrivateMessagingV1.acceptEnvelope(envelope),envelope),false);
  await other.context.close();
  const recipient=await mailPage(remi,[iona]);
  assert.equal(await recipient.page.evaluate(envelope=>CivweavePrivateMessagingV1.acceptEnvelope(envelope),envelope),true);
  assert.equal(await recipient.page.evaluate(async()=>(await CivweavePrivateMessagingV1.conversations())[0].body),wire);
  await recipient.context.close();
  console.log('Encrypted chat copy: canceled writes nothing; only the selected synthetic device can open the envelope.');

}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
