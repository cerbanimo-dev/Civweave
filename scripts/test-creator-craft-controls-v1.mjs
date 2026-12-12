import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const host=read('tools/creator-craft-pack/craft_host.js'),workspace=read('public/creator-suite/full-craft-workspace-v1.js');
new Function(host);new Function(workspace);
const localSource=host.slice(host.indexOf('function commandValid('),host.indexOf('\nif(!HOSTS.has(app)'));
const remoteSource=workspace.slice(workspace.indexOf('function validateProposal('),workspace.indexOf('\nasync function propose('));
assert.ok(localSource.includes('return false;'));
const local=new Function('app','command','params',localSource+'\nreturn commandValid(command,params)');
const remote=new Function('kind','value',remoteSource+'\nreturn validateProposal(value,kind)');
const cases=[
 ['wordcraft','text.insert',{text:'Draft text'},true],
 ['gridcraft','cell.set',{cell:'B2',input:'42'},true],
 ['deckcraft','shape.insert',{preset:'roundRect',rect:[100,100,240,120],text:'Title'},true],
 ['wordcraft','file.open',{path:'/private'},false],
 ['wordcraft','text.insert',{text:'x',path:'/private'},false],
 ['gridcraft','cell.set',{cell:'A1',input:'=WEBSERVICE("https://example.com")'},false],
 ['gridcraft','cell.set',{cell:'A1',input:' +42'},false],
 ['deckcraft','shape.insert',{preset:'roundRect',rect:[1,2,-3,4],text:'X'},false],
 ['photocraft','layer.new.layer',{name:'Ink'},false],
];
for(const [app,command,params,valid] of cases){
 assert.equal(local(app,command,params),valid,app+': local allowlist');
 if(valid)assert.deepEqual(remote(app,{command,params}),{command,params});
 else assert.throws(()=>remote(app,{command,params}),/approved command set|valid command/);
}
assert.match(host,/e\.origin===location\.origin&&e\.source===frame\.contentWindow/);
assert.match(host,/e\.source!==peer\|\|e\.origin!==peerOrigin/);
assert.match(workspace,/e\.origin!==LOCAL\|\|e\.source!==current\.win/);
assert.match(host,/checkpoint\(d\.name,d\.bytes\)\.then/);
assert.match(host,/lastSavedAt>=startedAt/);
assert.match(host,/window\.confirm\('Apply this AI-proposed command/);
assert.match(workspace,/project\.revision!==revision/);
console.log('PASS: native command allowlists agree; path, formula, unsupported and malformed commands rejected; source and checkpoint guards present.');
