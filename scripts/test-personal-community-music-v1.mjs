import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {Blob,File} from 'node:buffer';
import {webcrypto} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const coreSource=read('public/app/canonical-playlists-v1.js');
const panelSource=read('public/app/radio-playlist-governance-v1.js');
const q=(w,s)=>w.document.querySelector(s);
const settle=async check=>{for(let i=0;i<80;i++){if(await check())return;await wait(5)}assert.fail('Community music action did not settle')};
function audio(){return new File([Buffer.from('524946462400000057415645666d74201000000001000100401f0000803e000002001000646174610400000000000000','hex')],'test-owned-original.wav',{type:'audio/wav'})}
function fixture(t,{db=new IDBFactory(),account='',feature='',realm='anarchadia'}={}){
 const w=new JSDOM(`<!doctype html><html data-civweave-system="${realm}"><main id="ac-app"><nav class="ac-grid"></nav><section id="screen-music" data-screen="music" hidden><div id="cw-playlist-governance-panel-v1"></div></section></main></html>`,{url:`https://civweave.test/app/${realm}-console-v139.html${feature}`,runScripts:'outside-only'}).window;
 t.after(()=>w.close());
 Object.defineProperties(w,{Blob:{value:Blob},indexedDB:{value:db},crypto:{value:webcrypto},fetch:{value:()=>assert.fail('Community music must not fetch external media')}});
 if(account)w.document.documentElement.dataset.passportAccountId=account;
 if(realm==='anarchadia')w.AnarchadiaCitizenConsoleV158={setScreen(name){q(w,'#ac-app').dataset.screen=name;q(w,'#screen-music').hidden=name!=='music';w.dispatchEvent(new w.CustomEvent('anarchadia:screen-changed',{detail:{screen:name}}));return true}};
 w.eval(coreSource);w.eval(panelSource);
 return {w,api:w.CivweaveCanonicalPlaylistsV1,ui:w.CivweaveRadioPlaylistGovernanceV1,db};
}
const song={title:'Harbor lantern',artist:'Fixture musician'};
test('the visible Anarchadia entry opens empty; a rights-confirmed file goes to the queue but still requires Add',async t=>{
 const {w,api}=fixture(t,{account:'passport:a'});
 await settle(()=>w.document.readyState!=='loading');
 assert.equal(w.CivweaveRadioPlaylistGovernanceV1.openGovernance(),true);
 assert.equal(q(w,'#screen-music').hidden,false);
 assert.equal(q(w,'.ac-grid [data-community-music-open]'),null);
 assert.equal(q(w,'dialog'),null);
 await settle(()=>q(w,'[data-community-rows]')?.textContent.includes('No community songs yet'));
 const form=q(w,'[data-original-music-form]');form.closest('details').open=true;
 form.elements.title.value=song.title;form.elements.artist.value=song.artist;
 Object.defineProperty(form.elements.audio,'files',{value:[audio()]});
 Object.defineProperty(form,'reportValidity',{value:()=>form.elements.consent.checked});
 form.dispatchEvent(new w.Event('submit',{cancelable:true}));
 assert.equal((await api.personalMusicQueue()).length,0);
 form.elements.consent.checked=true;form.dispatchEvent(new w.Event('submit',{cancelable:true}));
 await settle(()=>q(w,'[data-music-decision="add"]'));
 const queue=await api.personalMusicQueue(),{id}=queue[0];
 assert.equal(queue[0].decision,'pending');assert.equal((await api.personalMusicPlaylist()).length,0);
 assert.equal(await api.personalMusicAudio(id),null);
 q(w,'[data-music-decision="add"]').click();
 await settle(()=>q(w,'[data-music-decision="add"]').getAttribute('aria-pressed')==='true');
 assert.equal((await api.personalMusicPlaylist())[0].id,id);
 assert.equal((await api.personalMusicAudio(id)).type,'audio/wav');
 q(w,'[data-music-decision="veto"]').click();
 await settle(()=>q(w,'[data-music-decision="veto"]').getAttribute('aria-pressed')==='true');
 assert.equal((await api.personalMusicPlaylist()).length,0);assert.equal(await api.personalMusicAudio(id),null);
});
test('vetoes and additions survive reload per Passport; default/device-local does not merge scopes',async t=>{
 const a=fixture(t,{account:'passport:a'}),{id}=await a.api.submitOriginalCommunitySong({...song,audio:audio(),creatorAttested:true});
 await a.api.decidePersonalMusic(id,'veto');
 const b=fixture(t,{db:a.db,account:'passport:b'});assert.equal((await b.api.personalMusicQueue())[0].decision,'pending');
 await b.api.decidePersonalMusic(id,'add');assert.equal((await b.api.personalMusicPlaylist()).length,1);
 const reloaded=fixture(t,{db:a.db,account:'passport:a'});assert.equal((await reloaded.api.personalMusicQueue())[0].decision,'veto');
 assert.equal(await reloaded.api.personalMusicAudio(id),null);
 const local=fixture(t,{db:a.db});assert.equal(local.api.communityMusicAccount(),'passport:local');assert.equal((await local.api.personalMusicQueue())[0].decision,'pending');
 await assert.rejects(local.api.decidePersonalMusic(id,'add',{expectedAccount:'passport:b'}),/Passport changed/);
});
test('legacy metadata, imported URLs, no consent, and mislabeled bytes never reach the queue',async t=>{
 const {api}=fixture(t);
 api.registerCerbanimoCreatedTrack({...song,sourceId:'old',artifactHash:'sha256:old',audioUrl:'/downloads/legacy.mp3'});
 const proposed=api.createProposal({...song,playlistId:'civweave',spotify:'https://open.spotify.com/track/abcdefghijklmnopqrstuv'},{electorate:['one']});
 api.castVote(proposed.id,'one','approve');
 await assert.rejects(api.submitOriginalCommunitySong({...song,audio:audio()}),/Confirm/);
 await assert.rejects(api.submitOriginalCommunitySong({...song,creatorAttested:true,audio:'https://example.invalid/song.mp3'}),/local audio/);
 await assert.rejects(api.submitOriginalCommunitySong({...song,creatorAttested:true,audio:new Blob(['<html>not actually audio</html>'],{type:'audio/wav'})}),/not recognized audio/);
 assert.equal((await api.personalMusicQueue()).length,0);
 assert.equal(await api.personalMusicAudio('https://example.invalid/song.mp3'),null);
});
test('trusted Cerbanimo handoff requires the exact content hash and never bypasses the personal Add vote',async t=>{
 const {api}=fixture(t),blob=audio(),sha=Buffer.from(await webcrypto.subtle.digest('SHA-256',await blob.arrayBuffer())).toString('hex');
 const source={system:'cerbanimo',sourceId:'cerbanimo-song-1',artifactHash:'sha256:'+sha,firstPartyProvenance:true,rights:api.cerbanimoFamilyRights()};
 const input={...song,audio:blob,communityOptIn:true,source};
 await assert.rejects(api.queueCerbanimoCommunitySong({...input,source:{...source,artifactHash:'sha256:'+'0'.repeat(64)}}),/does not match/);
 const row=await api.queueCerbanimoCommunitySong(input);
 assert.equal(row.decision,'pending');assert.equal(await api.personalMusicAudio(row.id),null);assert.equal('url' in row,false);assert.equal('safeApproved' in row,false);
 assert.equal((await api.queueCerbanimoCommunitySong(input)).id,row.id);
 assert.equal((await api.personalMusicQueue()).length,1);
});
test('Review routes to Anarchadia and the feature opens the personal queue there',async t=>{
 const {w,ui}=fixture(t,{realm:'civweave'});
 let called;w.CivweavePersistentSystemShellV1={current:()=> 'civweave',navigate:(system,params)=>{called=[system,params.feature];return true}};
 assert.equal(ui.openGovernance(),true);assert.deepEqual(called,['anarchadia','community-music']);
 const fresh=fixture(t,{feature:'?feature=community-music'});
 await settle(()=>q(fresh.w,'#screen-music')?.hidden===false);
});
