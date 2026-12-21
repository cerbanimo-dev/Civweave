# Watertown Fellowship founding preflight

The public portal at /Kingdom/ offers an installable local-first preview and a downloadable desktop server. It does not itself host the Fellowship database. The named entry is not proof of founding or claimed ownership.

## Before the organizer claims

- Promote the reviewed staging release and confirm the production portal and its desktop ZIP are available.
- Decide which authority is intended: a Civweave Guild claimed using the organizer's existing verified Passport, or the separate Kingdom shared-server pilot. The portal links the existing Guild setup, but the shared-server pilot has its own accounts. It does not automatically link a Guild, merge Passports, grant membership, or deploy a hosted service.
- For the latter, choose an operator-controlled server; use loopback for private testing, and a trusted HTTPS endpoint, private persistent database, backups and an operator security review before real remote invitations. Set a strong unique private KOH_FOUNDER_CODE and independent KOH_JOIN_CODE before exposing the service. Never publish either code.
- Only the organizer should authenticate, review and write the actual covenant, explicitly accept responsibility and use the private code. Confirm the returned owner role and the exact Fellowship name; remove the founding code after success and restart. Do not share a claim code in a chat, public portal or issue.

## Verification

The existing server tests cover authentication, consent, reservation, single-use founding and persisted owner authority. The package smoke test additionally runs the actual newly built desktop ZIP in Chromium with a disposable database and two test browser sessions. It checks local portal offline readiness, user-visible founding and consent, duplicate-claim refusal, one invited member with distinct non-owner authority, and persisted roles after restart with the founding code removed. The test must never use a real Fellowship or user Passport.

The shared Passport contract in docs/architecture/kingdom-fellowfare-shared-passport.md remains an implementation contract, not a deployed cross-app identity service. Do not describe the local server claim or the Guild setup as automatic cross-app affiliation.
