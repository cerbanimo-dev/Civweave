import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const exists=path=>access(new URL(path,root)).then(()=>true,()=>false);
const version=(await read('VERSION')).trim();
const ownership=JSON.parse(await read('config/system-ownership.json'));
const familyNav=ownership?.systems?.['family-navigation'];
const chatOwner=ownership?.systems?.['guide-chat']?.owner;

assert.equal(familyNav?.owner,'public/app/themed-system-nav-v178.js','The five-guide rail must remain the sole family-navigation owner.');
assert.equal(familyNav?.routeContract,'public/app/system-routes-v227.js','The five-guide rail must keep the canonical route contract.');
assert.equal(familyNav?.loader,'public/app/install-boundary-v146.js','The install boundary must load the five-guide rail.');
assert.equal(familyNav?.retiredOwner,'public/app/family-shell-v104.js','The previous family-shell navigation owner must remain retired.');
assert.equal(chatOwner,'public/app/guide-chat-surface-v350.js','Guide shortcuts must target the canonical V350 chat owner.');

const paths={
  civweave:'/app/working-campus-v440.html',
  'living-school':'/app/cabinets/living-school/index.html',
  cerbanimo:'/app/realm-console-v140.html',
  fellowfare:'/app/fellowfare-cabinet-v144.html',
  anarchadia:'/app/anarchadia-console-v139.html'
};
const retiredFamilyNavAssets=[
  'public/app/assets/navigation/200-civweave-nav.webp',
  'public/app/assets/navigation/200-living-school-nav.webp',
  'public/app/assets/navigation/200-cerbanimo-nav.webp',
  'public/app/assets/navigation/200-fellowfare-nav.webp',
  'public/app/assets/navigation/200-anarchadia-nav.webp'
];
const campusPartPaths=[1,2,3,4,5].map(number=>`public/app/working-campus-v156.part${number}.txt`);

const [routesSource,boundarySource,navSource,familyShell,workerWrapper,workerNavigation,canonicalNavbarWorker,platformCss,sharedGuide,...pages]=await Promise.all([
  read('public/app/system-routes-v227.js'),
  read('public/app/install-boundary-v146.js'),
  read('public/app/themed-system-nav-v178.js'),
  read('public/app/family-shell-v104.js'),
  read('public/service-worker-v203.js'),
  read('public/service-worker-canonical-navigation-v227.js'),
  read('public/service-worker-canonical-navbar-v1.js'),
  read('public/app/platform-experience-v160.css'),
  read('public/app/shared-guide-surface-v236-core-v244.js'),
  ...Object.values(paths).map(path=>read(`public${path}`))
]);
const campusParts=(await Promise.all(campusPartPaths.map(read))).join('');
const campusRuntime=await read('public/app/working-campus-v156.js');
const campusPage=pages[0];
const [shellDock,utilitySource]=await Promise.all([
  read('public/app/persistent-system-shell-v1.html'),
  read('public/app/persistent-shell-actions-v1.js')
]);

for(const source of [routesSource,boundarySource,navSource,familyShell,workerNavigation,canonicalNavbarWorker,sharedGuide,campusRuntime,campusParts])new Function(source);

// Ownership and presentation: five guides, one global navigation rail and one geometry owner.
assert.match(navSource,/CivweaveFamilyNavigationV178/,'The navigation owner must publish its ownership contract.');
assert.match(navSource,/cw-themed-system-avatar/,'The rail must render guide avatars.');
assert.match(navSource,/cw-themed-system-copy/,'The rail must retain the source guide names and system labels.');
for(const guide of ['Weaveling','Moss','Kamiya','Rook','Merlin'])assert.match(navSource,new RegExp(`character:'${guide}'`),`The rail is missing ${guide}.`);
assert.match(navSource,/grid-template-columns:repeat\(var\(--cw-task-columns,2\)/,'The rail must size its visible tool order from the selected task.');
assert.match(navSource,/nav\.bottom[\s\S]*?\.rc-bottom[\s\S]*?\.ls-tray[\s\S]*?\.bottom-nav\{display:none!important\}/,'Competing persistent bottom navigation must be suppressed while the guide rail owns navigation.');
assert.match(navSource,/main\.app>\.campus/,'Working Campus realm cards must not remain a second global system navigator.');
assert.doesNotMatch(navSource,/cwf104-tray/,'The current navigation owner must not depend on the retired family tray.');
assert.match(familyShell,/familyNavigationOwner:'themed-system-nav-v178'/,'Family shell must delegate navigation ownership.');
assert.match(familyShell,/familyNavigationOwnership:false/,'Family shell must explicitly disclaim navigation ownership.');
assert.doesNotMatch(familyShell,/cwf104-tray|data-cwf-system|cwf104-system/,'Family shell regained retired five-system navigation DOM.');

assert.match(navSource,/\.cw-nav-utilities\{[^}]*grid-column:1\/-1[^}]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/,'Utilities must share one in-flow row inside the reserved dock.');
assert.match(navSource,/\[\['guild-tasks','Tasks'\],\['map','Map'\],\['settings','Settings'\]\]/,'Tasks, Map and Settings must remain direct actions in the shared utility row.');
assert.match(utilitySource,/utilities\.prepend\(actions\)/,'The Guild action must mount in the same utility row.');
assert.doesNotMatch(navSource,/\.cw-nav-tools\{[^}]*position:absolute|bottom:calc\(100% \+ 64px\)/,'Tools must not float over realm content.');
assert.doesNotMatch(utilitySource,/bottom:calc\(100% \+|padding-bottom:calc\(var\(--cw-themed-nav-height\)/,'Utility chrome must not add unreserved space above the dock.');
// Picture navigation keeps full names on the controls while removing repeated
// visible captions. Both initial rendering and unread updates must preserve them.
assert.match(navSource,/\.cw-themed-system-copy\{[^}]*display:none!important/,'Repeated system captions must stay visually hidden in the picture rail.');
assert.match(navSource,/link\.setAttribute\('aria-label',`\$\{item\.character\} · \$\{item\.label\}\. Step \$\{index\+1\}\./,'Every pictured task control must expose its full guide name, system name and order.');
assert.match(navSource,/nav\.insertBefore\(link,utilities\)/,'Selected task order must use actual DOM order rather than only visual CSS order.');
assert.match(navSource,/setTaskContext,getTaskContext,clearTaskContext,taskOptions/,'Task-selection callers must share the canonical navigation context owner.');
assert.match(navSource,/function syncUnread\(\)[^\n]*link\.setAttribute\('aria-label',`\$\{item\.character\} · \$\{item\.label\}\./,'Unread updates must preserve each picture control’s full accessible name.');
assert.match(navSource,/\.cw-themed-system-copy small\{[^}]*white-space:normal/,'Long realm names must wrap on narrow devices.');
assert.match(navSource,/@media\(max-width:680px\)[\s\S]*?flex-direction:column/,'Phone navigation must retain clear compact avatar targets.');
assert.match(shellDock,/--cw-persistent-nav-space:calc\(var\(--cw-themed-nav-height,[^)]*\) \+ env\(safe-area-inset-bottom\)\)/,'The content frame must reserve the entire dock plus its safe area.');
// Capability revisions are independent of the shipping package version. Verify
// the advertised geometry owner below instead of pinning an obsolete build tag.
assert.match(navSource, /const VERSION='\d+\.\d+\.\d+(?:-[a-z0-9-]+)?';/, 'The rail must declare a source revision.');
assert.match(navSource, /CivweaveFamilyNavigationV178=Object\.freeze\(\{version:VERSION/, 'The rail must publish its source revision through the canonical API.');
assert.match(navSource, /nav\.dataset\.geometryRevision='responsive-dock-v2'/, 'The rendered rail must advertise the responsive dock owner.');
assert.ok(navSource.includes("geometryOwner:'responsive-dock-v2'"),'The rail must remain the sole responsive geometry owner.');
const decodedPlatformCss=platformCss.replace(/\\([0-9a-f]{1,6})\s?/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16)));
assert.doesNotMatch(decodedPlatformCss,/#cw-themed-system-nav[^{}]*\{[^}]*(?:\bwidth:|\bheight:|\binset:|\bpadding:|\boverflow:|\bclip-path:|\bborder-radius:)/,'Escaped platform selectors must not override the canonical dock or avatar geometry.');
assert.doesNotMatch(platformCss,/--cw-themed-nav-height\s*:|#cw-themed-system-nav\s*\{[^}]*(?:height|grid-template-columns)\s*:/,'Platform CSS must not override rail height or layout; avatar visual treatments may be themed.');
assert.ok(sharedGuide.includes("navigationGeometryOwner:false"),'Shared guide surface must explicitly disclaim navbar geometry ownership.');
assert.ok(sharedGuide.includes('--cw-guide-nav-offset'),'Shared guide floating controls must measure the rail through a separate offset variable.');
assert.ok(!sharedGuide.includes("setProperty('--cw-themed-nav-height'"),'Shared guide surface must never rewrite the canonical navbar height.');
assert.doesNotMatch(sharedGuide,/--cw-themed-nav-height\s*:/,'Shared guide surface must never declare the canonical navbar height.');
assert.doesNotMatch(sharedGuide,/#cw-themed-system-nav \.cw-themed-system-link\{height:/,'Shared guide surface must never impose link height on the canonical rail.');

// Settings: one shared presentation, exposed through Weaveling's quick menu instead of realm-local launchers.
assert.match(navSource,/CivweaveSettingsV320\|\|globalThis\.CivweaveSettingsGatewayV317/,'The guide rail must invoke the canonical shared Settings API.');
assert.match(navSource,/body \[data-open-unified-ai-settings\]\{display:none!important\}/,'Realm-local Settings launchers must stay suppressed while the guide rail owns the global entry point.');
assert.doesNotMatch(familyShell,/data-open-unified-ai-settings/,'Family shell must not render a realm-local Settings launcher.');
assert.doesNotMatch(campusPage,/data-open-unified-ai-settings/,'Working Campus must not render a local Settings launcher.');

// Hold/right-click/keyboard quick-launch contract.
assert.match(navSource,/const MENU_ID='cw-themed-system-nav-menu'/,'The rail must own one quick-launch menu.');
assert.match(navSource,/const HOLD_MS=460/,'The hold gesture must remain intentional rather than hair-trigger.');
assert.match(navSource,/function startHold\(/,'The rail must implement pointer hold detection.');
assert.match(navSource,/function openQuickMenu\(/,'The rail must expose the guide shortcut menu.');
assert.match(navSource,/contextmenu/,'Desktop right-click must open the same guide shortcut menu.');
assert.match(navSource,/event\.key==='ArrowUp'\|\|event\.key==='ContextMenu'\|\|\(event\.key==='Enter'&&event\.shiftKey\)/,'Keyboard users must have a shortcut-menu equivalent.');
assert.match(navSource,/setAttribute\('aria-haspopup','menu'\)/,'Guide controls must advertise their menu relationship.');
assert.match(navSource,/role="menuitem"/,'Quick-launch actions must expose menuitem semantics.');
assert.match(navSource,/event\.key==='Escape'/,'The quick menu must support Escape.');
assert.match(navSource,/event\.key==='ArrowDown'/,'The quick menu must support arrow-key traversal.');
assert.match(navSource,/navigator\.vibrate/,'A successful mobile hold may provide bounded tactile confirmation.');

// Each guide gets useful first-order shortcuts and the canonical guide thread.
const requiredQuickActions={
  civweave:['quest','library','chat','settings'],
  'living-school':['continue','path','modules','practicum','chat'],
  cerbanimo:['quest','mission-room','project-workbench','observatory','chat'],
  fellowfare:['market','loom','assemblies','profile','chat'],
  anarchadia:['passport','proposals','ledger','observatory','governance','chat']
};
for(const [system,actions] of Object.entries(requiredQuickActions)){
  assert.match(navSource,new RegExp(`(?:'${system}'|${system.replaceAll('-','\\-')}):Object\\.freeze\\(\\[`),`${system} is missing its quick-launch set.`);
  for(const action of actions)assert.match(navSource,new RegExp(`id:'${action.replaceAll('-','\\-')}'`),`${system} is missing quick action ${action}.`);
}
assert.doesNotMatch(navSource,/Object\.freeze\(\{id:'progress',label:'Progress'/,'Progress must not remain a competing Weaveling quick-launch destination.');
assert.match(navSource,/CivweaveWorkingCampusV156/,'Current Quest shortcuts must target the Working Campus view API instead of hidden legacy tabs.');
assert.match(navSource,/feature==='weave'\|\|feature==='progress'\?'quest'/,'Legacy Weave/Progress feature URLs must converge on Current Quest.');
assert.match(navSource,/CivweaveGuideChatSurfaceV350/,'Guide chat shortcuts must target the canonical chat surface.');
assert.match(navSource,/url\.searchParams\.set\('feature',feature\)/,'Cross-system quick launches must preserve the requested feature through canonical routing.');
assert.match(navSource,/applyRequestedFeature/,'A destination system must consume its requested quick-launch feature.');
assert.match(navSource,/civweave:guide-chat-state/,'Guide unread state must feed the rail.');
assert.match(navSource,/civweave:onboarding-step/,'Onboarding must highlight the canonical guide rail instead of a retired system switcher.');

// Working Campus: Quest is the single current-state surface; guidance mode belongs to an active Quest.
assert.doesNotMatch(campusPage,/id="guided-mode"|id="roam-mode"|class="bottom"/,'Working Campus must not retain permanent mode controls or its retired local bottom navigation.');
assert.match(campusPage,/id="view-title">Current Quest</,'Working Campus must name the canonical current-state surface Current Quest.');
assert.match(campusParts,/function questModeControls\(/,'Guided Rails / Free Roam must be rendered contextually inside the active Quest.');
assert.match(campusParts,/data-quest-mode="guided"/,'The active Quest must expose Guided Rails contextually.');
assert.match(campusParts,/data-quest-mode="roam"/,'The active Quest must expose Free Roam contextually.');
assert.doesNotMatch(campusParts,/function progressView\(/,'Progress must not remain a separate Working Campus view.');
assert.match(campusParts,/CivweaveWorkingCampusV156/,'Working Campus must publish its canonical view API.');
assert.match(campusRuntime,/state\.view==='weave'\|\|state\.view==='progress'\?'quest'/,'Persisted legacy Weave/Progress views must migrate to Current Quest.');
assert.match(campusRuntime,/\['quest','library','campus'\]/,'State repair must accept only the canonical Quest/library/campus view set.');

for(const asset of retiredFamilyNavAssets)assert.equal(await exists(asset),false,`Retired navigation asset still exists: ${asset}`);

function routeRuntime(pathname=paths.civweave){
  const session=new Map();
  const context={
    URL,URLSearchParams,Map,Object,String,Boolean,
    location:{origin:'https://civweave.test',pathname,href:`https://civweave.test${pathname}`,assign(){},replace(){}},
    sessionStorage:{setItem:(key,value)=>session.set(key,String(value)),getItem:key=>session.get(key)||null},
    document:undefined
  };
  context.globalThis=context;
  vm.runInNewContext(routesSource,context);
  return context.CivweaveSystemRoutesV227;
}
const routeApi=routeRuntime();
assert.match(routeApi.version,/^\d+\.\d+\.\d+$/,'The route contract must declare its source revision.');
assert.equal(routeApi.routes().length,5);
assert.deepEqual(Object.fromEntries(routeApi.routes().map(route=>[route.id,route.pathname])),paths);
for(const sourceId of Object.keys(paths)){
  for(const [targetId,targetPath] of Object.entries(paths)){
    const url=routeApi.urlFor(targetId,{origin:'https://civweave.test',source:sourceId,version});
    assert.equal(url.pathname,targetPath);
    assert.equal(url.searchParams.get('installed'),'1');
    assert.equal(url.searchParams.get('navigation'),routeApi.revision);
    assert.notEqual(url.pathname,'/app/index.html');
  }
}

// Every canonical route must receive the same owner through the install boundary.
assert.match(boundarySource,/const THEMED_SYSTEM_NAV='\/app\/themed-system-nav-v178\.js'/);
assert.match(boundarySource,/canonicalSystemCount:5/);
assert.match(boundarySource,/canonicalPolicy:'five-system-first-class-routes-v350-canonical-chat-owner'/);
assert.match(boundarySource,/guideWorkspaceRevision:'v350-single-current-chat-surface'/);
for(const [system,pathname] of Object.entries(paths)){
  if(system==='civweave'){
    assert.match(campusPage,/\/app\/themed-system-nav-v178\.js/,'The direct campus entry must load the shared navigation owner.');
    assert.match(campusPage,/\/app\/settings-gateway-v317\.js/,'The direct campus entry must load the canonical Settings owner.');
  }else assert.ok(boundarySource.includes(`['${pathname}','${system}']`),`Install boundary is missing ${system}.`);
}
const persistentShell=await read('public/app/persistent-system-shell-v1.html');
assert.match(persistentShell,/\/app\/themed-system-nav-v178\.js/,'The persistent shell must load the shared navigation owner.');
const persistentShellRuntime=await read('public/app/persistent-system-shell-v1.js');
assert.match(persistentShellRuntime,/const SETTINGS_GATEWAY='\/app\/settings-gateway-v317\.js/,'The persistent shell must load the canonical Settings owner on demand.');
assert.match(persistentShellRuntime,/loadScript\(SETTINGS_GATEWAY/,'The persistent shell must expose its lazy shared Settings path.');
for(const page of pages.slice(1))assert.match(page,/\/app\/(?:install-boundary-v146\.js|persistent-system-shell-v1\.html)/,'A canonical subsystem must receive shared controls directly or delegate to the persistent shell.');

// Worker navigation must preserve the canonical route graph and prevent stale compact geometry from winning a race.
const routeImport=workerWrapper.indexOf("importScripts('/app/system-routes-v227.js");
const navGuardImport=workerWrapper.indexOf("importScripts('/service-worker-canonical-navbar-v1.js?");
const coreImport=workerWrapper.indexOf("importScripts('/service-worker-core-v208.js");
assert.ok(routeImport>=0&&routeImport<navGuardImport&&navGuardImport<coreImport,'Route authority and the fail-closed navbar lane must register before generic worker caching.');
assert.match(workerWrapper,/family-nav-single-owner-r\d+/,'The worker cache must retain the single navigation owner marker.');
assert.match(workerNavigation,/exact-route-network-first-exact-route-cache-never-launcher-fallback/);
assert.match(workerNavigation,/precacheCanonicalRoutes/);
assert.ok(canonicalNavbarWorker.includes("const NAV_PATH='/app/themed-system-nav-v178.js';"),'Navbar guard must own the canonical rail path.');
assert.ok(canonicalNavbarWorker.includes("'/app/shared-guide-surface-v236-core-v244.js'"),'Navbar guard must protect the former shared-guide geometry injector.');
assert.ok(canonicalNavbarWorker.includes("'/app/platform-experience-v160.css'"),'Navbar guard must protect the former platform geometry injector.');
assert.ok(canonicalNavbarWorker.includes("policy:'cache-first-shared-five-system-rail-with-install-refresh'"),'The current navbar generation must serve its own offline cache and refresh during install.');
assert.ok(canonicalNavbarWorker.includes('const FETCH_TIMEOUT_MS=2500'),'Navbar network work must remain bounded.');
assert.doesNotMatch(canonicalNavbarWorker,/caches\.match\(/,'Navbar assets must never fall back to an unrelated historical cache.');
assert.ok(canonicalNavbarWorker.includes('event.stopImmediatePropagation()'),'Navbar guard must bypass generic cache-first handling.');

// Exercise the current cache owner: offline success uses only its own generation,
// missing or HTML-substituted JavaScript fails explicitly instead of executing it.
const navListeners=new Map(),navCache=new Map();let navNetworkCalls=0,navResponse=null;
const navContext={URL,Request,Response,Headers,AbortController,Set,Object,Promise,String,setTimeout,clearTimeout,
  fetch:async()=>{navNetworkCalls++;return navResponse||new Response('offline',{status:503})},
  caches:{open:async()=>({match:async path=>navCache.get(path)||null,put:async(path,response)=>navCache.set(path,response)})},
  self:{location:{origin:'https://civweave.test'},addEventListener:(type,handler)=>navListeners.set(type,handler)}};
vm.runInNewContext(canonicalNavbarWorker,navContext);
async function navigationAsset(){let pending,stopped=false;navListeners.get('fetch')({request:new Request('https://civweave.test/app/themed-system-nav-v178.js'),stopImmediatePropagation(){stopped=true},respondWith(value){pending=value}});assert.equal(stopped,true);return await pending}
assert.equal((await navigationAsset()).status,503,'An absent canonical rail must fail explicitly.');
navResponse=new Response('<html>installer</html>',{headers:{'content-type':'text/html'}});
assert.equal((await navigationAsset()).status,503,'HTML must never substitute for canonical navigation JavaScript.');
navResponse=new Response('/* canonical rail */',{headers:{'content-type':'application/javascript'}});
assert.equal((await navigationAsset()).status,200);
const beforeOffline=navNetworkCalls;navResponse=null;
assert.equal((await navigationAsset()).status,200,'The current cached rail must remain available offline.');
assert.equal(navNetworkCalls,beforeOffline,'An existing current-generation rail must not wait on the network.');

console.log(JSON.stringify({
  ok:true,
  version,
  revision:'five-guide-responsive-dock-v233',
  systems:Object.keys(paths),
  guides:['Weaveling','Moss','Kamiya','Rook','Merlin'],
  routeMatrix:25,
  interaction:'tap-system-hold-shortcuts',
  holdMilliseconds:460,
  quickLaunch:true,
  currentQuest:true,
  separateProgressView:false,
  contextualQuestMode:true,
  settingsEntry:'direct-shared-settings',
  canonicalChatOwner:chatOwner,
  familyNavigationOwner:familyNav.owner,
  geometryOwner:'themed-system-nav-v178',
  platformGeometryOwner:false,
  sharedGuideGeometryOwner:false,
  accessibleSystemLabels:true,
  visibleSystemCaptions:true,
  selectedTaskOrder:true,
  utilitiesInsideReservedDock:true,
  staleGeometryCachePolicy:'current-generation-cache-only-with-install-refresh',
  competingPersistentNavigationSuppressed:true,
  workingCampusRealmSwitcherSuppressed:true,
  retiredFamilyNavAssetsPurged:true,
  launcherSubstitution:false,
  installerSubstitution:false
},null,2));
