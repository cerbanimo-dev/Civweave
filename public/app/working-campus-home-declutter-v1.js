(()=>{
'use strict';

const VERSION='1.2.0-working-campus-home-menu-single-owner';
const STYLE_ID='cw-working-campus-home-declutter-v1-style';
const MENU_ID='cw-working-campus-home-menu-v1';
if(globalThis.CivweaveHomeDeclutterV1?.version===VERSION)return;
if(!['/app/working-campus-v156.html','/app/working-campus-v440.html'].includes(location.pathname))return;

let menu=null,brand=null,returnFocus=null;
const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
const q=(selector,root=document)=>root?.querySelector?.(selector)||null;

function installStyle(){
  let style=document.getElementById(STYLE_ID);
  if(style)return style;
  style=document.createElement('style');
  style.id=STYLE_ID;
  style.textContent=`
html[data-civweave-system-route="civweave"] body main.app>header.top,html[data-civweave-system="civweave"] body main.app>header.top{display:flex!important;grid-template:none!important;align-items:center!important;gap:0!important;padding:8px 10px!important;min-height:82px!important}
html[data-civweave-system-route="civweave"] body main.app>header.top>#brand-home,html[data-civweave-system="civweave"] body main.app>header.top>#brand-home{flex:1 1 auto!important;width:100%!important;min-width:0!important;padding:4px 68px 4px 0!important}
html body #cw-working-campus-guilds-v243,html body #cw-working-campus-map-v243,html body #cw-working-campus-downloads-v243,html body #cw-working-campus-node-v243,html body main.app>header.top>.mode-switch,html body main.app>header.top>#settings-button,html body main.app>header.top>#diagnostics-button,html body main.app>header.top>[data-cw160-review],html body main.app>header.top>[data-cw160-theme]{display:none!important}
#brand-home[data-cw-home-menu-launcher="true"]{cursor:pointer!important;border-radius:14px!important}#brand-home[data-cw-home-menu-launcher="true"]:focus-visible{outline:2px solid #8af5d2cc!important;outline-offset:3px!important}
.cw-home-menu-cue{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:36px;height:36px;border:1px solid #8af5d255;border-radius:999px;background:#8af5d20e;color:#e8fff8;font:900 19px/1 system-ui,sans-serif;pointer-events:none}
.cw-home-review-badge{position:absolute;right:39px;top:3px;display:grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#ffd06a;color:#17111f;font:900 11px/1 system-ui,sans-serif;box-shadow:0 2px 10px #0008;pointer-events:none}.cw-home-review-badge[hidden]{display:none!important}
#${MENU_ID}[hidden]{display:none!important}#${MENU_ID}{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:#020611c9;backdrop-filter:blur(10px);color:#f8f1df;font:14px/1.4 system-ui,sans-serif}
#${MENU_ID} .cw-home-menu-sheet{width:min(520px,100%);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid #8af5d25c;border-radius:20px;background:linear-gradient(155deg,#101b35,#081224);box-shadow:0 24px 70px #000c}#${MENU_ID} .cw-home-menu-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:18px 18px 14px;border-bottom:1px solid #ffffff18}#${MENU_ID} .cw-home-menu-head small{display:block;color:#8af5d2;font-size:10px;font-weight:900;letter-spacing:.12em}#${MENU_ID} .cw-home-menu-head h2{margin:3px 0 0;font:700 25px/1.08 Georgia,serif}#${MENU_ID} .cw-home-menu-close{width:42px;height:42px;flex:none;border:1px solid #ffffff2b;border-radius:12px;background:#ffffff0d;color:#fff;font-size:24px}
#${MENU_ID} .cw-home-menu-actions{display:grid;gap:9px;padding:14px}#${MENU_ID} .cw-home-menu-action{display:grid;gap:2px;width:100%;min-height:62px;padding:11px 13px;border:1px solid #ffffff22;border-radius:14px;background:#ffffff08;color:#fff;text-align:left;text-decoration:none}#${MENU_ID} .cw-home-menu-action:hover,#${MENU_ID} .cw-home-menu-action:focus-visible{border-color:#8af5d277;background:#8af5d210;outline:none}#${MENU_ID} .cw-home-menu-action>span{display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:850}#${MENU_ID} .cw-home-menu-action small{color:#b8c6d9;white-space:normal}#${MENU_ID} .cw-home-menu-count{display:inline-grid;place-items:center;min-width:25px;height:22px;padding:0 7px;border-radius:999px;background:#ffd06a;color:#15101e;font-size:11px;font-style:normal;font-weight:900}
@media(max-width:600px){html[data-civweave-system-route="civweave"] body main.app>header.top,html[data-civweave-system="civweave"] body main.app>header.top{min-height:76px!important}#${MENU_ID}{place-items:end center;padding:0;background:#020611d8}#${MENU_ID} .cw-home-menu-sheet{width:100%;max-height:calc(100dvh - max(18px,env(safe-area-inset-top)));overflow:auto;border-radius:22px 22px 0 0;padding-bottom:env(safe-area-inset-bottom)}}
`;
  (document.head||document.documentElement).append(style);
  return style;
}

function reviewControl(){return q('main.app>header.top [data-cw160-review]')}
function hiddenTopbarButton(id){return document.getElementById(id)}
function reviewState(){const control=reviewControl(),count=clean(q('[data-cw160-review-count]',control)?.textContent),title=clean(q('[data-cw160-review-title]',control)?.textContent);return{control,count,title,available:Boolean(control&&!control.hidden&&count&&count!=='0')}}

function openQuest(){closeMenu('quest');try{if(globalThis.CivweaveWorkingCampusV156?.openQuest){globalThis.CivweaveWorkingCampusV156.openQuest();q('#workspace')?.scrollIntoView?.({block:'start',behavior:'smooth'});return true}}catch{}try{const detail={view:'quest',handled:false,opened:false};dispatchEvent(new CustomEvent('civweave:working-campus-view-request',{detail}));q('#workspace')?.scrollIntoView?.({block:'start',behavior:'smooth'});return Boolean(detail.handled||detail.opened)}catch{return false}}
function openDownloads(){closeMenu('downloads');try{globalThis.CivweaveSettingsV320?.close?.('downloads')}catch{}try{if(globalThis.CivweaveDownloadsLaunchV243?.open)return Boolean(globalThis.CivweaveDownloadsLaunchV243.open())}catch{}const button=hiddenTopbarButton('cw-working-campus-downloads-v243');if(button){button.click();return true}location.assign('/app/index.html?manage=downloads&source=working-campus');return true}
function openReview(){const state=reviewState();closeMenu('review');if(state.available){state.control.click();return true}return false}
function openSettingsApp(){closeMenu('settings');const launcher=brand||q('#brand-home');if(!globalThis.CivweaveSettingsV320?.open)return false;globalThis.CivweaveSettingsV320.open(launcher);return true}

function installDiscoveryItems(){
  const actions=q('.cw-home-menu-actions',menu),support=q('[data-cw-home-support]',menu);if(!actions)return;
  const items=[
    ['tour','[data-cw-onboarding-replay]','Meet the guides','Take the optional five-guide tour.'],
    ['reader','a[href*="nativePage=reader"]','Soundtrack Reader','Read Maggieverse and arrange scene music.'],
    ['clear-signal','a[href="/app/clear-signal-v1.html"]','Clear Signal','Open grounding and reflection activities.'],
    ['family-safety','a[href="/app/family-guardian-v1.html"]','Family safety','See family connection information and availability.']
  ];
  for(const [id,selector,label,hint] of items){
    const control=q(selector);if(!control||control.dataset.cwHomeMenuItem)continue;
    // Move the original control so its owner and native link behavior stay intact.
    control.dataset.cwHomeMenuItem=id;control.classList.remove('btn','cw-family-safety-link');control.classList.add('cw-home-menu-action');control.removeAttribute('style');
    const title=document.createElement('span'),description=document.createElement('small');title.textContent=label;description.textContent=hint;control.replaceChildren(title,description);
    actions.insertBefore(control,support);
  }
}

function sync(){const state=reviewState(),badge=q('.cw-home-review-badge',brand),reviewAction=q('[data-cw-home-action="review"]',menu);if(badge){badge.hidden=!state.available;badge.textContent=state.count||''}if(reviewAction){reviewAction.hidden=!state.available;q('.cw-home-menu-count',reviewAction).textContent=state.count||'';q('small',reviewAction).textContent=state.title||'Open items that need your review.'}const guildAction=q('[data-cw-home-guild-status]',menu),node=hiddenTopbarButton('cw-working-campus-node-v243');if(guildAction){guildAction.hidden=Boolean(node?.hidden!==false);const detail=clean(q('small',node)?.textContent).replace(/\bHub\b/g,'Guild');q('small',guildAction).textContent=detail||'View Guild connection and capacity.'}return state}
function focusables(){return menu?[...menu.querySelectorAll('button:not([hidden]),a[href]:not([hidden])')].filter(node=>!node.disabled):[]}
function closeMenu(reason='close'){if(!menu||menu.hidden)return false;menu.hidden=true;brand?.setAttribute('aria-expanded','false');const target=returnFocus;returnFocus=null;if(target?.isConnected)try{target.focus({preventScroll:true})}catch{}try{dispatchEvent(new CustomEvent('civweave:home-menu-closed',{detail:{version:VERSION,reason}}))}catch{}return true}
function openMenu(launcher=brand){installMenu();sync();returnFocus=launcher instanceof HTMLElement?launcher:null;menu.hidden=false;brand?.setAttribute('aria-expanded','true');requestAnimationFrame(()=>q('.cw-home-menu-close',menu)?.focus({preventScroll:true}));try{dispatchEvent(new CustomEvent('civweave:home-menu-opened',{detail:{version:VERSION}}))}catch{}return true}

function installMenu(){brand=q('#brand-home');if(!brand)return false;installStyle();if(!brand.dataset.cwHomeMenuLauncher){brand.dataset.cwHomeMenuLauncher='true';brand.setAttribute('aria-haspopup','dialog');brand.setAttribute('aria-expanded','false');brand.setAttribute('aria-label','Open Civweave menu');brand.title='Open Civweave menu';const cue=document.createElement('span');cue.className='cw-home-menu-cue';cue.setAttribute('aria-hidden','true');cue.textContent='⌄';const badge=document.createElement('span');badge.className='cw-home-review-badge';badge.hidden=true;badge.setAttribute('aria-label','Items need review');brand.append(cue,badge)}if(!menu?.isConnected){menu=document.createElement('section');menu.id=MENU_ID;menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-modal','true');menu.setAttribute('aria-labelledby','cw-home-menu-title');menu.innerHTML=`<div class="cw-home-menu-sheet"><header class="cw-home-menu-head"><div><small>CIVWEAVE</small><h2 id="cw-home-menu-title">Civweave</h2></div><button class="cw-home-menu-close" type="button" aria-label="Close Civweave menu">×</button></header><div class="cw-home-menu-actions"><button class="cw-home-menu-action" type="button" data-cw-home-action="quest"><span>Current Quest</span><small>Return to the work already in front of you.</small></button><button class="cw-home-menu-action" type="button" data-cw-home-action="review" hidden><span>Review <em class="cw-home-menu-count"></em></span><small></small></button><button class="cw-home-menu-action" type="button" data-cw-home-guild-status hidden><span>Guild connection</span><small>View Guild connection and capacity.</small></button><button class="cw-home-menu-action" type="button" data-cw-home-action="settings"><span>Settings</span><small>Appearance, language, and optional tools.</small></button><a class="cw-home-menu-action" data-cw-home-support href="https://www.patreon.com/c/Civweave" target="_blank" rel="noopener noreferrer external" aria-label="Support Civweave directly on Patreon"><span>Support Civweave <b aria-hidden="true">↗</b></span><small>Open the Civweave Patreon to help maintain the shared software and infrastructure.</small></a></div></div>`;document.body.append(menu);menu.addEventListener('click',event=>{if(event.target.closest('[data-cw-home-menu-item]'))closeMenu('shortcut')},true);menu.addEventListener('click',event=>{if(event.target===menu){closeMenu('backdrop');return}if(event.target.closest('.cw-home-menu-close')){closeMenu('close-button');return}if(event.target.closest('[data-cw-home-support]')){closeMenu('support');return}const action=event.target.closest('[data-cw-home-action]')?.dataset.cwHomeAction;if(action==='quest')openQuest();else if(action==='review')openReview();else if(action==='settings')openSettingsApp();else if(event.target.closest('[data-cw-home-guild-status]'))openDownloads()});menu.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeMenu('escape');return}if(event.key!=='Tab')return;const nodes=focusables();if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}})}if(!brand.dataset.cwHomeMenuCaptureBound){brand.dataset.cwHomeMenuCaptureBound='true';brand.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();openMenu(brand)},true)}installDiscoveryItems();sync();return true}


function boot(){installStyle();installMenu();sync()}
for(const event of ['civweave:actions-changed','civweave:intentions-changed','civweave:shared-review-ready'])addEventListener(event,()=>queueMicrotask(sync));
addEventListener('civweave:model-settings-saved',()=>queueMicrotask(sync));
addEventListener('civweave:capacity-session-ready',()=>setTimeout(sync,80));
addEventListener('civweave:capacity-session-cleared',()=>setTimeout(sync,80));
addEventListener('pageshow',()=>setTimeout(sync,50));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
globalThis.CivweaveHomeDeclutterV1=Object.freeze({version:VERSION,openMenu,closeMenu,openSettingsApp,sync,state:()=>({brand:Boolean(brand),menu:Boolean(menu),review:reviewState(),themeMovedToSettings:true,downloadsMovedToSettings:true,guildsOnNavbar:true,mapOnNavbar:true,guildMapBehindBrand:false,reviewBehindBrand:true,patreonSupport:true})});
})();
