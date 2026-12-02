import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const read = relative => readFile(new URL(`../${relative}`, import.meta.url), 'utf8');
const [fulfillment,cabinet,legacyShim,browserCommerce,symbols,moneyWithMemberships,entry,originEntry,serverCommerce,directCommerce,serviceFee,territory] = await Promise.all([
  read('public/app/services/fellowfare/fulfillment-economy-v2.js'),
  read('public/app/services/fellowfare/cabinet.html'),
  read('public/app/services/fellowfare/app.js'),
  read('public/app/cerbanimo-commerce-distribution-v1.js'),
  read('public/app/services/fellowfare/marketplace-v2-symbols.js'),
  read('cloudflare/core/src/money-edge-with-memberships.mjs'),
  read('cloudflare/core/src/stripe-connect-v2-entry.mjs'),
  read('cloudflare/core/src/origin-entry.mjs'),
  read('cloudflare/core/src/commerce-edge.mjs'),
  read('cloudflare/core/src/fellowfare-direct-commerce-v1.mjs'),
  read('cloudflare/core/src/fellowfare-service-fee-v1.mjs'),
  read('cloudflare/core/src/territory-stewardship-v1.mjs')
]);

for (const [name, source] of [
  ['fulfillment-economy-v2.js', fulfillment],
  ['marketplace-v2-symbols.js', symbols],
  ['cerbanimo-commerce-distribution-v1.js', browserCommerce]
]) assert.doesNotThrow(() => new Function(source), `${name} contains a JavaScript syntax error.`);

// Current cabinet boots activity rewards only. The old
// browser distribution API remains fail-closed so cached code cannot recreate the
// retired platform-charge/separate-transfer marketplace.
assert.match(cabinet, /fulfillment-economy-v2\.js/);
assert.doesNotMatch(cabinet,/fulfillment-economy-v1|seller-methods-v1|cerbanimo-commerce-distribution-v1/);
assert.match(legacyShim, /fulfillment-economy-v2\.js/);
assert.doesNotMatch(legacyShim, /cerbanimo-commerce-distribution-v1\.js/);
assert.match(browserCommerce, /commerceEnabled:false/);
assert.match(browserCommerce, /marketplacePaymentMode:'disabled'/);
assert.match(browserCommerce, /buildDistribution:disabled/);
assert.match(browserCommerce, /stripeTransferInstructions:disabled/);
assert.match(browserCommerce, /recordSale:async\(\)=>disabled\(\)/);
assert.match(browserCommerce, /buildAnnualDistribution/);

// Physical-goods marketplace payment remains retired, including the old host-fee
// allocator. Service and learning checkout are also retired.
assert.doesNotMatch(entry,/handleFellowFareDirectCommerce|handleCommerceApiRequest/);
assert.match(entry,/marketplace-checkout-disabled/);
assert.match(originEntry, /commerce-host-fee-retired/);
assert.match(originEntry, /from '\.\/charterkeeper-entry-v1\.mjs'/);
assert.match(originEntry, /\/api\/commerce\/host-fee\/policy/);
assert.match(originEntry, /\/api\/commerce\/host-fee\/quote/);
assert.doesNotMatch(originEntry, /splitCommerceHostFee|COMMERCE_HOST_FEE_SCHEMA/);

// Direct cash commerce is provider-owned and limited to service/learning/tutoring.
assert.match(directCommerce, /\['service', 'learning', 'tutoring'\]/);
assert.match(directCommerce, /dashboard: 'full'/);
assert.match(directCommerce, /fees_collector: 'stripe'/);
assert.match(directCommerce, /losses_collector: 'stripe'/);
assert.match(directCommerce, /card_payments: \{ requested: true \}/);
assert.match(directCommerce, /application_fee_amount/);
assert.match(directCommerce, /stripeAccount: accountId/);
assert.match(directCommerce, /merchantOfRecord: 'connected-account'/);
assert.match(directCommerce, /platformCollectsGross: false/);
assert.match(directCommerce, /platformRoutesSellerProceeds: false/);
assert.match(directCommerce, /FELLOWFARE_DEFAULT_SERVICE_FEE_BPS = 500/);
assert.match(directCommerce, /FELLOWFARE_SERVICE_FEE_HOST_SHARE_BPS = 5000/);
assert.match(directCommerce, /FELLOWFARE_SERVICE_FEE_CERBANIMO_SHARE_BPS = 5000/);
assert.match(directCommerce, /CIVWEAVE_FELLOWFARE_SERVICE_FEE_BPS/);
assert.match(directCommerce, /fellowfare_node_id/);
assert.match(directCommerce, /integration_identifier: integrationIdentifier\(\)/);
assert.doesNotMatch(directCommerce, /payment_method_types/);
assert.doesNotMatch(directCommerce, /automatic_tax/);
assert.doesNotMatch(directCommerce, /\/v1\/transfers|transfer_data|destination:/);
assert.match(serviceFee, /transfers\.create/);
assert.match(serviceFee, /reverseHostTransfer/);
assert.match(serviceFee, /50-host-steward-50-cerbanimo/);

// The Stripe application fee still performs the original 50/50 first stage. Only
// the Cerbanimo half then enters the 50/50 global/territory second stage.
assert.match(moneyWithMemberships,/marketplaceCheckout: false/);
assert.match(moneyWithMemberships,/marketplaceFee: false/);
assert.match(moneyWithMemberships,/serviceLearningHistoricalReceipts: true/);
assert.match(moneyWithMemberships, /hostNodeStewardCutChanged: false/);
assert.match(moneyWithMemberships, /event\.type === 'application_fee\.created'/);
assert.match(moneyWithMemberships, /event\.type === 'application_fee\.refunded'/);
assert.match(moneyWithMemberships, /settleTerritoryForFellowFareFee/);
assert.match(moneyWithMemberships, /reverseTerritoryForFellowFareFee/);
assert.match(moneyWithMemberships, /platformCollectsGrossSellerPayment: false/);
assert.match(moneyWithMemberships, /platformRoutesSellerProceeds: false/);
assert.match(territory, /cerbanimoGlobalShareBpsOfExistingCerbanimoShare:\s*5000/);
assert.match(territory, /territoryStewardshipShareBpsOfExistingCerbanimoShare:\s*5000/);
assert.match(territory, /hostNodeStewardShareInvariant:\s*true/);

// Legacy lifecycle code is still present only so previously-created payments can
// finish, refund, dispute, or reverse safely.
assert.match(serverCommerce, /settleCommerceCheckout/);
assert.match(serverCommerce, /handleCommerceRefund/);
assert.match(serverCommerce, /handleCommerceDispute/);
assert.match(serverCommerce, /restoreCommerceDisputeTransfers/);

assert.match(fulfillment,/REWARD_PER_QUEST=5/);
assert.doesNotMatch(fulfillment,/operation:'fulfillment-burn'|fetch\s*\(/);
console.log('Verified text-only market, historical settlement compatibility, and preserved territory payout paths.');
