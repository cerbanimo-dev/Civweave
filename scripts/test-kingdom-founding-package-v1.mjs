import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import {buildKingdom} from './build-kingdom-pwa.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const name='Kingdom of Heaven — Watertown';

test('downloaded Kingdom package: founder claims once in browser, invites one member, and survives restart', {timeout:120000}, async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'kingdom-founding-package-'));
 const founderCode=randomBytes(32).toString('hex'),joinCode=randomBytes(32).toString('hex');
 const covenant='Disposable test covenant: voluntary care, privacy, and service.';
 const password=randomBytes(24).toString('hex');
 let browser,server;
 try{
  const output=join(tmp,'Kingdom');buildKingdom(output);
  assert.equal(spawnSync('unzip',['-q',join(output,'kingdom-desktop-server.zip'),'-d',tmp]).status,0);
  const root=join(tmp,'Kingdom-Desktop-Server'),{createApp}=require(join(root,'server.cjs'));
  const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;
  await new Promise(r=>probe.close(r));
  const origin='http://127.0.0.1:'+port;
  const start=async code=>{server=createApp({dbPath:join(tmp,'test.sqlite'),origin,joinCode,founderCode:code,webRoot:join(root,'web'),webFiles:JSON.parse(readFileSync(join(root,'web-manifest.json'),'utf8'))});await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});};
  const stop=async()=>{if(server?.listening)await new Promise(r=>server.close(r));};
  await start(founderCode);
  browser=await chromium.launch(process.env.KINGDOM_BROWSER_EXECUTABLE?{executablePath:process.env.KINGDOM_BROWSER_EXECUTABLE}:{});
  await checkAndroidFallback(browser,output);
  const limit=setTimeout(()=>{console.error('Sermon exercise timed out');void browser.close();},45000);
  try{await exerciseSermon(browser,origin);}finally{clearTimeout(limit);}
  const founderContext=await browser.newContext(),memberContext=await browser.newContext();
  const founder=await founderContext.newPage(),member=await memberContext.newPage();
  const visible=locator=>locator.waitFor({state:'visible',timeout:15000});
  await founder.goto(origin+'/Kingdom/');
  await visible(founder.getByRole('heading',{name,exact:true}));
  await visible(founder.getByText('Offline workspace ready. Shared Fellowship still requires a connection.'));
  assert.equal(await founder.getByLabel('Fellowship server address').inputValue(),origin);
  await founder.getByRole('button',{name:'Open Fellowship',exact:true}).click();
  await visible(founder.getByRole('heading',{name:'Shared Fellowship',exact:true}));
  assert.equal(await founder.getByRole('button',{name:'Found Fellowship',exact:true}).count(),0);
  const register=async(page,username,display)=>{
   const card=page.locator('section').filter({has:page.getByRole('heading',{name:'Create account',exact:true})});
   await card.getByLabel('Username').fill(username);await card.getByLabel('Display name').fill(display);
   await card.getByLabel('Password').fill(password);await card.getByLabel('Server registration code (if required)').fill(joinCode);
   await card.getByRole('button',{name:'Create account',exact:true}).click();
   await visible(page.getByText('Signed in as '+display,{exact:true}));
  };
  await register(founder,'fixture-founder','Fixture founder');
  await member.goto(origin+'/');await register(member,'fixture-member','Fixture member');
  const claim=founder.locator('section').filter({has:founder.getByRole('heading',{name,exact:true})});
  await claim.getByLabel('Private founding code').fill(founderCode);
  await claim.getByLabel('Covenant (review and write before accepting)').fill(covenant);
  await claim.getByLabel('I voluntarily accept this exact covenant and the administrator responsibility').check();
  await claim.getByRole('button',{name:'Found Fellowship',exact:true}).click();
  await visible(founder.getByText('Role: owner',{exact:true}));
  assert.equal(await founder.getByRole('button',{name:'Found Fellowship',exact:true}).count(),0);
  const memberClaim=member.locator('section').filter({has:member.getByRole('heading',{name,exact:true})});
  await memberClaim.getByLabel('Private founding code').fill(founderCode);
  await memberClaim.getByLabel('Covenant (review and write before accepting)').fill(covenant);
  await memberClaim.getByLabel('I voluntarily accept this exact covenant and the administrator responsibility').check();
  await memberClaim.getByRole('button',{name:'Found Fellowship',exact:true}).click();
  await visible(member.getByText('Founding Fellowship already exists or requires operator review',{exact:true}));
  assert.equal(await member.getByText('Role: owner',{exact:true}).count(),0);
  const guild=founder.locator('section').filter({has:founder.getByRole('heading',{name,exact:true})});
  await guild.getByLabel('Invite an existing username').fill('fixture-member');
  await guild.getByRole('button',{name:'Create invitation',exact:true}).click();
  const invitation=founder.getByText(/^Give this single-use code privately to the invited person: /);
  await visible(invitation);const code=(await invitation.textContent()).split(': ').at(-1);
  const joinCard=member.locator('section').filter({has:member.getByRole('heading',{name:'Join by invitation',exact:true})});
  await joinCard.getByLabel('Invitation code').fill(code);
  await joinCard.getByRole('button',{name:'Read covenant',exact:true}).click();
  await visible(joinCard.getByText(covenant,{exact:true}));
  await joinCard.getByLabel('I accept this covenant',{exact:true}).check();
  await joinCard.getByRole('button',{name:'Join Fellowship',exact:true}).click();
  await visible(member.getByText('Role: member',{exact:true}));
  assert.equal(await member.getByText('Role: owner',{exact:true}).count(),0);
  await stop();await start(undefined);
  await founder.reload();await visible(founder.getByText('Role: owner',{exact:true}));
  await member.reload();await visible(member.getByText('Role: member',{exact:true}));
  assert.equal(await founder.getByRole('button',{name:'Found Fellowship',exact:true}).count(),0);
  assert.equal(await member.getByRole('button',{name:'Found Fellowship',exact:true}).count(),0);
  const snap=await founder.request.get(origin+'/api/snapshot');const body=await snap.json();
  assert.equal(body.founding.available,false);assert.equal(body.fellowships[0].name,name);
  assert.equal(body.fellowships[0].covenant,covenant);assert.equal(body.fellowships[0].role,'owner');
  assert.ok(!JSON.stringify(body).includes(founderCode));
 }finally{await browser?.close();if(server?.listening)await new Promise(r=>server.close(r));rmSync(tmp,{recursive:true,force:true});}
});

async function exerciseSermon(browser,origin){
 const ctx=await browser.newContext({viewport:{width:375,height:760},isMobile:true,hasTouch:true});
 try{
  const page=await ctx.newPage(),errors=[],requests=[];
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  page.on('dialog',d=>d.accept());
  console.info('Opening packaged sermon workspace');
  await page.goto(origin+'/Kingdom/');
  await page.getByText('Offline workspace ready. Shared Fellowship still requires a connection.').waitFor();
  await page.selectOption('#appearance','Dark');
  await page.goto(origin+'/Kingdom/research/');
  const click=async s=>{console.info('Sermon flow',s);await page.click(s);};
  await click('#new-project');
  await page.fill('#new-title','Sunday');
  await click('#project-form button[type=submit]');
  await page.waitForSelector('#add-entry');
  await page.evaluate(async()=>{state.aiConfig=await post('/api/config',{endpoint:'https://model.example/v1/chat/completions',model:'test'});});
  await page.route('https://model.example/**',route=>{
   requests.push(route.request().postData());
   return route.fulfill({json:{choices:[{message:{content:'Mercy\n[[END_WORKSHOP_EDIT]]'}}]},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await click('[data-tab=workshop]');await click('#add-entry');
  await page.fill('#entry-title','Grace');
  const select=()=>page.locator('#entry-body').evaluate(e=>e.setSelectionRange(4,8));
  async function propose(mode){
   await page.selectOption('#ws-mode',mode);
   await page.fill('#workshop-ai-instruction','Help');
   await click('#ws-run');
   try{await click('#ws-apply');}catch(e){console.error(await page.innerText('#ws-status'));throw e;}
  }
  await click('#ws-whole');await propose('Create');
  assert.equal(await page.inputValue('#entry-body'),'Mercy');
  const text='His love endures.\n'.repeat(60);
  await page.fill('#entry-body',text);
  await select();await click('#scripture');await click('#ws-count');
  await page.fill('#ws-note','private pause');await select();await click('#ws-add');
  await select();await click('#ws-select');await propose('Annotate');
  assert.equal(await page.inputValue('#entry-body'),text);
  await select();await click('#ws-select');await propose('Rewrite');
  assert.equal(await page.inputValue('#entry-body'),text.replace('love','Mercy'));
  assert.doesNotMatch(requests.at(-1),/endures|private pause/);
  await click('#ws-undo');await click('#editor-form button[type=submit]');
  await page.waitForSelector('#editor',{state:'hidden'});
  await page.unrouteAll();
  await ctx.setOffline(true);
  await page.reload();await click('[data-tab=pulpit]');
  await page.getByRole('button',{name:'Preach · Grace'}).click();
  assert.equal(await page.locator('#reading mark.scripture').innerText(),'love');
  assert.match(await page.innerText('#reading'),/private pause/);
  assert.equal(await page.inputValue('#appearance'),'Dark');
  await click('#next');await page.waitForFunction(()=>document.querySelector('#pages').scrollTop>0);
  await click('#reader-notes');assert.doesNotMatch(await page.innerText('#reading'),/private pause/);
  await click('#back-edit');await select();await click('#study');
  assert.equal(await page.inputValue('#term'),'love');
  await click('#end-study');
  // Offline scripture checks
  await click('#cancel-editor');
  await click('[data-tab=study]');
  await page.fill('#bible-query','John 3:16');await click('#find-verses');
  await click('#bible-results .verse-token:has-text("loved")');
  assert.match(await page.innerText('#definitions'),/G25\b/);
  assert.match(await page.innerText('#definitions'),/ἀγαπάω/);
  await click('#end-study');
  await click('#bible-results button:has-text("Save to Study")');
  await click('#editor-form button[type=submit]');
  await page.waitForSelector('#editor',{state:'hidden'});
  await page.waitForSelector('#workspace [data-edit]');
  await click('[data-tab=workshop]');await click('#add-entry');
  await page.fill('#entry-title','Scripture links');
  await page.selectOption('#ws-source',{label:'Study · John 3:16 · KJV'});
  await click('#ws-passages .verse-token:has-text("loved")');
  assert.match(await page.innerText('#definitions'),/G25\b/);
  await click('#end-study');
  await click('#ws-verse');await page.fill('#verse-query','Genesis 1:1');
  await click('#verse-search button');await click('#verse-hits button:has-text("Insert verse")');
  await click('#editor-form button[type=submit]');
  await page.waitForSelector('#editor',{state:'hidden'});
  await page.reload();await click('[data-tab=pulpit]');
  await page.getByRole('button',{name:'Preach · Scripture links'}).click();
  await click('#reading .verse-token:has-text("God")');
  assert.match(await page.innerText('#definitions'),/G2316/);
  await click('#end-study');await click('#reading .verse-token:has-text("earth")');
  assert.match(await page.innerText('#definitions'),/H776/);
  await click('#end-study');await click('#back-edit');await click('#cancel-editor');
  for(const tab of ['inbox','study','pulpit']){
   await click('[data-tab='+tab+']');await click('#add-entry');await click('#ws-whole');
   await page.waitForSelector('#ws-run');await click('#cancel-editor');
  }
  assert.deepEqual(errors,[]);
 }finally{await ctx.setOffline(false);await ctx.close();}
}
async function checkAndroidFallback(browser,output){
 const ctx=await browser.newContext({serviceWorkers:'block'});
 try{
  const page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  // Simulate a host returning the SPA shell with HTTP 200 for an APK.
  await page.route('https://kingdom.example/**',route=>{
   const path=new URL(route.request().url()).pathname.split('/').pop();
   const name=!path||path.endsWith('.apk')?'index.html':path;
   if(!/^(index\.html|portal\.js|[\w.-]+\.bin)$/.test(name))return route.abort();
   return route.fulfill({path:join(output,name)});
  });
  await page.goto('https://kingdom.example/Kingdom/');
  const name=await page.locator('#android-download').getAttribute('href');
  const pending=page.waitForEvent('download');
  await page.click('#android-download');
  const file=await pending;
  assert.equal(file.suggestedFilename(),name.slice(2));
  assert.equal(Buffer.compare(readFileSync(await file.path()),readFileSync(join(output,name))),0);
  await page.route('**/*.bin*',route=>route.fulfill({contentType:'text/html',body:'<html>website</html>'}));
  let unexpected=false;
  page.once('download',()=>{unexpected=true;});
  await page.click('#android-download');
  await page.getByText(/No file saved/).waitFor();
  assert.equal(unexpected,false);
 }finally{await ctx.close();}
}
