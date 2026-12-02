import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';

const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const source=existsSync(new URL('public/app/arcade-v1.js',root))?read('public/app/arcade-v1.js'):'';
const ledgerKey='civweave.reward-ledger.v2',accountId='passport:arcade-ui-test';
function lockManager(){const queues=new Map();return{request(name,_options,callback){const next=(queues.get(name)||Promise.resolve()).then(callback,callback);queues.set(name,next.catch(()=>{}));return next}}}
function fixture(t,{values=new Map(),indexedDB=new IDBFactory(),locks=lockManager(),asyncClose=false}={}){
  const dom=new JSDOM('<!doctype html><html><head></head><body><button id="lane">Weaveling</button></body></html>',{url:'https://civweave.test/app/persistent-system-shell-v1.html?system=civweave',runScripts:'outside-only'}),w=dom.window;
  t.after(()=>w.close());w.document.documentElement.dataset.passportAccountId=accountId;
  const events=[];let failSessionWrite=false;
  Object.defineProperty(w,'crypto',{value:webcrypto});Object.defineProperty(w,'indexedDB',{value:indexedDB});
  Object.defineProperty(w,'localStorage',{value:{getItem:key=>values.get(key)||null,setItem(key,value){if(failSessionWrite&&key.startsWith('civweave.arcade.session.'))throw Error('Round storage unavailable');values.set(key,String(value))},removeItem:key=>values.delete(key)}});
  Object.defineProperty(w.navigator,'locks',{value:locks});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');if(asyncClose)w.setTimeout(()=>this.dispatchEvent(new w.Event('close')),0);else this.dispatchEvent(new w.Event('close'))};
  for(const name of ['civweave:arcade-opened','civweave:arcade-closed'])w.addEventListener(name,event=>events.push({type:event.type,detail:event.detail}));
  w.eval(read('public/app/civweave-ledger-contract-v1.js'));w.eval(read('public/app/cw-reward-ledger-v2.js'));w.eval(source);
  const api=w.CivweaveArcadeV1,ledger=w.CivweaveCanonicalRewardsV2;
  const settle=async()=>{for(let i=0;i<50;i++){await new Promise(resolve=>setTimeout(resolve,4));if(!w.document.querySelector('#cw-arcade-v1 [aria-busy="true"]'))return}throw Error('Arcade action did not settle')};
  return{w,api,ledger,values,events,indexedDB,locks,failSessionWrite:value=>{failSessionWrite=value},
    async fund(amounts={acorn:20,button:3}){for(const [assetType,amount] of Object.entries(amounts))if(amount)await ledger.appendEntry({accountId,assetType,operation:'earn',amount,sourceId:`fund:${assetType}`,sourceSystem:'civweave',sourceKind:'doing'})},
    async click(selector){const target=w.document.querySelector(selector);assert.ok(target,`Missing ${selector}`);target.click();await settle()},
    open(system='civweave'){assert.ok(api,'A single shared arcade owner must be exposed');return api.open(system,{returnFocus:w.document.getElementById('lane')})},
    text(){return w.document.getElementById('cw-arcade-v1')?.textContent||''},
  };
}

test('all five lanes open the same semantic preview without spending or creating a test balance',t=>{
  const app=fixture(t);
  for(const [system,guide]of[['civweave','Weaveling'],['living-school','Moss'],['cerbanimo','Kamiya'],['fellowfare','Rook'],['anarchadia','Merlin']]){
    assert.equal(app.open(system),true);const dialog=app.w.document.getElementById('cw-arcade-v1');
    assert.equal(dialog.tagName,'DIALOG');assert.match(app.text(),new RegExp(guide));assert.match(app.text(),/1 Button or 10 Acorns/);
    assert.equal(app.w.document.querySelector('[data-arcade-action="start"]').disabled,true);
    assert.equal(app.ledger.readLedger().entries.length,0);assert.equal(app.api.snapshot(system),null);app.api.close();
  }
  assert.equal(app.w.document.querySelectorAll('#cw-arcade-v1').length,1);assert.equal(app.w.document.activeElement.id,'lane');
  assert.equal(app.events.filter(event=>event.type==='civweave:arcade-opened').length,5);
});

test('picture-led entry shows the exact spend, familiar currency art, and one Play control with few visible words',async t=>{
  const app=fixture(t);await app.fund();app.open();
  const dialog=app.w.document.getElementById('cw-arcade-v1');
  const cost=dialog.querySelector('[data-arcade-entry-cost]');
  assert.ok(cost,'The entry cost must stay visible beside Play.');
  assert.match(cost.getAttribute('aria-label'),/1 Button or 10 Acorns/);
  assert.equal(cost.querySelector('[data-arcade-cost="acorn"] b').textContent,'10');
  assert.equal(cost.querySelector('[data-arcade-cost="button"] b').textContent,'1');
  assert.equal(cost.querySelector('[data-arcade-cost="acorn"] img').getAttribute('src'),'/app/services/living-school/visual-assets/wave2/rewards/xp-acorn.png');
  assert.equal(cost.querySelector('[data-arcade-cost="button"] img').getAttribute('src'),'/app/assets/generated/fellowfare-assets/button-brass.png');
  const play=dialog.querySelector('[data-arcade-action="start"]');
  assert.equal(play.textContent.trim(),'Play');assert.match(play.getAttribute('aria-label'),/Spend 1 Button/);
  assert.equal(play.querySelector('img').getAttribute('src'),'/app/assets/generated/civweave-navigation-icons/arcade-play.png');
  assert.equal(dialog.querySelectorAll('[data-arcade-action="start"]').length,1);
  assert.equal(app.ledger.readLedger().entries.filter(row=>row.sourceKind==='arcade').length,0);
  const visible=dialog.cloneNode(true);for(const node of visible.querySelectorAll('.cw-arcade-sr-only,[hidden]'))node.remove();
  const textNodes=app.w.document.createTreeWalker(visible,app.w.NodeFilter.SHOW_TEXT);let node,words=0;
  while(node=textNodes.nextNode())words+=(node.textContent.match(/\p{L}+/gu)||[]).length;
  assert.ok(words<=10,'The funded entry preview must not require reading a paragraph.');
  assert.match(dialog.querySelector('#cw-arcade-instructions').textContent,/Find all six pairs/);
  assert.match(dialog.querySelector('#cw-arcade-instructions').textContent,/does not award currency/);
});

test('instructions are spoken only on request through the shared guide voice and never spend currency',async t=>{
  const app=fixture(t),spoken=[];
  app.w.CivweaveFamilyNavigationV178={readAloud:async(text,options)=>{spoken.push({text,options});return true}};
  await app.fund();app.open('living-school');
  assert.equal(spoken.length,0,'Opening a lane must not begin audio.');
  const before=app.ledger.readLedger().entries.length;
  await app.click('[data-arcade-action="listen"]');
  assert.equal(spoken.length,1);assert.match(spoken[0].text,/1 Button or 10 Acorns/);assert.equal(spoken[0].options.guide,'living-school');
  assert.equal(app.ledger.readLedger().entries.length,before);assert.equal(app.api.snapshot('living-school'),null);
  await app.click('[data-arcade-action="start"]');const paidCount=app.ledger.readLedger().entries.length;
  await app.click('[data-arcade-action="listen"]');
  assert.match(spoken[1].text,/Entry paid/);assert.equal(app.ledger.readLedger().entries.length,paidCount);
});

test('explicit fee entry starts a playable round and close/reopen resumes the same paid board',async t=>{
  const app=fixture(t);await app.fund();app.open();const before=app.ledger.readLedger().entries.length;
  await app.click('[data-arcade-action="start"]');const session=app.api.snapshot('civweave');
  assert.equal(session.status,'playing');assert.equal(session.cards.length,12);assert.equal(new Set(session.cards).size,6);
  assert.equal(app.ledger.readLedger().entries.length,before+1);assert.equal(app.w.document.querySelectorAll('[data-arcade-card]').length,12);
  await app.click('[data-arcade-card="0"]');app.api.close();app.open();
  assert.equal(app.api.snapshot('civweave').id,session.id);assert.deepEqual(Array.from(app.api.snapshot('civweave').revealed),[0]);
  assert.equal(app.ledger.readLedger().entries.length,before+1);assert.match(app.text(),/Entry paid/);
});

test('a native queued close event cannot clear a newly opened lane or restore stale focus',async t=>{
  const app=fixture(t,{asyncClose:true});await app.fund();app.open();app.api.close();app.open('living-school');
  await new Promise(resolve=>setTimeout(resolve,12));
  assert.equal(app.w.document.getElementById('cw-arcade-v1').open,true);assert.match(app.text(),/Moss/);
  assert.equal(app.w.document.activeElement.dataset.arcadeAction,'start');
  assert.deepEqual(app.events.filter(row=>row.type==='civweave:arcade-closed').map(row=>row.detail.system),['civweave']);
  await app.click('[data-arcade-action="start"]');assert.equal(app.api.snapshot('living-school').status,'playing');
  app.open('cerbanimo');await new Promise(resolve=>setTimeout(resolve,12));assert.match(app.text(),/Kamiya/);
  assert.deepEqual(app.events.filter(row=>row.type==='civweave:arcade-closed').map(row=>row.detail.system),['civweave','living-school']);
  app.api.close();await new Promise(resolve=>setTimeout(resolve,12));assert.equal(app.w.document.activeElement.id,'lane');
  assert.deepEqual(app.events.filter(row=>row.type==='civweave:arcade-closed').map(row=>row.detail.system),['civweave','living-school','cerbanimo']);
});

test('matching all pairs completes a local round without earning currency or automatically buying another',async t=>{
  const app=fixture(t);await app.fund();app.open('living-school');await app.click('[data-arcade-action="start"]');
  const before=app.values.get(ledgerKey),session=app.api.snapshot('living-school');
  for(const value of new Set(session.cards))for(const index of session.cards.map((card,index)=>card===value?index:-1).filter(index=>index>=0))await app.click(`[data-arcade-card="${index}"]`);
  const completed=app.api.snapshot('living-school');assert.equal(completed.status,'complete');assert.equal(completed.moves,6);assert.equal(completed.matched.length,12);
  assert.match(app.text(),/All six pairs/);assert.equal(app.values.get(ledgerKey),before);assert.match(app.w.document.querySelector('[data-arcade-action="start"]').getAttribute('aria-label'),/Another round.*Spend 1 Button/);
});

test('the initial session must be stored before spending and a failed save leaves balances intact',async t=>{
  const app=fixture(t);await app.fund();app.open();const before=app.values.get(ledgerKey);app.failSessionWrite(true);
  await app.click('[data-arcade-action="start"]');assert.equal(app.values.get(ledgerKey),before);assert.match(app.text(),/Round storage unavailable/);
  app.failSessionWrite(false);await app.click('[data-arcade-action="start"]');assert.equal(app.api.snapshot('civweave').status,'playing');
});

test('a crash after the fee but before marking the round paid recovers the same receipt without charging again',async t=>{
  const app=fixture(t);await app.fund();app.open();
  app.w.addEventListener('civweave:canonical-rewards-changed',event=>{if(event.detail?.addedEntry?.sourceKind==='arcade')app.failSessionWrite(true)});
  await app.click('[data-arcade-action="start"]');const pending=app.api.snapshot('civweave'),paidLedger=app.values.get(ledgerKey);
  assert.equal(pending.status,'pending');assert.match(app.text(),/paid|resume/i);app.api.close();
  const recovered=fixture(t,{values:app.values,indexedDB:app.indexedDB,locks:app.locks});recovered.open();await recovered.click('[data-arcade-action="start"]');
  assert.equal(recovered.api.snapshot('civweave').id,pending.id);assert.equal(recovered.api.snapshot('civweave').status,'playing');assert.equal(app.values.get(ledgerKey),paidLedger);
});

test('changing account cannot spend or continue the previously opened account round',async t=>{
  const app=fixture(t);await app.fund();app.open();const before=app.values.get(ledgerKey);
  app.w.document.documentElement.dataset.passportAccountId='passport:someone-else';await app.click('[data-arcade-action="start"]');
  assert.equal(app.values.get(ledgerKey),before);assert.match(app.text(),/account changed/i);assert.equal(app.api.snapshot('civweave'),null);
});

test('one round is recovered across simultaneous documents and gesture cancellation never spends',async t=>{
  const a=fixture(t);await a.fund();const b=fixture(t,{values:a.values,indexedDB:a.indexedDB,locks:a.locks});a.open();b.open();
  a.w.document.querySelector('[data-arcade-action="start"]').click();await b.click('[data-arcade-action="start"]');
  assert.equal(a.api.snapshot('civweave').id,b.api.snapshot('civweave').id);
  assert.equal(a.ledger.readLedger().entries.filter(row=>row.sourceKind==='arcade').length,1);
  const before=a.values.get(ledgerKey);a.w.document.getElementById('cw-arcade-v1').dispatchEvent(new a.w.Event('cancel',{cancelable:true}));assert.equal(a.values.get(ledgerKey),before);
});

test('the shared capability is registered and does not create navigation, inference, rewards or background work',()=>{
  const registry=JSON.parse(read('config/system-ownership.json')),owner=registry.systems?.arcade||registry.capabilities?.arcade;
  assert.equal(owner?.owner,'public/app/arcade-v1.js');assert.equal(owner?.canonicalApi,'globalThis.CivweaveArcadeV1');
  assert.doesNotMatch(source,/setInterval|MutationObserver|fetch\(|appendEntry\(|issueRewardBundle\(/);
  assert.doesNotMatch(source,/createElement\(['"]nav['"]\)|document\.addEventListener\(['"]pointer/);
  assert.match(read('public/app/arcade-v1.css'),/prefers-reduced-motion/);
});

test('either token is enough; Acorns-only spends 10 and Buttons-only spends one',async t=>{
 for(const [currency,amount] of [['acorn',10],['button',1]]){
  const app=fixture(t);await app.fund({[currency]:amount});app.open();
  const play=app.w.document.querySelector('[data-arcade-action="start"]');
  assert.equal(play.disabled,false);assert.equal(play.dataset.arcadeCurrency,currency);
  await app.click('[data-arcade-action="start"]');
  const burns=app.ledger.readLedger().entries.filter(row=>row.sourceKind==='arcade');
  assert.deepEqual(Array.from(burns,row=>[row.assetType,row.amount]),[[currency,amount]]);
  assert.equal(app.api.snapshot('civweave').status,'playing');
 }
});

test('explicit Acorn selection does not spend until Play, then leaves all Buttons intact',async t=>{
 const app=fixture(t);await app.fund();app.open();
 const initial=app.values.get(ledgerKey);
 await app.click('[data-arcade-cost="acorn"]');
 assert.equal(app.values.get(ledgerKey),initial);
 assert.equal(app.w.document.querySelector('[data-arcade-cost="acorn"]').getAttribute('aria-pressed'),'true');
 assert.match(app.w.document.querySelector('[data-arcade-action="start"]').getAttribute('aria-label'),/Spend 10 Acorns/);
 await app.click('[data-arcade-action="start"]');
 const balance=app.ledger.project(undefined,{accountId});
 assert.equal(balance.acorns,10);assert.equal(balance.buttons,3);
});

test('tab races with opposite tokens start only one paid board',async t=>{
 const a=fixture(t);await a.fund();const b=fixture(t,{values:a.values,indexedDB:a.indexedDB,locks:a.locks});
 a.open();b.open();await b.click('[data-arcade-cost="acorn"]');
 a.w.document.querySelector('[data-arcade-action="start"]').click();await b.click('[data-arcade-action="start"]');
 assert.equal(a.api.snapshot('civweave').id,b.api.snapshot('civweave').id);
 assert.equal(a.ledger.readLedger().entries.filter(row=>row.sourceKind==='arcade').length,1);
});

test('signed legacy paired receipts resume existing rounds without another spend',async t=>{
 const app=fixture(t);await app.fund();
 const id='arcade:legacy-paid',lane='civweave';
 const {entries}=await app.ledger.burnBundle({acorns:1,buttons:1},{accountId,sourceSystem:lane,sourceKind:'arcade',sourceId:id,sourceKey:`arcade:${accountId}:${id}`,metadata:{game:'memory-pairs',system:lane}});
 assert.equal(entries.length,2);
 app.values.set(`civweave.arcade.session.v1:${encodeURIComponent(accountId)}:${lane}`,JSON.stringify({schema:'civweave.arcade-session.v1',id,accountId,system:lane,game:'memory-pairs',status:'pending',cards:[0,1,2,3,4,5,0,1,2,3,4,5],matched:[],revealed:[],moves:0}));
 const paidLedger=app.values.get(ledgerKey);
 app.open();assert.equal(app.w.document.querySelector('[data-arcade-action="start"]').textContent.trim(),'Resume');
 await app.click('[data-arcade-action="start"]');
 assert.equal(app.api.snapshot(lane).id,id);assert.equal(app.api.snapshot(lane).status,'playing');
 assert.equal(app.values.get(ledgerKey),paidLedger);
});

test('nine Acorns without a Button are still short, and opening never spends',async t=>{
 const app=fixture(t);await app.fund({acorn:9});app.open();
 assert.equal(app.w.document.querySelector('[data-arcade-action="start"]').disabled,true);
 assert.equal(app.ledger.readLedger().entries.filter(row=>row.sourceKind==='arcade').length,0);
});

