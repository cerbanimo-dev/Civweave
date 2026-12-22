import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {executeGuildQuestAction,guildQuestAction} from '../cloudflare/mobile-guild-edge/src/guild-quest-publications-v1.mjs';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.gif':'image/gif','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname.endsWith('/'))pathname+='index.html';
    const file=resolve(root,'.'+pathname);
    if(!file.startsWith(root.endsWith(sep)?root:root+sep))throw Error('outside test fixture');
    const bytes=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
    res.end(bytes);
  }catch{res.writeHead(404).end();}
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const guildKey='civweave.mobile-guild.v1';
const claim='synthetic-claim-never-use-outside-this-test';
const home='/app/?manage=1';
const proofDir=process.env.CIVWEAVE_VISUAL_SCREENSHOTS;
const snap=(p,name)=>proofDir?p.screenshot({path:proofDir+'/'+name+'.png'}):Promise.resolve();
const card='#guild-setup-card';
const state=(page,expected)=>page.locator(card+'[data-guild-state="'+expected+'"]').waitFor({state:'visible'});
const noOverflow=async (page,label)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' has horizontal overflow');
const touch=async (page,selector,height)=>{const target=page.locator(selector);await target.waitFor({state:'visible'});const box=await target.boundingBox();assert.ok(box.height>=height,selector+' touch height: '+box.height);return box;};
const waitReady=async(page,url)=>{const r=await page.goto(origin+url,{waitUntil:'domcontentloaded'});assert.equal(r.status(),200,url);};
async function setup(width,{saved='none'}={}){
  const c=await browser.newContext({viewport:{width,height:720},hasTouch:width<800,isMobile:width<800,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await c.addInitScript(({saved,key,claim})=>{
    if(location.protocol!=='http:')return;
    const guild={guildId:'fixture-guild',displayName:'Lantern Test Guild',cloudAttached:false,cloudPairingCode:claim,deployUrl:'https://deploy.workers.cloudflare.com/?url='+encodeURIComponent('https://github.com/cerbanimo-dev/Civweave/tree/staging/cloudflare/mobile-guild-edge')};
    const read=()=>JSON.parse(localStorage.getItem(key)||'null');
    const put=next=>{localStorage.setItem(key,JSON.stringify(next));return next;};
    if(!sessionStorage.getItem('visual-gauntlet-initialized')){
      if(saved==='broken')put({guildId:'fixture-guild',broken:true});
      if(saved==='paired')put({...guild,cloudAttached:true,primaryOrigin:'https://fixture.invalid'});
      sessionStorage.setItem('visual-gauntlet-initialized','1');
    }
    // Stub the canonical module boundary; integrations stay off this browser run.
    globalThis.CivweaveMobileGuildCreateV1={
      prepareCloudflareEdge:async()=>{const x=read();if(x?.broken)throw Error('fixture unavailable');return x;},
      createMobileGuild:async({displayName})=>put({...guild,displayName}),
      attachCloudflareEdge:async({primaryOrigin})=>{if(!primaryOrigin.includes('fixture.invalid'))throw Error('fixture pair failure');return put({...read(),primaryOrigin,cloudAttached:true,cloudPairingCode:null});},
      continueMobileGuild:async()=>{throw Error('fixture member endpoint unavailable');}
    };
  },{saved,key:guildKey,claim});
  return c;
}
async function taskFixture(context){
  const nodeId='fixture-task-guild',userId='fixture-task-reader',sender='fixture-task-sender',guildOrigin='https://task-guild.test';
  const guild={id:nodeId,nodeId,displayName:'Lantern Tasks Guild',origin:guildOrigin,publicOrigin:guildOrigin};
  const rows=new Map(),writes=[];
  const storage={
    async get(key){return structuredClone(rows.get(key));},
    async put(key,value){rows.set(key,structuredClone(value));},
    async delete(key){rows.delete(key);},
    async list({prefix='',startAfter='',limit=Infinity}){return new Map([...rows.entries()].filter(([key])=>key.startsWith(prefix)&&key>startAfter).sort(([a],[b])=>a<b?-1:a>b?1:0).slice(0,limit));},
    async transaction(run){return run(this);},
  };
  const execute=(member,action,input={})=>executeGuildQuestAction(storage,{nodeId,guildId:nodeId,userId:member},action,input,{isCurrentMember:id=>[sender,userId].includes(id)});
  const quest={id:'fixture-lantern-quest',kind:'weave-plan',state:'review',plan:{id:'fixture-lantern-quest',schema:'civweave.intention-weave.v1',title:'Prepare the lantern room',paths:[{id:'prepare',realm:'cerbanimo',title:'Make the room ready',steps:[{id:'pack',title:'Pack the lantern',description:'Put the small lantern in its box.'},{id:'place',title:'Place the chosen lantern',description:'Place the second lantern on the marked shelf.'}]}]}};
  const {publication}=await execute(sender,'publish',{quest,expectedRevision:0});
  const tasks=[];
  for(const stepIndex of [0,1])tasks.push((await execute(sender,'assign',{requestId:'request-'+stepIndex,publicationId:publication.id,expectedPublicationRevision:publication.revision,pathIndex:0,stepIndex,recipientUserId:userId})).task);
  await context.addInitScript(({guild,userId})=>{
    localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify(guild));
    sessionStorage.setItem('civweave.host-capacity.sessions.v1',JSON.stringify({[guild.nodeId]:{nodeId:guild.nodeId,userId,token:'synthetic-task-reader',origin:guild.origin}}));
  },{guild,userId});
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    const finish=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,x-civweave-node-id','access-control-allow-methods':'GET,POST,OPTIONS'}});
    if(url.pathname==='/api/hub-map-nodes')return finish({ok:true,schema:'civweave.hub-map-directory.v1',nodes:[guild]});
    if(url.origin!==guildOrigin)return route.fallback();
    if(request.method()==='OPTIONS')return finish({});
    if(!url.pathname.startsWith('/api/node/quests'))return finish({ok:false,error:'Synthetic endpoint unavailable.'},404);
    assert.equal(request.headers().authorization,'Bearer synthetic-task-reader');
    const body=request.postDataJSON()??{};
    if(request.method()!=='GET')writes.push({path:url.pathname,body});
    try{
      const spec=guildQuestAction(new Request(url,{method:request.method()}));
      return finish(await execute(userId,spec.action,{...body,...spec.input}));
    }catch(error){return finish({ok:false,error:error.message},error.status||500);}
  });
  return {guild,tasks,writes,read:id=>execute(userId,'read-task',{id})};
}
try{
  browser=await chromium.launch({headless:true,...(process.env.CIVWEAVE_CHROMIUM?{executablePath:process.env.CIVWEAVE_CHROMIUM}:{})});
  for(const width of [320,390]){
    const context=await setup(width);
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(9000);
      await waitReady(page,home+'#mobile-guild-create');
      await state(page,'new');
      await noOverflow(page,'new Guild '+width);
      assert.equal(await page.evaluate(()=>scrollY),0,'cold create route scrolled past the Guild crest');
      assert.equal(await page.locator(card+' .guild-hero img').evaluate(img=>img.complete&&img.naturalWidth>0),true,'Guild crest did not load');
      await snap(page,'guild-new-'+width);
      await page.locator('#mobile-guild-name').fill('Lantern Test Guild');
      await page.locator('#mobile-guild-intention').fill('Build a cooperative lantern room.');
      await touch(page,'#create-mobile-guild',44);
      await page.locator('#create-mobile-guild').click();
      await state(page,'local');
      assert.equal(await page.locator('#mobile-guild-create').isVisible(),false,'completed form persists on screen');
      await noOverflow(page,'local Guild '+width);
      await touch(page,'#open-mobile-guild-cloud',44);
      await page.locator('#open-mobile-guild-cloud').click();
      await page.locator('#mobile-guild-cloud-step').waitFor({state:'visible'});
      assert.equal(await page.locator('#mobile-guild-cloud-step [aria-current="step"]').getAttribute('data-cloud-step'),'copy');
      await noOverflow(page,'Guild Connect '+width);
      await snap(page,'guild-connect-'+width);
      assert.equal(await page.locator('#mobile-guild-pairing-code').textContent(),'','pairing code starts concealed');
      const deploy=page.getByRole('link',{name:'Create repo & deploy'});
      await touch(page,'#deploy-mobile-guild-edge',44);
      const deployURL=new URL(await deploy.getAttribute('href'));
      assert.equal(deployURL.origin,'https://deploy.workers.cloudflare.com');
      assert.equal(deployURL.searchParams.get('url'),'https://github.com/cerbanimo-dev/Civweave/tree/staging/cloudflare/mobile-guild-edge');
      assert.equal(deployURL.searchParams.size,1,'only the public template reference belongs in the deployment URL');
      assert.equal(await deploy.getAttribute('target'),'_blank','keep Civweave available while the Guildkeeper signs in');
      assert.match(await page.locator('#mobile-guild-deploy-instructions').textContent(),/creates the repo for you/);
      assert.match(await page.locator('#mobile-guild-deploy-instructions').textContent(),/Cloudflare secret/);

      await page.locator('#guild-pairing-reveal summary').click();
      await page.waitForFunction(expected=>document.querySelector('#mobile-guild-pairing-code').textContent===expected,claim);
      await page.locator('#back-mobile-guild-cloud').click();
      assert.equal(await page.locator('#mobile-guild-pairing-code').textContent(),'','pairing code concealed on Back');
      await page.locator('#open-mobile-guild-cloud').click();
      await page.locator('#mobile-guild-edge-origin').fill('https://wrong.invalid');
      assert.equal(await page.locator('#mobile-guild-cloud-step [aria-current="step"]').getAttribute('data-cloud-step'),'url');
      assert.match(await page.locator('#guild-connect-next').textContent(),/paste its Worker URL/);
      await page.locator('#attach-mobile-guild-edge').click();
      await page.waitForFunction(()=>document.querySelector('#mobile-guild-cloud-status').dataset.state==='failed');
      await state(page,'local');
      assert.equal(await page.locator('#attach-mobile-guild-edge').isEnabled(),true,'failed pairing can be retried');
      await page.locator('#mobile-guild-edge-origin').fill('https://fixture.invalid');
      await page.locator('#attach-mobile-guild-edge').click();
      await state(page,'paired');
      assert.equal(await page.locator('#mobile-guild-cloud-step').isVisible(),false,'completed cloud form must be hidden');
      const enter=await touch(page,'#continue-mobile-guild',44);
      assert.ok(enter.y>=0&&enter.y+enter.height<=720,'paired primary action not in the first screen');
      await noOverflow(page,'paired Guild '+width);
      await snap(page,'guild-paired-'+width);
      const motion=await page.locator(card+' .guild-hero img').evaluate(node=>getComputedStyle(node).animationName);
      assert.equal(motion,'none','reduced motion still animates the Guild mark');
      await page.locator('#continue-mobile-guild').click();
      await page.waitForFunction(()=>document.querySelector('#mobile-guild-member-status').dataset.state==='failed');
      assert.equal(await page.locator('#continue-mobile-guild').isEnabled(),true,'failed entry can be retried');
      await waitReady(page,home);
      await page.reload({waitUntil:'domcontentloaded'});
      await state(page,'paired');
      assert.equal((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).guildId,guildKey)),'fixture-guild','paired Guild identity changed on reload');
      if(width===390){
        assert.equal(await page.locator('#cw-host-node-lobby').count(),0,'lobby must stay asleep on first paint');
        await page.locator('.guild-tools > summary').click();
        await touch(page,'[data-civweave-guild-tools-mount] [data-civweave-load-hub-tools]',44);
        await page.locator('[data-civweave-guild-tools-mount] [data-civweave-load-hub-tools]').click();
        await page.locator('[data-civweave-guild-tools-mount] #cw-host-node-lobby').waitFor({state:'visible'});
        assert.equal(await page.locator('#cw-host-node-lobby').count(),1,'Guild tools created a second lobby');
        const passport=page.locator('#cw-hub-recovery-panel');
        await passport.locator('summary').first().click();
        await touch(page,'#cw-hub-passkey-login',42);
        assert.equal(await page.locator('#cw-hub-recovery-email').isVisible(),false,'recovery email should be opt-in');
      }

      console.log('PASS setup, recovery on pairing/entry error, persisted Guild, reduced motion: '+width+'px');
    }finally{await context.close();}
  }
  // Every first-run choice must reach its real owner with that workflow selected.
  // Games remain optional features; Guild entry never opens or funds a round.
  for(const width of [320,390]){
    for(const [intent,label,systems] of [
      ['launch','Launch a Guild',['civweave']],
      ['manage','Manage Guild',['civweave']],
      ['tasks','Task board',['civweave','cerbanimo']],
    ]){
      const c=await setup(width);
      try{
        const p=await c.newPage();p.setDefaultTimeout(10000);
        await waitReady(p,'/');
        const picker=p.getByRole('dialog',{name:'What are you here to do?'});
        await picker.waitFor({state:'visible'});
        const tiles=picker.locator('[data-cw-intent]');
        assert.deepEqual(await tiles.evaluateAll(nodes=>nodes.map(n=>n.dataset.cwIntent)),['launch','manage','tasks','make','learn','help','vote','contribute']);
        assert.equal(await picker.locator('[data-arena-clock],[data-arena-guide],.cw-arena-opponent').count(),0,'Guild entry must not require a practice round');
        for(const tile of await tiles.all()){
          assert.equal(await tile.isVisible(),true);
          await tile.locator('img').evaluate(el=>el.decode());
          const box=await tile.boundingBox();
          assert.ok(box.width>=44&&box.height>=44,'workflow choice must be touch sized');
        }
        assert.equal(await p.evaluate(key=>localStorage.getItem(key),guildKey),null,'opening the picker must not create a Guild');
        await noOverflow(p,'Guild workflow picker '+width);
        await snap(p,'guild-workflow-'+intent+'-'+width);
        const choice=picker.locator('[data-cw-intent="'+intent+'"]');
        assert.equal((await choice.locator('span').textContent()).trim(),label);
        await choice.click();
        if(intent==='launch'){
          await p.waitForURL(url=>url.pathname==='/app/index.html'&&url.hash==='#mobile-guild-create');
          await state(p,'new');
          assert.equal(await p.locator('#mobile-guild-create').isVisible(),true,'Launch must reach the Guild creation form');
        }else{
          await picker.waitFor({state:'hidden'});
          if(intent==='manage')await p.locator('#cw-nearby-guilds-overlay-v1').waitFor({state:'visible'});
          else{
            await p.waitForURL(url=>url.searchParams.get('nativePage')==='guild-quests');
            const tracker=p.frameLocator('#cw-persistent-system-stage');
            await tracker.locator('.cil-root[data-view="tasks"]').waitFor({state:'visible'});
          }
          await p.waitForFunction(expected=>{
            const nav=globalThis.CivweaveFamilyNavigationV178;
            return nav?.getTaskContext?.()?.kind===expected;
          },intent);
          const context=await p.evaluate(()=>CivweaveFamilyNavigationV178.getTaskContext());
          assert.equal(context.kind,intent);
          assert.deepEqual(context.systems,systems);
          const dock=p.locator('#cw-themed-system-nav');
          assert.deepEqual(await dock.locator(':scope > a[data-system]').evaluateAll(nodes=>nodes.map(n=>n.dataset.system)),[...new Set([...systems,'civweave','cerbanimo','living-school','fellowfare','anarchadia'])],'guide order must follow the chosen workflow');
          assert.equal(await dock.locator('[data-cw-nav-direct="arcade"],.cw-nav-tools').count(),0,'unrelated entry tools crowd the Guild workflow');
          for(const feature of ['guild-tasks','map','settings'])assert.equal(await dock.locator('[data-cw-nav-direct="'+feature+'"]').count(),1,'missing '+feature+' utility');
          assert.equal(await p.locator('#cw-arcade-v1').count(),0,'Guild entry opened a game');
          if(intent==='manage'){
            try{
              // The Guild owner focuses its drawer on the next animation frame.
              // Visibility alone does not mean its overlay-local Escape handler is ready.
              await p.waitForFunction(()=>{
                const drawer=document.getElementById('cw-nearby-guilds-overlay-v1');
                return drawer&&!drawer.hidden&&drawer.contains(document.activeElement);
              },null,{timeout:10000});
              await p.keyboard.press('Escape');
              await p.locator('#cw-nearby-guilds-overlay-v1').waitFor({state:'hidden'});
            }catch(error){
              await snap(p,'guild-manage-keyboard-failure-'+width).catch(()=>{});
              throw error;
            }
            await p.locator('#brand-home').click();
            const menu=p.locator('#cw-working-campus-home-menu-v1');
            await menu.waitFor({state:'visible'});
            assert.deepEqual(await menu.locator('[data-cw-intent]').evaluateAll(nodes=>nodes.map(n=>n.dataset.cwIntent)),['launch','manage','tasks','make','learn','help','vote','contribute'],'Home must retain the same maker workflows');
          }
          await p.reload({waitUntil:'domcontentloaded'});
          assert.equal(await p.locator('.cw-intent-arena[open]').count(),0,'returning to a selected workflow must not force first-run selection');
        }
        const saved=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('civweave.navigation-task.v1')));
        assert.equal(saved.kind,intent,'selected workflow was not preserved through navigation');
        assert.deepEqual(saved.systems,systems);
        await noOverflow(p,label+' '+width);
        console.log('PASS '+label+' owner, selected guide order and mobile entry at '+width+'px');
      }finally{await c.close();}
    }
  }
  for(const width of [320,390]){
    const c=await setup(width),fixture=await taskFixture(c);
    try{
      const p=await c.newPage();p.setDefaultTimeout(10000);
      const [first,chosen]=fixture.tasks;
      const route='/app/persistent-system-shell-v1.html?system=civweave&nativePage=guild-quests&feature=guild-tasks&installed=1&guild='+fixture.guild.id;
      await waitReady(p,route);
      const tracker=p.frameLocator('#cw-persistent-system-stage');
      await tracker.locator('[data-quest-action="select-task"][data-task-id="'+chosen.id+'"]').click();
      const selected=tracker.locator('[data-selected-guild-task="'+chosen.id+'"]');
      await selected.waitFor({state:'visible'});
      assert.equal(await selected.locator('h3').textContent(),chosen.title,'opening the second task must retain that task');
      assert.deepEqual(await selected.locator('.cil-task-workflow-order li span').allTextContents(),['Understand','Do','Report']);
      assert.equal(await selected.locator('.cil-task-workflow-order [aria-current=step] span').textContent(),'Understand');
      await p.waitForFunction(id=>{
        const context=globalThis.CivweaveFamilyNavigationV178?.getTaskContext?.();
        return context?.task===id&&JSON.stringify(context.systems)===JSON.stringify(['cerbanimo','civweave']);
      },chosen.id);
      assert.deepEqual(await p.locator('#cw-themed-system-nav > a[data-system]').evaluateAll(nodes=>nodes.map(n=>n.dataset.system)),['cerbanimo','civweave','living-school','fellowfare','anarchadia'],'selected task must reorder the actual app tools');
      assert.deepEqual(fixture.writes,[],'selecting a task must not report progress automatically');
      assert.ok(await selected.evaluate(node=>node.ownerDocument.documentElement.scrollWidth<=node.ownerDocument.defaultView.innerWidth+1),'selected task overflows the phone');
      await snap(p,'selected-task-'+width);
      await p.waitForURL(url=>url.searchParams.get('task')===chosen.id&&url.searchParams.get('guild')===fixture.guild.id);
      await p.reload({waitUntil:'domcontentloaded'});
      await selected.waitFor({state:'visible'});
      assert.equal(await selected.locator('h3').textContent(),chosen.title,'ordinary top-level reload lost the selected task');
      assert.deepEqual(fixture.writes,[],'reloading a selected task must not report progress automatically');
      await selected.locator('[data-task-status="in-progress"]').click();
      await selected.locator('.cil-task-workflow-order [aria-current=step]').filter({hasText:'Do'}).waitFor();
      await selected.locator('[data-task-status="done"]').click();
      await selected.locator('.cil-task-workflow-order [aria-current=step]').filter({hasText:'Report'}).waitFor();
      assert.equal((await fixture.read(chosen.id)).task.status,'done');
      assert.equal((await fixture.read(first.id)).task.status,'pending','the other task must retain its state');
      assert.equal(fixture.writes.length,2);
      assert.ok(fixture.writes.every(write=>decodeURIComponent(write.path).endsWith('/tasks/'+chosen.id+'/progress')),'progress was sent for another task');
      await waitReady(p,route+'&task='+encodeURIComponent(chosen.id));
      await selected.waitFor({state:'visible'});
      await p.reload({waitUntil:'domcontentloaded'});
      await selected.waitFor({state:'visible'});
      assert.equal(await selected.locator('h3').textContent(),chosen.title,'reloading the exact-task link changed the selection');
      assert.equal(fixture.writes.length,2,'reopening a completed task repeated its update');
      await selected.locator('[data-quest-action="clear-task"]').click();
      await p.waitForURL(url=>!url.searchParams.has('task'));
      await selected.waitFor({state:'hidden'});
      assert.deepEqual(await p.locator('#cw-themed-system-nav > a[data-system]').evaluateAll(nodes=>nodes.map(n=>n.dataset.system)),['civweave','cerbanimo','living-school','fellowfare','anarchadia'],'All tasks must restore the board tool order');
      await p.reload({waitUntil:'domcontentloaded'});
      await tracker.locator('[data-guild-tasks]').waitFor({state:'visible'});
      assert.equal(await tracker.locator('[data-selected-guild-task]').count(),0,'All tasks reopened the previous selection after reload');
      assert.equal(fixture.writes.length,2,'clearing a selection changed task progress');
      console.log('PASS exact Guild task selection, tool order, progress isolation and reload at '+width+'px');
    }finally{await c.close();}
  }
  for(const width of [320,390]){
    const c=await setup(width);
    try{
      const p=await c.newPage();p.setDefaultTimeout(10000);
      await waitReady(p,'/creator-suite/story.html');
      // Exercise the real full screenplay workspace, not the retired single-scene intake.
      await p.locator('#new-manual').click();
      await p.locator('#cs-story-title').fill('The Glasswater Lamp');
      await p.locator('#cs-story-pages').fill('The lantern hums at the edge of the canal.\n\nMOSS: Keep one lantern lit.');
      await p.locator('#cs-story-rights').selectOption('owned');
      await p.locator('#cs-story-manual').click();
      await p.locator('#cs-story-scene-title').fill('The Glasswater Lamp');
      await p.locator('#cs-story-setting').fill('Glasswater canal');
      await p.locator('#cs-story-action').fill('The lantern hums at the edge of the canal.');
      await p.locator('#cs-story-lines').fill('MOSS: Keep one lantern lit.');
      await p.locator('#cs-story-add-scene').click();
      await p.getByText('Scene saved. Add another or finish your screenplay.',{exact:true}).waitFor({state:'visible'});
      p.once('dialog',dialog=>{assert.match(dialog.message(),/Mark all 1 manually written scenes ready/);return dialog.accept();});
      await p.locator('#cs-story-manual-ready').click();
      try{await p.locator('#cs-simple-story-review').click();}catch(error){console.error('Screenplay readiness status:',await p.locator('#cs-simple-status').textContent());throw error;}
      await p.locator('#screenplay-import-button').waitFor({state:'visible'});
      assert.match(p.url(),/story\.html\?session=/);
      await p.locator('#screenplay-rights').selectOption('owned');
      await p.locator('#screenplay-import-button').click();
      await p.locator('#approve').waitFor({state:'visible'});
      assert.match(await p.locator('#screenplay').textContent(),/Keep one lantern lit/);
      await p.getByRole('button',{name:'Approve scene'}).click();
      await p.getByRole('button',{name:'Walk the scene',exact:true}).click();
      await p.getByRole('button',{name:'Design playable scene'}).click();
      const production=p.locator('#production-editor');
      await production.getByLabel('Title',{exact:true}).fill('Lantern rehearsal');
      await production.getByRole('button',{name:'Save reviewed draft'}).click();
      await production.getByText('Saved to this story scene.',{exact:true}).waitFor({state:'visible'});
      assert.equal(await p.locator('#room-title').textContent(),'Lantern rehearsal');
      await p.getByRole('button',{name:/Next cue/}).click();
      assert.match(await p.locator('#room-text').textContent(),/Keep one lantern lit/);
      await noOverflow(p,'story rehearsal '+width);await snap(p,'story-rehearsal-'+width);
      await p.getByRole('button',{name:'See the world'}).click();
      await p.getByRole('button',{name:'Build / revise stage'}).click();
      await production.getByRole('button',{name:'Add prop'}).click();
      await production.getByLabel('Name',{exact:true}).last().fill('Glasswater lantern');
      await production.getByRole('button',{name:'Save reviewed draft'}).click();
      await production.getByText('Saved to this story scene.',{exact:true}).waitFor({state:'visible'});
      assert.ok(await p.locator('#stage-map').evaluate(n=>n.childElementCount>0),'stage map needs world objects');
      const stagePending=p.waitForEvent('download');await p.locator('[data-download="stage"]').click();
      const stage=JSON.parse(await readFile(await (await stagePending).path(),'utf8'));
      assert.match(JSON.stringify(stage.region.objects),/Glasswater lantern/,'authored prop must reach stage export');
      await p.getByRole('button',{name:'Plan the film'}).click();
      await p.getByRole('button',{name:'Create / edit shot plan'}).click();
      await production.getByLabel('Shot title').fill('Lantern close-up');
      await production.getByLabel('Framing').fill('Close-up');
      await production.getByRole('button',{name:'Save reviewed draft'}).click();
      await production.getByText('Saved to this story scene.',{exact:true}).waitFor({state:'visible'});
      assert.match(await p.locator('#film-plan').textContent(),/Lantern close-up/);
      const pending=p.waitForEvent('download');await p.locator('[data-download="film"]').click();
      const download=await pending;
      assert.equal(download.suggestedFilename(),'batch-1-film-plan.json');
      const film=JSON.parse(await readFile(await download.path(),'utf8'));
      assert.ok(film.edit.some(item=>item.framing==='Close-up'&&item.title.includes('Lantern close-up')),'authored shot must reach film export');
      await p.reload({waitUntil:'domcontentloaded'});
      await p.getByRole('button',{name:'Walk the scene',exact:true}).click();
      await p.getByRole('button',{name:/Next cue/}).waitFor({state:'visible'});
      assert.equal(await p.locator('#room-title').textContent(),'Lantern rehearsal');
      await p.getByRole('button',{name:'See the world'}).click();
      const reloadedStagePending=p.waitForEvent('download');await p.locator('[data-download="stage"]').click();
      const reloadedStage=JSON.parse(await readFile(await (await reloadedStagePending).path(),'utf8'));
      assert.match(JSON.stringify(reloadedStage.region.objects),/Glasswater lantern/,'authored prop must survive reload');
      await p.getByRole('button',{name:'Plan the film'}).click();
      await p.locator('#film-plan').getByText(/Lantern close-up/).waitFor({state:'visible'});
      console.log('PASS Story Path from source to playable scene and film plan at '+width+'px');
    }finally{await c.close();}
  }
  const walkthrough=await setup(390);
  try{
    const p=await walkthrough.newPage();p.setDefaultTimeout(10000);
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    const picker=p.getByRole('dialog',{name:'What are you here to do?'});
    await picker.waitFor({state:'visible'});
    await touch(p,'[data-arena-close]',44);
    await picker.locator('[data-arena-close]').click();
    await picker.waitFor({state:'hidden'});
    await p.locator('#cw-themed-system-nav .cw-themed-system-link').first().waitFor({state:'visible'});
    const dock=p.locator('#cw-themed-system-nav');
    assert.deepEqual(await dock.locator('.cw-themed-system-link').evaluateAll(nodes=>nodes.map(n=>n.dataset.system)),['civweave','cerbanimo','living-school','fellowfare','anarchadia'],'the default dock should expose all five maker systems');
    assert.equal(await dock.locator('[data-cw-nav-direct=arcade],.cw-nav-tools').count(),0,'default Guild dock includes unrelated features');
    assert.equal(await dock.locator('.cw-themed-system-link[aria-current="page"]').count(),1,'the active guide needs one current marker');
    assert.ok((await dock.boundingBox()).height<=122,'the phone dock uses too much of the canvas');
    await touch(p,'[data-cw-nav-direct=map]',44);
    await noOverflow(p,'home '+p.url());
    await snap(p,'campus-390');
    await waitReady(p,'/app/persistent-system-shell-v1.html?system=civweave&installed=1');
    const guilds=await touch(p,'[data-cw-persistent-action=guilds]',44);
    const mapTile=await touch(p,'[data-cw-nav-direct=map]',44);
    assert.ok(guilds.x+guilds.width<=mapTile.x+1,'persistent Guilds and Map overlap');
    await p.locator('[data-cw-persistent-action=guilds]').click();
    const drawer=p.locator('#cw-nearby-guilds-overlay-v1');
    await drawer.waitFor({state:'visible'});
    assert.equal(await drawer.locator('[data-guild-ui-action=leave]').count(),0,'signed-out drawer exposed Leave');
    assert.equal(await drawer.locator('[data-cw-guild-manage]').isVisible(),false,'signed-out drawer exposed Guildkeeper tools');
    const invite=drawer.locator('.cw-guild-invite-details');
    assert.equal(await invite.evaluate(n=>n.open),false,'invitation form should not crowd discovery');
    await invite.locator('summary').click();
    assert.equal(await drawer.locator('#cw-guild-origin-input').isVisible(),true,'invitation disclosure did not open');
    await p.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});


    await waitReady(p,'/app/commons-between.html');
    const doors=p.locator('#rooms [data-room-id]');
    await doors.nth(1).waitFor({state:'visible'});
    const initial=await p.locator('#room-detail h3').textContent();
    await doors.nth(1).click();
    assert.notEqual(await p.locator('#room-detail h3').textContent(),initial,'no room transition');
    assert.equal(await p.locator('#rooms [aria-pressed="true"]').count(),1,'only one Commons room is selected');
    await noOverflow(p,'Commons');
    await snap(p,'commons-390');

    await waitReady(p,'/host-setup.html');
    await touch(p,'#anchor-link',44);
    assert.equal(await p.locator('#publish-precise-location').isChecked(),false,'precise location must never default on');
    await noOverflow(p,'Guildkeeper setup');
    await snap(p,'guildkeeper-390');
    await waitReady(p,'/host-local-anchor.html');
    await touch(p,'#prepare-pocket-anchor',44);
    assert.equal(await p.locator('#anchor-desktop-steps').evaluate(n=>n.open),false,'desktop instructions should be opt-in');
    await p.locator('#anchor-desktop-steps summary').click();
    assert.equal(await p.locator('#anchor-desktop-steps').evaluate(n=>n.open),true,'desktop instructions cannot be opened');
    await noOverflow(p,'Anchor');
    await snap(p,'anchor-390');

    await waitReady(p,'/app/hub-map-v1.html');
    await p.locator('#hubMapFrame').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.querySelector('#hubMapFrame')?.contentDocument?.readyState==='complete');
    await noOverflow(p,'Guild Map');
    const map=p.frameLocator('#hubMapFrame');
    await map.locator('#mobileToggle').click();
    assert.equal(await map.locator('#mobileToggle').getAttribute('aria-expanded'),'true','Find did not open the map panel');
    await map.locator('#panelClose').click();
    assert.equal(await map.locator('#mobileToggle').getAttribute('aria-expanded'),'false','Map panel did not close');
    await snap(p,'guild-map-390');
    await waitReady(p,'/app/node-ai-operator-v1.html');
    const payoutPanel=p.locator('details[data-operator-panel=liveCommerce]');
    assert.equal(await payoutPanel.evaluate(n=>n.open),false,'payment controls must be closed by default');
    await touch(p,'details[data-operator-panel=liveCommerce] summary',44);
    await p.goto(origin+'/app/node-ai-operator-v1.html#liveCommerce');
    await p.waitForFunction(()=>document.querySelector('details[data-operator-panel=liveCommerce]')?.open);
    await noOverflow(p,'Guildkeeper controls');
    console.log('PASS home dock and Commons; Guildkeeper, Anchor, Map and operator phone layouts');
  }finally{await walkthrough.close();}

  const desktop=await setup(1280,{saved:'paired'});
  try{
    const page=await desktop.newPage();
    await waitReady(page,home);await state(page,'paired');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.matches('a,button,summary,input,textarea')),true,'keyboard cannot enter Guild actions');
    await noOverflow(page,'desktop Guild');
    await snap(page,'guild-paired-desktop');
    console.log('PASS desktop entry, touch-sized controls and keyboard focus');
  }finally{await desktop.close();}
  const broken=await setup(390,{saved:'broken'});
  try{
    const page=await broken.newPage();await waitReady(page,home);await state(page,'unavailable');
    assert.equal(await page.locator('#mobile-guild-create').isVisible(),false,'a broken save must not offer a new Guild');
    const prior=await page.evaluate(k=>localStorage.getItem(k),guildKey);
    await page.locator('#retry-mobile-guild').click();await state(page,'unavailable');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),guildKey),prior,'retry rewrites saved Guild');
    console.log('PASS unavailable Guild offers retry without erasing its identity');
  }finally{await broken.close();}
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
