import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { projectGuildQuest, executeGuildQuestAction } from '../cloudflare/mobile-guild-edge/src/guild-quest-publications-v1.mjs';
import { validatePortableExperience } from '../public/app/shared/worldweaver-portable-client-v1.mjs';

const experience = () => ({ schema: 'civweave.portable-universe.v1', id: 'first-garden', title: 'A garden of small beginnings', premise: 'A fictional place to plan one real shared afternoon.', rooms: [{ id: 'welcome', title: 'Welcome garden', description: 'Choose a small contribution together.', guide: 'weaveling', stations: [{ title: 'Choose a contribution', kind: 'cooperation', instructions: 'Discuss one thing each person would like to try.' }] }], prompts: ['What would make this space welcoming?'] });
const draft = () => ({ id: 'weave:first-garden', kind: 'weave-plan', state: 'review', sourceConversation: ['PRIVATE BRIEF'], plan: { schema: 'civweave.intention-weave.v1', id: 'weave:first-garden', title: 'Our first shared afternoon', outcome: 'Agree on a small activity.', paths: [{ id: 'path:agree', realm: 'anarchadia', title: 'Agree together', steps: [{ id: 'step:invite', title: 'Ask what everyone wants to try' }] }], portableExperience: experience(), journal: ['PRIVATE JOURNAL'], authoring: { apiKey: 'PRIVATE KEY' } } });
class Storage {
  rows = new Map();
  async get(key) { return structuredClone(this.rows.get(key)); }
  async put(key, value) { this.rows.set(key, structuredClone(value)); }
  async delete(key) { this.rows.delete(key); }
  async list({ prefix = '', startAfter = '', limit = Infinity } = {}) { return new Map([...this.rows].filter(([key]) => key.startsWith(prefix) && key > startAfter).sort(([a], [b]) => a.localeCompare(b)).slice(0, limit)); }
  async transaction(run) { return run(this); }
}
async function client({ returned } = {}) {
  const dom = new JSDOM('', { url: 'https://civweave.test/app/commons-between.html', runScripts: 'outside-only' });
  const win = dom.window, calls = [];
  win.CivweaveHostNodeSessionV1 = { sessionFor: () => ({ nodeId: 'starter-b', guildId: 'first-guild', userId: 'reader', token: 'fixture-token', origin: 'https://guild.example.test' }) };
  win.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return { ok: true, json: async () => returned }; };
  win.eval(await readFile(new URL('../public/app/guild-quest-client-v1.js', import.meta.url), 'utf8'));
  return { api: win.CivweaveGuildQuestsV1, calls, close: () => win.close() };
}

test('the public Quest projection preserves a bounded experience and excludes private source fields', async () => {
  const b = await client();
  try {
    const server = projectGuildQuest(draft()), browser = b.api.preview(draft());
    assert.deepEqual(server.plan.portableExperience, experience());
    assert.deepEqual(server.plan.portableExperience, validatePortableExperience(draft().plan.portableExperience));
    assert.deepEqual(JSON.parse(JSON.stringify(browser)), server);
    assert.doesNotMatch(JSON.stringify(server), /PRIVATE|sourceConversation|journal|apiKey/);
    assert.equal(server.state, 'review');
  } finally { b.close(); }
});

test('malformed, executable, duplicated and oversized experiences are rejected at both publication boundaries', async () => {
  const b = await client();
  try {
    for (const mutate of [
      x => { x.rooms = []; }, x => { x.rooms = Array.from({ length: 7 }, (_, i) => ({ ...x.rooms[0], id: `room-${i}` })); },
      x => { x.rooms.push(structuredClone(x.rooms[0])); }, x => { x.rooms[0].guide = 'unregistered-actor'; },
      x => { x.rooms[0].stations[0].instructions = 'x'.repeat(601); }, x => { x.prompts = []; },
      x => { x.prompts = ['x'.repeat(601)]; }, x => { x.rooms[0].stations[0].html = '<script>evil()</script>'; },
      x => { x.journal = ['PRIVATE NOTE']; }, x => { x.schema = 'arbitrary-html'; },
      x => { x.rooms = new Array(1); }, x => { x.prompts = new Array(1); },
    ]) {
      const raw = draft(); mutate(raw.plan.portableExperience);
      assert.throws(() => projectGuildQuest(raw), /experience|room|station|prompt|guide|field|schema|portable/i);
      assert.throws(() => b.api.preview(raw), /experience|room|station|prompt|guide|field|schema|portable/i);
      assert.throws(() => validatePortableExperience(raw.plan.portableExperience), /experience|room|station|prompt|guide|field|schema|portable/i);
    }
  } finally { b.close(); }
});

test('published experience survives member read, revision and withdrawal without activating or copying the private Quest', async () => {
  const storage = new Storage(), author = { nodeId: 'starter-a', guildId: 'first-guild', userId: 'author' }, reader = { nodeId: 'starter-b', guildId: 'first-guild', userId: 'reader' };
  const original = draft(), before = structuredClone(original);
  const first = (await executeGuildQuestAction(storage, author, 'publish', { quest: original, expectedRevision: 0 })).publication;
  const loaded = (await executeGuildQuestAction(storage, reader, 'read', { id: first.id })).publication;
  assert.deepEqual(loaded.quest.plan.portableExperience, experience());
  assert.deepEqual(original, before);
  assert.equal(loaded.quest.state, 'review');
  const changed = draft(); changed.plan.portableExperience.rooms[0].description = 'A revised welcome.';
  await assert.rejects(executeGuildQuestAction(storage, author, 'publish', { quest: changed, expectedRevision: 0 }), /changed/);
  const second = (await executeGuildQuestAction(storage, author, 'publish', { quest: changed, expectedRevision: 1 })).publication;
  assert.equal(second.revision, 2);
  assert.equal(second.quest.plan.portableExperience.rooms[0].description, 'A revised welcome.');
  await executeGuildQuestAction(storage, author, 'withdraw', { id: first.id, expectedRevision: 2 });
  await assert.rejects(executeGuildQuestAction(storage, reader, 'read', { id: first.id }), /not found/);
  assert.deepEqual((await executeGuildQuestAction(storage, reader, 'list')).quests, []);
});

test('the client reads the exact publication and rejects substituted or invalid content', async () => {
  const storage = new Storage(), row = (await executeGuildQuestAction(storage, { nodeId: 'starter-a', guildId: 'first-guild', userId: 'author' }, 'publish', { quest: draft(), expectedRevision: 0 })).publication;
  const b = await client({ returned: { ok: true, publication: row } });
  try {
    const packet = await b.api.read('starter-b', row.id);
    assert.deepEqual(JSON.parse(JSON.stringify(packet.publication.quest.plan.portableExperience)), experience());
    assert.equal(b.calls[0].url.pathname, '/api/node/quests/' + encodeURIComponent(row.id));
    assert.equal(b.calls[0].options.method, 'GET');
    assert.equal(b.calls[0].options.headers.authorization, 'Bearer fixture-token');
    row.id = 'guild-quest:' + 'f'.repeat(64);
    await assert.rejects(b.api.read('starter-b', 'guild-quest:' + 'a'.repeat(64)), /different|requested|invalid/);
    row.quest.plan.portableExperience.rooms = [];
    await assert.rejects(b.api.read('starter-b', row.id), /invalid|experience/);
  } finally { b.close(); }
});

test('ordinary Quests retain their existing projection without a portable experience', async () => {
  const raw = draft(); delete raw.plan.portableExperience;
  const b = await client();
  try { assert.deepEqual(JSON.parse(JSON.stringify(b.api.preview(raw))), projectGuildQuest(raw)); assert.equal('portableExperience' in projectGuildQuest(raw).plan, false); }
  finally { b.close(); }
});

test('an older Guild server cannot silently report success after discarding the generated experience', async () => {
  const raw = draft(), row = { schema: 'civweave.guild-quest-publication.v1', id: 'guild-quest:' + 'a'.repeat(64), guildId: 'first-guild', nodeId: 'starter-b', authorUserId: 'reader', revision: 1, status: 'published', quest: projectGuildQuest(raw) };
  delete row.quest.plan.portableExperience;
  const b = await client({ returned: { ok: true, publication: row } });
  try {
    await assert.rejects(b.api.publish('starter-b', raw), /experience|snapshot|server|confirm/i);
    assert.deepEqual(raw.plan.portableExperience, experience(), 'The original saved source remains intact');
  } finally { b.close(); }
});
