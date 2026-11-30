(()=>{
'use strict';
const VERSION='1.0.14-working-campus-home-relocation-v441-single-owner';
const BROWSER_PACK_IMPORT_SRC='/app/local-ai/browser-pack-pwa-import-v1.js?v=1.3.2-premier-incremental-handoff';
const PERSISTENT_ACTIONS_SRC='/app/persistent-shell-actions-v1.js?v=1.2.0-essential-guild-map-actions';
if(globalThis.CivweaveHomeRelocationV441?.version===VERSION)return;
const isCivweave=()=>String(document.documentElement?.dataset?.civweaveSystemRoute||document.documentElement?.dataset?.civweaveSystem||'').toLowerCase()==='civweave';
if(!isCivweave())return;
let persistentActionsLoading=false;

function ensureBrowserPackPwaImport(){if(globalThis.CivweaveBrowserPackPwaImportV1?.ensureBridge&&globalThis.CivweaveBrowserPackPwaImportV1?.version?.startsWith?.('1.3.2-'))return true;const target=new URL(BROWSER_PACK_IMPORT_SRC,location.href).href;if([...document.scripts].some(script=>script.src===target))return false;const script=document.createElement('script');script.src=BROWSER_PACK_IMPORT_SRC;script.async=false;script.dataset.cwV441BrowserPackImport='';(document.head||document.documentElement).append(script);return true}
function ensurePersistentActions(){
  const api=globalThis.CivweavePersistentShellActionsV1;
  if(api?.ensureMounted){api.ensureMounted();return true}
  const existing=[...document.scripts].find(script=>String(script.src||'').includes('/app/persistent-shell-actions-v1.js'));
  if(existing||persistentActionsLoading){setTimeout(()=>globalThis.CivweavePersistentShellActionsV1?.ensureMounted?.(),120);return false}
  persistentActionsLoading=true;
  const script=document.createElement('script');script.src=PERSISTENT_ACTIONS_SRC;script.async=false;script.dataset.cwV441PersistentActions='';
  script.onload=()=>{persistentActionsLoading=false;globalThis.CivweavePersistentShellActionsV1?.ensureMounted?.()};
  script.onerror=()=>{persistentActionsLoading=false};
  (document.head||document.documentElement).append(script);return false;
}
// Presentation belongs to the home menu, shared navigation, and Settings owners.
// This caller only prepares the existing import handoff and shared action runtime.
function maintain(){if(!isCivweave())return;ensureBrowserPackPwaImport();ensurePersistentActions()}
function boot(){maintain()}
addEventListener('pageshow',maintain);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
globalThis.CivweaveHomeRelocationV441=Object.freeze({version:VERSION,ensureBrowserPackPwaImport,ensurePersistentActions,maintain});
})();