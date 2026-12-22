import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');
const [bridge,installer,manifestText,installedEntryHtml,installedEntryRuntime,boundary]=await Promise.all([
  read('public/app/pwa-install-prompt-v250.js'),
  read('public/install-v130.js'),
  read('public/app/manifest.webmanifest'),
  read('public/app/installed-entry-v146.html'),
  read('public/app/installed-entry-v146.js'),
  read('public/app/install-boundary-v146.js')
]);

const exactEntry='/app/pwa-start-v436.html?installed=1&system=civweave&source=installer-open';
const legacyEntry='/app/installed-entry-v146.html?installed=1&system=civweave';
const staleInstallerEntry='/app/?system=civweave&installed=1';
const manifest=JSON.parse(manifestText);

assert.equal(manifest.start_url,'/app/pwa-start-v436.html?installed=1&system=civweave&source=pwa-manifest-v436','fresh installed launches must use the current bounded-refresh HTML');
assert.equal(manifest.launch_handler?.client_mode,'navigate-new','installed launches must produce a dedicated PWA launch event');
assert.ok(bridge.includes(`const ENTRY='${exactEntry}'`),'front-door bridge must use the exact installed entry');
assert.ok(installer.includes(`const ENTRY = '${legacyEntry}';`),'legacy fallback installer must keep its separately gated entry');
assert.ok(!bridge.includes(`const ENTRY='${staleInstallerEntry}'`),'front-door bridge must never point installed launch back at /app/');
assert.ok(!installer.includes(`const ENTRY = '${staleInstallerEntry}'`),'fallback installer must never point installed launch back at /app/');

const installClickStart=bridge.indexOf('function ownInstallClick(event)');
const installClickEnd=bridge.indexOf('async function ownCampusClick',installClickStart);
const installClick=bridge.slice(installClickStart,installClickEnd);
const promptStart=bridge.indexOf('function openNativeInstallPrompt(');
const promptBody=bridge.slice(promptStart,installClickStart);
assert.ok(installClickStart>=0&&installClickEnd>installClickStart&&promptStart>=0,'single native click owner and prompt helper must exist');
assert.match(installClick,/if\(prompt\)\{promptEvent=null;openNativeInstallPrompt\(prompt,button\);return\}/,'native prompt is consumed directly on the fresh click');
assert.match(promptBody,/prompt\.prompt\(\);Promise\.resolve\(prompt\.userChoice\)/,'prompt must be called synchronously before observing user choice');
assert.doesNotMatch(installClick,/await|prepareShell\(|scheduleShellUpgrade\(/,'install click cannot wait for shell preparation');
assert.ok(bridge.includes("installSequencingPolicy:'native-install-first-stage-shell-no-controller-change-during-launch'"));
assert.ok(bridge.includes("promptAvailabilityPolicy:'capture-beforeinstallprompt-call-prompt-synchronously-observe-user-choice-with-watchdog-except-opera-desktop-browser-managed'"));
assert.ok(bridge.includes("installStatePolicy:'confirmed-install-or-origin-marker-hint-opens-entry'"));
assert.match(bridge,/function appRuntime\(\)\{return standalone\(\)\|\|launchSession\(\)\}/,'origin marker cannot authorize standalone or a launch session');
assert.match(bridge,/if\(outcome==='accepted'\)\{rememberInstalled\('beforeinstallprompt-accepted'\);[^}]*scheduleShellUpgrade\('install-accepted'\)/,'accepted native prompt stages worker upgrade');
assert.ok(bridge.includes("activation:'deferred-until-safe'"),'shell activation must remain deferred');
assert.ok(bridge.includes('eagerShellPreparation:false'),'bridge must explicitly forbid eager shell preparation');
assert.ok(bridge.includes('firstPaintShellWork:false'),'bridge must explicitly forbid first-paint shell work');
assert.ok(bridge.includes('eagerRelatedAppDiscovery:false'),'bridge must keep related-app discovery off first paint');
assert.ok(bridge.includes('cacheDistinctPath:true'),'bridge must escape old service-worker cache entries by pathname');

assert.equal((installer.match(/location\.assign\(ENTRY\)/g)||[]).length,1,'fallback installer may navigate to ENTRY only from installed display, never after browser install acceptance');
assert.ok(installer.includes('this browser tab remains installer-only'),'accepted browser install must remain on the installer');
assert.ok(!installer.includes('Civweave installed. Opening the campus now'),'browser install acceptance must not jump directly into campus runtime');
assert.ok(!installer.includes('You can open the online campus immediately'),'installer guidance must not advertise retired browser runtime');

assert.ok(installedEntryHtml.includes("const LAUNCH_SESSION_KEY='civweave.pwa.launch-session.v1'"),'installed entry must use a session-scoped PWA launch authorization');
assert.ok(installedEntryHtml.includes('globalThis.launchQueue.setConsumer'),'installed entry must consume the browser PWA launch event when display mode is misreported');
assert.ok(installedEntryHtml.includes("sessionStorage.setItem(LAUNCH_SESSION_KEY,'1')"),'PWA launch authorization must remain session-scoped');
assert.ok(installedEntryHtml.includes("if(params.get('installed')!=='1')return false"),'installed entry query must not authorize arbitrary browser navigation');
assert.ok(installedEntryHtml.includes('location.replace(installer.href)'),'browser display without installed proof must fail closed to the installer');
assert.ok(installedEntryRuntime.includes('async function installedLaunchAuthorized()'),'installed runtime must re-check launch authorization before booting');
assert.ok(installedEntryRuntime.includes("browserRuntimePolicy:'installed-display-or-pwa-launch-session'"),'installed runtime must accept only installed display or PWA launch session');
assert.ok(boundary.includes('function allowed(){return true}'),'Working Campus must allow ordinary browser presentation');
assert.ok(boundary.includes('installedQueryIsAuthorization:false'),'Working Campus must keep installed=1 non-authorizing');
assert.ok(!boundary.includes('civweave.pwa.installed-capability.v1'),'fresh-install path must not restore a durable browser-visible runtime capability');

console.log(JSON.stringify({
  ok:true,
  revision:'fresh-install-paths-v9-native-first-bounded-refresh',
  exactEntry,
  shellPrimedBeforeClick:false,
  shellPreparationUserInitiated:true,
  shellPreparationForcesReleaseCheck:false,
  promptSynchronousOnFreshClick:true,
  nativePromptAcceptanceCreatesLaunchHint:true,
  rememberedMarkerIsLaunchSession:false,
  cacheDistinctPath:true,
  legacyFallbackInstallerEntry:legacyEntry,
  browserRuntime:'browser-first-install-optional',
  pwaLaunchSession:true,
  installedQueryAuthorization:false,
  staleAppInstallerEntry:false
},null,2));
