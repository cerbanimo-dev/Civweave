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
