import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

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
  for(const [width,asset,amount] of [[320,'button',1],[390,'acorn',10]]){
    const c=await setup(width);
    try{
      const p=await c.newPage();p.setDefaultTimeout(10000);
      const url='/app/persistent-system-shell-v1.html?system=civweave&installed=1';
      await waitReady(p,url);
      const launcher=p.locator('[data-cw-nav-direct="arcade"]');
      await launcher.click();
      const dialog=p.locator('#cw-arcade-v1');
      const play=dialog.locator('[data-arcade-action="start"]');
      await play.waitFor({state:'visible'});
      assert.equal(await play.isEnabled(),false,'empty synthetic balance must not play');
      await p.evaluate(async({asset,amount})=>{
        const accountId=([document.documentElement?.dataset.passportAccountId,document.body?.dataset.passportAccountId].find(Boolean)||'passport:local').trim().slice(0,180);
        await CivweaveCanonicalRewardsV2.appendEntry({accountId,assetType:asset,amount,sourceSystem:'civweave',sourceKind:'learning',sourceId:'browser-fixture-no-real-value'});
      },{asset,amount});
      await p.waitForFunction(()=>!document.querySelector('#cw-arcade-v1 [data-arcade-action="start"]').disabled);
      assert.equal(await play.getAttribute('data-arcade-currency'),asset);
      const cost=dialog.locator('[data-arcade-cost="'+asset+'"]');
      assert.equal(await cost.locator('b').textContent(),String(amount));
      await noOverflow(p,'arcade '+width);
      await play.click();
      const first=dialog.locator('[data-arcade-card="0"]');
      await first.click();
      await dialog.locator('[data-arcade-card="0"].is-revealed').waitFor({state:'visible'});
      const burns=()=>p.evaluate(()=>CivweaveCanonicalRewardsV2.readLedger().entries.filter(entry=>entry.sourceKind==='arcade').map(entry=>[entry.assetType,entry.amount]));
      assert.deepEqual(await burns(),[[asset,amount]]);
      await p.reload({waitUntil:'domcontentloaded'});
      await launcher.click();
      await dialog.locator('[data-arcade-card="0"].is-revealed').waitFor({state:'visible'});
      assert.deepEqual(await burns(),[[asset,amount]],'reopening paid round repeated the charge');
      console.log('PASS real Arcade controls at '+width+'px: '+asset+' only, saved-board resume');
    }finally{await c.close();}
  }
  for(const width of [320,390]){
    const c=await setup(width);
    try{
      const p=await c.newPage();p.setDefaultTimeout(10000);
      await waitReady(p,'/');
      const arena=p.getByRole('dialog',{name:'Choose your guide'});
      await arena.waitFor({state:'visible'});
      await noOverflow(p,'arena select '+width);
      await snap(p,'arena-select-'+width);
      await arena.getByRole('button',{name:'Moss',exact:true}).click();
      const round=p.getByRole('dialog',{name:'Choose your path'});
      const tiles=round.locator('[data-cw-intent]');
      assert.equal(await tiles.count(),6);
      assert.equal(await round.locator('.cw-arena-player').textContent(),'Moss');
      assert.equal(await round.locator('.cw-arena-opponent').textContent(),'Lari');
      for(const tile of await tiles.all()){
        assert.equal(await tile.isVisible(),true);
        await tile.locator('img').evaluate(el=>el.decode());
      }
      await round.getByRole('button',{name:'Pause',exact:true}).click();
      let value=await round.locator('[data-arena-clock]').textContent();
      assert.equal(value,'10');
      await noOverflow(p,'arena round '+width);
      await snap(p,'arena-round-'+width);
      await round.locator('[data-cw-intent="play"]').click();
      await round.getByRole('button',{name:'Go now'}).click();
      await round.getByText('Round 1, Go!',{exact:true}).first().waitFor({state:'visible'});
      const arcade=p.locator('#cw-arcade-v1');
      await arcade.waitFor({state:'visible'});
      assert.equal(await arcade.locator('.cw-arcade-eyebrow').textContent(),'Moss');
      assert.equal(await arcade.locator('[data-arcade-action="start"]').isEnabled(),false,'intro must not pay or seed credits');
      await p.reload({waitUntil:'domcontentloaded'});
      assert.equal(await p.locator('.cw-intent-arena[open]').count(),0);
      const brand=p.locator('#brand-home');await brand.click();
      assert.equal(await p.locator('#cw-working-campus-home-menu-v1 [data-cw-intent]').count(),6);
      console.log('PASS Lari intro and Home intent menu at '+width+'px');
    }finally{await c.close();}
  }
  for(const width of [320,390]){
    const c=await setup(width);
    try{
      const p=await c.newPage();p.setDefaultTimeout(10000);
      await waitReady(p,'/creator-suite/story.html');
      await p.locator('#title').fill('The Glasswater Lamp');
      await p.locator('#manuscript').fill('The lantern hums at the edge of the canal.\n\nMOSS: Keep one lantern lit.');
      await p.locator('#rights').selectOption('owned');
      await p.getByRole('button',{name:'Save pages'}).click();
      await p.locator('#setting').fill('Glasswater canal');
      await p.getByRole('button',{name:'Review draft'}).click();
      assert.match(await p.locator('#screenplay').textContent(),/Keep one lantern lit/);
      await p.getByRole('button',{name:'Approve scene'}).click();
      await p.getByRole('button',{name:'Walk the scene',exact:true}).click();
      await p.getByRole('button',{name:/Enter stage/}).click();
      await p.getByRole('button',{name:/Next cue/}).click();
      assert.match(await p.locator('#room-text').textContent(),/Keep one lantern lit/);
      await noOverflow(p,'story rehearsal '+width);await snap(p,'story-rehearsal-'+width);
      await p.getByRole('button',{name:'See the world'}).click();
      assert.ok(await p.locator('#stage-map').evaluate(n=>n.childElementCount>0),'stage map needs world objects');
      await p.getByRole('button',{name:'Plan the film'}).click();
      const pending=p.waitForEvent('download');await p.getByRole('button',{name:/Film plan/}).click();
      assert.equal((await pending).suggestedFilename(),'film-plan.json');
      await p.reload({waitUntil:'domcontentloaded'});
      await p.getByRole('button',{name:'Walk the scene',exact:true}).waitFor({state:'visible'});
      console.log('PASS Story Path from source to playable scene and film plan at '+width+'px');
    }finally{await c.close();}
  }
  const walkthrough=await setup(390);
  try{
    const p=await walkthrough.newPage();p.setDefaultTimeout(10000);
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await p.locator('#cw-themed-system-nav .cw-themed-system-link').first().waitFor({state:'visible'});
    const dock=p.locator('#cw-themed-system-nav');
    assert.equal(await dock.locator('.cw-themed-system-link').count(),5,'expected five guide doors');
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
