import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('public');
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.gif':'image/gif','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  let path=new URL(req.url,'http://localhost').pathname;
  if(path.endsWith('/'))path+='index.html';
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep))throw Error('outside public');
  res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.statusCode=404;res.end('unavailable')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const guildOrigin='https://voting-fixture.invalid',nodeId='voting-fixture';
const sample=Buffer.alloc(44+16000*2);
sample.write('RIFF',0);sample.writeUInt32LE(sample.length-8,4);sample.write('WAVEfmt ',8);sample.writeUInt32LE(16,16);
sample.writeUInt16LE(1,20);sample.writeUInt16LE(1,22);sample.writeUInt32LE(16000,24);sample.writeUInt32LE(32000,28);sample.writeUInt16LE(2,32);sample.writeUInt16LE(16,34);sample.write('data',36);sample.writeUInt32LE(sample.length-44,40);
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CIVWEAVE_CHROMIUM?{executablePath:process.env.CIVWEAVE_CHROMIUM}:{})});
 for(const width of [320,390]){
  const c=await browser.newContext({viewport:{width,height:740},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const musicNetwork=[],councilWrites=[];
  await c.addInitScript(({guildOrigin,nodeId})=>{
   if(location.protocol==='http:')localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify({origin:guildOrigin,nodeId,displayName:'Voting Fixture Guild'}));
  },{guildOrigin,nodeId});
  await c.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(/spotify|(?:starter-catalog|guild-bundles|lazy-manifest)/i.test(u.href)||r.request().resourceType()==='media'&&u.protocol!=='blob:')musicNetwork.push(u.href);
   if(u.origin===guildOrigin&&u.pathname.startsWith('/api/guild/governance')){
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'authorization, content-type'}});
    if(r.request().method()!=='GET'){councilWrites.push(r.request().method());return r.abort()}
    assert.equal(r.request().headers().authorization,'Bearer browser-vote-fixture');
    return r.fulfill({headers:{'access-control-allow-origin':origin},json:{ok:true,activeCount:2,actorRole:'member',majority:2,actorEligible:false,eligible:['fixture-member'],ballots:[],reports:[]}});
   }
   if(u.origin===origin&&u.pathname==='/app/host-node-session-v1.js')return r.fulfill({contentType:'application/javascript',body:`
    (()=>{const record={origin:${JSON.stringify(guildOrigin)},nodeId:${JSON.stringify(nodeId)},userId:'fixture-member',token:'browser-vote-fixture',seatClass:'citizen'};
    globalThis.CivweaveHostNodeSessionV1={selectedOrigin:()=>record.origin,selectionKey:'civweave.host-node.selection.v1',sessionKey:'fixture-session',credentialKey:'fixture-creds',
      sessionFor:id=>[record.origin,record.nodeId].includes(id)?record:null,publicStatus:()=>({sessions:[]}),status:async()=>({ok:true}),hasCredential:()=>true};dispatchEvent(new Event('civweave:host-node-session-ready'));
    })();`});
   if(u.pathname==='/api/hub-map-nodes')return r.fulfill({json:{ok:true,schema:'civweave.hub-map-directory.v1',nodes:[]}});
   return u.origin===origin?r.continue():r.abort()
  });
  try{
   const page=await c.newPage();page.setDefaultTimeout(10000);
   await page.goto(origin+'/app/persistent-system-shell-v1.html?system=civweave&installed=1');
   const launcher=page.getByRole('button',{name:'Open community music'});
   await launcher.click();
   const player=page.getByRole('dialog',{name:'My music'});
   await player.getByText('Your playlist is empty.').waitFor();
   assert.equal(await player.locator('audio').getAttribute('src'),null);
   await player.getByRole('button',{name:'Review in Anarchadia'}).click();
   const f=page.frameLocator('#cw-persistent-system-stage');
   const q=f.getByRole('region',{name:'Music votes'});
   await q.getByText('No community songs yet.').waitFor();
   await q.getByText('Submit original',{exact:false}).click();
   await q.getByLabel('Song title').fill('Synthetic Lantern');
   await q.getByLabel('Artist',{exact:true}).fill('Civweave QA');
   await q.getByLabel('Audio file').setInputFiles({name:'fixture.wav',mimeType:'audio/wav',buffer:sample});
   await q.getByRole('checkbox').check();
   await q.getByRole('button',{name:'Queue song'}).click();
   const add=q.getByRole('button',{name:'Add Synthetic Lantern to my playlist'});
   await q.getByText('Ready to vote',{exact:true}).waitFor();
   await add.waitFor();assert.equal(await add.getAttribute('aria-pressed'),'false');
   await add.click();await q.getByText('Added to your playlist.').waitFor();
   await q.getByText('In your playlist',{exact:true}).waitFor();
   assert.equal(await add.getAttribute('aria-pressed'),'true');
   for(const vote of [add,q.getByRole('button',{name:'Veto Synthetic Lantern for my playlist'})]){
    const rect=await vote.boundingBox();assert.ok(rect.width>=48&&rect.height>=48);
   }
   if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS)await page.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/music-'+width+'.png'});
   assert.equal(await q.evaluate(d=>d.getBoundingClientRect().width<=innerWidth),true);
   await q.getByRole('button',{name:'Back to Voting'}).click();
   const voting=f.getByRole('region',{name:'Voting',exact:true});
   await voting.getByRole('button',{name:/Music votes/}).waitFor();
   await voting.getByRole('link',{name:/Guild Council/}).waitFor();
   await voting.getByRole('button',{name:/App change ballots/}).waitFor();
   await launcher.click();
   const play=player.getByRole('button',{name:'Play Synthetic Lantern'});
   await play.click();
   await page.waitForFunction(()=>document.querySelector('#cw-radio-station-panel-v1 audio')?.getAttribute('src')?.startsWith('blob:'));
   await player.getByRole('button',{name:'Review in Anarchadia'}).click();
   const veto=q.getByRole('button',{name:'Veto Synthetic Lantern for my playlist'});
   await veto.click();
   await q.getByText('Kept off your playlist',{exact:true}).waitFor();
   await q.getByRole('button',{name:'Back to Voting'}).click();
   await launcher.click();
   await player.getByText('Your playlist is empty.').waitFor();
   assert.equal(await player.locator('audio').getAttribute('src'),null);
   assert.deepEqual(musicNetwork,[]);
   await player.getByRole('button',{name:'Close'}).click();
   const portal=f.getByRole('link',{name:/Guild Council/});
   await portal.click();
   const council=f.getByRole('dialog',{name:'Guild Council'});
   await council.getByRole('button',{name:'Votes',exact:true}).waitFor();
   await council.getByRole('button',{name:'Contributions',exact:true}).click();
   await council.getByRole('heading',{name:'Completed-work verification'}).waitFor();
   assert.equal(await council.getByRole('heading',{name:'Open and recent votes'}).count(),0);
   await council.getByRole('button',{name:'Close',exact:true}).click();
   await page.getByRole('button',{name:'Find nearby Guilds'}).click();
   await page.getByRole('button',{name:'Guild Council and votes'}).click();
   const drawerCouncil=page.getByRole('dialog',{name:'Guild Council'});
   await drawerCouncil.getByRole('button',{name:'Votes',exact:true}).waitFor();
   await drawerCouncil.getByRole('button',{name:'Close',exact:true}).click();
   assert.deepEqual(councilWrites,[]);
   console.log('PASS native Voting Hall and installed drawer open scoped Council at '+width+'px, no real network writes');
   console.log('PASS player → Anarchadia, local WAV Pending → Add → play → Veto → empty at '+width+'px; zero external music requests');
  }finally{await c.close()}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
