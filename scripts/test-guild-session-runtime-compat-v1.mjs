import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('Guild session v1.0.138 is loaded consistently across current local-capacity and guide integrations',()=>{
  const session=read('public/app/host-node-session-v1.js');
  const local=read('public/app/host-node-local-capacity-v1.js');
  const strip=read('public/app/minilm-decision-strip-v1.js');
  const starling=read('public/app/starling-integration-v1.js');
  const finder=read('public/app/host-node-installer-lobby-v1.js');
  const overlay=read('public/app/guild-symbol-v1.js');
  const campus=read('public/app/working-campus-v440.html');
  assert.match(session,/1\.0\.138-host-node-session-v8-first-guild-continuation/);
  assert.match(local,/SESSION_RUNTIME_VERSION = '1\.0\.138-'/);
  for(const src of [local,strip,starling])
    assert.match(src,/host-node-session-v1\.js\?v=1\.0\.138-first-guild-continuation/);
  assert.match(finder,/function inspectOrigin/);
  assert.match(overlay,/v=unified-guild-access-v1/);
  assert.match(campus,/<script\b[^>]*\s+src="\/app\/guild-owner-management-v1\.js\?v=[^"\s<>]+"/);
  assert.match(session,/function isSignedOut/);
  assert.match(session,/function reconnectLegacyGuildkeeper/);
  assert.match(session,/function deselectGuild/);
  assert.match(session,/verifiedMemberLogin:true/);
  for(const path of ['public/app/installer-repair-only-v2.js','public/app/hub-map-v1.html','public/app/civweave-guild-quest-v1.html','public/app/civweave-guild-quest-embed-v1.html','public/app/lud/campus.html','public/creator-suite/index.html','public/creator-suite/shared/creator-inference-loaders-v1.mjs'])
    assert.match(read(path),/host-node-session-v1\.js\?v=1\.0\.138-first-guild-continuation/,path);
});
