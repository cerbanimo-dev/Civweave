import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const sourceUrl=new URL('../public/app/working-campus-home-declutter-v1.js',import.meta.url);

test('Guild home keeps unrelated promotions outside the launch and management menu',async()=>{
  const source=await readFile(sourceUrl,'utf8');
  assert.doesNotMatch(source,/data-cw-home-support|patreon\.com|data-cw-home-action="intro"/);
  assert.doesNotMatch(source,/nativePage=reader|clear-signal-v1|family-safety|creator-suite\/story\.html/);
  assert.match(source,/intentArena\(\)\?\.tiles/,'The menu must use the canonical task selection owner.');
  assert.match(source,/data-cw-home-action="settings"/,'Settings stays available without a second owner.');
});
