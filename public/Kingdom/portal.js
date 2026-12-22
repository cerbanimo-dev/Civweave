'use strict';
const install=document.getElementById('install'),offline=document.getElementById('offline-status');
let prompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event;install.hidden=false;});
install.onclick=async()=>{if(!prompt)return;const p=prompt;prompt=null;install.hidden=true;await p.prompt();};
window.addEventListener('appinstalled',()=>{install.hidden=true;prompt=null;});
if('serviceWorker' in navigator&&isSecureContext){
 navigator.serviceWorker.register('./sw.js',{scope:'/Kingdom/'}).then(async reg=>{
  if(!reg.active){const worker=reg.installing||reg.waiting;if(!worker)throw Error('No Kingdom worker');await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{worker.removeEventListener('statechange',check);reject(Error('Offline setup taking longer than expected'));},20000);function check(){if(!['activated','redundant'].includes(worker.state))return;clearTimeout(timer);worker.removeEventListener('statechange',check);worker.state==='activated'?resolve():reject(Error('Offline setup failed'));}worker.addEventListener('statechange',check);check();});}
  const keys=await caches.keys();let ready=false;for(const key of keys.filter(k=>k.startsWith('kingdom-pwa-shell-'))){const cache=await caches.open(key);if(await cache.match('/Kingdom/')&&await cache.match('/Kingdom/research/')&&await cache.match('/Kingdom/community.html'))ready=true;}
  if(!ready)throw Error('Offline shell unavailable');offline.textContent='Offline workspace ready. Shared Fellowship still requires a connection.';
 }).catch(()=>{offline.textContent='Offline setup unavailable. Keep a connection until setup succeeds.';});
}else offline.textContent='Offline installation requires HTTPS or a loopback development server.';
const local=url=>url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname);
document.getElementById('connect').onsubmit=event=>{
 event.preventDefault();try{const url=new URL(document.getElementById('server').value.trim());if((url.protocol!=='https:'&&!local(url))||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Enter a trusted HTTPS origin or desktop loopback address, without a path or credentials.');location.assign(url.origin+'/');}catch(e){document.getElementById('connect-status').textContent=e.message;}
};
if(local(location)){document.getElementById('desktop-download').hidden=true;document.getElementById('server').value=location.origin;document.getElementById('guild-setup').href='https://civweave.cc/app/index.html#mobile-guild-create';}

// A missing Pages asset can return index.html with status 200. Never offer
// the response to Android until the bytes match the approved build.
const download=document.getElementById('android-download');
if(download&&new URL(download.href).origin===location.origin){
 const status=document.getElementById('apk-status');
 const expected=document.getElementById('apk-digest').textContent.trim();
 const name=new URL(download.href).pathname.split('/').pop();
 async function readPart(path){
  const res=await fetch(path+'?build='+expected.slice(0,16),{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(120000)});
  if(!res.ok||/text\/html/i.test(res.headers.get('content-type')||''))throw Error('Missing binary');
  return res.blob();
 }
 async function verify(blob){
  const bytes=await blob.arrayBuffer();
  if(bytes.byteLength<4||new DataView(bytes).getUint32(0)!==0x504b0304)throw Error('Invalid APK');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==expected)throw Error('Wrong build');
  return new Blob([blob],{type:'application/vnd.android.package-archive'});
 }
 download.onclick=async event=>{
  event.preventDefault();
  if(download.hasAttribute('aria-busy'))return;
  download.setAttribute('aria-busy','true');
  status.textContent='Downloading and verifying the Android app…';
  try{
   let file;
   try{file=await verify(await readPart(download.href));}
   catch{
    status.textContent='Checking alternate download…';
    file=await verify(new Blob(await Promise.all([1,2,3,4].map(i=>readPart(download.href+'.'+i+'.bin')))));
   }
   const a=document.createElement('a');
   a.href=URL.createObjectURL(file);a.download=name;a.textContent='Save verified APK';
   status.replaceChildren('Verified. If the download did not start, ',a);
   a.click();
   setTimeout(()=>{URL.revokeObjectURL(a.href);if(a.isConnected)status.textContent='For another copy, use Download Android APK.';},120000);
  }catch{
   status.textContent='No file saved. Could not verify the Android app. Reconnect and retry in your browser.';
  }finally{download.removeAttribute('aria-busy');}
 };
}
