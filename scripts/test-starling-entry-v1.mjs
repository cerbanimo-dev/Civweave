import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const root=new URL('../',import.meta.url);
test('Guild-first navigation keeps Collective out of permanent utility chrome while the explicit Guild launcher stays usable',async()=>{
 const dom=new JSDOM('<body><nav id="cw-themed-system-nav"><div class="cw-nav-utilities"></div></nav></body>',{url:'https://example.test/app/persistent-system-shell-v1.html',runScripts:'outside-only'});
 const w=dom.window; let opened=0; const observers=[]; const Observer=w.MutationObserver;
 w.MutationObserver=class extends Observer{constructor(fn){super(fn);observers.push(this)}};
 w.CivweaveStarlingIntegrationV1={open:async()=>{opened++;}};
 w.eval(await readFile(new URL('public/app/persistent-shell-actions-v1.js',root),'utf8'));
 w.CivweavePersistentShellActionsV1.ensureMounted();
 assert.equal(w.document.querySelectorAll('[data-cw-persistent-action="starling"]').length,0,'Collective must remain off the permanent task navigation');
 assert.equal(opened,0,'Mounting navigation must not boot Collective');
 const launcher=await readFile(new URL('public/app/cerbanimo-intention-landscape-v1.js',root),'utf8');
 assert.equal([...launcher.matchAll(/<button[^>]*data-starling-lounge="1"/g)].length,1,'selected Guild card must expose one explicit Starling action');
 assert.match(launcher,/if\(target\.dataset\.starlingLounge\)\{event\.preventDefault\(\);void openStarlingLounge\(\);return;\}/);
 assert.match(launcher,/async function openStarlingLounge\(\)\{const guild=activeGuild\(\);if\(!guild\)return;try\{const mod=await import\('\/app\/starling-lounge-v1\.mjs\?v=[^']+'\);mod\.CivweaveStarlingLoungeV1\.open\(guild\)/);
 assert.equal(await w.CivweavePersistentShellActionsV1.openStarling(),true);assert.equal(opened,1,'Explicit activation delegates exactly once');
 assert.equal(w.document.querySelectorAll('[data-cw-persistent-action="starling"]').length,0);
 for(const observer of observers)observer.disconnect(); dom.window.close();
});

