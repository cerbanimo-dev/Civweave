import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

test('Story Path entry links to a working source → rehearsal → film flow',async()=>{
 const markup=readFileSync(new URL('../public/creator-suite/story.html',import.meta.url),'utf8');
 const suite=readFileSync(new URL('../public/creator-suite/index.html',import.meta.url),'utf8');
 assert.match(suite,/href="\/creator-suite\/story.html"/);
 const dom=new JSDOM(markup,{url:'https://civweave.test/creator-suite/story.html'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
 const $=id=>dom.window.document.getElementById(id),submit=id=>$(id).dispatchEvent(new dom.window.Event('submit',{cancelable:true}));
 try{
  dom.window.HTMLCanvasElement.prototype.getContext=()=>null;
  await import('../public/creator-suite/story-path-v1.mjs');
  assert.equal($('source').hidden,false);assert.ok([...$('steps').children].slice(1).every(b=>b.disabled));
  $('title').value='The lantern';$('manuscript').value='The wind bends the grass.\n\nIONA: The flame still holds.';$('rights').value='owned';
  submit('source-form');assert.equal($('draft').hidden,false);assert.match($('lines').value,/IONA/);
  $('setting').value='Pier';submit('draft-form');
  assert.equal($('review').hidden,false);assert.ok([...$('steps').children].slice(2).every(b=>b.disabled));
  $('approve').click();assert.equal($('script-exports').hidden,false);$('play-next').click();
  assert.equal($('mud').hidden,false);assert.equal($('room-title').textContent,'Backstage door');
  $('mud-actions').firstElementChild.click();assert.equal($('room-title').textContent,'Pier');
  $('mud-actions').lastElementChild.click();assert.match($('room-text').textContent,/The flame still holds/);
  $('world-next').click();assert.equal($('world').hidden,false);assert.ok($('stage-map').firstChild);
  $('film-next').click();assert.equal($('film').hidden,false);assert.match($('film-plan').textContent,/1 approved scene/);
  assert.match(localStorage.getItem('civweave.story-path.v1'),/"status":"approved"/);
 } finally {dom.window.close();for(const k of ['window','document','localStorage'])delete globalThis[k];}
});
