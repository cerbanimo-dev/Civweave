(()=>{
'use strict';

const VERSION='1.0.165';
const REVISION='browser-install-boundary-v228-ios-webview-session-v1-ledger-contract-v1-moss-capability-eager-v1-moss-plan-approval-button-v1';
const params=new URLSearchParams(location.search);
const requestedRelease=/^\d+\.\d+\.\d+$/.test(params.get('version')||'')?params.get('version'):VERSION;
const INSTALLER='/app/index.html';
const BOOT_KEY='civweave.install-boundary.boot.v228';
const STALE_BOOT_KEYS=['civweave.install-boundary.boot.v227','civweave.install-boundary.boot.v226'];
const DEV_KEY='civweave.install-boundary.developer.v146';
const LAUNCH_SESSION_KEY='civweave.pwa.launch-session.v1';
const IOS_BROWSER_SESSION_KEY='civweave.ios.browser-access.v1';
const KEYBOARD_VIEWPORT_POLICY='interactive-widget=resizes-content';
const ADDITIONS_VERSION=`${requestedRelease}-chat-convergence-v250-navigation-lifecycle-v424-browser-boundary-v228-install-only-pwa-v1-ledger-contract-v1-moss-capability-eager-v1-moss-plan-approval-button-v1-moss-gguf-provenance-gate-v1-moss-review-decision-v2`;
const ADDITIONS_STYLE='/extensions/civweave-additions-v156.css';
const SETTINGS_GATEWAY='/app/settings-gateway-v317.js';
const SETTINGS_LOCAL_ROUTE='/app/settings-local-route-v323.js';
const PLATFORM_STABILITY='/app/platform-stability-v159.js';
const MOBILE_AI_HARDENING='/app/mobile-ai-hardening-v302.js';
const GUIDE_IDENTITY_SCRIPT='/app/guide-identity-integrity-v216.js';
const REALM_SESSION_INTEGRITY='/app/realm-session-integrity-v237.js';
const GUIDE_WORKSPACE='/app/guide-chat-surface-v350.js';
const UNIFIED_CHAT_SYSTEM='/app/unified-chat-system-v1.js';
const MOSS_PLAN_APPROVAL_BUTTON='/app/moss-learning-plan-approval-button-v1.js';
const SERVER_AI_OUTPUT_NORMALIZER='/app/server-ai-output-normalizer-v1.js';
const CERBANIMO_CHAT_QUEST='/app/cerbanimo-chat-quest-capability-v1.js';
const WORKING_CAMPUS_TOPBAR='/app/working-campus-topbar-v243.js';
const THEMED_SYSTEM_NAV='/app/themed-system-nav-v178.js';
const CAMPUS_BACKGROUND_DOWNLOAD='/app/campus-background-download-v241.js';
const SHARED_GUIDE_SURFACE='/app/shared-guide-surface-v236.js';
const FELLOWFARE_GUIDE_BRIDGE='/app/fellowfare-shared-guide-bridge-v236.js';
const ASSET_CUSTOMIZATION='/app/asset-customization-v239.js';
const ASSET_CUSTOMIZATION_STORAGE='civweave.asset-lockboard.v239';
const PWA_UPDATE_SCRIPT='/app/pwa-update-controller-v204.js';
const ROUTE_CONTRACT='/app/system-routes-v227.js';
const RELEASE_VERSION='/app/release-version-v1.js';
const EXPERIENCE_ORCHESTRATOR='/app/experience-orchestrator-v232.js';
const SYSTEMS_MESH_RUNTIME='/app/civweave-systems-mesh-v251.js';
const LEDGER_CONTRACT='/app/civweave-ledger-contract-v1.js';
const CANONICAL_REWARD_LEDGER='/app/cw-reward-ledger-v2.js';
const FULFILLMENT_LEDGER='/app/civweave-fulfillment-ledger-v1.js';
const HOST_NODE_SESSION='/app/host-node-session-v1.js';
const NODE_AI_MESH_RUNTIME='/app/node-ai-mesh-v1.js';
const QUEST_VEIL='/app/quest-veil-v1.js';
const QUEST_VEIL_MESH='/app/quest-veil-mesh-v1.js';
const QUEST_VEIL_LEDGER_GATE='/app/quest-veil-ledger-gate-v1.js';
const SYSTEM_RADIO_AGENT='/app/system-radio-agent-v233.js';
const RADIO_SAFE_STATIONS='/app/radio-safe-stations-v1.js';
const RADIO_TRACK_SUGGESTIONS='/app/radio-track-suggestions-v240.js';
const EXPERIENCE_SCRIPT_REVISIONS=Object.freeze({[HOST_NODE_SESSION]:'1.0.138-first-guild-continuation','/app/shared-review-surface-v234.js':'1.0.7-map-focus-review',[CANONICAL_REWARD_LEDGER]:'2.2.0-atomic-burns',[THEMED_SYSTEM_NAV]:'1.2.0-picture-navigation',[SETTINGS_GATEWAY]:'1.0.142-settings-v324-guild-generation',[SYSTEM_RADIO_AGENT]:'1.2.1-mobile-music-launcher-v1',[RADIO_SAFE_STATIONS]:'1.1.1-direct-audio-v1',[RADIO_TRACK_SUGGESTIONS]:'1.6.1-direct-audio-v1',[MOSS_PLAN_APPROVAL_BUTTON]:'1.1.2-manual-approved-plan-selection',[UNIFIED_CHAT_SYSTEM]:'1.2.21-guild-content-generation'});
const CANONICAL_PLAYLISTS='/app/canonical-playlists-v1.js';
const RADIO_PLAYLIST_GOVERNANCE='/app/radio-playlist-governance-v1.js';
const SHARED_REVIEW_SURFACE='/app/shared-review-surface-v234.js';
const FALLBACK_PATHS=new Map([
  ['/app/working-campus-v156.html','civweave'],
  ['/app/cabinets/living-school/index.html','living-school'],
  ['/app/realm-console-v140.html','cerbanimo'],
  ['/app/fellowfare-cabinet-v144.html','fellowfare'],
  ['/app/anarchadia-console-v139.html','anarchadia']
]);
const CANONICAL_SYSTEM_SCRIPTS=[ROUTE_CONTRACT,RELEASE_VERSION];
const LEDGER_RUNTIME_SCRIPTS=[LEDGER_CONTRACT,CANONICAL_REWARD_LEDGER,FULFILLMENT_LEDGER];
const SYSTEM_EXPERIENCE_SCRIPTS=[SETTINGS_GATEWAY,SETTINGS_LOCAL_ROUTE,MOBILE_AI_HARDENING,EXPERIENCE_ORCHESTRATOR,SYSTEM_RADIO_AGENT,RADIO_SAFE_STATIONS,RADIO_TRACK_SUGGESTIONS,CANONICAL_PLAYLISTS,RADIO_PLAYLIST_GOVERNANCE,SYSTEMS_MESH_RUNTIME,...LEDGER_RUNTIME_SCRIPTS,HOST_NODE_SESSION,NODE_AI_MESH_RUNTIME,QUEST_VEIL_MESH,QUEST_VEIL_LEDGER_GATE,QUEST_VEIL,GUIDE_IDENTITY_SCRIPT,REALM_SESSION_INTEGRITY,GUIDE_WORKSPACE,UNIFIED_CHAT_SYSTEM,MOSS_PLAN_APPROVAL_BUTTON,SERVER_AI_OUTPUT_NORMALIZER,CERBANIMO_CHAT_QUEST,WORKING_CAMPUS_TOPBAR,THEMED_SYSTEM_NAV,CAMPUS_BACKGROUND_DOWNLOAD,SHARED_REVIEW_SURFACE,SHARED_GUIDE_SURFACE];
const COMPATIBILITY_SCRIPTS=[ROUTE_CONTRACT,RELEASE_VERSION,SETTINGS_GATEWAY,SETTINGS_LOCAL_ROUTE,'/app/weaveling-memory-v191.js','/app/weaveling-memory-bridge-v191.js','/app/deterministic-mode-v175.js',...LEDGER_RUNTIME_SCRIPTS,HOST_NODE_SESSION,MOBILE_AI_HARDENING,'/app/gemini-task-tier-router-v213.js',GUIDE_IDENTITY_SCRIPT,REALM_SESSION_INTEGRITY,GUIDE_WORKSPACE,UNIFIED_CHAT_SYSTEM,MOSS_PLAN_APPROVAL_BUTTON,SERVER_AI_OUTPUT_NORMALIZER,CERBANIMO_CHAT_QUEST,'/extensions/civweave-antigravity-live-source-guard-v167.js','/extensions/civweave-device-credentials-v160.js','/extensions/civweave-additions-v156.js','/app/shared-tools-cleanup-v175.js','/extensions/civweave-proof-progress-v158.js','/extensions/civweave-gemini-interactions-v159.js',THEMED_SYSTEM_NAV,SHARED_GUIDE_SURFACE,PWA_UPDATE_SCRIPT];
function ensureKeyboardViewportPolicy(){
  const meta=document.querySelector('meta[name="viewport"]');
  if(!meta)return false;
  const current=String(meta.getAttribute('content')||'');
  const parts=current.split(',').map(part=>part.trim()).filter(Boolean).filter(part=>!/^interactive-widget\s*=/i.test(part));
  parts.push(KEYBOARD_VIEWPORT_POLICY);
  const next=parts.join(',');
  if(current!==next)meta.setAttribute('content',next);
  return true;
}
ensureKeyboardViewportPolicy();
let unloading=false;
addEventListener('pagehide',()=>{unloading=true});addEventListener('beforeunload',()=>{unloading=true});
function installedDisplay(){return navigator.standalone===true||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(mode=>matchMedia(`(display-mode: ${mode})`).matches)}
function launchSession(){try{return sessionStorage.getItem(LAUNCH_SESSION_KEY)==='1'}catch{return false}}
function iosBrowser(){const ua=String(navigator.userAgent||'');return /iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&Number(navigator.maxTouchPoints||0)>1)}
function iosBrowserSession(){
  if(!iosBrowser())return false;
  // Browser access is deliberately separate from PWA installed authorization.
  // The selected model still needs its own provider/device permissions.
  if(params.get('iosLocal')==='1'&&params.get('install')!=='required'){
    try{sessionStorage.setItem(IOS_BROWSER_SESSION_KEY,'1')}catch{}
    return true;
  }
  try{return sessionStorage.getItem(IOS_BROWSER_SESSION_KEY)==='1'}catch{return false}
}
function localhost(){return['localhost','127.0.0.1','::1'].includes(location.hostname)}
function developer(){if(localhost()&&params.get('developer')==='1'){try{sessionStorage.setItem(DEV_KEY,'1')}catch{}return true}try{return localhost()&&sessionStorage.getItem(DEV_KEY)==='1'}catch{return false}}
function embedded(){try{return window.top!==window.self}catch{return true}}
function clearStaleAuthorization(){try{for(const key of STALE_BOOT_KEYS)sessionStorage.removeItem(key)}catch{}}
function authorize(){try{sessionStorage.setItem(BOOT_KEY,'1');for(const key of STALE_BOOT_KEYS)sessionStorage.removeItem(key)}catch{}}
function explicitInstalled(){try{const verified=installedDisplay()||launchSession();if(params.get('installed')==='1'&&verified){authorize();return true}return verified&&sessionStorage.getItem(BOOT_KEY)==='1'}catch{return false}}
function systemSurface(){const contract=globalThis.CivweaveSystemRoutesV227;return contract?.identify?.(location.pathname)||FALLBACK_PATHS.get(location.pathname)||''}
function canonicalAppSurface(){return systemSurface()==='civweave'}
// App access is public; installed display is not a credential or entitlement.
function allowed(){return true}
function installerUrl(){const target=`${location.pathname}${location.search}${location.hash}`;const next=new URL(INSTALLER,location.origin);next.searchParams.set('install','1');next.searchParams.set('next',target.slice(0,1800));return next.href}
function closeBrowserChatBeforeRedirect(){try{globalThis.CivweaveGuideChatSurfaceV350?.close?.();globalThis.CivweavePersistentGuideChatV215?.close?.()}catch{}}
function liveHead(head=document.head){return!unloading&&document.documentElement?.isConnected&&head?.isConnected}
function addScript(src){const head=document.head;if(!liveHead(head)||document.querySelector(`script[src^="${src}"]`))return false;const script=document.createElement('script');script.src=`${src}?v=${EXPERIENCE_SCRIPT_REVISIONS[src]||ADDITIONS_VERSION}${src===THEMED_SYSTEM_NAV?'-fulltile-art-v1':''}`;script.async=false;if(!liveHead(head))return false;head.append(script);return true}
function assetCustomizationConfigured(){try{const value=JSON.parse(localStorage.getItem(ASSET_CUSTOMIZATION_STORAGE)||'{}');return value?.personalEnabled!==false&&value?.pathOverrides&&Object.keys(value.pathOverrides).length>0}catch{return false}}
function installAssetCustomizationIfConfigured(){if(!assetCustomizationConfigured())return false;return addScript(ASSET_CUSTOMIZATION)}
function installEarlyGuards(){addScript(MOBILE_AI_HARDENING);addScript(PLATFORM_STABILITY);return true}
function installSystemExperienceSupport(){const system=systemSurface();if(!system||!liveHead())return false;SYSTEM_EXPERIENCE_SCRIPTS.forEach(addScript);if(system==='fellowfare')addScript(FELLOWFARE_GUIDE_BRIDGE);installAssetCustomizationIfConfigured();return true}
function installCanonicalSystemSupport(){if(canonicalAppSurface()||!systemSurface()||!liveHead())return false;CANONICAL_SYSTEM_SCRIPTS.forEach(addScript);return true}
function installCanonicalSystemSupportWhenReady(){if(document.body)return installCanonicalSystemSupport();addEventListener('DOMContentLoaded',installCanonicalSystemSupport,{once:true});return true}
function installAdditions(){const head=document.head;if(systemSurface()||!liveHead(head))return false;if(!document.querySelector(`link[href^="${ADDITIONS_STYLE}"]`)){const link=document.createElement('link');link.rel='stylesheet';link.href=`${ADDITIONS_STYLE}?v=${ADDITIONS_VERSION}`;if(liveHead(head))head.append(link)}COMPATIBILITY_SCRIPTS.forEach(addScript);installAssetCustomizationIfConfigured();return true}
function installAdditionsWhenReady(){if(document.body)return installAdditions();addEventListener('DOMContentLoaded',installAdditions,{once:true});return true}
function resumeFromPageShow(){unloading=false;ensureKeyboardViewportPolicy();/* Ordinary browser tabs are supported; Guild permissions remain separate. */const system=systemSurface();if(system){installSystemExperienceSupport();if(system!=='civweave')installCanonicalSystemSupportWhenReady();return true}installEarlyGuards();installAdditionsWhenReady();return true}
function start(){ensureKeyboardViewportPolicy();const root=document.documentElement;/* Installation is optional on public and locally served campuses. */const system=systemSurface();if(system){root.dataset.installBoundary=system==='civweave'?'canonical':'canonical-system';root.dataset.civweaveSystemRoute=system;installSystemExperienceSupport()}else if(root)root.dataset.installBoundary=installedDisplay()?'installed':launchSession()?'pwa-launch-session':'browser';if(system==='civweave'){root.dataset.civweaveCanonicalCore='only';queueMicrotask(()=>dispatchEvent(new CustomEvent('civweave:canonical-core-only',{detail:{version:VERSION,revision:REVISION,system}})));return}if(system){root.dataset.civweaveCanonicalRealm='self-contained';installCanonicalSystemSupportWhenReady();return}installEarlyGuards();installAdditionsWhenReady()}
addEventListener('pageshow',resumeFromPageShow);start();
globalThis.CivweaveInstallBoundaryV146=Object.freeze({version:VERSION,allowed,revision:REVISION,systemSurface,canonicalAppSurface,installedDisplay,launchSession,explicitInstalled,developer,embedded,installerUrl,authorize,clearStaleAuthorization,closeBrowserChatBeforeRedirect,ensureKeyboardViewportPolicy,installEarlyGuards,installSystemExperienceSupport,installCanonicalSystemSupport,installCanonicalSystemSupportWhenReady,installAdditions,installAdditionsWhenReady,resumeFromPageShow,assetCustomizationConfigured,installAssetCustomizationIfConfigured,additionsVersion:ADDITIONS_VERSION,publicBrand:'Civweave',canonicalPolicy:'five-system-first-class-routes-v350-canonical-chat-owner',canonicalSystemCount:5,canonicalAutoScripts:0,canonicalSubsystemSupportScripts:CANONICAL_SYSTEM_SCRIPTS.length,canonicalExperienceScripts:SYSTEM_EXPERIENCE_SCRIPTS.length,canonicalSubsystemCompatibility:'route-version-settings-only-no-legacy-additions',settingsGatewayRevision:'v317-single-owner-first-click-only',settingsLocalRouteRevision:'v323-lightweight-downloaded-local-option',settingsLaunchPolicy:'gateway-plus-lightweight-local-route-no-controller-lifecycle-repair-or-delegation',realmLocalAISettingsRevision:'v323-view-only-tab-actions-lazy',legacyChatRuntimePolicy:'removed-from-current-source-v251',systemsMeshRevision:'v251-five-system-non-privileged-event-contract',ledgerContractRevision:'v1-nontransferable-burnable-buttons-acorns',rewardLedgerRevision:'v2.1-account-scoped-device-local-chains',fulfillmentLedgerRevision:'v1-paired-burn-reward-settlement',nodeAiMeshRevision:'v1-node-owned-service-discovery-routing',questVeilRevision:'v1-mandatory-human-ledger-gate-plus-mesh-batches',questVeilHumanLedgerPolicy:'raw-task-chronicle-never-human-visible',questVeilMeshBountyPolicy:'per-item:learning=1-acorn;labor-material-exchange=1-button',campusBackgroundDownloadRevision:'v241-worker-owned-download-bottom-progress-rail',radioRecommendationRevision:'v233-every-page-30-minute-snooze-bottom-left',radioSafeStationRevision:'v1-general-audience-independent-queue',radioTrackSuggestionRevision:'v241-playlist-context-track-links',radioFloatingPlacementRevision:'v236-bottom-left-above-shared-nav',sharedReviewSurfaceRevision:'v234-chat-owned-review-and-weaves-under-review',sharedGuideSurfaceRevision:'v236-navigation-lifecycle-v424-mirror-into-v350-canonical-thread',realmSessionIntegrityRevision:'v237-realm-local-memory-handover-state-repair',guideWorkspaceRevision:'v350-single-current-chat-surface',guideSurfaceOwnershipPolicy:'v350-single-current-surface-five-private-ledgers-handover-only-cross-realm',workingCampusTopbarRevision:'v243-sticky-top-map-launch-contract',mobileAiHardeningRevision:'v302-mobile-fullscreen-chat-interrupted-test-recovery',mapLaunchRevision:'v243-register-route-handler-or-open-event',fellowfareGuideBridgeRevision:'v236-native-workbench-shared-thread',assetCustomizationRevision:'v239-local-path-overrides-on-demand',guideIdentityRevision:'v216-explicit-responder-ownership',guideIdentityPolicy:'explicit-selected-guide-or-explicit-handoff',guideIdentityMigration:'realm-action-owner',guideWorkspaceSubmissionPipelines:1,guideWorkspaceGuideCount:5,guideWorkspaceThreadPolicy:'five-realm-local-ledgers-plus-explicit-handover',guideWorkspaceWindowPolicy:'single-current-surface-explicit-guide-selector',pwaUpdateRevision:'v250-installed-entry-every-launch',aiSettingsBindGuard:'retired-v317-no-input-no-prototype-patch',aiSettingsPersistenceRepair:'controller-owned-on-demand-v317',platformStabilityGuard:'v159-dom-ready-safe',navigationLifecycleRevision:'v424-head-capture-bfcache-resume',browserBoundaryRevision:'browser-first-v1-unrestricted-public-entry-separate-account-auth',browserRuntimePolicy:'browser-first-install-optional',iosBrowserAccessPolicy:'ios-only-separate-session-not-installed',keyboardViewportPolicy:'resizes-content',keyboardViewportPolicySource:'viewport-meta',installedQueryIsAuthorization:false,launchSessionKey:LAUNCH_SESSION_KEY,compatibilityDomReady:true,onlineSelfHeal:false,missingAssetDetails:true,unifiedChatCapabilityLoad:'eager-before-shared-guide-v1',mossLearningPlanApprovalSurface:'approve-revise-deny-v2'});
})();
