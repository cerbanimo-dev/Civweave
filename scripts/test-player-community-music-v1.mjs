import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('public/app/system-radio-agent-v233.js');
async function fixture(t){
 const dom=new JSDOM('<!doctype html><html data-civweave-system="civweave"><head></head><body></body></html>',{url:'https://civweave.test/app/working-campus-v440.html',runScripts:'outside-only'});
 const w=dom.window;t.after(()=>w.close());
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 let plays=0,pauses=0,owner='passport:a',approved=[],audioRequests=[],events=[];
 w.HTMLMediaElement.prototype.play=async function(){plays++};
 w.HTMLMediaElement.prototype.pause=function(){pauses++};
 w.HTMLMediaElement.prototype.load=function(){};
 w.URL.createObjectURL=b=>{assert.ok(b instanceof w.Blob);return 'blob:https://civweave.test/owned'};
 w.URL.revokeObjectURL=()=>{};
 w.fetch=()=>assert.fail('Player unexpectedly fetched a music source');
 w.open=()=>assert.fail('Player unexpectedly opened an external link');
 w.CivweaveCanonicalPlaylistsV1={read:()=>({tracks:{legacy:{title:'Old playlist',url:'https://outside.example/legacy'}}}),
  communityMusicAccount:()=>owner,personalMusicPlaylist:async()=>approved,
  personalMusicAudio:async id=>{audioRequests.push(id);return new w.Blob(['fixture'],{type:'audio/wav'})}};
 w.addEventListener('civweave:playlist-governance-open',e=>events.push(e.detail));
 w.eval(src);
 if(w.document.readyState==='loading')await new Promise(resolve=>w.document.addEventListener('DOMContentLoaded',resolve,{once:true}));
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const q=s=>w.document.querySelector(s);
 return {w,q,tick,api:w.CivweaveRadioStationSurfaceV1,events,audioRequests,plays:()=>plays,pauses:()=>pauses,setOwner:x=>owner=x,setRows:x=>approved=x};
}
const row={id:'fixture-song',title:'Lantern Song',artist:'Fictional neighbor',mime:'audio/wav'};
test('starts empty even with legacy playlist state, no preload or external navigation, visible Anarchadia action',async t=>{
 const h=await fixture(t);h.q('#cw-radio-station-launcher-v1').click();await h.tick();
 const d=h.q('#cw-radio-station-panel-v1');assert.equal(d.open,true);
 assert.match(d.textContent,/playlist is empty/i);
 assert.doesNotMatch(d.textContent,/old playlist|spotify/i);
 assert.equal(d.querySelector('a,[src]'),null);
 assert.equal(h.plays(),0);assert.equal(await h.api.playTrack('legacy'),false);
 h.q('[data-radio-review]').click();
 assert.equal(d.open,false);assert.equal(h.events[0].mode,'personal-community');
});
test('only selected internal Blob can play; veto and account change stop playback',async t=>{
 const h=await fixture(t);
 h.setRows([row,{...row,id:'external',title:'External',url:'https://outside.example/'}]);
 h.api.open();await h.tick();
 assert.equal(h.q('[data-radio-track-play="external"]'),null);
 assert.equal(h.q('audio').hasAttribute('src'),false);
 assert.equal(await h.api.playTrack(row.id),true);
 assert.deepEqual(h.audioRequests,[row.id]);
 assert.equal(h.q('audio').getAttribute('src'),'blob:https://civweave.test/owned');
 h.setRows([]);h.w.dispatchEvent(new h.w.Event('civweave:community-music:changed'));await h.tick();
 assert.equal(h.q('audio').hasAttribute('src'),false);
 h.setRows([row]);await h.api.playTrack(row.id);let before=h.pauses();
 h.setOwner('passport:b');h.setRows([]);h.w.dispatchEvent(new h.w.Event('civweave:capacity-session-cleared'));
 assert.ok(h.pauses()>before);assert.equal(h.q('audio').hasAttribute('src'),false);
});
test('safe mode never plays an unreviewed community recording',async t=>{
 const h=await fixture(t);h.w.localStorage.setItem('civweave.safe-mode.v1','true');h.setRows([row]);
 h.api.open();await h.tick();assert.equal(h.q('[data-radio-track-play]'),null);
 assert.equal(await h.api.playTrack(row.id),false);assert.deepEqual(h.audioRequests,[]);
});
test('active entry points and radio core never load legacy music sources',()=>{
 for(const path of ['public/app/install-boundary-v146.js','public/app/persistent-system-shell-v1.html','public/app/cabinets/living-school/index.html','public/service-worker-radio-core-v305.js','public/app/system-radio-agent-v233.js']){
  assert.doesNotMatch(read(path),/spotify|radio-safe-stations|radio-track-suggestions|starter-catalog|guild-bundles/i,path);
 }
});
