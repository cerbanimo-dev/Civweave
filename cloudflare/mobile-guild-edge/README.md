# Civweave mobile Guild Cloud

This directory is the self-contained **Deploy to Cloudflare** template for the Cloudflare stage of mobile Guild creation.

The phone creates the Guild identity first. That local Guild remains valid if Cloudflare is unavailable, removed, or replaced. Connecting Cloudflare now provisions an always-online Guild fabric around that local identity rather than creating the identity in the cloud.

## What one deployment creates

The Worker owns three Durable Object layers plus Workers AI:

- `GUILD_STATE` — one-time Guild claim, founding-device binding, synchronization authorization, and signed envelope relay.
- `CAPACITY` — the Guild's Cloudflare capacity controller and starter-node registry.
- `NODES` — three independently addressed starter Guild nodes created deterministically as `<guild-id>-a`, `<guild-id>-b`, and `<guild-id>-c`.
- `AI` — the Guildkeeper account's Workers AI binding. Authenticated node requests can run a caller-selected Workers AI model without routing ordinary Guild inference through Civweave's central Cloudflare account.

The starter nodes are logical Cloudflare nodes inside the Guildkeeper-owned Worker deployment. Each exposes its own health and AI manifest under `/nodes/<node-id>/...` and can grow behind the same capacity/fabric contract later.

## Mobile flow

1. In Civweave, create the Guild locally on the phone.
2. Under **Connect**, copy the one-time pairing code, then select **Create repo & deploy**. The Cloudflare template flow lets you select GitHub and create a fresh repository in your account; do not create an empty repository first.
3. In the Cloudflare deployment form, name your repository and Worker, then paste the code into the Cloudflare secret `CIVWEAVE_GUILD_CLAIM_TOKEN` only. Never paste it into a GitHub file or use a placeholder.
4. Cloudflare runs the explicit build preflight and deploys the Worker, Durable Objects, and Workers AI binding.
5. Open the Worker root if desired; it now shows a human-readable **Civweave Guild Cloud is online** status page.
6. Return to Civweave, paste the Worker's `https://…workers.dev` address, and pair it.
7. `/api/guild/claim` binds the deployment to the already-created local Guild and bootstraps the three starter nodes.

Civweave records the resulting `civweave.guild-cloud-fabric.v1` manifest in local Guild state and in the signed Guild edge-attachment object. The one-time pairing code is then discarded locally.

## Worker deployment and signed application releases

These are separate update boundaries. The template's `civweave-update.json` declares **partner relay**, with `automaticCentralUpstream: false`. The workflow named `civweave-auto-update.yml` is a manually triggered policy check with read-only repository permissions. It has no schedule, upstream source synchronization, commit step, or Worker deployment step.

### Guild-owned Worker code

Changes to member admission, AI execution, Quest publication, and other server APIs require an explicit deployment of reviewed Worker source to the Guildkeeper's own deployment. A connected Cloudflare Workers Build can deploy a revision after the Guildkeeper updates that repository; this template does not retrieve or approve those source changes automatically. Preserve the Guild's Worker name, account settings, bindings, migrations, and existing Durable Object identity/state when preparing that update.

The partner release relay transports browser application assets. It cannot replace Worker code, create a missing member API, or add a new server contract. Updating Civweave's Pages site also does not update an independently owned Guild Worker. Existing Guilds therefore need their own compatible Worker deployment before using a newly introduced server capability.

### Signed browser application packages

The existing relay accepts a complete package through the Guild-authorized `/api/civweave-release/import` route, or obtains one from an explicitly chosen partner through `/api/civweave-release/relay`. Devices verify its signature against their own explicitly trusted release keys, signed delegations, and revocations. A Guild hosting bytes is not, by itself, a release trust decision.

The canonical builder is `scripts/build-guild-release-package-v1.mjs` in the Civweave repository. Its explicit asset set and the matching `WARM_PATHS` in `public/service-worker-release-generation-v1.js` include first-Guild continuation, the native Guild Quest workspace, Commons experiences, and their existing shared generation owners. They do not export the entire public tree, model weights, optional demo/tool pages, or Worker code. Binary artwork and separately managed model/download packages retain their existing owners; the signed boundary covers executable text assets under its declared paths.

The default package includes the canonical local-generation wrapper, core, and auxiliary bootstrap source. A selected **downloaded browser model** also needs its engine's staged executable text. Build that variant with `--include-local-runtime`; the builder reads the existing staging manifests for Transformers v3/v4 (including Asyncify), the structured-output helper, and LiteRT-LM. It rejects missing, empty, stale, or unsafe staged inventories before reading a signing key or signing. It includes their declared JavaScript modules and JSON manifests, while WASM binaries and model weights retain the existing separately managed delivery paths. It does not execute an engine or verify that a particular device can run a selected model.

The engine option requires these existing preparation commands, run from the Civweave repository after its dependencies are installed:

```sh
node scripts/stage-transformers-assets.mjs
node scripts/stage-transformers-v4-assets.mjs
node scripts/stage-llama-structured-output-v1.mjs
node scripts/stage-litert-lm-web-assets.mjs
```

The normal Pages build invokes these staging owners. `npm run build:install` packages existing source and assets; it does not replace this engine-staging preparation. Engine staging is optional for a package intended to use the Guild's hosted Workers AI. A browser model selected against a signed package without its engine assets fails visibly; it does not fetch substitute executable code from the origin or change to a hosted provider silently.

To update an existing selected release:

1. A trusted release partner builds a complete package from the reviewed source with a fresh release ID and its existing signing key. Private signing keys are never imported into the Guild relay or shared with participants.
2. The Guildkeeper imports that package, or explicitly relays it from a partner, through the existing authorized endpoint. Trust changes remain separate explicit actions on each device.
3. The device's existing release-selection owner checks the selected Guild on navigation, subject to its ten-minute check interval, or when `CivweaveHostNodeStatusSelectionV1.checkGuildRelease()` is explicitly requested. It verifies the complete manifest and every asset hash before replacing the active release.
4. Reload after the complete release is ready. A missing or older package cannot be repaired by mixing its code with current origin assets. If a new runtime generation requires assets absent from a previously installed signed release, the device keeps its selected Guild authority and returns a visible incompatibility response until a complete compatible package is available. A damaged cache can retry the same complete signed package.

A Guild selected before any compatible signed package has been installed continues to use the existing origin application until its first verified cutover. Once a signed release has been installed, returning to origin transport requires the existing explicit release-source clearing action; an incomplete package does not silently clear that choice. Deploying a new origin service worker and delivering a new signed package are separate steps.

## Public/status routes

- `GET /` — human-readable deployment and pairing status.
- `GET /api/health` — machine health plus fabric summary.
- `GET /api/guild/status` — Guild claim state and fabric summary.
- `GET /api/fabric/capacity` — starter-node capacity snapshot.
- `GET /api/fabric/manifest` — Guild Cloud capabilities and node addresses.
- `GET /nodes/<node-id>/api/node/health` — individual starter-node health.
- `GET /nodes/<node-id>/api/ai/node/manifest` — individual starter-node AI manifest.

## Authenticated routes

Pocket Nodes use the separate Guild synchronization key as a Bearer token. Only its hash is stored by the Guild-state Durable Object.

- `GET /api/envelopes`
- `POST /api/envelopes`
- `POST /nodes/<node-id>/api/ai/node/generate`

Workers AI generation requires a `model` plus `input`, `messages`, or `prompt`. The Worker bounds request size, disables streaming on this JSON route, and caps an explicitly supplied `max_tokens` above 2048. Model routing can remain a Civweave capability above this transport rather than being hard-coded into the deployment template.

## Security and sovereignty model

- Cloudflare does **not** create or replace the Guild identity.
- The Worker can be claimed only with the pairing code supplied as its Cloudflare secret.
- Claiming is idempotent for the same Guild and founding device and rejected for a different Guild.
- Raw Guild synchronization keys are not persisted in Durable Object storage.
- Workers AI execution requires Guild synchronization authorization.
- Every stored community object is validated against its payload hash, revision hash, origin fingerprint, and ECDSA P-256 signature.
- The shared Guild lane accepts public/federated objects and `group` objects addressed to this Guild. It rejects private/direct objects.
- Removing the Cloudflare deployment removes hosted capacity, not the locally canonical Guild genesis or its device-owned identity.
- A signed browser package does not modify the Guildkeeper-owned Worker deployment, local Guild identity, or Durable Object records.

A desktop, Raspberry Pi, NAS, or other persistent local Anchor can be attached later without changing the Guild identity. A replacement Cloudflare account can likewise be paired around the same local Guild identity rather than becoming its source of truth.
