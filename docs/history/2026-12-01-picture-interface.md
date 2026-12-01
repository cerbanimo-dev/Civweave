# Civweave picture interface — 1 December 2026

## Requested outcome

Keep Civweave’s established visual identity while removing everyday text and test-module clutter. A child should be able to reach a task or game through recognizable pictures and optional narration. Reuse the existing image pool and generate only missing artwork. Preserve the first-Guild generation, review, publication, and member task behaviors already prepared for staging and production.

## Implemented behavior

The home presents **Make / Read / Saved**, the existing Weaveling conversation, and a closed Journal. The brand menu presents picture actions with secondary settings and administration under Tools. Existing control nodes retain their canonical listeners and saved Quest identity.

The shared mascot rail keeps all five guides and the upward arcade gesture. Direct **Play / Tasks / Guilds / More** picture controls also expose the actions without a gesture. Map remains under More. These actions use the existing persistent shell and feature owners.

A task opens in the dedicated Guild frame with its picture, title, progress dots, explicit speaker button, and Start/Done/Skip actions. Details, finished tasks, identity sharing, and sent-task administration are disclosures. The dedicated frame no longer loads the unrelated room catalog or paints its dashboard, footer, or Cosmos demo. Narration and viewing do not report progress; the sender and recipient retain the authenticated task contract.

Arcade entry shows the current balance and an explicit **1 Acorn + 1 Button** cost with existing currency artwork. The paid session and atomic burn behavior are unchanged. Listening does not start a game or spend currency. Resuming an existing paid session does not charge again.

Explicit read-aloud delegates to the existing voice owner. It can read an explicitly requested label even when automatic reading is disabled, without changing that preference or starting the microphone. Runtime identity pins in the existing chat owner match the updated voice runtime.

## Artwork

Reused the established guide portraits, navigation illustrations, task-state icons, book, map, confirmation controls, Acorn, and Button. Generated one missing transparent game-controller illustration at `public/app/assets/generated/civweave-navigation-icons/arcade-play.png` to match the existing brass, plum, and teal artwork.

The signed package and installed worker include the current picture controls, required artwork, narration runtime, and immediate home/Tasks/Reader/arcade dependencies. Only explicitly listed picture assets enter the signed runtime boundary; arbitrary binary files and model weights retain their separate owners. HTML fallback responses cannot count as a downloaded image.

## Visual and behavioral evidence

- Default home: approximately **11 visible everyday words**, compared with the measured 155-word prior home (about **93% fewer**). Hidden accessibility descriptions and user-authored Quest content are not removed to reach this figure. This is a home-screen measurement, not a claim that every administration screen has the same reduction.
- Home, Tasks and arcade inspected at 320px and 390px, plus desktop. The actual Tasks test uses fictional members and the canonical Guild task service: open → pending, Start → in-progress, Done → done; only the two explicit progress actions send writes.
- New tests cover pictured navigation, closed disclosures, exact saved Quest selection, explicit narration, inert hostile task text, dedicated Guild rendering, and signed asset closure. Existing currency, private-task, publication, and shared-map tests remain active.
- The browser fixture has no real members, credentials, paid inference, or production task writes. Physical child/device acceptance remains a separate real-world check.

### Actual development screenshots

![Picture home](assets/2026-12-01-picture-interface/home-mobile.png)

![Fictional member task in the actual interface](assets/2026-12-01-picture-interface/tasks-mobile.png)

![Arcade entry with insufficient fixture balance](assets/2026-12-01-picture-interface/arcade-mobile.png)

## Release discipline

Current source checks were repaired where obsolete component-version or retired layout assumptions contradicted the active owners. Three document-wide presentation repairs were retired in favor of their canonical source owners. Release synchronization must preserve the active launch destinations and independent component revisions; fixtures verify idempotence and abort-before-write behavior. Existing release snapshots remain immutable.

The existing Sharp override advances from 0.35.3 to 0.35.5 while Transformers remains pinned to 3.8.1. The maintainers identify the patched image-decoder dependencies in [GHSA-rgj7-g3m4-5g8c](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c) and [GHSA-wq5f-xc86-pv6w](https://github.com/lovell/sharp/security/advisories/GHSA-wq5f-xc86-pv6w). The locked production audit reports zero vulnerabilities, and the existing Transformers RawImage API successfully reads a trusted repository fixture through the patched native library.

Deployment status and the final release identifier are recorded in the pull request and deployment evidence, rather than inferred from these local screenshots.

## Hosted acceptance follow-up — 1.0.165

The first live browser check found that Cloudflare serves the campus at an extensionless URL. The existing home-menu owner only accepted `.html` paths, so its picture menu and topbar cleanup did not activate even though the new home tiles loaded. The same owner now accepts the two canonical campus paths with or without `.html`; unrelated paths remain excluded. Executable browser-DOM tests cover original control identity, menu opening, closed Tools, keyboard focus, and return focus on all four supported forms.

Review of the existing Kamido Worker also found an owner-credential delimiter mismatch and an incomplete legacy claim upgrade. The canonical Worker now verifies the same owner-key hash that its claim path stores. An already claimed Guild may bind a missing owner key only through an explicit claim carrying the valid Cloudflare pairing secret and the original Guild, founding-device, and membership credentials. A populated owner key cannot be replaced through this path. The real Worker entry is tested with SQLite state for new claims, legacy upgrade, concurrent attempts, and rejected identities and credentials.

This preserves the existing Durable Object classes, migrations, identities, and stored records. It does not grant owner access from a shared membership key or an ordinary member session. An older browser that no longer has its pairing code still needs the owner-held pairing credential for this explicit recovery; deploying updated code alone cannot recreate that credential.
