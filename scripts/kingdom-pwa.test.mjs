import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {buildKingdom} from './build-kingdom-pwa.mjs';
test('Kingdom PWA builds from canonical source and packaged desktop server serves exact offline shell',async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'kingdom-pwa-test-'));let server;
 try{
  const output=join(tmp,'Kingdom');buildKingdom(output);
  const apkName='Kingdom-Research-Companion-v0.7.6-Sermon-Studio.apk';
  const hostedHtml=readFileSync(join(output,'index.html'),'utf8');
  assert.match(hostedHtml,new RegExp('id="android-download" href="\\./'+apkName.replaceAll('.','\\.')+'" download'));
  const apk=readFileSync(join(output,apkName));assert.equal(apk.length,21350899);assert.equal(createHash('sha256').update(apk).digest('hex'),'5089b83babbaa3e1b08f01c7176df4b7f97bae40fcf2e604495403e610482e8e');
  const parts=[1,2,3,4].map(i=>readFileSync(join(output,apkName+"."+i+".bin")));
  assert.equal(Buffer.compare(Buffer.concat(parts),apk),0);
  const manifest=JSON.parse(readFileSync(join(output,'manifest.webmanifest'),'utf8'));assert.equal(manifest.scope,'/Kingdom/');assert.equal(manifest.start_url,'/Kingdom/');assert.equal(manifest.display,'standalone');
  const zip=join(output,'kingdom-desktop-server.zip');assert.equal(spawnSync('unzip',['-q',zip,'-d',tmp]).status,0);
  const packageRoot=join(tmp,'Kingdom-Desktop-Server'),require=createRequire(import.meta.url),{createApp}=require(join(packageRoot,'server.cjs')),webFiles=JSON.parse(readFileSync(join(packageRoot,'web-manifest.json'),'utf8'));
  server=createApp({dbPath:join(tmp,'test.sqlite'),origin:'http://127.0.0.1:8787',webRoot:join(packageRoot,'web'),webFiles});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const get=path=>fetch(base+path);
  const page=await get('/Kingdom/');assert.equal(page.status,200);const html=await page.text();assert.match(html,/Kingdom of Heaven — Watertown/);
  const androidDownload=html.match(/<a[^>]+id="android-download"[^>]+href="([^"]+)"[^>]*>([^<]+)<\/a>/);
  assert.ok(androidDownload,'Android APK download is missing from the portal');assert.equal(androidDownload[1],'https://civweave.cc/Kingdom/'+apkName);assert.match(androidDownload[2],/Android APK.*0\.7\.6/i);
  assert.ok(!webFiles.includes(apkName));assert.equal((await get('/Kingdom/'+apkName)).status,404);
  assert.ok(!webFiles.some(x=>x.includes(".apk.")));
  const research=await get('/Kingdom/research/');assert.equal(research.status,200);assert.match(await research.text(),/research-api\.js/);
  const worker=await get('/Kingdom/sw.js');assert.equal(worker.status,200);const source=await worker.text(),urls=JSON.parse(source.match(/ASSETS=(\[[^\n]+?\]);/)[1]);
  assert.ok(urls.includes('/Kingdom/research/')&&urls.includes('/Kingdom/community.html'));assert.ok(urls.every(path=>path.startsWith('/Kingdom/')&&!path.includes('/api/')&&!path.endsWith('.zip')&&!path.endsWith('.apk')));
  for(const path of urls){const r=await get(path);assert.equal(r.status,200,path);assert.ok((await r.arrayBuffer()).byteLength>0,path);}
  const app=await get('/Kingdom/research/app.js');assert.match(await app.text(),/KingdomBrowserAPI\.request/);
  assert.equal((await get('/api/snapshot')).status,401);assert.equal((await get('/Kingdom/web-manifest.json')).status,404);assert.equal((await get('/Kingdom/unknown.js')).status,404);
  const local=await get('/Kingdom/community-store.js');assert.equal(await local.text(),readFileSync(new URL('../pocket-scribe/m4/community-v1/store.cjs',import.meta.url),'utf8'));
 }finally{if(server?.listening)await new Promise(r=>server.close(r));rmSync(tmp,{recursive:true,force:true});}
});
