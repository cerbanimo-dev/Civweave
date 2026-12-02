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
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file));
 }catch{res.end('unavailable');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const guildOrigin='https://synthetic-guild.test',id='fictional-node',userId='fictional-sender';
const row=(n,title,pathTitle,senderUserId,recipientUserId)=>({id:'guild-task:'+n.repeat(64),schema:'civweave.guild-quest-task.v1',guildId:id,nodeId:id,senderUserId,recipientUserId,title,pathTitle,questTitle:'Fictional Quest',publicationId:'guild-quest:'+'0'.repeat(64),revision:1,sourceRevision:1,status:'pending',updatedAt:'2026-12-02T10:00:00Z'});
const rows=[row('1','Pack a lantern','Work',userId,'receiver'),row('2','Read the map','Learning',userId,'receiver'),row('3','Incoming task','Work','other',userId)];
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CIVWEAVE_CHROMIUM?{executablePath:process.env.CIVWEAVE_CHROMIUM}:{})});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:740},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  try{
   const writes=[];
   await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/api/hub-map-nodes')return route.fulfill({json:{ok:true,schema:'civweave.hub-map-directory.v1',nodes:[{id,displayName:'Fictional Guild',publicOrigin:guildOrigin}]}});
    if(url.origin===guildOrigin&&url.pathname.startsWith('/api/node/quests')){
     if(route.request().method()!=='GET'){writes.push(route.request().method());return route.abort();}
     return route.fulfill({json:{ok:true,nodeId:id,guildId:id,quests:[],tasks:rows,nextCursor:null}});
    }
    if(url.pathname==='/app/host-node-session-v1.js')return route.fulfill({contentType:'application/javascript',body:`globalThis.CivweaveHostNodeSessionV1={sessionFor:n=>n===${JSON.stringify(id)}&&sessionStorage.getItem('test-signout')!=='1'?${JSON.stringify({nodeId:id,origin:guildOrigin,userId,seatClass:'guildkeeper',token:'test-only'})}:null,ensureSelected:async()=>null,selectedOrigin:()=>${JSON.stringify(guildOrigin)}}`});
    return url.origin===origin?route.continue():route.abort();
   });
   await context.addInitScript(({id,guildOrigin})=>{localStorage.setItem('civweave.host-node.selection.v1',JSON.stringify({id,nodeId:id,origin:guildOrigin,publicOrigin:guildOrigin,displayName:'Fictional Guild'}));},{id,guildOrigin});
   const p=await context.newPage();p.setDefaultTimeout(7500);
   const modal=p.getByRole('dialog',{name:'Organize'});
   await p.goto(origin+'/app/family-guardian-v1.html');
   await p.getByRole('link',{name:'Organize my plan'}).click();
   await modal.waitFor();
   for(const state of ['Later','Soon','Now'])await modal.locator('.cw-lane-key').getByText(state,{exact:true}).waitFor();
   assert.equal(await modal.locator('[data-lane=tasks] .cw-lane-count').textContent(),'0');
   await modal.getByRole('textbox',{name:'Add task',exact:true}).fill('Pack bag');
   await modal.locator('[data-lane=tasks]').getByRole('button',{name:'+ Add'}).click();
   await modal.getByRole('textbox',{name:'Add learning',exact:true}).fill('Read five pages');
   await modal.locator('[data-lane=learning]').getByRole('button',{name:'+ Add'}).click();
   const task=modal.locator('article').filter({hasText:'Pack bag'});
   await task.getByRole('button',{name:/Later priority/}).tap();
   await task.getByRole('button',{name:/Soon priority/}).tap();
   assert.equal(await task.getAttribute('data-priority'),'now');
   const priority=await task.getByRole('button',{name:/Now priority/}).boundingBox();
   assert.ok(priority.width>=48&&priority.height>=48);
   const grab=task.getByRole('button',{name:'Move Pack bag'}),target=modal.getByRole('region',{name:'Learning'}).getByRole('heading',{name:'Learning',exact:true});
   const a=await grab.boundingBox(),b=await target.boundingBox();
   assert.ok(a&&b);
   const cdp=await context.newCDPSession(p);
   const x=a.x+a.width/2,y=a.y+a.height/2,dx=b.x+b.width/2,dy=b.y+b.height/2;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(dx-x)*i/8,y:y+(dy-y)*i/8}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await modal.locator('[data-lane=learning]').getByRole('heading',{name:'Pack bag'}).waitFor();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.CIVWEAVE_VISUAL_SCREENSHOTS)await p.screenshot({path:process.env.CIVWEAVE_VISUAL_SCREENSHOTS+'/organize-'+width+'.png'});
   await p.reload();
   await modal.locator('[data-lane=learning]').getByRole('heading',{name:'Pack bag'}).waitFor();
   assert.equal(await task.getAttribute('data-priority'),'now');
   await p.goto(origin+'/app/civweave-guild-quest-v1.html?guild='+id+'&view=tasks');
   const open=p.getByRole('button',{name:'Organize my sent Guild tasks'});
   await open.click();
   await modal.getByRole('heading',{name:'Pack a lantern'}).waitFor();
   assert.equal(await modal.getByText('Incoming task',{exact:true}).count(),0,'incoming request is outside the Sent organizer');
   assert.equal(await modal.locator('[data-lane=learning]').getByRole('heading',{name:'Read the map'}).count(),1);
   await modal.getByRole('button',{name:'Move Pack a lantern'}).tap();
   const moveTo=modal.getByRole('button',{name:/Move to Learning.*Pack a lantern/});
   await moveTo.getByText('Learning',{exact:true}).waitFor();
   await moveTo.press('Enter');
   await modal.locator('[data-lane=learning]').getByRole('heading',{name:'Pack a lantern'}).waitFor();
   assert.deepEqual(writes,[],'editing the layout must not send Guild writes');
   await p.evaluate(()=>{sessionStorage.setItem('test-signout','1');dispatchEvent(new Event('civweave:capacity-session-cleared'));});
   await modal.waitFor({state:'hidden'});
   console.log('PASS family and Sent Guild organizers at '+width+'px, touch drag and keyboard alternative, retained priority, no remote writes');
  }finally{await context.close()}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
