# Civweave interface usability — 30 November 2026

## Recorded starting code

Repository: `cerbanimo-dev/Civweave`.

| Reference | Recorded commit |
| --- | --- |
| Shipping `main` | `a772c8757e9c7ade8095ddaf016a9920bae30782` |
| Integration `staging` | `31ab1021d5214245c6350ffafba7944a1de573ee` |
| Existing draft PR #1000 / starting worktree | `b0ff5ef09d35184f97d01e5f72776aefca2e94d7` |

The isolated work branch is `feat/civweave-usable-lanes-20261130`, based on the existing browser-first draft. Its changes extend that draft rather than replacing the earlier browser-entry and optional-install repairs. The recorded Git objects preserve the starting code without copying obsolete implementations into the application.

## User direction

Keep the current visual design, expressive mascots and rich lane artwork. Reduce duplicate and test-like interface clutter, make ordinary use possible without extensive setup, and connect existing controls to useful behavior. Each mascot rectangle should slide upward into an arcade that consumes Acorns and Buttons. Guild task assignment and progress should support uses such as a parent coordinating with family members on their own devices.

## Scope of this change

- Preserve the five-lane rail, guide images, colors, backgrounds and main Quest layout. Tapping a mascot still enters its lane. Sliding upward, pressing ArrowUp or selecting its Arcade shortcut opens the same themed game capability.
- Add one memory-match game with five existing guide themes. Opening it is free. A round visibly costs one Acorn plus one Button, charged atomically through the canonical ledger. Closing, refreshing or retrying resumes a paid round without another charge. Playing issues no currency or task-completion receipts.
- Extend the existing Guild Quest publication service and tracker with private task requests. The author of a published Quest can send one of its steps to another current Guild member. Recipients start, decline, report done or reopen their task; senders inspect status and may cancel active requests. Refresh retrieves the authoritative Guild state.
- Consolidate the duplicate App/device settings and duplicate Guild/Map controls. The first Settings view is everyday preferences; technical provider/model controls require an explicit action. Optional Tour, reader, grounding and family-discovery links live in the existing home menu. Survival and Collective remain reachable through Tools.
- Keep ordinary browser entry, optional installation and optional AI setup. Fix the intentional `manage=downloads` route and allow the optional tour to proceed without provider credentials.
- Include new optional game assets in offline packaging, update changed script/style revisions, and advance the navigation service-worker cache namespace so installed devices do not reuse the former rail indefinitely.

## Practical boundaries

The task recipient needs their own current Guild member session; the initial address is a member ID, with a copy control and optional familiar label. Progress is a member's report, not proof of work or passive device monitoring. This change does not enable the separately gated guardian system, background push delivery or an unrestricted member directory. Guild adapters need the updated server code before remote task endpoints become available.

Arcade balances and rounds use existing device-local identity/ledger conventions. Paid play requires supported browser Web Locks and persistent local storage. This is not cross-device currency settlement. The fee is an initial product choice in the single arcade owner, not a new platform-wide reward policy.

## Christmas priority

Before Christmas: complete and review these functional paths; check touch/keyboard use and failure recovery; smoke-test two authenticated devices on a staging Guild; confirm the staging deployment and existing release gates. Keep the current design stable while those flows become reliable.

After Christmas: evaluate more arcade games, tune the entry cost from actual use, simplify recipient selection through an approved existing contact source, and assess optional task notifications. Guardian permissions remain a separate scoped project. These are follow-up priorities, not features claimed by this change.

## Verification record

Focused executable contracts cover the five-lane entry behavior, atomic spending and recovery, authenticated task assignment/progress, one settings owner, optional setup, embedded navigation and navigation-cache refresh.

Verified in this worktree:

- `npm run test:arcade`: 23 tests passed, including atomic fees, competing documents, interrupted-save recovery and all five navigation entries.
- `npm run test:guild-quests`: authenticated sender/recipient workflows, unrelated-member denial, revoked membership, offline/older-server errors, conflict handling and private task receipts passed. Fixtures used isolated accounts and storage.
- Calm-interface and shared Quest-map contracts passed. Browser inspection additionally found and fixed a native-details click suppression bug and Settings focus escaping behind its dialog.
- `npm run check:runtime`: all 134 tests passed across runtime, installer/desktop and browser-connection groups, with the associated static gates.
- Source syntax check: 1,683 source files passed; the post-syntax Guild/ownership gates passed after aligning the stale installer-only assertion with this draft's already-existing optional-browser policy.
- `npm run build:install`: passed, including installer resume/hardening smoke checks and regenerated package/integrity metadata. No immutable release source was edited.
- Headless Chromium exercised a real touch swipe on the persistent shell, free insufficient-balance preview, explicit charge, saved-round reopening and refresh, completing the game without further spending, and all five guide themes. The test used an isolated local origin and fixture credits, with no page errors.
- Real-page interface checks at 320×740, 390×844 and 1440×1000 covered menu/settings focus, optional Tour, theme and download controls, native discovery links, and entering an intention. A 320px overlap between Continue and the existing chat buttons was reproduced and corrected in the canonical form CSS.
- Guild component renders using the actual tracker assets and synthetic server fixtures fit 320px, 390px and 1440px widths with 44px action buttons. These are not evidence of a deployed service or a physical-device test.

`npm run check` remains blocked by the pre-existing `scripts/test-node-ai-marketplace-surface-v1.mjs` assertion **“Canonical offline roots changed.”** It expects 20 seed paths, while the recorded starting manifest already contains 32, including the previously added notebook, Clear Signal and reader assets. The same failure was reproduced using the original files from `b0ff5ef09d35184f97d01e5f72776aefca2e94d7`; this change does not alter that seed list. Do not treat the full release gate as green.

The draft still needs review, coordinated client/Guild-server staging deployment, and two authenticated physical-device checks before promotion. No production deploy, merge, guardian access or live task assignment was performed by this change.
