import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const publicRoot=fileURLToPath(new URL('../public/',import.meta.url));
const scripts=['guide-chat-surface-v350.js','shared-chat-face-icons-v255.js','saved-chat-store-v295.js','saved-chat-ui-v295.js','mobile-ai-hardening-v302.js','mobile-chat-visual-viewport-v1.js'];
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/fixture'){
      res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+scripts.map(src=>`<script defer src="/app/${src}"></script>`).join(''));return;
    }
    const file=resolve(publicRoot,'.'+path);
    if(!file.startsWith(publicRoot.endsWith(sep)?publicRoot:publicRoot+sep))throw Error('outside fixture');
    const contentType=file.endsWith('.webp')?'image/webp':'application/javascript';
    res.writeHead(200,{'content-type':contentType}).end(await readFile(file));
  }catch{if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes)});
const origin='http://127.0.0.1:'+server.address().port;
const executablePath=process.env.CIVWEAVE_CHROMIUM;
const logSelector='#cw-persistent-guide-chat-v215 [data-log]';
let browser;
try{
  browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
  for(const width of [320,390]){
    const context=await browser.newContext({viewport:{width,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      await context.addInitScript(()=>{
        const key='civweave.guide-thread.v350.civweave';
        const row=(i,prefix='first')=>({id:`${prefix}-${i}`,guide:'civweave',role:i%2?'assistant':'user',text:`${prefix} line ${i}: `+'a readable transcript line. '.repeat(6)});
        const seed={messages:Array.from({length:32},(_,i)=>row(i))};
        localStorage.setItem(key,JSON.stringify(seed));
        window.readingFixture={key,row,save:messages=>localStorage.setItem(key,JSON.stringify({messages})),read:()=>JSON.parse(localStorage.getItem(key)).messages};
      });
      const page=await context.newPage();
      page.setDefaultTimeout(7000);
      await page.goto(origin+'/fixture');
      await page.locator('#cwp215-launcher').click();
      const log=page.locator(logSelector),latest=page.getByRole('button',{name:'Jump to latest message'});
      await log.locator('article').last().waitFor();
      const metrics=()=>log.evaluate(el=>{
        const top=el.getBoundingClientRect().top, row=[...el.querySelectorAll('article')].find(node=>node.getBoundingClientRect().bottom>top);
        return {tail:el.scrollHeight-el.clientHeight-el.scrollTop,top:el.scrollTop,id:row?.dataset.messageId,offset:row?.getBoundingClientRect().top-top};
      });
      const near=async()=>assert.ok((await metrics()).tail<=1,'following should show the tail');
      const anchored=async old=>{const after=await metrics();assert.equal(after.id,old.id);assert.ok(Math.abs(after.offset-old.offset)<=2);};
      await near();
      await log.evaluate(el=>{el.scrollTop=470});
      const reader=await metrics();
      await latest.waitFor();
      const target=await latest.boundingBox();
      assert.ok(target.width>=44&&target.height>=44,'latest is a large touch target');
      await page.evaluate(()=>{
        const {read,save,row}=readingFixture,messages=read();
        messages.unshift(row(99,'prepend'));messages.push({...row(32),role:'assistant',pending:true});save(messages);
        CivweaveGuideChatSurfaceV350.render();
      });
      await anchored(reader);
      await page.evaluate(()=>CivweaveGuideChatSurfaceV350.paintStream('civweave','Growing reply. '.repeat(80)));
      await log.getByText(/^Growing reply/).waitFor({state:'attached'});
      await anchored(reader);
      await latest.press('Enter');
      assert.equal(await log.evaluate(el=>el===document.activeElement),true,'keyboard focus should land on the transcript');
      await near();
      assert.equal(await latest.isVisible(),false);
      await page.evaluate(()=>CivweaveGuideChatSurfaceV350.paintStream('civweave','Growing again. '.repeat(100)));
      await near();
      await page.setViewportSize({width,height:420});
      await page.waitForFunction(sel=>{const el=document.querySelector(sel);return el.scrollHeight-el.clientHeight-el.scrollTop<=1},logSelector);
      await page.setViewportSize({width,height:740});
      await log.evaluate(el=>{el.scrollTop=450});
      const beforeSwitch=await metrics();
      const first=await page.evaluate(()=>CivweaveSavedChatStoreV295.ensure('civweave').state.activeId);
      await page.locator('[data-cw295-manager-toggle]').click();
      await page.getByRole('button',{name:'New chat with Weaveling'}).click();
      assert.equal(await latest.isVisible(),false);
      await page.locator('[data-cw295-manager-toggle]').click();
      await page.locator(`[data-cw295-chat="${first}"]`).click();
      await anchored(beforeSwitch);
      await page.getByRole('button',{name:'Close chat',exact:true}).click();
      await page.locator('#cwp215-launcher').click();
      await anchored(beforeSwitch);
      console.log(`${width}px: opening tail, prepend/stream preserves reading position, keyboard jump, short viewport, saved chat, and close/reopen pass.`);
    }finally{await context.close()}
  }
}finally{await browser?.close();server.close()}
