import test from 'node:test';import assert from 'node:assert/strict';import {pairingMatrix} from './passport-device-qr-v1.mjs';
test('fixed version 4-L QR byte-mode matrix matches independent reference',()=>{
 const m=pairingMatrix('0123456789abcdef'.repeat(4));assert.equal(m.length,33);assert.ok(m.every(row=>row.length===33&&row.every(v=>typeof v==='boolean')));
 let hash=2166136261;for(const row of m)for(const b of row)hash=Math.imul(hash^(b?49:48),16777619)>>>0;
 assert.equal(hash,0xcd3b0cb9);assert.throws(()=>pairingMatrix('https://example.org'),/Invalid/);
});
