import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');
const readBytes=path=>readFile(new URL(`../${path}`,import.meta.url));
const [installerHtml,bridge,offlineStatus,brand,logoSvg,hostSetup,anchor,setup,frontDoor]=await Promise.all([
  read('public/app/index.html'),
  read('public/app/pwa-install-prompt-v250.js'),
  read('public/app/offline-campus-status-v211.js'),
  read('public/app/civweave-brand.js'),
  read('public/app/logos/civweave.svg'),
  read('public/host-setup.html'),
  read('public/host-local-anchor.html'),
  read('scripts/setup-cloudflare-node.mjs'),
  read('public/app/front-door-prismatic-v301.css')
]);

const entry="/app/installed-entry-v146?installed=1&system=civweave";
const exactEntry="/app/pwa-start-v436.html?installed=1&system=civweave&source=installer-open";
const civweavePrismatic='/app/logos/civweave-prismatic-wordmark-v1.png';
const cerbanimoMark='/app/logos/cerbanimo-steward-mark-v1.png';
const frontDoorCss='/app/front-door-prismatic-v301.css';
const canonicalCivweave='/app/logos/civweave-pwa-512-v247.png';
const canonicalCerbanimo='/app/logos/cerbanimo-steward-mark-v1.png?v=white-rgb-v2';
const dayLogo='/app/logos/civweave-branded-heart-512-v449.png';
const nightLogo='/app/logos/civweave-branded-heart-512-v449.png';
const pngSignature=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);

for(const path of ['public/app/logos/civweave-prismatic-wordmark-v1.png']){
  const bytes=await readBytes(path);
  assert.ok(bytes.subarray(0,8).equals(pngSignature),`${path} must contain real PNG bytes`);
  assert.equal(bytes.subarray(12,16).toString('ascii'),'IHDR',`${path} must contain a PNG IHDR`);
  assert.ok(bytes.readUInt32BE(16)>=512&&bytes.readUInt32BE(20)>=512,`${path} must be at least 512px in both dimensions`);
}
const cerbanimoBytes=await readBytes('public/app/logos/cerbanimo-steward-mark-v1.png');
assert.ok(cerbanimoBytes.subarray(0,8).equals(pngSignature),'Cerbanimo compatibility mark must contain real PNG bytes');
assert.equal(cerbanimoBytes.subarray(12,16).toString('ascii'),'IHDR','Cerbanimo compatibility mark must contain a PNG IHDR');
assert.equal(cerbanimoBytes.readUInt32BE(16),48,'Cerbanimo compatibility mark width must stay at the verified uncropped display size');
assert.equal(cerbanimoBytes.readUInt32BE(20),72,'Cerbanimo compatibility mark height must stay at the verified uncropped display size');
assert.equal(cerbanimoBytes.readUInt8(25),2,'Cerbanimo compatibility mark must stay truecolor RGB, never indexed/paletted');

assert.ok(bridge.includes(`const ENTRY='${exactEntry}'`),'installed Open Civweave button must use the exact bounded-refresh installed entry');
assert.ok(!bridge.includes("const ENTRY='/app/?system=civweave&installed=1'"),'PWA bridge must not route Open Civweave back into the installer');
assert.ok(bridge.includes("const HOST_SETUP_PATH='/host-setup.html'"),'PWA bridge must have a dedicated Guildkeeper setup destination');
assert.ok(bridge.includes("current.searchParams.get('host_setup')!=='1'"),'legacy /app/?host_setup=1 links must redirect out of the app boundary');
assert.ok(installerHtml.includes('/app/pwa-install-prompt-v250.js'),'installer must load the cache-distinct v250 PWA front-door bridge');
assert.ok(!installerHtml.includes('/app/pwa-install-prompt-v249.js'),'installer must not load the stale-cache-prone v249 bridge');
assert.ok(installerHtml.includes('/app/installer-repair-only-v2.js'),'installer must load the cache-distinct v2 repair bridge');
assert.ok(!installerHtml.includes('/app/installer-repair-only-v1.js'),'installer must not load the stale shell-cached v1 repair bridge');
assert.ok(installerHtml.includes('/app/offline-campus-status-v211.js'),'installer must load the cache-distinct lazy offline status bridge');
assert.ok(!installerHtml.includes('setInterval(renderProgress,1000)'),'installer must not churn progress DOM every second before input');
assert.ok(bridge.includes('eagerRelatedAppDiscovery:false')&&bridge.includes('firstInputSafe:true'),'PWA bridge must keep native related-app discovery off the first-paint path');
assert.ok(bridge.includes('cacheDistinctPath:true'),'PWA bridge must declare that its pathname escapes stale service-worker caches');
assert.ok(offlineStatus.includes('eagerStatusLookup:false')&&offlineStatus.includes('firstInputSafe:true'),'offline status must stay dormant until download intent');
assert.ok(!offlineStatus.includes("addEventListener('load',askCurrentStatus"),'offline status must not touch service-worker campus state at page load');
assert.ok(!installerHtml.includes('/app/pwa-install-prompt-v247.js?v=front-door-v3-install-only-runtime'),'installer must not boot the deadlocking v247 bridge');
assert.ok(!installerHtml.includes('/app/pwa-install-prompt-v246.js?v=pwa-install-v246'),'installer must not boot the cache-colliding legacy bridge');
assert.ok(installerHtml.includes(`<img src="/app/logos/civweave-branded-heart-512-v449.png" alt="Civweave">`),'installer header must use the current Civweave branded-heart icon');
assert.ok(installerHtml.includes(`<link rel="icon" href="/app/logos/civweave-branded-heart-192-v449.png" type="image/png">`),'installer favicon must use the current branded-heart icon');
assert.ok(hostSetup.includes(`${entry}&source=host-setup`),'Guildkeeper setup must enter Civweave through installed entry');
assert.ok(hostSetup.includes('/host-local-anchor.html'),'Guildkeeper setup must expose local Anchor setup');
assert.ok(hostSetup.includes('CONNECT GUILDKEEPER PAYOUTS'),'Guildkeeper setup must include connected payout onboarding');
assert.ok(hostSetup.includes('http://127.0.0.1:8787/app/node-ai-operator-v1.html#liveCommerce'),'Guildkeeper setup must route payout connection through the local operator console');
assert.ok(anchor.includes('6. Connect Guildkeeper payouts')&&anchor.includes('http://127.0.0.1:8787/app/node-ai-operator-v1.html#liveCommerce')&&anchor.includes('transfer capability as active'),'local Anchor setup must continue into Stripe connected-account onboarding and keep revenue gated on active transfer capability');
assert.ok(hostSetup.includes("localStorage.setItem(STEWARD_KEY,'1')"),'Guildkeeper setup must retain the compatibility browser marker');
assert.ok(anchor.includes('href="/host-setup.html"'),'Anchor setup must return to dedicated Guildkeeper setup');
assert.ok(setup.includes('Guildkeeper setup: ${pagesOrigin}/host-setup.html'),'Cloudflare Guild provisioning must print the dedicated Guildkeeper setup URL on the durable Pages underlay');
assert.ok(brand.includes(`const DAY_LOGO='${dayLogo}'`),'brand layer must preserve the current Civweave day logo source');
assert.ok(brand.includes(`const NIGHT_LOGO='${nightLogo}'`),'brand layer must preserve the current Civweave night logo source');
assert.ok(brand.includes('const CANONICAL_LOGO=DAY_LOGO'),'brand layer must use the day logo as its canonical static fallback');
assert.ok(brand.includes('function logoForLocalClock('),'brand layer must retain the day/night clock switch');
assert.ok(logoSvg.includes('/app/logos/civweave-pwa-512-v247.png'),'SVG compatibility wrapper must retain its legacy compatibility asset');

for(const [name,source] of [['installer',installerHtml],['Guildkeeper setup',hostSetup],['local Anchor',anchor]]){
  if(name==='installer'){
    assert.ok(source.includes(civweavePrismatic),'installer must retain legacy Civweave compatibility raster');
    assert.ok(source.includes(cerbanimoMark),'installer must retain legacy Cerbanimo compatibility raster');
  }else{
    assert.ok(source.includes('guild-console-body')&&source.includes('class="guild-console-head"'),name+' must use the dedicated Guild console header');
    assert.ok(source.includes('class="gauntlet-link"')&&source.includes('/app/assets/generated/civweave-navigation-icons/'),name+' must preserve its Back control and Guild navigation icon');
  }
  assert.ok(source.includes(frontDoorCss),`${name} must load the shared prismatic front-door design`);
  assert.ok(source.includes('cw-frontdoor'),`${name} must opt into the shared front-door surface`);
}
assert.ok(installerHtml.includes('cw-installer'),'installer must use the installer-specific prismatic layout');
assert.ok(hostSetup.includes('cw-steward'),'Guildkeeper setup must retain the legacy prismatic layout selector');
assert.ok(anchor.includes('cw-anchor'),'Anchor setup must use the Anchor-specific prismatic layout');
assert.ok(frontDoor.includes('--fd-pink:#ff69c8'),'front-door design must retain the pink convergence lane');
assert.ok(frontDoor.includes('--fd-cyan:#6fddff'),'front-door design must retain the cyan convergence lane');
assert.ok(frontDoor.includes('--fd-gold:#ffc96d'),'front-door design must retain the gold convergence lane');
assert.ok(frontDoor.includes('--fd-violet:#9b72ff'),'front-door design must retain the violet convergence lane');
assert.ok(frontDoor.includes('.cw-brand-lockup'),'front-door design must keep the shared dual-brand lockup');
assert.ok(frontDoor.includes('body.cw-installer'),'front-door design must cover the installer');
assert.ok(frontDoor.includes('body.cw-steward'),'front-door design must retain the legacy Guildkeeper layout selector');
assert.ok(frontDoor.includes('body.cw-anchor'),'front-door design must cover local Anchor setup');
assert.ok(frontDoor.includes('@media(prefers-reduced-motion:reduce)'),'front-door ambient motion must respect reduced-motion preferences');
assert.ok(frontDoor.includes(canonicalCivweave),'front-door display must retain the verified compatibility logo fallback');
assert.ok(frontDoor.includes(canonicalCerbanimo),'front-door display must use the verified white-background truecolor Cerbanimo compatibility mark');
assert.ok(frontDoor.includes('.cw-platform-logo,.cw-steward-logo{display:none!important}'),'compatibility rasters must not be rendered directly');
assert.ok(frontDoor.includes("background:#fff url('/app/logos/cerbanimo-steward-mark-v1.png?v=white-rgb-v2')"),'Cerbanimo compatibility mark must render its verified RGB asset on an opaque white field');

console.log(JSON.stringify({
  ok:true,
  revision:'installer-front-door-v12-current-logo-clock',
  installedEntry:exactEntry,
  hostSetup:'/host-setup.html',
  launcher:'/app/pwa-install-prompt-v250.js',
  repairBridge:'/app/installer-repair-only-v2.js',
  offlineStatus:'/app/offline-campus-status-v211.js',
  firstInputSafe:true,
  dayLogo,
  nightLogo,
  civweavePrismatic,
  cerbanimoMark,
  canonicalCivweave,
  canonicalCerbanimo,
  frontDoorCss
},null,2));
