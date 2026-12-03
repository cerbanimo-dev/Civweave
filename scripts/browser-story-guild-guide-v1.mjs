import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright';
import {executeGuildQuestAction,guildQuestAction} from '../cloudflare/mobile-guild-edge/src/guild-quest-publications-v1.mjs';

const root=resolve('public'),mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg'};
const server=createServer(async (req,res)=>{
 try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const file=resolve(root,'.'+p);
  if(!file.startsWith(root+'/'))throw Error('outside test site');
  const body=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const guildOrigin='https://lantern-guild.test',nodeId='lantern-fixture',name='Lantern Test Guild';
const guild={id:nodeId,nodeId,name,displayName:name,origin:guildOrigin,publicOrigin:guildOrigin};
const author='lantern-author',reader='lantern-guest',outsider='lantern-other';
const story='A stair has collapsed inside a lantern tower. A blue cloth tied to a railing marks a way around it.\n\nHOST: Find the blue cloth before the lantern goes out.\nGUEST: I can see the cloth from the doorway.\nPRIVATE SOURCE NOTE';
const privateTitle='The Lantern Tower: the Keeper is a mirror';
const sharedTitle='Lantern Tower scene';
const excerpt='A blue cloth tied to a railing marks a way around the stairs.';
const prompt='Write one sentence that makes the safe path visible from the doorway.';
const feedback='The cloth hangs at eye level where the intact path turns left.';
let browser;
function isolatedService(){
 const rows=new Map();
 const storage={async get(k){return structuredClone(rows.get(k))},async put(k,v){rows.set(k,structuredClone(v))},async delete(k){rows.delete(k)},
  async list({prefix='',startAfter='',limit=Infinity}){return new Map([...rows.entries()].filter(([k])=>k.startsWith(prefix)&&k>startAfter).sort(([a],[b])=>a<b?-1:1).slice(0,limit))},async transaction(fn){return fn(this)}};
 return {rows,writes:[],execute:(userId,action,input)=>executeGuildQuestAction(storage,{nodeId,guildId:nodeId,userId},action,input,{isCurrentMember:id=>[author,reader,outsider].includes(id)})};
}
async function device(width,userId,service,{unsupported=false}={}){
 const c=await browser.newContext({viewport:{width,height:720},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
 await c.addInitScript(({guild,userId})=>{
  localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify(guild));
  sessionStorage.setItem('civweave.host-capacity.sessions.v1',JSON.stringify({[guild.nodeId]:{nodeId:guild.nodeId,userId,token:'synthetic-'+userId,origin:guild.origin}}));
 },{guild,userId});
 await c.route('**/*',async route=>{
  const url=new URL(route.request().url()),p=url.pathname,method=route.request().method();
  const finish=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,x-civweave-node-id'}});
  if(p==='/api/hub-map-nodes')return finish({ok:true,schema:'civweave.hub-map-directory.v1',nodes:[guild]});
  if(url.origin===origin)return route.continue();
  if(url.origin!==guildOrigin)return route.abort();
  if(method==='OPTIONS')return finish({});
  if(!p.startsWith('/api/node/quests'))return finish({},404);
  assert.equal(route.request().headers().authorization,'Bearer synthetic-'+userId);
  if(unsupported&&p.endsWith('/tasks/creative'))return finish({ok:false,error:'Unsupported'},404);
  const body=route.request().postDataJSON()??{};
  if(method==='POST')service.writes.push({userId,p,body});
  try{const spec=guildQuestAction(new Request(url,{method}));return finish(await service.execute(userId,spec.action,{...body,...spec.input}))}
  catch(error){return finish({ok:false,error:error.message},error.status||500)}
 });
 const page=await c.newPage();page.setDefaultTimeout(9000);return {page,c};
}
async function approve(page){
 await page.goto(origin+'/creator-suite/story.html');
 await page.locator('#title').fill(privateTitle);
 await page.locator('#manuscript').fill(story);await page.locator('#rights').selectOption('owned');
 await page.getByRole('button',{name:'Save pages'}).tap();await page.locator('#setting').fill('Lantern Tower');
 await page.getByRole('button',{name:'Review draft'}).tap();await page.getByRole('button',{name:'Approve scene'}).tap();
 assert.equal(await page.getByRole('button',{name:/World Locked/}).isDisabled(),true);
 await page.locator('#play-next').tap();await page.getByRole('button',{name:/Enter stage/}).tap();
 await page.getByRole('button',{name:/Next cue/}).tap();await page.locator('#guild-start').tap();
}
try{
 browser=await chromium.launch({headless:true,...(process.env.CIVWEAVE_CHROMIUM?{executablePath:process.env.CIVWEAVE_CHROMIUM}:{})});
 for(const w of [320,390]){
  const service=isolatedService(),a=await device(w,author,service),b=await device(w,reader,service),o=await device(w,outsider,service);
  try{
   const p=a.page,q=b.page,u=o.page;
   await approve(p);await p.locator('#guild-guide-connect').tap();
   await p.locator('#guild-recipient').fill(reader);
   await p.locator('#guild-excerpt').fill(excerpt);await p.locator('#guild-prompt').fill(prompt);
   await p.getByRole('button',{name:/Review request/}).tap();
   const review=p.locator('[data-guide-stage="review"]'), title=review.getByLabel('Shared title',{exact:true});
   assert.equal(await title.inputValue(),'Scene feedback');
   assert.doesNotMatch(await review.innerText(),/Keeper is a mirror/);
   assert.equal(await p.locator('#guild-recipient-label').count(),0);
   await title.fill(sharedTitle);
   assert.equal(await title.inputValue(),sharedTitle);
   assert.equal(await p.locator('#guild-review-content').textContent(),excerpt);
   assert.match(await p.locator('#guild-review-recipient').textContent(),new RegExp(reader));
   assert.equal(await p.locator('#guild-review-scope').textContent(),name);
   assert.equal(service.writes.length,0,'review must never send');
   assert.ok((await p.locator('#guild-send').boundingBox()).height>=44);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.locator('#guild-send').tap();await p.getByRole('heading',{name:'Waiting for feedback'}).waitFor();
   assert.equal(service.writes.length,1);
   assert.equal(service.writes[0].body.sceneTitle,sharedTitle);
   assert.equal(Object.hasOwn(service.writes[0].body,'recipientLabel'),false);
   assert.doesNotMatch(JSON.stringify(service.writes),/PRIVATE SOURCE NOTE|Find the blue cloth before|Keeper is a mirror/);
   assert.match(await p.evaluate(()=>localStorage.getItem('civweave.story-path.v1')),/Keeper is a mirror/);
   assert.equal((await service.execute(author,'list',{})).quests.length,0);
   const inbox=origin+'/app/civweave-guild-quest-v1.html?tasks=1&guild='+nodeId;
   await u.goto(inbox);await u.getByText('All clear',{exact:true}).waitFor();
   assert.equal(await u.getByText(excerpt,{exact:true}).count(),0);
   await q.goto(inbox);await q.getByText(excerpt,{exact:true}).waitFor();
   await q.getByText('Scene feedback · '+sharedTitle,{exact:true}).waitFor();
   assert.doesNotMatch(await q.locator('[data-guild-tasks]').innerText(),/Keeper is a mirror/);
   await q.getByRole('button',{name:/Write feedback/}).tap();
   await q.getByRole('button',{name:'Send feedback',exact:true}).tap();
   await q.getByText('Write one line of feedback first.',{exact:true}).waitFor();
   assert.equal(service.writes.length,1,'no status-only completion');
   await q.locator('[data-creative-feedback]').fill(feedback);await q.getByRole('button',{name:'Send feedback',exact:true}).tap();
   await q.getByText('Feedback sent. The creator can read it in this request.').waitFor();
   assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.reload();await p.locator('#guild-resume').tap();await p.getByRole('heading',{name:'Your feedback is here'}).waitFor();
   assert.equal(await p.locator('#guild-return-text').textContent(),feedback);
   assert.match(await p.locator('#guild-return-author').textContent(),new RegExp(reader));
   await p.locator('#guild-read-done').tap();await p.getByRole('heading',{name:'World preview'}).waitFor();
   await p.reload();assert.equal(await p.getByRole('button',{name:/World Open/}).isEnabled(),true);
   const checkpoints=await p.evaluate(()=>localStorage.getItem('civweave.story-guild-guide.v1'));
   assert.doesNotMatch(checkpoints,/blue cloth|eye level|synthetic-/);
   assert.equal(JSON.parse(checkpoints)&&Object.values(JSON.parse(checkpoints))[0].complete,true);
   console.log('PASS Story Path → exact private share → credited reply → studio unlock at '+w+'px');
  }finally{await a.c.close();await b.c.close();await o.c.close()}
 }
 const service=isolatedService(),a=await device(390,author,service,{unsupported:true});
 try{
  await approve(a.page);await a.page.locator('#guild-guide-connect').tap();
  await a.page.getByText('This Guild server needs the creative review update. Your scene stays here.').waitFor();
  assert.equal(service.writes.length,0);
  await a.page.locator('#guild-guide-solo').tap();await a.page.getByRole('heading',{name:'World preview'}).waitFor();
  assert.equal(await a.page.evaluate(()=>localStorage.getItem('civweave.story-guild-guide.v1')),null);
  console.log('PASS older Guild blocks private writes; solo exit does not graduate');
 }finally{await a.c.close()}
}finally{await browser?.close();await new Promise(r=>server.close(r))}
