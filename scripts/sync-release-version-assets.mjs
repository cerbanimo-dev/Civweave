import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const defaultRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const semver=/^\d+\.\d+\.\d+$/;

// Release identity is not a route, capability, cache-owner or interface policy.
// Prepare every change before writing so a missing marker cannot leave half of
// the public graph on a new release. Imports are read-safe; the release tool
// invokes this function explicitly through the CLI below.
export async function syncReleaseVersionAssets({root=defaultRoot,dryRun=false}={}){
  root=path.resolve(root);
  const read=relative=>readFile(path.join(root,relative),'utf8');
  const optionalRead=async relative=>{try{return await read(relative)}catch(error){if(error.code==='ENOENT')return null;throw error}};
  const version=(await read('VERSION')).trim(),pkg=JSON.parse(await read('package.json'));
  if(!semver.test(version))throw new Error('VERSION must contain a semantic release version.');
  if(pkg.version!==version)throw new Error(`package.json ${pkg.version} does not match VERSION ${version}.`);
  const prepared=new Map(),serverPrefix=`releases/${version}/server/`;
  const sealed=(await optionalRead(`releases/${version}/release.json`))!==null;

  function replaceRequired(source,pattern,replacement,label,{many=false}={}){
    const expression=new RegExp(pattern.source,pattern.flags.includes('g')?pattern.flags:pattern.flags+'g');
    const matches=[...source.matchAll(expression)];
    if(!matches.length||(!many&&matches.length!==1))throw new Error(`${label}: expected ${many?'at least one':'one'} release marker, found ${matches.length} while synchronizing Civweave ${version}.`);
    return source.replace(expression,replacement);
  }
  const release=(_match,prefix,suffix='')=>prefix+version+suffix;
  const constant=(source,name,label)=>replaceRequired(source,new RegExp(`(\\bconst\\s+${name}\\s*=\\s*['"])\\d+\\.\\d+\\.\\d+(['"]\\s*;)`),release,label);
  async function stage(relative,transform){
    const previous=prepared.get(relative),before=previous?previous.before:await read(relative);
    let after;try{after=transform(previous?previous.after:before)}catch(error){throw new Error(`${relative}: ${error.message}`,{cause:error})}
    prepared.set(relative,{before,after});
  }

  await stage('public/index.html',source=>replaceRequired(source,/(target\.searchParams\.set\('version',')\d+\.\d+\.\d+('\))/,release,'public launch release fallback'));
  await stage('public/app/index.html',source=>{
    source=replaceRequired(source,/(<span class="version">v)\d+\.\d+\.\d+(<\/span>)/,release,'optional installer version badge');
    // These request tokens carry the release identity of the installer runtime
    // and manifest. Their existing revision suffixes remain unchanged.
    return source.replace(/((?:\/install-v130\.(?:js|css)|\/app\/manifest\.webmanifest)\?v=)\d+\.\d+\.\d+/g,(_match,prefix)=>prefix+version);
  });
  const manifestSource=await read('public/app/manifest.webmanifest'),manifest=JSON.parse(manifestSource);
  if(!/^Civweave v\d+\.\d+\.\d+$/.test(manifest.name||''))throw new Error('Manifest release name marker is missing.');
  const launch=new URL(manifest.start_url,'https://civweave.invalid');
  if(launch.origin!=='https://civweave.invalid'||!/^\/app\/[a-z0-9-]+\.html$/i.test(launch.pathname))throw new Error('Manifest must select a same-origin app launch document.');
  prepared.set('public/app/manifest.webmanifest',{before:manifestSource,after:replaceRequired(manifestSource,/("name"\s*:\s*"Civweave v)\d+\.\d+\.\d+(")/,release,'manifest release name')});
  await stage('public/install-v130.js',source=>constant(source,'VERSION','installer runtime version'));
  await stage('public/app/installed-entry-v146.html',source=>replaceRequired(source,/(installed-entry-v146\.js\?v=)\d+\.\d+\.\d+([^"'\s]*)/,release,'compatibility entry request release'));
  await stage('public/app/installed-entry-v146.js',source=>{
    source=constant(source,'FALLBACK_VERSION','compatibility entry fallback version');
    return replaceRequired(source,/(CivweaveInstalledEntryV146=Object\.freeze\(\{version:')\d+\.\d+\.\d+(-[^']+')/,release,'compatibility entry exported release');
  });
  await stage(`public${launch.pathname}`,source=>{
    source=constant(source,'VERSION','manifest launch release version');
    return replaceRequired(source,/(const\s+SHELL_WORKER_URL\s*=\s*'\/service-worker-v203\.js\?v=)\d+\.\d+\.\d+([&'])/,release,'manifest launch worker release');
  });
  await stage('public/app/install-boundary-v146.js',source=>constant(source,'VERSION','install boundary release version'));
  await stage('public/service-worker-core-v208.js',source=>constant(source,'VERSION','service-worker core release version'));
  for(const relative of ['public/app/working-campus-v156.html','public/app/working-campus-v440.html'])await stage(relative,source=>{
    source=replaceRequired(source,/(<title>[^<]*\bv)\d+\.\d+\.\d+(<\/title>)/,release,'campus visible release title');
    source=replaceRequired(source,/(<b class="version-chip">v)\d+\.\d+\.\d+(<\/b>)/,release,'campus visible release badge');
    return source.replace(/(\/app\/working-campus-v(?:156|440)\.html\?(?:[^"'<>]*?&)?version=)\d+\.\d+\.\d+(?=&|["'])/g,(_match,prefix)=>prefix+version);
  });
  await stage('public/app/themed-system-nav-v178.js',source=>replaceRequired(source,/(\bROUTES\?\.urlFor\?\.\([^{}]*\{\s*version:')\d+\.\d+\.\d+(')/g,release,'navigation route invocation release',{many:true}));
  await stage('public/app/working-campus-v156.part4.txt',source=>replaceRequired(source,/(\broutes\.navigate\([^{}]*\{\s*version:')\d+\.\d+\.\d+(')/g,release,'campus route invocation release',{many:true}));

  // Only the newly materialized target release is eligible for server changes.
  // Old source fingerprints in these adapter files are implementation markers;
  // updating them would break the stored runtime transformations.
  await stage(serverPrefix+'server-gateway-v131-base.mjs',source=>{
    source=constant(source,'VERSION','gateway base release version');
    source=replaceRequired(source,/(const\s+BUILD\s*=\s*')\d+\.\d+\.\d+(-[^']+';)/,release,'gateway build release');
    return replaceRequired(source,/(Civweave v)\d+\.\d+\.\d+( fixed-settings-layer device package)/,release,'gateway release description');
  });
  await stage(serverPrefix+'server-gateway-v131.mjs',source=>replaceRequired(source,/(const\s+VERSION\s*=\s*')\d+\.\d+\.\d+(-render-installed-runtime-v132';)/,release,'gateway wrapper release'));
  await stage(serverPrefix+'server-local-v131.mjs',source=>{
    source=replaceRequired(source,/(Civweave local v)\d+\.\d+\.\d+( patch)/,release,'local runtime release description');
    source=replaceRequired(source,/(,"const VERSION = ')\d+\.\d+\.\d+(';",'local version marker')/,release,'local version marker');
    source=replaceRequired(source,/(,"const BUILD = ')\d+\.\d+\.\d+(-settings-layer-local-runtime';",'local build marker')/,release,'local build marker');
    source=replaceRequired(source,/(,"const CW_VERSION = ')\d+\.\d+\.\d+(';",'generated runtime version marker')/,release,'generated runtime version marker');
    source=replaceRequired(source,/(,"const CW_BUILD = ')\d+\.\d+\.\d+(-settings-layer-local-runtime';",'generated runtime build marker')/,release,'generated runtime build marker');
    return replaceRequired(source,/(\?build=)\d+\.\d+\.\d+(')/,release,'local runtime import release');
  });
  prepared.set('public/VERSION',{before:await optionalRead('public/VERSION'),after:version+'\n'});

  const changed=[...prepared].filter(([,value])=>value.after!==value.before).map(([relative])=>relative);
  if(sealed&&changed.some(relative=>relative.startsWith(serverPrefix)))throw new Error(`releases/${version} is sealed by release.json; its server snapshot is immutable. Materialize a new version instead.`);
  if(!dryRun){
    // Check the complete staged source set again before committing any writes.
    // A concurrent editor must not be silently overwritten by release tooling.
    for(const [relative,value] of prepared){
      if(await optionalRead(relative)!==value.before)throw new Error(`${relative} changed while release synchronization was being prepared. No changes were written.`);
    }
    for(const relative of changed)await writeFile(path.join(root,relative),prepared.get(relative).after,'utf8');
  }
  return {ok:true,version,dryRun,serverTargets:serverPrefix.slice(0,-1),preservedLaunchOwner:launch.pathname,componentVersionsIndependent:true,changed};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let root=defaultRoot,dryRun=false;
  for(let index=2;index<process.argv.length;index++){
    const argument=process.argv[index];
    if(argument==='--root'&&process.argv[index+1])root=process.argv[++index];
    else if(argument==='--dry-run')dryRun=true;
    else throw new Error(`Unknown or incomplete release synchronization argument: ${argument}`);
  }
  console.log(JSON.stringify(await syncReleaseVersionAssets({root,dryRun}),null,2));
}
