(()=>{
'use strict';

const VERSION='1.5.0-guild-work';
const STYLE_ID='cw-working-campus-home-declutter-v1-style';
const MENU_ID='cw-working-campus-home-menu-v1';
const ART={review:'/app/assets/generated/cerbanimo-icons/state-reviewed.png',settings:'/app/assets/generated/cerbanimo-icons/state-system.png',guild:'/app/assets/guild-symbol.png'};
const picture=name=>`<img src="${ART[name]}" alt="" width="112" height="112" decoding="async">`;
const speaker='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14"/></svg>';
if(globalThis.CivweaveHomeDeclutterV1?.version===VERSION)return;
if(!/^\/app\/working-campus-v(?:156|440)(?:\.html)?$/.test(location.pathname))return;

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
#${MENU_ID}[hidden]{display:none!important}#${MENU_ID}{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));padding-bottom:80px;background:#020611c9;backdrop-filter:blur(10px);color:#f8f1df;font:14px/1.4 system-ui,sans-serif}
#${MENU_ID} .cw-home-menu-sheet{width:min(560px,100%);max-height:calc(100dvh - 112px);overflow:auto;border:1px solid #8af5d25c;border-radius:24px;background:linear-gradient(155deg,#101b35,#081224);box-shadow:0 24px 70px #000c}#${MENU_ID} .cw-home-menu-head{position:sticky;top:0;z-index:1;background:#101b35;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid #ffffff18}#${MENU_ID} .cw-home-menu-head h2{margin:0 auto 0 0;font:700 24px/1.1 Georgia,serif}#${MENU_ID} .cw-home-menu-close,#${MENU_ID} .cw-home-menu-listen{width:44px;height:44px;flex:none;display:grid;place-items:center;border:1px solid #ffffff40;border-radius:14px;background:#ffffff0d;color:#fff;font-size:26px}#${MENU_ID} .cw-home-menu-listen svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#${MENU_ID} .cw-home-menu-actions,#${MENU_ID} [data-cw-home-tools-actions]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px}#${MENU_ID} .cw-home-menu-action[hidden]{display:none!important}#${MENU_ID} .cw-home-menu-action{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-width:0;width:100%;min-height:154px;padding:10px;border:1px solid #ffffff2e;border-radius:20px;background:radial-gradient(ellipse at 50% 35%,#8af5d21c,transparent 75%),#ffffff06;color:#fff;text-align:center;text-decoration:none;font:800 17px/1.2 system-ui,sans-serif}#${MENU_ID} .cw-home-menu-action[hidden]{display:none!important}#${MENU_ID} .cw-home-menu-action>img{display:block;width:100px;height:100px;max-width:100%;object-fit:contain;filter:drop-shadow(0 5px 8px #0007)}#${MENU_ID} .cw-home-menu-action>span{display:flex;align-items:center;justify-content:center;gap:7px}#${MENU_ID} .cw-home-menu-action:hover{border-color:#8af5d2aa;background-color:#8af5d20f}#${MENU_ID} :is(button,a,summary):focus-visible{outline:3px solid #fff;outline-offset:3px}#${MENU_ID} .cw-home-menu-action small{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}#${MENU_ID} .cw-home-menu-count{display:inline-grid;place-items:center;min-width:25px;height:22px;padding:0 7px;border-radius:999px;background:#ffd06a;color:#15101e;font-size:11px;font-style:normal;font-weight:900}
#${MENU_ID} .cw-home-menu-tools{margin:0 14px 14px;border:1px solid #ffffff26;border-radius:16px;background:#0002}#${MENU_ID} .cw-home-menu-tools>summary{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 12px;cursor:pointer;font-weight:800;list-style:none;border-radius:15px}#${MENU_ID} .cw-home-menu-tools>summary::-webkit-details-marker{display:none}#${MENU_ID} .cw-home-menu-tools>summary:after{content:'⌄';margin-left:auto;font-size:22px}#${MENU_ID} .cw-home-menu-tools[open]>summary:after{transform:rotate(180deg)}#${MENU_ID} .cw-home-menu-tools>summary img{width:36px;height:36px;object-fit:contain}#${MENU_ID} [data-cw-home-tools-actions]{padding:6px 10px 10px;gap:8px}#${MENU_ID} [data-cw-home-tools-actions] .cw-home-menu-action{min-height:122px;font-size:15px}#${MENU_ID} [data-cw-home-tools-actions] .cw-home-menu-action>img{width:72px;height:72px}#${MENU_ID} .cw-home-menu-about{padding:4px 16px 14px;color:#aebbd0;font-size:11px}#${MENU_ID} .cw-home-menu-about small{font:inherit}#${MENU_ID} .cw-home-menu-about .version-chip{font-size:10px}
@media(max-width:600px){html[data-civweave-system-route="civweave"] body main.app>header.top,html[data-civweave-system="civweave"] body main.app>header.top{min-height:76px!important}#${MENU_ID}{place-items:end center;padding:0 0 80px;background:#020611d8}#${MENU_ID} .cw-home-menu-sheet{width:100%;max-height:calc(100dvh - 80px - max(18px,env(safe-area-inset-top)));border-radius:24px 24px 0 0;padding-bottom:env(safe-area-inset-bottom)}}

`;
  (document.head||document.documentElement).append(style);
  return style;
}

function reviewControl(){return q('main.app>header.top [data-cw160-review]')}
function hiddenTopbarButton(id){return document.getElementById(id)}
function reviewState(){const control=reviewControl(),count=clean(q('[data-cw160-review-count]',control)?.textContent),title=clean(q('[data-cw160-review-title]',control)?.textContent);return{control,count,title,available:Boolean(control&&!control.hidden&&count&&count!=='0')}}

function openGuildConnection(){closeMenu('guild');return Boolean(intentArena()?.act?.('manage'))}
function openReview(){const state=reviewState();closeMenu('review');if(state.available){state.control.click();return true}return false}
function openSettingsApp(){closeMenu('settings');const launcher=brand||q('#brand-home');if(!globalThis.CivweaveSettingsV320?.open)return false;globalThis.CivweaveSettingsV320.open(launcher);return true}

function installAbout(){const about=q('.brand-copy>small',brand);if(about)q('[data-cw-home-about]',menu)?.append(about)}
const intentArena=()=>globalThis.CivweaveIntentArenaV1;
function readMenuChoices(){try{const nav=globalThis.CivweaveFamilyNavigationV178||globalThis.parent?.CivweaveFamilyNavigationV178;return nav?.readAloud?.(intentArena()?.narrate||'Launch a Guild. Manage your Guild. Open the task board. Settings and connection are below.')||false}catch{return false}}

function sync(){const state=reviewState(),badge=q('.cw-home-review-badge',brand),reviewAction=q('[data-cw-home-action="review"]',menu);if(badge){badge.hidden=!state.available;badge.textContent=state.count||''}if(reviewAction){reviewAction.hidden=!state.available;q('.cw-home-menu-count',reviewAction).textContent=state.count||'';q('small',reviewAction).textContent=state.title||'Open items that need your review.'}const guildAction=q('[data-cw-home-guild-status]',menu),node=hiddenTopbarButton('cw-working-campus-node-v243');if(guildAction){guildAction.hidden=Boolean(node?.hidden!==false);const detail=clean(q('small',node)?.textContent).replace(/\bHub\b/g,'Guild');q('small',guildAction).textContent=detail||'View Guild connection and capacity.'}return state}
function focusables(){return menu?[...menu.querySelectorAll('button,a[href],summary')].filter(node=>{if(node.disabled||node.closest('[hidden]'))return false;for(let parent=node.parentElement;parent&&parent!==menu;parent=parent.parentElement)if(parent.tagName==='DETAILS'&&!parent.open&&!parent.querySelector('summary')?.contains(node))return false;return true}):[]}
function closeMenu(reason='close'){if(!menu||menu.hidden)return false;menu.hidden=true;brand?.setAttribute('aria-expanded','false');const target=returnFocus;returnFocus=null;if(target?.isConnected)try{target.focus({preventScroll:true})}catch{}try{dispatchEvent(new CustomEvent('civweave:home-menu-closed',{detail:{version:VERSION,reason}}))}catch{}return true}
function openMenu(launcher=brand){installMenu();sync();returnFocus=launcher instanceof HTMLElement?launcher:null;menu.hidden=false;brand?.setAttribute('aria-expanded','true');requestAnimationFrame(()=>q('.cw-home-menu-close',menu)?.focus({preventScroll:true}));try{dispatchEvent(new CustomEvent('civweave:home-menu-opened',{detail:{version:VERSION}}))}catch{}return true}

function installMenu(){
  brand=q('#brand-home');if(!brand)return false;installStyle();
  if(!brand.dataset.cwHomeMenuLauncher){
    brand.dataset.cwHomeMenuLauncher='true';brand.setAttribute('aria-haspopup','dialog');brand.setAttribute('aria-expanded','false');brand.setAttribute('aria-label','Open Civweave menu');brand.title='Open Civweave menu';
    const cue=document.createElement('span');cue.className='cw-home-menu-cue';cue.setAttribute('aria-hidden','true');cue.textContent='⌄';
    const badge=document.createElement('span');badge.className='cw-home-review-badge';badge.hidden=true;badge.setAttribute('aria-label','Items need review');brand.append(cue,badge);
  }
  if(!menu?.isConnected){
    menu=document.createElement('section');menu.id=MENU_ID;menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-modal','true');menu.setAttribute('aria-labelledby','cw-home-menu-title');
    menu.innerHTML=`<div class="cw-home-menu-sheet"><header class="cw-home-menu-head"><h2 id="cw-home-menu-title">Your Guild</h2><button class="cw-home-menu-listen" type="button" data-cw-home-hear aria-label="Hear the menu choices">${speaker}</button><button class="cw-home-menu-close" type="button" aria-label="Close Civweave menu">×</button></header>${intentArena()?.tiles?.()||'<p role="status">Guild choices are loading…</p>'}<div class="cw-home-menu-actions"><button class="cw-home-menu-action" type="button" data-cw-home-action="review" aria-label="Open items needing review" hidden>${picture('review')}<span>Review <em class="cw-home-menu-count"></em></span><small></small></button></div><details class="cw-home-menu-tools" data-cw-home-tools><summary>${picture('settings')}<span>Settings &amp; connection</span></summary><div data-cw-home-tools-actions><button class="cw-home-menu-action" type="button" data-cw-home-guild-status aria-label="View Guild connection and capacity" hidden>${picture('guild')}<span>Connection</span><small></small></button><button class="cw-home-menu-action" type="button" data-cw-home-action="settings" aria-label="Open settings">${picture('settings')}<span>Settings</span></button></div><div class="cw-home-menu-about" data-cw-home-about></div></details></div>`;
    document.body.append(menu);
    menu.addEventListener('click',event=>{
      if(event.target===menu){closeMenu('backdrop');return}
      if(event.target.closest('.cw-home-menu-close')){closeMenu('close-button');return}
      if(event.target.closest('[data-cw-home-hear]')){readMenuChoices();return}
      const intent=event.target.closest('[data-cw-intent]')?.dataset.cwIntent;
      if(intent&&intentArena()){closeMenu('intent');intentArena().act(intent);return}
      const action=event.target.closest('[data-cw-home-action]')?.dataset.cwHomeAction;
      if(action==='review')openReview();else if(action==='settings')openSettingsApp();else if(event.target.closest('[data-cw-home-guild-status]'))openGuildConnection();
    });
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();closeMenu('escape');return}
      if(event.key!=='Tab')return;const nodes=focusables();if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    });
  }
  if(!brand.dataset.cwHomeMenuCaptureBound){brand.dataset.cwHomeMenuCaptureBound='true';brand.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();openMenu(brand)},true)}
  installAbout();sync();return true;
}


function boot(){installStyle();installMenu();sync()}
for(const event of ['civweave:actions-changed','civweave:intentions-changed','civweave:shared-review-ready'])addEventListener(event,()=>queueMicrotask(sync));
addEventListener('civweave:model-settings-saved',()=>queueMicrotask(sync));
addEventListener('civweave:capacity-session-ready',()=>setTimeout(sync,80));
addEventListener('civweave:capacity-session-cleared',()=>setTimeout(sync,80));
addEventListener('pageshow',()=>setTimeout(sync,50));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
globalThis.CivweaveHomeDeclutterV1=Object.freeze({version:VERSION,openMenu,closeMenu,openSettingsApp,sync,state:()=>({brand:Boolean(brand),menu:Boolean(menu),review:reviewState(),themeMovedToSettings:true,downloadsMovedToSettings:true,guildsOnNavbar:true,mapOnNavbar:true,guildMapBehindBrand:false,reviewBehindBrand:true,guildWorkOnly:true})});
})();
