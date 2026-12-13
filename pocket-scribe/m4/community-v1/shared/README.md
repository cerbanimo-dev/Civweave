# Kingdom shared community pilot (phase 2)

Run with Node.js 22.13+ (built-in node:sqlite):
```sh
cd pocket-scribe/m4/community-v1/shared
node --test server.test.cjs
node server.cjs
```
Open http://127.0.0.1:8787 in two independent browser profiles. Register two accounts (passwords >=12 chars). Create a Fellowship, issue an account-bound invitation, accept the visible covenant, post a Need or paid Service, propose help from the second account, accept as the author, report as the helper, confirm as the author. A third unrelated account cannot read or act on the Fellowship. No fake delivery, witnesses, roles or data.

SQLite persists users, salted scrypt password hashes, hashed sessions and invitations, memberships, records, commitments and action audit. Commands use atomic transactions and request IDs. A single agreement can be active per record, and paid terms are immutable snapshots. An independent *counterparty* confirmation is not a third-party witnessed receipt. Disputes stop completion; a resolution process is still required. Revocation blocks new reads/writes and refuses to strand active commitments. Replayed invitation requests do not re-disclose plaintext codes.

This is a loopback-only development service by default; do not expose it publicly. For a remote pilot configure a trusted HTTPS reverse proxy, KOH_ORIGIN, HOST, KOH_JOIN_CODE (>=24 characters) and private persistent KOH_DB. The process-level login rate limit is a baseline, not a production perimeter; reverse-proxy rate limiting, abuse controls, password reset, device binding, DB encryption/backups, retention and operational review remain blockers. No federation or religious content crosses by default. No real payments are processed.

The browser client is separate from the Android local-first overlay. It requires connectivity; a lost response can be retried on the same form with the same request ID, but there is no durable offline outbox or cache yet. Do not use sensitive personal data in this pilot. Android WebView authentication, encrypted offline synchronization, real witnessed receipts, moderation, invitation management, covenant revision and Civweave federation remain open. Research Companion sources are untouched.


## Phase 3: Android entry and encrypted retry queue

The Android local Home screen accepts a user-selected HTTPS community origin and invokes an external browser. The native navigation guard accepts only a root HTTPS URI with no credentials/query/fragment. Remote content is not loaded into the research WebView. No production server is provisioned by this change.

The shared browser client offers optional passphrase-encrypted local pending commands (AES-GCM with PBKDF2-SHA256, 600,000 iterations). No passwords or session tokens are queued. Commands carry their original authenticated account ID and idempotency key; the server rejects cross-account retries. Queued actions require manual review/retry; an uncertain response never means fulfillment. The public shell alone is cached by a service worker; shared snapshots are not cached. To draft actions while disconnected, the signed-in view must already be open. After reload, reconnect and sign in before unlocking the queue. A rejected conflict remains reviewable and can be discarded locally. The queue is not a backup, and forgetting the passphrase loses access. This is not a complete offline shared database or native Android synchronization solution. Browser/device compromise, password recovery, remote pilot provisioning and physical device testing remain release blockers.
