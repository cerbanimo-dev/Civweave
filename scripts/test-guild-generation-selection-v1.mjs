import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const sources = await Promise.all(['settings-gateway-v317.js', 'server-ai-router-v301.js', 'shared/civweave-model-runtime.js', 'assistant-runtime-v141.js'].map(path => readFile(new URL('../public/app/' + path, import.meta.url), 'utf8')));
function browser(t) {
  const dom = new JSDOM('<!doctype html><button id="launcher">AI setup</button>', { url: 'https://civweave.test/app/commons-between.html', runScripts: 'outside-only' }), win = dom.window;
  const observers = [], NativeObserver = win.MutationObserver;
  win.MutationObserver = class extends NativeObserver { constructor(callback) { super(callback); observers.push(this); } };
  t.after(() => { observers.forEach(observer => observer.disconnect()); win.close(); });
  win.structuredClone = structuredClone;
  const session = { nodeId: 'garden-a', userId: 'member-one', origin: 'https://garden.example.test', token: 'private-member-token', authMode: 'device-secret', expiresAt: new Date(Date.now() + 3600000).toISOString() };
  let current = session, calls = [], pending = null;
  win.localStorage.setItem('civweave.host-node.selection.v1', JSON.stringify({ nodeId: session.nodeId, origin: session.origin }));
  win.CivweaveHostNodeSessionV1 = { sessionFor: selector => !selector || selector === current?.nodeId ? current : null, recordUsage: () => null };
  win.CivweaveFastInteractiveV192 = { register() {} };
  win.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); if (pending) return pending(url, options); return { ok: true, json: async () => ({ text: 'A generated world', model: '@cf/test/model' }) }; };
  win.eval(sources[0]); win.eval(sources[2]); win.eval(sources[1]); win.eval(sources[3]);
  return { win, session, calls, select: () => win.CivweaveSettingsV320.selectGuildAI({ nodeId: session.nodeId }), setSession: value => { current = value; }, defer: fn => { pending = fn; }, run: (config, signal) => win.CivweaveServerAIRouterV301.handle({ purpose: 'civweave-weaveling-portable-experience-v1', config, messages: [{ role: 'user', content: 'Create a welcoming garden.' }], signal }) };
}

test('Guild AI selection is explicit, uses the canonical Settings profiles, and stores no member token', t => {
  const b = browser(t), api = b.win.CivweaveSettingsV320;
  assert.equal(api.readState().route, 'deterministic');
  assert.equal(b.calls.length, 0);
  b.select();
  const state = api.readState();
  assert.equal(state.route, 'cloudflare-workers-ai');
  assert.equal(state.guildNodeId, b.session.nodeId);
  assert.equal(state.guildOrigin, b.session.origin);
  assert.equal(state.consent, true);
  assert.equal(b.calls.length, 0, 'Choosing a route does not run a model');
  const profiles = JSON.parse(b.win.localStorage.getItem('civweave-model-profiles-v1'));
  assert.equal(profiles.interactive.guildNodeId, b.session.nodeId);
  assert.doesNotMatch(JSON.stringify(profiles), /private-member-token/);
  const config = b.win.CivweaveModelRuntime.readSharedConfig();
  assert.equal(config.guildNodeId, b.session.nodeId);
  assert.equal(config.guildOrigin, b.session.origin);
  assert.equal(config.externalConsent, true);
});

test('Guild AI cannot be selected with a legacy, expired, wrong-origin or unselected member session', t => {
  const b = browser(t);
  for (const session of [null, { ...b.session, authMode: 'legacy-guildkeeper' }, { ...b.session, expiresAt: '2001-01-01' }, { ...b.session, origin: 'https://different.example.test' }, { ...b.session, token: '' }]) {
    b.setSession(session); assert.throws(b.select, /Guild|member|session|selected/i);
    assert.equal(b.win.CivweaveSettingsV320.readState().route, 'deterministic');
  }
  b.setSession(b.session); b.win.localStorage.removeItem('civweave.host-node.selection.v1');
  assert.throws(b.select, /selected|Guild/i);
  assert.equal(b.calls.length, 0);
});

test('the selected Guild route survives opening and saving the ordinary Settings form', t => {
  const b = browser(t); b.select();
  const api = b.win.CivweaveSettingsV320, layer = api.openAISetup(b.win.document.getElementById('launcher')), form = layer.querySelector('form');
  assert.equal(form.dataset.activeSettingsTab, 'general');
  assert.equal(form.elements.namedItem('route').value, 'cloudflare-workers-ai');
  form.dispatchEvent(new b.win.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(api.readState().guildNodeId, b.session.nodeId);
  assert.equal(api.readState().route, 'cloudflare-workers-ai');
  assert.equal(b.calls.length, 0);
});

test('scoped generation uses only the reviewed Guild and fails before sending if its selection changes', async t => {
  const b = browser(t); b.select();
  b.win.CivweaveLocalModelDownloadV266 = { selection: () => ({ active: true, id: 'previous-local-model' }) };
  const config = b.win.CivweaveAssistantV141.selectedConfig();
  assert.equal(config.provider, 'cloudflare-workers-ai', 'The assistant preserves the explicit Guild route even with an old installed local model');
  assert.equal(config.route, 'cloudflare-workers-ai');
  assert.equal(config.guildNodeId, b.session.nodeId);
  assert.equal(config.guildOrigin, b.session.origin);
  b.setSession({ ...b.session, generateUrl: 'https://unselected.example.test/generate' });
  const result = await b.run(config);
  assert.equal(result.result.actual.provider, 'cloudflare-workers-ai');
  assert.equal(b.calls.length, 1); assert.equal(b.calls[0].url.origin, b.session.origin);
  assert.equal(b.calls[0].url.searchParams.get('nodeId'), b.session.nodeId);
  assert.equal(b.calls[0].options.headers.authorization, 'Bearer ' + b.session.token);
  const other = { ...b.session, nodeId: 'other-guild', origin: 'https://other.example.test' };
  b.setSession(other); b.win.localStorage.setItem('civweave.host-node.selection.v1', JSON.stringify({ nodeId: other.nodeId, origin: other.origin }));
  await assert.rejects(b.run(config), /Guild|session|selection/i);
  assert.equal(b.calls.length, 1, 'Never fall through to other Guild capacity');
});

test('stopping generation aborts the actual request and keeps cancellation distinct from a timeout', async t => {
  const b = browser(t); b.select();
  b.defer((_url, options) => new Promise((resolve, reject) => { options.signal.addEventListener('abort', () => reject(Object.assign(new Error('Stopped'), { name: 'AbortError' })), { once: true }); }));
  const controller = new b.win.AbortController(), call = b.run(b.win.CivweaveModelRuntime.readSharedConfig(), controller.signal);
  controller.abort();
  await assert.rejects(call, error => error.name === 'AbortError');
  assert.equal(b.calls[0].options.signal.aborted, true);
});

test('a late response cannot become usable content after the member session changes', async t => {
  const b = browser(t); b.select(); let release;
  b.defer(() => new Promise(resolve => { release = resolve; }));
  const call = b.run(b.win.CivweaveModelRuntime.readSharedConfig());
  b.setSession({ ...b.session, userId: 'another-member', token: 'another-token' });
  release({ ok: true, json: async () => ({ text: 'Late content', model: '@cf/test/model' }) });
  await assert.rejects(call, /Guild|session|changed/i);
});

function pairedStoryGuild() {
  return { guildId: 'story-guild', cloudAttached: true, primaryOrigin: 'https://story.example.test', membershipKey: 'test-story-membership', cloudFabric: { status: 'ready', aiEnabled: true, starterNodes: [{ nodeId: 'story-guild-a', publicOrigin: 'https://story.example.test/nodes/story-guild-a', runtime: 'cloudflare-workers-ai' }] } };
}
function cloudStoryRequest(overrides = {}) {
  return { guildId: 'story-guild', purpose: 'starling-collective-cloud-pve-v1', config: { provider: 'cloudflare-workers-ai', allowLifetimeCredits: true }, allowLifetimeCredits: true, messages: [{ role: 'user', content: 'Play one fictional scene.' }], ...overrides };
}
test('explicit Starling cloud scenes stay on their paired Guild and always forbid lifetime credits', async t => {
  const b = browser(t), router = b.win.CivweaveServerAIRouterV301;
  b.win.localStorage.setItem('civweave.mobile-guild.v1', JSON.stringify(pairedStoryGuild()));
  await assert.rejects(router.handle(cloudStoryRequest({ guildId: 'another-guild' })), /matching.*Guild/i);
  assert.equal(b.calls.length, 0, 'A generic capacity session cannot substitute for the requested Guild');
  const result = await router.handle(cloudStoryRequest());
  assert.equal(result.result.status, 'success');
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].url.href, 'https://story.example.test/nodes/story-guild-a/api/ai/node/generate');
  assert.equal(b.calls[0].options.headers.authorization, 'Bearer test-story-membership');
  assert.equal(JSON.parse(b.calls[0].options.body).allowLifetimeCredits, false);
  b.win.localStorage.removeItem('civweave.mobile-guild.v1');
  await assert.rejects(router.handle(cloudStoryRequest()), /matching.*Guild/i);
  assert.equal(b.calls.length, 1, 'Removing the pair cannot fall through to another paid route');
});
test('a cloud PvE response is discarded when its Guild pairing or membership changes in flight', async t => {
  for (const replacement of [null, { ...pairedStoryGuild(), membershipKey: 'changed-membership' }, { ...pairedStoryGuild(), primaryOrigin: 'https://changed.example.test' }]) {
    const b = browser(t); let release;
    b.win.localStorage.setItem('civweave.mobile-guild.v1', JSON.stringify(pairedStoryGuild()));
    b.defer(() => new Promise(resolve => { release = resolve; }));
    const call = b.win.CivweaveServerAIRouterV301.handle(cloudStoryRequest());
    if (replacement) b.win.localStorage.setItem('civweave.mobile-guild.v1', JSON.stringify(replacement));
    else b.win.localStorage.removeItem('civweave.mobile-guild.v1');
    release({ ok: true, json: async () => ({ text: 'Late scene', model: '@cf/test/model' }) });
    await assert.rejects(call, /Guild.*session.*changed/i);
  }
});
