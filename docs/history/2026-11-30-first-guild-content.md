# First Guild and generated experiences — 30 November 2026

## Request and source record

Continue the existing interface work and make Civweave generate the content illustrated by the recent HTML demos, so the first Guild can start using it. Preserve the established visual design and reduce the everyday dependence on test modules and technical setup.

This extends draft PR #1000 on `feat/browser-first-family-moonbridge-20261111`, targeting `staging`. The recorded starting commit is `7a423cf5d13e4427f7873bf526be53e10794fa8c`, with tree `641e05f50e6ef37049de3afef06ca15b9a934749`. The earlier mascot arcade, participant-private Guild tasks, browser-first entry, and interface simplification remain part of the same draft. No immutable release source is edited.

The reviewed HTML references demonstrate portable rooms, guide identities, activity stations, story prompts, and cooperative progress. They are authored examples. This implementation gives those elements an explicit generation, save, review, and publication path; it does not imply that the demos themselves were live AI services or multiplayer worlds. No partner name, real location, or institutional affiliation is assumed.

## Implemented flow

1. Open the existing mobile Guild setup at `/app/index.html#mobile-guild-create`. The browser-first redirect now preserves this intentional setup entry.
2. Create a local Guild and attach its compatible Cloudflare deployment using the existing pairing flow. **Continue into this Guild** verifies the claimed Guild, founding device, ready node, current resident session, and membership status before selecting that Guild and opening its installed Quest board. A legacy ownership token does not grant member admission.
3. Select **Create an experience** on the Guild board. The existing Commons presentation carries that exact Guild into one short brief composer.
4. Choose an AI explicitly. The existing Settings owner can select **this Guild's AI**, recording its nonsecret ID/origin and consent. Other configured provider or installed local-model routes remain available. Neither page opening nor selecting an AI runs inference.
5. Press **Generate experience**. The existing Weaveling structured generator requests one cooperative Quest plus a bounded portable-world attachment. Validation, actual provider/model provenance, cancellation, and canonical saving all complete before success is shown.
6. Explore the saved rooms, station instructions, and story prompts. Inspect the saved Quest through the existing pathway renderer. The presenter reopens the exact canonical record; it does not display an unsaved model object as saved work.
7. Select **Review Quest and publish**. The existing persistent shell carries the exact Quest and intended Guild to the existing publication review. The full shared room/station/prompt snapshot is visible before the separate publish action.
8. Members reopen the exact authenticated publication. A creator can reopen the device-owned Quest or export its portable HTML through the existing exporter. The existing published-step task controls can then request work and retrieve member-reported progress.

The no-source Commons example remains explicitly labeled **Authored sample**. Failed generation, an invalid saved ID, an unavailable publication, or a withdrawn publication never substitutes that sample. Optional developer playtests no longer occupy this ordinary entry flow.

## Ownership and correctness

| Responsibility | Existing owner extended |
| --- | --- |
| First-Guild continuation and canonical session | `mobile-guild-create-v1.mjs`; `host-node-session-v1.js` |
| AI choice, consent and nonsecret Guild scope | `settings-gateway-v317.js`; `shared/civweave-model-runtime.js` |
| Provider selection and current-member routing | `assistant-runtime-v141.js`; `server-ai-router-v301.js` |
| Structured Quest and experience generation | `extensions/civweave-weaveling-plan-json-v190.js` |
| Saved Quest, exact read and stable attachment identity | `intention-planner-v141.js` |
| Portable validation and HTML export | `shared/worldweaver-portable-client-v1.mjs` |
| Authenticated publication and participant task reports | `guild-quest-client-v1.js`; shared mobile-edge publication contract |
| Presentation and exact review handoff | Commons entry, existing Guild tracker and persistent shell |

The portable attachment accepts 1–6 rooms, 1–4 stations per room, and 1–8 prompts, with explicit text limits and five guide identities. Unknown fields, sparse/duplicate entries, and malformed content are rejected. It is text, not executable model-supplied HTML. New attachments receive unique canonical world namespaces; revisions retain their namespace, and an ordinary Quest revision preserves its existing attachment.

The scoped Guild route validates current selection, origin, membership, and consent before sending, and revalidates the session after the response. It cannot silently use another Guild or an unselected generation URL. The assistant no longer normalizes that route into the general server fallback.

Stop reaches the actual Workers AI fetch or local inference owner. Local generation loads the existing V295 wrapper on explicit demand, bypasses neither the canonical structured transport nor its validation, and cannot start inference after Stop while dependencies are loading. Page disposal, sign-out, and route/Guild changes reject late results.

Publication excludes private wishes, conversations, notes, profiles, evidence contents, and credentials. The client checks the returned snapshot matches the review, so an older Worker silently stripping the attachment cannot report success. Sharing a Quest does not activate it, prove completion, mint rewards, grant guardian privileges, or authorize device monitoring.

## Release packaging

The signed browser package and service-worker compatibility boundary now share 156 required source assets for this flow and its canonical dependencies, approximately 2.7 MB before encoding. An already selected signed release missing required assets remains explicitly unavailable until a complete compatible update or explicit source-clearing action. It does not silently revert to origin code. A damaged cache can retry the same complete signed package. Pre-cutover Guild selections retain their existing origin behavior.

`--include-local-runtime` on the existing package builder additionally validates and includes executable JS/MJS/JSON from the existing engine staging manifests. The normal Pages staging build produced a valid 202-asset variant in this checkout. This was a read-only package preflight: no signing key was read or generated and no release was signed or imported. Model weights and engine WASM binaries retain their existing delivery owners. Device inference and a signed-package installation were not exercised live.

The corrected mobile-edge README distinguishes browser releases from backend deployment. The template's updater workflow is a manual read-only policy check, not a scheduled six-hour Worker updater. Updating Pages or relaying browser assets does not upgrade an independently owned Guild's API handlers.

## Verification

Behavior changes were introduced with failing regression tests before their corresponding fixes. Final source checks include:

| Check | Result |
| --- | --- |
| `test:first-guild-experience` | 59 passed: admission, explicit AI selection, exact reads, generation, local cancellation/loading, Commons lifecycle |
| `test:guild-quests` | 42 passed: publication, member tasks, portable snapshot parity and old-server rejection |
| `test:worldweaver` | 186 passed |
| Existing arcade suite | 23 passed |
| Release storage, five-system worker, navbar and session compatibility batch | 29 passed |
| Release package and origin/navigation boundary verifiers | Passed |
| Explicit request deadline and native Quest route verifiers | Passed |
| Source syntax and ownership checks | 1,690 source files passed; post-syntax gates passed |
| `npm run check:runtime` | Passed |
| `npm run build:install` | Passed, including installer resume/hardening and integrity metadata |
| `node scripts/build-cloudflare-pages.mjs` | Passed; required staged assets present and hosted files within the 24 MiB build limit |
| `verify-llama32-asyncify-runtime-v1.mjs --built` | Passed |
| Mobile Guild relay and central staging node-cloud Worker bundles | Wrangler deployment dry runs passed; no deployment |

Browser review used the current source in a local static preview. The canonical legacy development server redirects these new source paths, so it was not used as evidence of the current page. Desktop checks covered the composer, preserved brief, explicit missing-AI message and canonical Settings entry. Responsive frames at 320, 390 and 568 CSS pixels were inspected; the 320-pixel document had no horizontal overflow, and its composer retained the brief after a missing-AI attempt. Generation/publication integration uses the actual owners with fictional model/transport fixtures. There was no live paid-model call, real member invitation, Guild creation, publication, or two-device session test.

`npm run check` is **not fully green**. It passes the new and adjacent suites and then stops at the pre-existing `scripts/test-node-ai-marketplace-surface-v1.mjs:13` assertion, **Canonical offline roots changed**. That test expects 20 roots; both the recorded starting manifest and this change have the same 32 roots. The source seed list is unchanged. Broader historical CI failures documented in the earlier interface record are not claimed resolved. Older optional verifiers also retain stale baseline literals for the Quest materializer and local bootstrap.

## Rollout still required

This is source and build readiness for review, not a claim that Civweave.cc already runs the changes. Keep the PR draft until its review/release gates are resolved.

1. Review and integrate the draft into `staging` through the repository's existing approval process. The Pages PR workflow builds an artifact but skips deployment on PR events.
2. Deploy the compatible staging browser assets and Guild backend using the existing workflows. The central node-cloud and standalone mobile Guild are separate deployments; preserve their existing Durable Object identities and state.
3. Use actual current member sessions to generate, save, review, publish and reopen an experience on two devices. Exercise Stop, reconnection, a stale revision, and an expired/revoked session. Confirm capacity and model availability with the intended Guild.
4. Resolve the repository release backlog before promoting to `main` and production Pages. A partner-owned Guild also needs the compatible Worker template. The production installer's Deploy to Cloudflare link takes its template from `main`; publishing this draft branch alone does not change that link's code.
5. If the Guild uses signed application transport, deliver a newly signed complete package through the existing authorized partner import/relay route, with existing device trust decisions. That package does not replace the Worker deployment step.

Guild creation still needs the founding device's location permission and a compatible HTTPS location reading, the partner's Cloudflare setup/pairing, available member capacity, Workers AI availability, and a current resident session. The approximate Guild Map pin is existing behavior. Precise public Rally Point parity for mobile Guilds, live multiplayer simulation, autonomous NPCs, background notifications, and verified parental/device controls are not delivered by this change.

Before Christmas, prioritize one dependable founding-device → generated experience → reviewed Guild publication → second-member reopen/task-report loop. After Christmas, expand world rendering, richer generation, and optional coordination features after that loop has live evidence.
