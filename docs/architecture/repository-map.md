# Civweave Repository Map

This document is the repository atlas for humans and coding agents. Use it to answer **where should I look first?** and **which paths are authoritative?** before editing.

It is a navigation document, not a substitute for the architectural contracts. If this map disagrees with the canonical interface/runtime contract, the ownership registry, or the active implementation, those sources win and this map must be corrected in the same change.

## Read this first

Before choosing an edit target, use this order:

1. Read `AGENTS.md`.
2. Read `config/agent-work-context.json` for the machine-readable branch, protected-path, test-first, guide-memory, mesh-conflict, and developer-tool guardrails.
3. Read `docs/contracts/mobile-interface-contract.md` for interface/runtime rules.
4. Read `docs/architecture/systems-of-practice.md` when the task affects shared behavior.
5. Read `config/system-ownership.json` when the capability is registered there.
6. Use this map to locate the likely implementation area.
7. Trace the active implementation, callers, subscribers, loaders, storage keys, service-worker references, and workflows before editing.

The repository is organized around **functional ownership**, not around screens, rooms, cabinets, realms, images, or visual placement.

## 60-second routing guide

### I am changing installed Civweave UI or client behavior

Start in `public/app/`.

- If the symptom is on a concrete visible system surface, trace from `public/app/system-routes-v227.js` and `public/app/persistent-system-shell-v1.html` to the active system entry.
- If the behavior is shared across systems, identify the owner in `docs/architecture/systems-of-practice.md` and `config/system-ownership.json` before editing a page.
- Shared presentation/runtime code commonly lives in `public/app/shared/` and other explicitly named shared owners under `public/app/`.
- Optional installed-package capabilities may live under `public/extensions/`.

Do **not** create a second behavior owner in a realm page merely because that page displays the control.

### I am changing chat, Settings, navigation, local AI, messaging, radio, review, or another shared capability

Start with:

- `docs/architecture/systems-of-practice.md`
- `config/system-ownership.json`

Then edit the declared owner and its callers/subscribers as needed. Do not attach another listener, loader, polling loop, overlay, store, or runtime to work around the current owner.

### I am changing the local/federated/server runtime

Start in `server/` for stable runtime entrypoints and follow the selected release/runtime they load.

The current stable server entrypoints are:

- `server/gateway.mjs`
- `server/gateway-base.mjs`
- `server/local.mjs`
- `server/federated.mjs`
- `server/dev.mjs`

Shared Node/service domain code may live under `lib/`.

### I am changing Cloudflare-hosted network behavior

Start in `cloudflare/`, then trace the exact Worker/service entry and its shared libraries/configuration. Hosted services extend the offline-first installed system; they do not become the owner of basic local application behavior merely because they can provide it online.

### I am changing build, release, installer, migration, or verification behavior

Start in:

- `scripts/`
- `.github/workflows/`
- `package.json`
- `VERSION`

Canonical source changes happen before generated installers or materialized releases. Regenerate downstream artifacts; do not hand-edit generated copies as if they were source.

### I am changing product/engineering documentation

Use `docs/` unless the file is one of the intentionally stable root control documents.

- `docs/contracts/` — canonical behavior and architecture contracts.
- `docs/architecture/` — ownership maps and repository architecture.
- `docs/operations/` — installation, hosting, deployment, and operator guidance.
- `docs/roadmap/` — long-horizon pipeline/rebase/renewal procedures.
- `docs/history/` — genuine historical records such as release notes, audits, inventories, and design records.

Git history is the archive for obsolete implementations. Do not create a live `archive/` tree.

## Authority order

When files disagree, use this precedence:

1. Explicit user instruction for the current task.
2. Security, privacy, data-preservation, and recovery constraints.
3. `docs/contracts/mobile-interface-contract.md`.
4. `docs/architecture/systems-of-practice.md`.
5. `config/system-ownership.json`.
6. The active canonical implementation and its current callers/subscribers.
7. The active presentation route for determining what actually renders.
8. This repository map for navigation.
9. Older README prose, historical notes, generated packages, and release records.

`config/agent-work-context.json` is an executable navigation/guardrail aid within this authority order; it does not override the canonical contracts or active owner.

Presentation routing is evidence about composition. It is not permission to redefine functional ownership.

## Directory atlas

| Path | Primary role | Editing rule |
| --- | --- | --- |
| `public/app/` | Active installed application surfaces and client runtime | Primary starting point for installed UI/client changes. Trace active routes and ownership first. |
| `public/app/shared/` | Shared browser/runtime contracts and cross-system code | Edit only when the shared capability belongs here; avoid realm-specific forks. |
| `public/app/cabinets/` | Modular presentation surfaces where currently used | A cabinet may present capabilities but does not automatically own them. |
| `public/extensions/` | Optional cross-cutting installed-package capabilities | Follow the extension’s explicit contract and callers. |
| `public/` | PWA shell, installer, service workers, public static/runtime assets | Change canonical source here when the owning runtime really lives here; keep caches and manifests coherent. |
| `server/` | Stable local/dev/federated/gateway entrypoints | Keep entrypoint names stable unless the release contract requires a coordinated change. |
| `lib/` | Shared Node/service logic | Prefer shared domain logic here over duplicating it in entrypoints. |
| `site/cerbanimo-cc/` | Cerbanimo public site, built by `build.mjs` | The flagship includes Living Tarot under `tarot/`. Printer sign-in and draft uploads use `site/cerbanimo-cc/printer.mjs`. See `docs/operations/living-tarot.md`. |
| `cloudflare/` | Cloudflare Workers and hosted network services | Treat as optional network capability, not a replacement for offline-first ownership. |
| `config/` | Declarative ownership, policy, and agent work-context registries | Keep `system-ownership.json` synchronized with owners and `agent-work-context.json` synchronized with branch/path/testing/memory/tool guardrails. These files describe rules; they do not override higher-authority contracts. |
| `scripts/` | Build, release, migration, verification, packaging, maintenance | Prefer deterministic tooling; avoid runtime repair/self-patching machinery. |
| `.github/workflows/` | CI, automation, deployment/release workflows | Keep path filters and generated-artifact expectations synchronized with source moves. |
| `ops/triggers/` | Deliberate workflow sentinel/touch files | Sentinels belong here, never as hidden files at repository root. |
| `tools/civweave-dev-mcp/` | Developer-only local PWA inspection/source-edit MCP bridge | Maintainer observation, reproduction, source editing, and verification only; never an end-user/public runtime endpoint or runtime repair path. |
| `docs/contracts/` | Canonical architecture/behavior contracts | Architectural authority. Update deliberately when the contract itself changes. |
| `docs/architecture/` | Current ownership and repository maps | Navigation/ownership documentation; keep synchronized with active owners and routes. |
| `docs/operations/` | Installation/hosting/deployment guidance | Operational documentation, not application ownership. |
| `docs/roadmap/` | Agentic pipeline and long-horizon planning | Governs unscoped pipeline work, not explicit user tasks. |
| `docs/history/` | Genuine historical records | Records only; never a source tree for retired implementations. |
| `releases/{VERSION}/` | Materialized immutable shipping release selected by `VERSION` | Do not use as the normal edit target. Change canonical source and materialize a new shipping version. |

## Active installed-family route snapshot

`public/app/system-routes-v227.js` defines the first-class system routes used by the shared navigation. `public/app/persistent-system-shell-v1.html` remains the supported parent for native Guild-task and other explicitly embedded views, retaining shared navigation, Settings and guide chat. Content entrypoints use `embed=1&persistentShell=1` under that shell. The removed fullscreen-family dispatcher is not an active source. The visible navigation is task-specific: the default is Guild/Tasks, and selecting work projects its relevant systems in dependency order. This changes presentation, not capability ownership. See `docs/contracts/guild-task-workflows-v1.md`.

Current route table:

| System | Active entry |
| --- | --- |
| Civweave | `public/app/working-campus-v440.html` |
| Living School | `public/app/cabinets/living-school/index.html?cabinet=1` |
| Cerbanimo | `public/app/realm-console-v140.html?system=cerbanimo&cabinet=1` |
| FellowFare | `public/app/fellowfare-cabinet-v144.html?cabinet=1` |
| Anarchadia | `public/app/anarchadia-console-v139.html?cabinet=1` |

This table is a **route snapshot**, not an architecture contract. If the dispatcher changes, update this table in the same change. Do not infer shared-system ownership from these filenames.

Civweave's \`nativePage=reader\` displays the native Maggieverse Soundtrack Reader (\`public/app/maggieverse-reader.html\`). It retains the parent-owned five-system navigation, reads local EPUB/TXT/MD files, saves imported text to an optional bounded IndexedDB shelf, maintains per-edition reader-page cues, and exposes manual Spotify playlist/song embeds. The shared radio remains separately owned. Reader assets are seeded in the offline package; remote Spotify playback is not an offline guarantee.

Civweave's fixed `nativePage=guild-quests` displays the existing Guild Quest/task tracker through direct or persistent navigation; bounded `task` and `guild` identifiers reopen the exact selected request. The independent first-frame bootstrap preserves the same route identity; `submitQuest` accepts only a bounded saved Quest identifier and opens its preview without publishing. The shared `Guild tasks` shortcut reaches that same tracker. Authenticated members can send a step from their own published Quest to another current member, then view participant-private progress. This extends `/api/node/quests/tasks` in the publication owner; it does not create another membership, local task, proof or reward store.

The board's **Create an experience** action opens `public/app/commons-between.html` with the intended Guild. This presenter calls the existing Weaveling structured generator and canonical planner to save a Quest with a validated portable-world attachment, then reopens that exact record. Its review link preserves both `submitQuest` and bounded `guild` through the persistent shell. Published experiences reopen by exact authenticated publication ID; HTML export uses `worldweaver-portable-client-v1.mjs`. The same presenter may show a clearly labeled authored sample when no source is requested. Generation, storage, membership, publication, and task progress remain with their existing owners.

`mobile-guild-create-v1.mjs` offers **Continue into this Guild** after creation/pairing. It verifies a current resident session before selecting the Guild and entering the installed tracker; a legacy ownership token alone does not admit a member. The installer preserves its `#mobile-guild-create` entry so ordinary browsers can reach that flow. A signed Guild release must carry the matching first-Guild asset closure; incompatible selected packages remain visibly unavailable until updated or explicitly cleared, without silently mixing origin code into the signed release.

Anarchadia's Governance and Workbench are native content destinations within the same persistent shell. `persistent-system-shell-v1.js` accepts only the fixed `nativePage=governance` and `nativePage=workbench` routes for Anarchadia, with allowlisted Workbench views and bounded proposal/Quest identifiers. The first-frame bootstrap uses the same fixed destinations, and the shell validates the expected content origin, path, and launch parameters. Native entry and return controls delegate to the parent's existing `CivweavePersistentSystemShellV1.navigate` owner; standalone returns preserve the installed/embedding context without creating another shell or navigation owner.

FellowFare's active entry renders its marketplace in the same document. `fellowfare-cabinet-v144.js` delegates commands and reviewed imports directly to the existing `services/fellowfare/cabinet-bridge.js` API. `services/fellowfare/marketplace-v2.js` owns marketplace state, order persistence, rendering, and current-tab state; `marketplace-v2-capabilities.js` delegates order mutations to it. The retained iframe boundary uses `postMessage` only with matching origin and parent sender checks. The native host does not emulate an iframe's `contentWindow` or `contentDocument`.

Action management is implemented by `public/app/action-board-v1.mjs` and its pure projection helpers in `public/app/shared/action-board-core-v1.mjs`. The canonical Working Campus only exposes its launcher; saved Quest authority stays with the existing owner. See `docs/contracts/action-board-v1.md`.

## Shared capability landmarks

The canonical ownership list lives in `docs/architecture/systems-of-practice.md` and `config/system-ownership.json`. Current high-value landmarks include:

| Capability | Current landmark |
| --- | --- |
| Shared Settings input | `public/app/settings-gateway-v317.js` |
| Settings presentation and persistence | `public/app/settings-gateway-v317.js`; local-model renderers delegate saves to this owner |
| Family navigation/chrome | `public/app/themed-system-nav-v178.js` and `public/app/persistent-system-shell-v1.js` |
| Guide arcade | `public/app/arcade-v1.js` and CSS; shared navigation owns explicit lazy entry, `cw-reward-ledger-v2.js` owns atomic Acorn/Button fees |
| Home menu and everyday settings | `public/app/working-campus-home-declutter-v1.js` presents the brand menu; `settings-gateway-v317.js` owns the single App & device tab; `persistent-shell-actions-v1.js` owns Guilds/Map |
| Route authority | `public/app/system-routes-v227.js` |
| Guide chat workspace | `public/app/guide-workspace-v242.js` |
| Guide chat loader | `public/app/family-ai-loader-v105.js` |
| Connected browser / PWA receiving / read-only AI browsing | `public/app/browser-connection-v1.js`; `public/app/shared/browser-connection-core-v1.mjs`; `public/app/browser-receiver-v1.html` |
| Local AI inference | `public/app/local-ai/runtime-v266.js` |
| Local AI bootstrap | `public/app/local-ai/bootstrap-v266.js` |
| Private messaging | `public/app/civweave-private-messaging-v1.js` |
| Offline object mesh | `public/app/local-object-mesh-v146.js` |
| Starling Collective | `public/app/starling-collective-v1.js`; `starling-integration-v1.js` exposes the shared rail action. Guild limits and confirmed proposals use `cloudflare/mobile-guild-edge/src/guild-starling-collective-v1.mjs`; optional Guild-local worker, signed turns, and Lounge are subordinate capabilities at `public/app/shared/starling-collective-worker-v1.mjs`, `public/app/shared/starling-collective-turns-v1.mjs`, and `public/app/starling-lounge-v1.mjs`; native/Termux execution host adapters: `public/app/shared/starling-execution-transport-v1.mjs` and `public/termux/civweave_starling_host.py`, with Android WorkManager bridge under `native/android/civweave-starling-v1/`. |
| Guild Quest publication and private task progress | `cloudflare/mobile-guild-edge/src/guild-quest-publications-v1.mjs`; `public/app/guild-quest-client-v1.js` calls it through existing member sessions; `cerbanimo-intention-landscape-v1.js` presents it |
| Generated portable Guild experience | `public/extensions/civweave-weaveling-plan-json-v190.js` authors via the shared model runtime; `intention-planner-v141.js` owns the saved Quest; `shared/worldweaver-portable-client-v1.mjs` owns the portable contract/export; `commons-between-entry-v1.mjs` presents those owners |
| Radio | `public/app/system-radio-agent-v233.js` |
| Quest pathway presentation | `public/app/shared/quest-pathway-map-v1.js` and CSS; chat, shared review and Guild tracker delegate to canonical actions |
| Review surface | `public/app/shared-review-surface-v234.js`; receipt presentation helper `public/app/shared/guide-outcome-scene-v1.js` and matching CSS |

These are navigation landmarks only. Always re-check the ownership registry and active callers before changing them because filenames and owners can move.

The persistent shell owns My Music in `system-radio-agent-v233.js`. The player starts empty and reads only eligible local recordings explicitly added to the active listener’s playlist. `radio-playlist-governance-v1.js` presents personal Add and Veto in Anarchadia; `canonical-playlists-v1.js` owns the local catalogue and choices. No external catalog, autoplay, or cross-device audio delivery is used. The existing Guild schedule endpoint remains a separate server capability and does not feed this player.

The shared Guild launcher uses `guild-symbol-v1.js` and the existing `host-node-installer-lobby-v1.js` owner. `boot({mount})` connects that lobby inside the installed shell before binding controls; installer placement remains the default when no mount is supplied. Load failures stay in the current surface with retry instead of navigating the installed app to the installer.

Direct audio seeking falls back to a bounded, verified in-memory blob when the static host cannot serve a requested time range. That explicit seek does not persist media; only Save offline writes the audio cache.

## Kingdom browser and desktop distribution

The separate Kingdom research/community product is served under `/Kingdom/`. `public/Kingdom/` owns the portal shell and scoped manifest; `scripts/build-kingdom-pwa.mjs` packages existing Kingdom research and community sources into the Pages output and a desktop ZIP. The Android and browser build share `pocket-scribe/m4/reconstruct-kingdom.sh`. The browser platform adapter in `pocket-scribe/m4/browser-v1/` provides private local research storage and explicitly consented model-server requests without emulating the native Android bridge. The existing `pocket-scribe/m4/community-v1/` local store/UI and `shared/server.cjs` remain the community domain owners. The shared service remains a pilot, with separate password accounts; no verified Civweave membership or automatic Passport merge is granted. The portal delegates creation of a canonical Civweave Guild to the existing `/app/index.html#mobile-guild-create` surface.

The exact tested Android preview is distributed as an on-demand APK by the same Kingdom Pages build; `pocket-scribe/m4/distribution/` retains the verified binary pieces and provenance. The build validates the byte count and SHA-256 before publishing, excludes the APK from offline precaching and the desktop ZIP, and routes packaged local portals to the public download.

## Hosting and runtime model

Civweave is an offline-first installable family with optional connected services.

The runtime boundary is:

1. Public/hosted infrastructure distributes installation/update material and optional network services.
2. The installed device package runs the Civweave family locally.
3. Local and mesh operation remain primary architectural constraints.
4. Cloud services widen capability but must not silently become mandatory for core local work.

Stable `server/*.mjs` entrypoints read `VERSION` and select runtime material from `releases/{VERSION}/server/`. Treat the stable server entrypoints as control points and the selected release as materialized shipping state, not as a second editable source tree.

## Release and versioning model

`VERSION` is the release selector. Never assume the current version from an old document; read the file on the branch you are changing.

`VERSION`, `package.json` and `config/release-contract.json` identify the current release; `releases/{VERSION}/` is its materialized server snapshot. Read those files rather than inferring a version from this navigation document.

Release flow:

1. Change canonical source.
2. Update every active caller/reference when a compatibility-boundary filename must change.
3. Run the relevant checks.
4. Update version/release metadata coherently when shipping a new version.
5. Materialize the shipping release with `npm run release:materialize`.
6. Build install artifacts after canonical source and release verification are correct.

Important invariants:

- `releases/1.0.79/` is the first immutable launch snapshot/baseline.
- The executable release selected by `VERSION` lives at `releases/{VERSION}/`.
- `releases/1.0.81/server/` is forbidden as a live compatibility implementation.
- Root server aliases and root symlinks are forbidden.
- A live `archive/` directory is forbidden. Git history is the archive.

## DO NOT EDIT AS SOURCE

Unless the task explicitly concerns migration, compatibility, release materialization, or generated output, do not treat the following as canonical edit targets:

- `releases/{VERSION}/` or older materialized release trees.
- Generated installer/package mirrors, copied `www/app/` trees, ZIP contents, or other build output.
- Historical/backup pages that are not reached by the active dispatcher or declared as current owners.
- Old versioned copies left behind by a replacement.
- Compatibility redirects or shims whose only job is to delegate to a canonical owner.
- Files in `docs/history/` as architectural authority.
- Any resurrected `archive/` tree, retired implementation folder, root server alias, root symlink, or backup implementation.

If a supposedly obsolete implementation is still active, first prove how it is reached. If a replacement makes it unnecessary, delete the predecessor and all stale references in the same change rather than preserving both.

## Common change workflows

### Visible UI bug

1. Reproduce the symptom.
2. Trace from the current active route to the rendered surface.
3. Identify the functional owner of the broken behavior.
4. Search all owners/callers/subscribers/listeners/loaders for duplicates.
5. Fix the owner rather than adding a repair layer.
6. Remove obsolete duplicate behavior.
7. Verify the active route reaches the fixed owner.

### Shared-system change

1. Read `docs/architecture/systems-of-practice.md`.
2. Read `config/system-ownership.json`.
3. Confirm one owner, allowed callers/subscribers, and the canonical API/control/event.
4. Change the owner first.
5. Update registry/docs/verifiers if the ownership boundary actually changes.
6. Prove no second input/event owner was introduced.

### Server or hosted-service change

1. Identify whether the behavior belongs to local installed runtime, stable server entrypoint, shared `lib/`, or hosted `cloudflare/` service.
2. Preserve the offline-first boundary.
3. Avoid copying the same business logic into multiple entrypoints/providers.
4. Verify the specific server/service path plus the broader release/runtime gates that apply.

### File move or rename

Update all of the following in the same change when applicable:

- imports and script/style references;
- route tables and redirects;
- service-worker cache lists;
- installer manifests and packaging scripts;
- workflow path filters;
- tests/verifiers;
- documentation;
- generated release/install material through the normal build/materialization process.

Search for the old filename afterward. A stale active reference means the move is not complete.

## Verification landmarks

Node requirement: `22.x`.

Broad repository/runtime check:

```bash
npm run check
```

This gate validates checked-in source without generating release metadata or rewriting routes. Syntax verification discovers current repository JavaScript, excludes generated vendor/materialized trees, and retains the selected release's server syntax checks. The workflow regression checks the executable verification dependency graph for retired release mutators.

Installer packaging also takes the checked-in Pages graph as its source. It generates installer assets and retains installer smoke checks; it does not run the retired route/version synchronizers that would replace current navigation.

Release-discipline check:

```bash
npm run check:release-discipline
```

Installer/package build after canonical source changes:

```bash
npm run build:install
```

Shipping release materialization:

```bash
npm run release:materialize
```

For documentation-only changes, verify every named path and route against the current branch and inspect the Markdown diff. A repository map that points at a deleted or retired file is itself a bug.

## Keeping this map current

Update this file in the same change when any of the following moves materially:

- the installed-family dispatcher or its route table;
- a canonical shared capability owner;
- a major top-level source directory or responsibility;
- stable server entrypoints;
- release/materialization rules;
- generated/legacy boundaries;
- verification commands that agents are expected to run.

Do not turn this file into a historical changelog. Keep it describing the current repository. Git history records what the map used to say.

## Survival Mode capability

The canonical cross-realm survival-assessment owner is public/app/survival/survival-mode.mjs, presented at public/app/survival/index.html with temporary camera preview and source browsing in public/app/survival/app.mjs. The existing persistent-shell-actions-v1.js supplies its launcher, and offline-package-v208.json and optional service-worker assets seed the offline page. This is not a sixth realm or chat system. See docs/contracts/survival-mode-v1.md.

## New shared capability: Worldweaver (manifest-only)

`public/app/shared/worldweaver-core-v1.mjs` owns Worldweaver's typed learning, task-training, shop, and convention manifests and model-piloted NPC proposals. This does not change the active installed-family route graph. See `docs/contracts/worldweaver-microspaces-v1.md`, the `worldweaver` entry in `config/system-ownership.json`, and `scripts/test-worldweaver-core-v1.mjs`. World state is not yet connected to OpenSimulator, the mesh, or UI.\n
Worldweaver's optional read-only Starling adapter is `public/app/shared/worldweaver-starling-bridge-v1.mjs`; its pure avatar grammar/renderer is `public/app/shared/worldweaver-avatar-v1.mjs` and model invocation handoff is `public/app/shared/worldweaver-avatar-pilot-v1.mjs`. These do not change Starling's canonical owner or installed route graph; validation is in `scripts/test-worldweaver-avatar-rigs-v1.mjs`.\n
A standalone visual proof of the avatar grammar lives at `public/app/tools/worldweaver-avatar-lab.html`; it is a direct developer route, not a new installed-family route, chat system, or source of avatar authority.\n
Worldweaver screens are shared manifests in `public/app/shared/worldweaver-core-v1.mjs`, validated and displayed by `public/app/shared/worldweaver-screen-v1.mjs`. The standalone developer preview is `public/app/tools/worldweaver-screen-lab.html` (not an installed-family route). The test contract is `scripts/test-worldweaver-screens-v1.mjs`. Live Starling Lounge and Guild Map ownership remain unchanged.\n
## Creator Suite code workspace and public capsule route

`public/creator-suite/code.html` presents the shared code capability at `public/creator-suite/shared/code-mesh-workspace-v1.mjs`, with bounded edit/Git object semantics in `public/creator-suite/shared/code-workspace-core-v1.mjs`. The existing `public/creator-suite/shared/ai-tools-v1.js` dispatches code read/edit/validate calls; the code workbench presentation is not a second content owner. Private checkpoint data is encrypted in IndexedDB on its generating device and does not enter the signed local mesh. Explicitly licensed and human-reviewed public capsules use `public/app/local-object-mesh-v146.js`. The Creator Suite service worker caches the tool for offline use. Test via `npm run test:code-mesh`.

Worldweaver's optional same-state low-resource map renderer lives at `public/app/shared/worldweaver-map-2d-v1.mjs`, with demo `public/app/tools/worldweaver-map-lab.html`. `kind:'civweave'` native Weave screen content projects this 2D map rather than embedding the whole app recursively. The 2D/3D world share canonical instance, NPC, station, and screen IDs; no independent world authority or inference provider is added. Test contract: `scripts/test-worldweaver-map-2d-v1.mjs`.\n
OpenSimulator-compatible geometry projection shared by the browser 3D preview and 2D map: `public/app/shared/worldweaver-opensim-geometry-v1.mjs` and `worldweaver-3d-preview-v1.mjs`. Prototype: `public/app/tools/worldweaver-geometry-lab.html`; provisional district shells from `worldweaver-visual-scene-v1.mjs` refer to `public/app/civweave-living-world.js` for district *names* only. No live native OpenSimulator grid or authoritative geometry service is connected.\n
Worldweaver Performance Studio lives at `public/app/shared/worldweaver-performance-studio-v1.mjs`; selected-model proposals in `worldweaver-adaptation-model-v1.mjs`; 3D screenplay staging and cue scores in `worldweaver-stagecraft-v1.mjs`; film-edit/LoRA interchange in `worldweaver-filmcraft-interchange-v1.mjs`. Browser lab route: `public/app/tools/worldweaver-performance-lab.html`. Existing Creator Suite video tool and OpenSimulator host are delegated authorities: neither is replaced or silently implemented by this lab. Tests in `scripts/test-worldweaver-performance-studio-v1.mjs`.\n
## Door & Dawn world seed catalogue (author-development data)

`public/app/shared/worldweaver-story-seeds-v1.mjs` is the Worldweaver story seed catalogue: nine single-history In-Between universes and seven parallel physical realities, with the original nine names preserved. `buildStoryWorldStart(id)` creates an **unactivated** serializable starter, not an authenticated Worldweaver instance or OpenSimulator world. `public/app/tools/worldweaver-story-seed-atlas.html` is a read-only illustrated catalogue and export view; the existing Worldweaver Performance Studio can optionally prefill an opening-scene draft using `?seed=<id>`, without assigning adaptation rights or approving a scene. The artwork references are existing Civweave moodboard drawings rather than recovered illustrations of the fiction settings. Executable contract: `scripts/test-worldweaver-story-seeds-v1.mjs`. Full continuity contract: `docs/contracts/worldweaver-door-and-dawn-world-seeds.md`.

## Worldweaver Book-to-Film Bones ramp

The deterministic shot grammar, Gemini shot-task preparation, Codex operator task packet, ArtCraft portable shot-direction assembly, and consent-gated training export are pure capabilities in `public/app/shared/worldweaver-film-bones-v1.mjs`. The offline, private workflow lab at `public/app/tools/worldweaver-film-bones-lab.html` imports previously exported reviewed Performance Studio state, but is not a second canonical store, provider runtime, live Codex invoker or direct ArtCraft importer. Executable invariants: `scripts/test-worldweaver-film-bones-v1.mjs` included in `test:worldweaver`. Scope, authority gates and following work: `docs/implementation/worldweaver-book-to-artcraft-film-ramp-20261101.md`.

## Mirror & Blade solo MUD

`public/MUD/` is the standalone Pages route and offline shell. The simulation lives in `public/app/shared/mud/`. It consumes the Creator Suite Story Path play graph and selected inference adapters. The authenticated Guild Quest transport serves private encrypted checkpoints through `cloudflare/node-cloud/src/mud-checkpoint.mjs`. See [rules and verification](../contracts/mud.md).
