import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,copyFile,mkdir,rm,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const repository=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sourceVersion=(await readFile(path.join(repository,'VERSION'),'utf8')).trim();
const nextVersion='9.99.999';
const sourceFiles=[
  'public/index.html','public/app/index.html','public/app/manifest.webmanifest',
  'public/install-v130.js','public/app/installed-entry-v146.html','public/app/installed-entry-v146.js',
  'public/app/pwa-start-v436.html','public/app/install-boundary-v146.js',
  'public/app/working-campus-v156.html','public/app/working-campus-v440.html',
  'public/app/working-campus-v156.part4.txt','public/app/themed-system-nav-v178.js',
  'public/service-worker-core-v208.js','public/app/system-routes-v227.js',
  'public/service-worker-v203.js','public/service-worker-v156.js','public/app/working-campus-v156.js',
  'scripts/verify-device-package-self-heal-v184.mjs',
];
const serverFiles=['server-gateway-v131-base.mjs','server-gateway-v131.mjs','server-local-v131.mjs'];
const untouchedFiles=['public/app/system-routes-v227.js','public/service-worker-v203.js','public/service-worker-v156.js','public/app/working-campus-v156.js','scripts/verify-device-package-self-heal-v184.mjs'];
async function fixture(t){
  const root=await mkdtemp(path.join(os.tmpdir(),'civweave-release-sync-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const put=async(relative,value)=>{await mkdir(path.dirname(path.join(root,relative)),{recursive:true});await writeFile(path.join(root,relative),value)};
  await put('VERSION',nextVersion+'\n');
  const pkg=JSON.parse(await readFile(path.join(repository,'package.json'),'utf8'));pkg.version=nextVersion;
  await put('package.json',JSON.stringify(pkg,null,2)+'\n');
  for(const relative of sourceFiles)await put(relative,await readFile(path.join(repository,relative)));
  for(const name of serverFiles){
    const source=await readFile(path.join(repository,'releases',sourceVersion,'server',name));
    await put(`releases/${nextVersion}/server/${name}`,source);
    await put(`releases/${sourceVersion}/server/${name}`,source);
  }
  await put(`releases/${sourceVersion}/release.json`,JSON.stringify({version:sourceVersion,immutable:true}));
  // Execute the checked-in utility in an isolated tree, including while proving
  // the regression against a predecessor that did not yet honor --root.
  await copyFile(path.join(repository,'scripts/sync-release-version-assets.mjs'),path.join(root,'scripts/sync-release-version-assets.mjs'));
  const read=relative=>readFile(path.join(root,relative),'utf8');
  const run=(...args)=>execFileSync(process.execPath,[path.join(root,'scripts/sync-release-version-assets.mjs'),'--root',root,...args],{cwd:os.tmpdir(),encoding:'utf8',stdio:['ignore','pipe','pipe']});
  return {root,put,read,run};
}
async function snapshot(root){
  const result={};
  async function visit(relative=''){
    for(const entry of await readdir(path.join(root,relative),{withFileTypes:true})){
      const name=path.join(relative,entry.name);
      if(entry.isDirectory())await visit(name);else result[name]=await readFile(path.join(root,name),'utf8');
    }
  }
  await visit();return result;
}
const declared=(source,name)=>source.match(new RegExp(`const\\s+${name}\\s*=\\s*['"]([^'"]+)['"]`))?.[1];

test('release synchronization advances only release identities and preserves current launch, routes, and component contracts',async t=>{
  const f=await fixture(t),before=await snapshot(f.root),result=JSON.parse(f.run());
  assert.equal(result.version,nextVersion);
  assert.ok(result.changed.includes('public/app/pwa-start-v436.html'));
  assert.ok(result.changed.includes('public/app/working-campus-v440.html'));
  assert.equal(await f.read('public/VERSION'),nextVersion+'\n');
  const oldManifest=JSON.parse(before['public/app/manifest.webmanifest']),manifest=JSON.parse(await f.read('public/app/manifest.webmanifest'));
  assert.equal(manifest.name,`Civweave v${nextVersion}`);
  assert.deepEqual({...manifest,name:oldManifest.name},oldManifest,'Release synchronization must not replace start_url, shortcuts, sharing, or any other manifest behavior.');
  assert.equal(manifest.start_url,oldManifest.start_url);
  assert.match(manifest.start_url,/\/app\/pwa-start-v436\.html/);
  for(const relative of untouchedFiles)assert.equal(await f.read(relative),before[relative],`${relative} must retain its independent component revision and behavior.`);
  for(const [relative,name] of [
    ['public/install-v130.js','VERSION'],['public/app/installed-entry-v146.js','FALLBACK_VERSION'],
    ['public/app/install-boundary-v146.js','VERSION'],['public/service-worker-core-v208.js','VERSION'],
    ['public/app/pwa-start-v436.html','VERSION'],
  ])assert.equal(declared(await f.read(relative),name),nextVersion,relative);
  const start=await f.read('public/app/pwa-start-v436.html');
  const worker=new URL(declared(start,'SHELL_WORKER_URL'),'https://civweave.test');
  assert.equal(worker.searchParams.get('v'),nextVersion);
  assert.equal(worker.searchParams.get('revision'),new URL(declared(before['public/app/pwa-start-v436.html'],'SHELL_WORKER_URL'),'https://civweave.test').searchParams.get('revision'));
  assert.equal(declared(await f.read('public/service-worker-core-v208.js'),'BUILD'),declared(before['public/service-worker-core-v208.js'],'BUILD'));
  assert.equal(declared(await f.read('public/app/themed-system-nav-v178.js'),'VERSION'),declared(before['public/app/themed-system-nav-v178.js'],'VERSION'));
  assert.match(await f.read('public/app/install-boundary-v146.js'),/browserRuntimePolicy:'browser-first-install-optional'/);
  for(const relative of sourceFiles){
    const after=await f.read(relative);
    assert.equal(after.replaceAll(nextVersion,sourceVersion),before[relative],`${relative} changed more than release identity literals.`);
  }
  for(const name of serverFiles){
    const relative=`releases/${nextVersion}/server/${name}`;
    assert.equal((await f.read(relative)).replaceAll(nextVersion,sourceVersion),before[relative],`Server materialization changed an implementation marker: ${name}`);
    assert.equal(await f.read(`releases/${sourceVersion}/server/${name}`),before[`releases/${sourceVersion}/server/${name}`],'Earlier release snapshots must remain unchanged.');
  }
  const once=await snapshot(f.root),again=JSON.parse(f.run());
  assert.deepEqual(again.changed,[],'An already coherent release must be idempotent.');
  assert.deepEqual(await snapshot(f.root),once);
});

test('a missing required marker aborts before writing any staged public or server changes',async t=>{
  const f=await fixture(t),relative=`releases/${nextVersion}/server/server-local-v131.mjs`;
  await f.put(relative,(await f.read(relative)).replace("'generated runtime build marker'","'missing-required-marker'"));
  const before=await snapshot(f.root);
  assert.throws(()=>f.run(),error=>{assert.match(String(error.stderr),/generated runtime build marker/);return true});
  assert.deepEqual(await snapshot(f.root),before,'A late validation failure must not leave a partially synchronized release.');
});

test('sealed release server content cannot be rewritten and dry-run never writes',async t=>{
  const f=await fixture(t),before=await snapshot(f.root),planned=JSON.parse(f.run('--dry-run'));
  assert.ok(planned.changed.length>0);assert.deepEqual(await snapshot(f.root),before);
  await f.put(`releases/${nextVersion}/release.json`,JSON.stringify({version:nextVersion,status:'current'}));
  const sealed=await snapshot(f.root);
  assert.throws(()=>f.run(),error=>{assert.match(String(error.stderr),/immutable|sealed/i);return true});
  assert.deepEqual(await snapshot(f.root),sealed);
});


test('importing the synchronizer exposes its explicit API without mutating a release',async t=>{
  const f=await fixture(t),before=await snapshot(f.root);
  execFileSync(process.execPath,['--input-type=module','--eval',"const utility=await import(process.argv[1]); if(typeof utility.syncReleaseVersionAssets!=='function')throw Error('Explicit release synchronizer API is missing.');",pathToFileURL(path.join(f.root,'scripts/sync-release-version-assets.mjs')).href],{cwd:os.tmpdir(),encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.deepEqual(await snapshot(f.root),before,'Importing a build utility must not perform release writes.');
});
