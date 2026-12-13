# Kingdom community 1.0 — phase 1, local foundation

This is a separate overlay for the existing Kingdom Android build, not the Research Companion. The local workspace replaces the hardcoded community runtime, keeps five navigation tabs and the existing sermon bridge, and introduces actual local records, explicit consent, and durable outcomes. Storage failures fail closed. Existing prototype data is intentionally not migrated: it mixes fabricated example objects with user-created records. Preserve the old key for a future explicit reviewed migration.

Run after the existing kingdom-v050-integrate.py: `python pocket-scribe/m4/community-v1/install.py`. Run `node pocket-scribe/m4/community-v1/test.cjs`.

## Boundary
- Local Passport is editable but not authenticated. Needs, service terms, resources, local commitments and Fellowship drafts are persistent on a single device.
- Paid terms are required and copied into the commitment; release/completion records self-reported history. There is no money transfer, booking guarantee or independent witness.
- Sharing is a manually composed, consented local preview with no implicit private fields, not network federation. Withdrawal is local only; never imply recall of copied data.
- No example counts, fake witnesses, fabricated members, fake connection or synthetic notices.
- Local data is not encrypted by this overlay; rely on device protections only and do not store sensitive details until secure storage is integrated. No account recovery, backup, or multi-device synchronization is implemented.

## Release gates still open
1. Authenticated accounts and device-bound keys, private storage/backup, session and access revocation.
2. Shared community server with object-level authorization, idempotency, conflict resolution and offline outbox with acknowledgments; authenticated membership, invitation, scoped roles and audit.
3. Real offer/request acceptance by distinct participants, reservation concurrency and independent witness attestation, dispute/release processes.
4. Civweave federation adapter implementing authorized neutral primitives with explicit audience/field consent, delivery acknowledgments and revocation. No automatic faith disclosure or cross-system authority.
5. Android device testing, two-user and multi-community integration, accessibility, migration review and release sign-off.
