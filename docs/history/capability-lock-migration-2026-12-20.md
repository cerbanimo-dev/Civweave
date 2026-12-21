# Approved capability verification migration — 2026-12-20 (ET)

## Approval and scope

The project owner explicitly approved the narrowly scoped migration of three accepted verification contracts on 2026-12-20, preserving all six accepted capability IDs and every other release gate. This is a separate migration, not an ordinary feature change or an approval to ignore red checks.

Baseline production: `ec29f096348d2b22a7383672a8cc2501e82409b0`. Independently integrated verification authority: `7179a4fff890154866bafd07386d9f81ba7b8909` (staging before this migration was proposed). The three verifier blobs are copied **exactly** from that already-integrated ref. No registry entries, names, commands, tiers, timeouts, trusted roots, runner, or normal Capability Lock workflow change.

| Capability | Verification delta | Product evidence |
| --- | --- | --- |
| LOCAL-AI-001 | Current worker guard and bootstrap readiness; retain all previous download, inference, fallback and metadata checks | Existing production bootstrap exposes v324 capability readiness but the campus incorrectly waits for v282. Backport the exact staging readiness predicate. |
| LOCAL-AI-002 | Current worker cache identity and LiteRT executor guard; all pulse/fallback checks retained | Current main and staging runtime already carry the v320 worker guard. |
| LIVING-SCHOOL-001 | Owner-resolved workbench/guild context, honest delivery, executable loader deduplication, retry, timeout and readiness | Backport staging's exact support-loader function block; do not bring the unrelated Creator link into this migration. |

The other three accepted capabilities (CHAT-001, LIVING-SCHOOL-002, LUD-001) must still run the unmodified main-base contracts. The original base-owned gate is expected to reproduce its already-known red stale pins; it is not renamed, suppressed, or changed here.

## Evidence

- Promotion #1024: canonical release, production boot canary, portable ZIP, Creator Suite and staging deploy succeeded; its main-base lock failed. Main's old verifier fails on unchanged main as well.
- Exact three already-integrated staging verifiers execute on the minimal migration candidate locally: LOCAL-AI-001 52 checks, LOCAL-AI-002 25 checks, LIVING-SCHOOL-001 35 checks; no skipped cases.
- The same three strict verifiers execute on the unchanged staging product. The actual main baseline is additionally deficient in campus readiness and support-loader deduplication; these are repaired rather than waived.
- Independently run the normal main-base runner with a temporary Git tree built from the immutable main base plus exactly the three verifier blobs sourced from the immutable accepted staging commit. Require all six capabilities, including real browser gauntlet, to pass. No production credentials or deployment in that proof. Record the run in this PR.
- Standard release, browser, and all other applicable CI gates remain intact. Do not force-merge around branch protection or merge unrelated failures. Subsequent normal PRs use the merged base's verifiers and normal Capability Lock.

## Roll forward

Land this isolated migration only after independent evidence and applicable release checks are reviewed. Then reconcile main with staging without discarding its learning-media commit. Re-run the unmodified Capability Lock using the new main base for the full promotion. Remove any one-off CI evidence branch after the migration has been reviewed; Git history preserves its record. Do not claim Fellowship ownership automatically.
