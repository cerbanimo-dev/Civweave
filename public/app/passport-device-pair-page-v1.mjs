import {mountPairingPilot} from './passport-device-pilot-v1.mjs';
const actions=new Set(['claim','receiving-challenge','redeem','authenticate/begin','authenticate/finish']);
function selection(){
 const u=new URL(document.getElementById('authority').value.trim()),node=document.getElementById('node').value.trim();
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||!/^[a-z0-9-]{1,120}$/.test(node))throw Error('Enter the exact trusted HTTPS authority origin and node ID.');
 return {origin:u.origin,node,cloud:/^civweave-node-cloud\./i.test(u.hostname)};
}
const getAccount=async()=>{
 const s=selection();
 return {host:()=>s.origin,nodeId:()=>s.node,pairingDevice:async(action,payload)=>{
  if(!actions.has(action))throw Error('Invalid receiving-device action');
  const current=selection();if(current.origin!==s.origin||current.node!==s.node)throw Error('Authority changed; start again.');
  const path=(s.cloud?'/n/':'/nodes/')+encodeURIComponent(s.node)+'/api/account/passport-device/'+action;
  const r=await fetch(new URL(path,s.origin),{method:'POST',cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{'content-type':'application/json','x-civweave-node-id':s.node},body:JSON.stringify(payload)});
  const p=await r.json().catch(()=>({}));if(!r.ok||p.ok===false)throw Error(p.error||'Authority returned HTTP '+r.status);return p;
 }};
};
mountPairingPilot(document.getElementById('pairing'),getAccount,{receiverOnly:true});
