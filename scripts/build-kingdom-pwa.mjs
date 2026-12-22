#!/usr/bin/env node
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..'),m4=join(repo,'pocket-scribe/m4');
// Preserve the exact tested APK from Android CI, without rebuilding or re-signing it.
const androidApk='Kingdom-Research-Companion-v0.7.6-Sermon-Studio.apk';
const androidDigest='5089b83babbaa3e1b08f01c7176df4b7f97bae40fcf2e604495403e610482e8e';
const listAssets=(dir,prefix='')=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?listAssets(join(dir,e.name),prefix+e.name+'/'):[prefix+e.name]).sort();
function run(cmd,args,cwd){const result=spawnSync(cmd,args,{cwd,stdio:'inherit'});if(result.status!==0)throw Error(cmd+' failed: '+(result.error?.message||result.status));}
export function buildKingdom(output){
 const dest=resolve(output),tmp=mkdtempSync(join(tmpdir(),'kingdom-build-'));
 try{
  mkdirSync(dest,{recursive:true});cpSync(join(repo,'public/Kingdom'),dest,{recursive:true});
  for(const name of ['appearance.js','appearance.css'])cpSync(join(m4,'workshop-v1',name),join(dest,name));
  cpSync(join(m4,'community-v1/store.cjs'),join(dest,'community-store.js'));
  cpSync(join(m4,'community-v1/ui.js'),join(dest,'community-ui.js'));
  let researchSource;{
   const scratch=join(tmp,'pocket-scribe/m4');mkdirSync(scratch,{recursive:true});
   // Only source reconstruction inputs, not generated workspace or other packages.
   const names=['source.tar.gz','import-fix-0.4.1.tar.gz','qwen-runtime-fix-0.4.2.diff.xz','offline-setup-0.4.3.tar.gz','download-buttons-0.4.4.tar.gz','kingdom-v4-source.html.gz.b64','kingdom-v050-integrate.py','kingdom-v051-fix.py.gz.b64','kingdom-v052-optimized-cpu.py','kingdom-v053-kleidiai.py','kingdom-v054-snapdragon.py','kingdom-v060-conversation-research.tar.gz.b64','kingdom-v061-tool-routing.tar.gz.b64','kingdom-v070-integrity-overlay.tar.gz.b64','kingdom-v071-speech-concordance.patch.xz.b64','kingdom-v072-gospel-parallels.patch.xz.b64','kingdom-v073-sblgnt-inline.py','kingdom-v074-strong-patch.part1','kingdom-v074-strong-patch.part2','kingdom-v074-strong-patch.part3','kingdom-v074-strong-patch.part4','kingdom-v075-apply.py','reconstruct-kingdom.sh','community-v1','workshop-v1'];
   for(const name of names)cpSync(join(m4,name),join(scratch,name),{recursive:true});
   run('bash',['pocket-scribe/m4/reconstruct-kingdom.sh'],tmp);
   researchSource=join(scratch,'workspace/android/app/src/main/assets');
  }
  run('python',[join(m4,'browser-v1/install.py'),resolve(researchSource),join(dest,'research')],repo);
  const assets=listAssets(dest).filter(x=>!x.includes('.apk.')&&!['sw.js','kingdom-desktop-server.zip','web-manifest.json',androidApk].includes(x));
  const urls=['/Kingdom/',...assets.map(x=>'/Kingdom/'+x),'/Kingdom/research/'];
  const version=createHash('sha256');for(const name of assets){version.update(name);version.update(readFileSync(join(dest,name)));}
  const cache='kingdom-pwa-shell-'+version.digest('hex').slice(0,16);
  writeFileSync(join(dest,'sw.js'),`'use strict';\nconst CACHE=${JSON.stringify(cache)}, ASSETS=${JSON.stringify(urls)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload',credentials:'omit'}))))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('kingdom-pwa-shell-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==self.location.origin||u.search||!ASSETS.includes(u.pathname))return;event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(u.pathname)||fetch(event.request);})());});\n`);
  const server=join(tmp,'Kingdom-Desktop-Server');mkdirSync(server,{recursive:true});
  for(const name of ['server.cjs','app.js','index.html','outbox.js','sw.js','federation.cjs','cross-agreement.cjs','federation-worker.cjs','package.json','README.md'])cpSync(join(m4,'community-v1/shared',name),join(server,name));
  cpSync(join(dest,'server-setup.txt'),join(server,'SETUP.txt'));
  const sharedIndex=join(server,'index.html');writeFileSync(sharedIndex,readFileSync(sharedIndex,'utf8').replace('<main>','<main><p><a href="/Kingdom/">Kingdom home &amp; Research Companion</a></p>'));
  cpSync(dest,join(server,'web'),{recursive:true,filter:p=>!p.endsWith('kingdom-desktop-server.zip')&&!p.includes('.apk.')&&!p.endsWith(androidApk)});
  // Desktop users download the optional APK from the canonical portal; neither the ZIP nor its offline shell carries the APK.
  const desktopPortal=join(server,'web','index.html');
  writeFileSync(desktopPortal,readFileSync(desktopPortal,'utf8').replace('href="./'+androidApk+'" download','href="https://civweave.cc/Kingdom/'+androidApk+'"'));
  // The local server serves only this explicit static asset allowlist.
  writeFileSync(join(server,'web-manifest.json'),JSON.stringify([...assets,'sw.js']));
  const zip=join(dest,'kingdom-desktop-server.zip');rmSync(zip,{force:true});run('zip',['-q','-r',zip,'Kingdom-Desktop-Server'],tmp);
  const apk=Buffer.concat([1,2,3,4].map(n=>readFileSync(join(m4,'distribution',androidApk+'.part'+n))));
  if(apk.length!==21350899||createHash('sha256').update(apk).digest('hex')!==androidDigest)throw Error('Kingdom tested Android APK checksum mismatch');
  writeFileSync(join(dest,androidApk),apk);
  for(const n of [1,2,3,4])cpSync(join(m4,'distribution',androidApk+'.part'+n),join(dest,androidApk+'.'+n+'.bin'));
  console.log('Kingdom PWA and desktop server packaged:',relative(repo,dest),assets.length,'assets');
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))buildKingdom(process.argv[2]||join(repo,'.cloudflare-pages/Kingdom'));
