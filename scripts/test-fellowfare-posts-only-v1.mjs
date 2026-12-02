import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import gate from '../cloudflare/core/src/origin-entry.mjs';
const file = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
test('legacy checkout, account creation, and pricing fail closed at the actual worker entry', async () => {
  const env = new Proxy({}, {get(){throw Error('The disabled route cannot access Stripe or D1')}});
  for(const [method,url] of [['GET','/api/fellowfare/direct-commerce/accounts/fixture'],['POST','/api/fellowfare/direct-commerce/accounts'],['POST','/api/fellowfare/direct-commerce/prices'],['POST','/api/fellowfare/direct-commerce/accounts/test/onboard'],['POST','/api/fellowfare/direct-commerce/checkout'],['POST','/api/money-edge/commerce/checkout']]){
    const response = await gate.fetch(new Request('https://test.invalid'+url,{method}),env);
    assert.equal(response.status,410,url);
    assert.equal((await response.json()).code,'marketplace-checkout-disabled',url);
  }
});
test('both canonical and embedded entrypoints only boot the non-payment tools', () => {
  for(const entry of ['public/app/fellowfare-cabinet-v144.html','public/app/services/fellowfare/cabinet.html']){
    const html = file(entry);
    assert.match(html,/marketplace-v2\.js\?v=posts-only-v1/);
    for(const old of ['seller-methods-v1.js','seller-direct-transactions-v1.js','tax-record-bridge-v1.js','marketplace-v2-value-guide.js','marketplace-v2-symbols.js','fulfillment-economy-v1.js']){
      assert.ok(!html.includes(old),entry+': '+old);
    }
  }
  const economy = file('public/app/services/fellowfare/fulfillment-economy-v2.js');
  assert.doesNotMatch(economy,/fetch\s*\(|fulfillment-burn|stripe-direct/);
});
