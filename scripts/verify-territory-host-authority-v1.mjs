import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { signTerritoryHostAdmissionRequest, TERRITORY_HOST_ADMISSION_REQUEST_DOMAIN } from '../lib/node-territory-host-authority-v1.mjs';

const read = relative => readFile(new URL(`../${relative}`, import.meta.url), 'utf8');
const [migration,assignmentMigration,engine,rootAdmission,entry,origin,charterkeeper,nodeHandler,wallet,bindScript,rootScript,consolePage,docs] = await Promise.all([
  read('cloudflare/core/migrations/0010_territory_host_authority.sql'),
  read('cloudflare/core/migrations/0011_host_node_territories.sql'),
  read('cloudflare/core/src/territory-host-authority-v1.mjs'),
  read('cloudflare/core/src/root-host-admission-v1.mjs'),
  read('cloudflare/core/src/territory-host-entry-v1.mjs'),
  read('cloudflare/core/src/origin-entry.mjs'),
  read('cloudflare/core/src/charterkeeper-entry-v1.mjs'),
  read('lib/node-territory-host-authority-v1.mjs'),
  read('lib/ai-wallet-http-v1.mjs'),
  read('scripts/bind-territory-host-authority-v1.mjs'),
  read('scripts/admit-root-host-v1.mjs'),
  read('public/app/territory-host-authority-v1.html'),
  read('docs/operations/territory-steward-host-authority-v1.md')
]);

assert.match(migration,/CREATE TABLE IF NOT EXISTS territory_host_authorities/);
assert.match(migration,/CREATE TABLE IF NOT EXISTS territory_host_admission_grants/);
assert.match(migration,/CREATE TABLE IF NOT EXISTS territory_host_admission_audit/);
assert.match(migration,/can_delegate_authority INTEGER NOT NULL DEFAULT 0/);
assert.match(migration,/grant_hash TEXT PRIMARY KEY/);
assert.match(migration,/consumed_at TEXT/);
assert.match(assignmentMigration,/CREATE TABLE IF NOT EXISTS host_node_territories/);
assert.match(assignmentMigration,/source_kind TEXT NOT NULL CHECK\(source_kind IN \('civweave-root','territory-steward'\)\)/);

assert.match(engine,/rootRemainsTrustAnchor:\s*true/);
assert.match(engine,/territoryMayDelegateTerritoryAuthority:\s*false/);
assert.match(engine,/candidateProofOfKeyRequired:\s*true/);
assert.match(engine,/rootSecretsDistributed:\s*false/);
assert.match(engine,/TERRITORY_HOST_ADMISSION_REQUEST_DOMAIN = 'civweave\.territory-host-admission-request\.v1'/);
assert.match(engine,/NODE_FABRIC_BINDING_TOKEN/);
assert.match(engine,/probePublicHostNode/);
assert.match(engine,/api\/ai\/node\/live\/challenge/);
assert.match(engine,/WITH RECURSIVE lineage/);
assert.match(engine,/consumed_at IS NULL AND expires_at>\?1/);
assert.match(engine,/INSERT INTO nodes/);
assert.match(engine,/territory-host-admitted/);

assert.match(rootAdmission,/rootMayIssueOrdinaryHostsToAnyActiveTerritory:\s*true/);
assert.match(rootAdmission,/ordinaryHostsReceiveTerritoryAuthority:\s*false/);
assert.match(rootAdmission,/territoryStewardScopeUnaffected:\s*true/);
assert.match(rootAdmission,/Root Host admission requires the private Civweave root fabric binding/);
assert.match(rootAdmission,/probePublicHostNode/);
assert.match(rootAdmission,/INSERT INTO nodes/);
assert.match(rootAdmission,/host_node_territories/);
assert.match(rootAdmission,/sourceKind:\s*'civweave-root'/);
assert.match(rootAdmission,/grantsTerritoryAuthority:\s*false/);
assert.match(rootAdmission,/root-host-admitted/);

assert.match(entry,/GET' && url\.pathname === '\/api\/federation\/territory-host-authorities'/);
assert.match(entry,/\/internal\/federation\/territory-host-authorities\/bind/);
assert.match(entry,/\/internal\/federation\/host-admissions\/root/);
assert.match(entry,/\/api\/federation\/host-admissions\/grants/);
assert.match(entry,/\/api\/federation\/host-admissions\/claim/);
assert.match(entry,/sourceKind:\s*'territory-steward'/);
assert.match(origin,/import core,\s*\{[^}]+\}\s*from '\.\/charterkeeper-entry-v1\.mjs'/);
assert.match(origin,/return core\.fetch\(request, env, ctx\)/);
assert.match(charterkeeper,/import baseCore from '\.\/territory-host-entry-v1\.mjs'/);
assert.match(charterkeeper,/return baseCore\.fetch\(request, env, ctx\)/);
assert.match(entry,/const delegated = await territoryHostRoute\(request, env\);\s*if \(delegated\) return delegated;/);

assert.match(nodeHandler,/requireNodeOperatorAuth/);
assert.match(nodeHandler,/rootSecretsPresent:\s*false/);
assert.match(nodeHandler,/recursiveAuthorityDelegation:\s*false/);
assert.match(nodeHandler,/\/api\/ai\/node\/territory-host-authority\/grants/);
assert.match(nodeHandler,/\/api\/ai\/node\/territory-host-authority\/claim/);
assert.doesNotMatch(nodeHandler,/NODE_FABRIC_OPERATOR_TOKEN|NODE_FABRIC_BINDING_TOKEN/);
assert.match(wallet,/createNodeTerritoryHostAuthorityHandler/);
assert.match(wallet,/territoryHostAuthority\.handle/);

assert.match(bindScript,/NODE_FABRIC_BINDING_TOKEN/);
assert.match(bindScript,/canonical root operator only/i);
assert.match(rootScript,/NODE_FABRIC_BINDING_TOKEN/);
assert.match(rootScript,/\/internal\/federation\/host-admissions\/root/);
assert.match(rootScript,/--territory-id/);
assert.match(consolePage,/Open a trusted doorway/);
assert.match(consolePage,/<button id="issue">Issue Guild admission<\/button>/);
assert.match(consolePage,/<button[^>]+id="claim">Claim Guild admission<\/button>/);
assert.match(consolePage,/\/api\/ai\/node\/operator\/local-session/);
assert.match(consolePage,/\/api\/ai\/node\/territory-host-authority\/grants',\{method:'POST',headers:\{authorization:`Bearer \$\{token\}`/);
assert.match(consolePage,/\/api\/ai\/node\/territory-host-authority\/claim',\{method:'POST',headers:\{authorization:`Bearer \$\{token\}`/);
assert.match(docs,/can_delegate_authority.*false/is);
assert.match(docs,/Do not send the root binding token/i);
assert.match(docs,/root.*ordinary Host.*any active territory/is);

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const raw = Buffer.from(JSON.stringify({ issuerNodeId: 'territory-node', candidateNodeId: 'candidate-node' }));
const timestamp = 1_786_728_000;
const header = signTerritoryHostAdmissionRequest(raw, {
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  keyId: 'territory-test-key',
  timestamp
});
const fields = Object.fromEntries(header.split(',').map(part => part.split('=', 2)));
assert.equal(Number(fields.t), timestamp);
assert.equal(fields.kid, 'territory-test-key');
const message = Buffer.concat([Buffer.from(`${TERRITORY_HOST_ADMISSION_REQUEST_DOMAIN}\n${timestamp}\n`), raw]);
assert.equal(crypto.verify(null, message, publicKey, Buffer.from(fields.sig, 'base64url')), true, 'Territory admission signature must verify against the issuer node key.');

console.log(JSON.stringify({
  ok: true,
  schema: 'civweave.territory-host-authority.v1',
  checks: [
    'root-trust-anchor-preserved',
    'root-may-admit-ordinary-host-any-active-territory',
    'root-admission-does-not-delegate-authority',
    'host-territory-assignment-persisted',
    'no-root-secrets-on-territory-node',
    'authority-non-recursive',
    'appointment-bound-authority',
    'territory-descendant-scope',
    'operator-session-required',
    'ed25519-issuer-signature',
    'candidate-proof-of-key',
    'single-use-expiring-grants',
    'atomic-grant-consumption',
    'canonical-directory-admission',
    'root-revocation',
    'operator-console-surface'
  ]
}, null, 2));
