# Guild Quest publication and member task requests

Any current authenticated Guild member may explicitly submit a saved Weaveling Quest to their own Guild. A Quest is an existing `kind: weave-plan` record with a `civweave.intention-weave.v1` plan. Cerbanimo's internal `quest` records are Endeavors and are not accepted here. Publication does not activate, move, or modify the original device-owned Quest.

The portable authority is `cloudflare/mobile-guild-edge/src/guild-quest-publications-v1.mjs`. Both existing hosted adapters use that same implementation. Node-cloud verifies its existing capacity session and current membership before calling its existing node Durable Object. The standalone mobile Guild edge verifies its existing resident session inside the capacity Durable Object. Its three starter nodes share the Guild's one board. No new binding or migration is needed.

The browser caller is `public/app/guild-quest-client-v1.js` (`CivweaveGuildQuestsV1`). It reads sessions from `CivweaveHostNodeSessionV1`; it never writes a parallel session or publication store. Local drafts remain available offline, while hosted submission/listing reports unavailable service explicitly. Network publication requires the user's explicit destination and submission action.

## API

All routes use the existing member bearer token and `nodeId` query/header. The server resolves the actor and destination from verified current membership. Caller-supplied `guildId`, `nodeId`, and author fields inside the submission grant no authority. Responses are `no-store`; CORS permits the existing explicit bearer-token client flow without cookies.

| Method and route | Request | Result |
| --- | --- | --- |
| `GET /api/node/quests` | Optional `limit` (1–100), `cursor` | `{ok, schema, nodeId, guildId, quests, nextCursor}` containing published records only |
| `GET /api/node/quests/{id}` | Publication ID | `{ok, publication}`; withdrawn records are visible only to their publishing member |
| `POST /api/node/quests/publish` | `{quest, expectedRevision}` | `{ok, publication, idempotent, created}`; 201 for a new publication, 200 for an update or identical replay |
| `POST /api/node/quests/{id}/withdraw` | `{expectedRevision}` | Same publication response with `status: withdrawn`; removes it from shared listing |
| `GET /api/node/quests/tasks` | Optional `limit` (1–100), opaque `cursor` | `{ok, schema, nodeId, guildId, tasks, nextCursor}` containing only tasks sent by or addressed to the authenticated member, with active requests first |
| `POST /api/node/quests/tasks` | `{requestId, publicationId, expectedPublicationRevision, pathIndex, stepIndex, recipientUserId, recipientLabel?}` | `{ok, nodeId, guildId, task, idempotent, created}`; creates a private request for one step of the sender's published Quest |
| `GET /api/node/quests/tasks/{id}` | Task ID | `{ok, nodeId, guildId, task}` for either participant; 404 for others |
| `POST /api/node/quests/tasks/{id}/progress` | `{status, expectedRevision}` | Confirmed task and revision; only the recipient reports progress, only the sender cancels |

A publication contains `schema: civweave.guild-quest-publication.v1`, a server-derived stable `id`, `guildId`, original publishing `nodeId`, `authorUserId`, `revision`, `status`, `publishedAt`, `updatedAt`, and the projected `quest`. `authorUserId` identifies the submitting member; it does not make an authorship claim about the content. The same member and source Quest have one publication per Guild. A mobile member may read records published by a member on another starter node; the list envelope's `guildId` is the common destination.

New publications use `expectedRevision: 0`. Updates, withdrawal, and republication use the latest revision. Changed content with a stale revision fails with 409. An identical replay against the current or immediately preceding revision is idempotent. Only the original publishing member may change the row. Membership is checked on every external request; possessing an old session without current membership does not authorize access.

## Privacy and bounds

Publication projects explicit fields: Quest ID, title, outcome, state, open needs, and plan paths with their visible titles, purpose, completion criteria, steps, status, and numeric progress. `tracks` and task arrays normalize to `paths` and `steps`. Original wish, latest request, chat/conversation, profile, constraints, evidence contents, notes, assignment identities, arbitrary metadata, and credentials are excluded. The user previews the same projected fields before submission. Publishing a title or step shares that text with Guild members; it does not grant permission to include other private source fields.

A saved Quest may also carry one `plan.portableExperience` attachment with schema `civweave.portable-universe.v1`. Its exact fields are `schema`, `id`, `title`, `premise`, `rooms`, and `prompts`. Each room contains `id`, `title`, `description`, `guide`, and `stations`; each station contains `title`, `kind`, and `instructions`. The five allowed guide identities are Weaveling, Moss, Kamiya, Rook, and Merlin. These are text and presentation metadata, never executable HTML, model instructions to execute, permissions, task reports, or independent world state.

The attachment has 1–6 rooms, 1–4 stations per room, and 1–8 prompts. Bounds are 160 characters for the world title, 1,000 for its premise, 120 for room/station titles, 900 for room descriptions, 50 for station kinds, and 600 for station instructions and prompts. World and room IDs are 1–96 ASCII letters, digits, underscores, or hyphens. Unknown fields, missing/blank text, overlong values, sparse arrays, and duplicate room IDs fail validation rather than being silently clipped. The entire publication still fits the existing 96 KiB request limit. Browser generation and the two server adapters enforce the same contract, with an executable parity test.

The canonical planner assigns a fresh `quest-world-…` attachment namespace when it first saves generated content; revisions keep the same namespace. A model-suggested ID is not authority to reuse another Quest's local world journal. Ordinary Quest revisions preserve an existing attachment unless an explicit supported operation changes it. `CivweaveIntentionPlanner.read(id)` returns an exact cloned saved record without creating, activating, or mutating one.

Publication review shows the full attachment's rooms, station instructions, and prompts alongside the allowlisted Quest. The client verifies the server echoed that same snapshot. An older Worker which accepts a Quest but drops its attachment is reported as an unsuccessful publication; the local saved Quest remains intact and a fresh review can reconcile the remote revision. `CivweaveGuildQuestsV1.read(guild, publicationId)` reads one exact authenticated publication and rejects substituted IDs or Guilds. The Commons member view is cleared if its member session changes; an unavailable or malformed exact source never becomes a sample world.

Request bodies are bounded to 96 KiB, plans to 12 paths, each path to 64 steps, and open needs to 32. Titles are bounded to 240 characters, outcome to 4,000, and step descriptions to 2,000. Each Guild can retain 500 source publications, with at most 50 per publishing member; withdrawn records retain their revision and count toward this bound. Explicit withdrawal is a tombstone, not a claim that already viewed copies were erased.

Existing Durable Object transactional storage makes revision comparison, record changes, and the published index atomic. The node-cloud internal route requires a separate domain-derived authority token and accepts only the server-resolved member; exposing the same path through normal node routing does not bypass authorization.

## Member task requests

The existing publication owner also owns the coordination receipt for a task request. This is not a second Quest, Action Board, proof engine, family database, or member authority. The sender selects a step from their already published Quest, enters the recipient's existing Guild member ID, reviews the named step and Guild, and explicitly sends it. The optional 60-character recipient label is an unverified convenience label, shared with the recipient. A member can copy their own ID from the task panel; there is no public roster enumeration or contact lookup.

Both deployments resolve recipient membership through the existing membership owner. Node-cloud queries its capacity authority for that node; the standalone mobile edge uses its existing resident registry across the Guild's starter nodes and rejects banned recipients. Missing recipient verification fails closed. Every external request still authenticates current membership, so a revoked member cannot read or update old tasks.

A task contains `schema: civweave.guild-quest-task.v1`, a stable server-generated ID, Guild/node scope, sender and recipient IDs, the optional label, publication ID/revision and exact path/step indexes, a bounded snapshot of the Quest/path/step title and step description, status, revision, and server timestamps. The source publication must still be published at the reviewed revision when the task is created. Later source edits and withdrawal do not silently rewrite or cancel an existing request; the sender can explicitly cancel active requests.

Task identities and reports are absent from the shared publication and Guild-wide list. Task read/list/update endpoints return records only to their two participants, without a Guildkeeper override. These are authenticated server-stored records, not encrypted private-message envelopes. Task creation does not transfer the sender's private Quest, evidence, conversations, or credentials. The title and description were already part of the reviewed Guild publication.

| Actor | From | To | Meaning |
| --- | --- | --- | --- |
| Recipient | `pending` | `in-progress` | Explicitly starts the requested task |
| Recipient | `in-progress` | `done` | Reports done to the sender |
| Recipient | `done` | `in-progress` | Corrects or reopens their own report |
| Recipient | `pending`, `in-progress` | `declined` | Declines further work on the request |
| Sender | `pending`, `in-progress` | `cancelled` | Cancels their request |

“Reported done” is a member statement, not validated evidence. No task status activates or completes the original Quest, changes an Action Board action, creates a proof/review receipt, mints a reward, or grants control of a device. Family use works through ordinary willing Guild participants; membership and recipient labels are not a verified parent/child relationship. Guardian controls remain a separate, unimplemented authority boundary.

Creation retries use a client-generated `requestId` scoped to the sender and Guild. Identical retries return the existing task, including any newer progress; changed details with the same request ID fail with 409. Status writes compare the latest revision transactionally, and repeated identical current/immediately-prior status requests are idempotent. Record and participant index updates are atomic. Pages contain at most 100 records, active requests precede finished ones, the Guild retains at most 2,000 requests, and each sender may retain at most 500. Terminal tasks still count toward retention; no silent deletion is performed.

The existing tracker shows Tasks for me / Sent tasks, server-confirmed statuses, an explicit refresh, a copy-member-ID control, and Send task inside the selected published map step. `CivweaveGuildQuestTrackerV1.openTasks()` and the bounded `?tasks=1` entry select the task panel. Requests are fetched when the board opens, on an existing online event, and on explicit refresh; there is no polling, push notification, read receipt, background device surveillance, or claim that the recipient has received a notification. Network failures preserve the form or last loaded list and never mark an unsuccessful send/update as delivered. Local Quests and Action Board work remain available without signing in.

The worker changes must be deployed along with the client to enable hosted task operations. They use the existing API mount and Durable Object storage, without a new binding, migration, or separate database. An older or unavailable worker yields a visible error in the task panel.

`scripts/test-guild-quest-publications-v1.mjs` verifies two independent members, session and Guild isolation, revoked and invalid recipients, participant-only task visibility, private-field stripping, revision conflicts, idempotent retry, invalid transitions, withdrawal, bounded active-first pagination, and standalone mobile residents across starter nodes. `scripts/test-guild-quest-publication-ui-v1.mjs` exercises the existing carousel and explicit submission, two-device task assignment/start/report/refresh, an unrelated third member, and unsuccessful/offline updates with independent browser storage.
