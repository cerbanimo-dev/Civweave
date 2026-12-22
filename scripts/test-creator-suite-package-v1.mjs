import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const readJson = async relative => JSON.parse(await fs.readFile(new URL(relative, root), 'utf8'));
const exists = async relative => { try { await fs.access(new URL(relative, root)); return true; } catch { return false; } };

const creator = await readJson('./public/creator-suite/package-v1.json');
const core = await readJson('./public/app/offline-package-v208.json');
const webmanifest = await readJson('./public/creator-suite/manifest.webmanifest');

assert.equal(creator.schema, 'civweave.creator-suite-package.v1');
assert.equal(creator.installation, 'optional-separate-download');
assert.equal(creator.scope, '/creator-suite/');
assert.equal(webmanifest.scope, '/creator-suite/');
assert.equal(webmanifest.start_url, '/creator-suite/');
assert.ok(Array.isArray(creator.assets) && creator.assets.length >= 8);
assert.ok(creator.sharedDependencies.includes('/app/content-provenance-v1.js'));

for (const asset of creator.assets) {
  const relative = `./public${asset}`;
  assert.equal(await exists(relative), true, `Creator Suite asset must exist: ${asset}`);
}
for (const dep of creator.sharedDependencies) {
  assert.equal(await exists(`./public${dep}`), true, `Creator Suite shared dependency must exist: ${dep}`);
}

assert.equal(core.seeds.some(value => String(value).startsWith('/creator-suite/')), false);
assert.equal(core.assets.some(value => String(value).startsWith('/creator-suite/')), false);
assert.equal(core.includePrefixes.some(value => String(value).startsWith('/creator-suite/')), false);
assert.equal(core.lazyPacks.some(pack => JSON.stringify(pack).includes('/creator-suite/')), false);

const serviceWorker = await fs.readFile(new URL('./public/creator-suite/service-worker.js', root), 'utf8');
assert.match(serviceWorker, /scope|creator-suite/i);
assert.match(serviceWorker, /content-provenance-v1\.js/);
assert.doesNotMatch(serviceWorker, /working-campus-v156|realm-console-v140|fellowfare-cabinet-v144|anarchadia-console-v139/);

const storyCache = JSON.parse(serviceWorker.match(/const STORY_CORE=(\[[^;]+\]);/)?.[1]??'null');
const storyAssets = ["/creator-suite/story.html","/creator-suite/story-path-v1.css","/creator-suite/story-path-v1.mjs","/creator-suite/story-path-core-v1.mjs"];
assert.ok(Array.isArray(storyCache));
for(const asset of [...storyAssets,...creator.sharedDependencies.filter(x=>x.includes('/worldweaver-'))]) {
  assert.ok(storyCache.includes(asset),'Story Path offline asset not cached: '+asset);
  assert.ok(creator.assets.includes(asset)||creator.sharedDependencies.includes(asset),'Story Path offline asset not packaged: '+asset);
}
assert.match(serviceWorker,/const CACHE='civweave-creator-suite-v\d+-[a-z0-9-]+'/);
for(const name of ['simple-workspace-v1.js','shared/longform-source-tools-v1.js','shared/source-file-reader-v1.js','shared/pdf-source-reader-v1.js','shared/legacy-doc-reader-v1.js']){
  assert.ok(creator.assets.includes('/creator-suite/'+name),'New source reader missing from package: '+name);
  assert.ok(serviceWorker.includes('/creator-suite/'+name),'New source reader not cached: '+name);
}
assert.ok(serviceWorker.includes(creator.generatedAssets.pdfReader.package),'PDF runtime pin absent from service worker');
// Verify the real fetch handler rather than requiring one spelling of the URL comparison.
const handlers=new Map(),offlineStory={page:'story'},offlineHome={page:'home'};
const cached=new Map([['/creator-suite/story.html',offlineStory],['/creator-suite/index.html',offlineHome]]);
vm.runInNewContext(serviceWorker,{
  self:{addEventListener(type,handler){handlers.set(type,handler)}},
  location:{origin:'https://example.test'},URL,
  caches:{open:async()=>({match:async key=>cached.get(key)})},
  fetch:async()=>{throw new Error('Offline')},
});
for(const route of ['/creator-suite/story','/creator-suite/story.html']){
  let response;
  handlers.get('fetch')({request:{method:'GET',url:'https://example.test'+route,mode:'navigate'},respondWith(value){response=value}});
  assert.strictEqual(await response,offlineStory,`Offline Story Path navigation must return story.html: ${route}`);
}

console.log('Creator Suite package isolation contract passed');

