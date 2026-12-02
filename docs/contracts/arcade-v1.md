# Guide arcade

The guide arcade is one device-local memory game with five existing guide themes. Its owner is `public/app/arcade-v1.js`, with presentation styles in `public/app/arcade-v1.css`. It uses the current guide portraits and shared rail rather than replacing Civweave's visual design.

## Entry and ownership

`public/app/themed-system-nav-v178.js` owns the upward mascot gesture, keyboard entry, explicit Arcade shortcut and lazy loading. The persistent shell delegates that shortcut to shared navigation. Navigation loads the existing ledger contract and canonical reward ledger before the arcade. The arcade does not load its own dependencies, create a rail, intercept navigation, or create another chat.

`CivweaveArcadeV1.open(system, {returnFocus})` accepts the five registered system IDs and opens one native modal dialog. It returns a boolean and spends nothing. The optional `returnFocus` element receives focus on close. `close()` returns whether a dialog was closed. `snapshot(system)` returns a detached copy of the current account's saved round, or `null`; it never mutates gameplay or economic state.

The owner dispatches `civweave:arcade-opened` and `civweave:arcade-closed`, each with `{system}`. Navigation can use those events for the raised mascot presentation. There are no credentials, balances, private histories or session records in these events.

## Entry fee and authoritative receipts

One round costs **either 1 Button or 10 Acorns**. Choose the pictured currency, then press Play. Only that currency is spent. The Acorn option uses the standard single-module completion grant in `public/app/civweave-basic-value-v1.js`: every ordinary module completion is 10 Acorns, so the configured mean is 10. This excludes separately earned external validation and validator contribution bonuses; it is not a claim about real-user telemetry. The price choices remain visible beside the current account's balances. Opening, closing and previewing are free. There are no starter credits, currency conversions, payouts, rewards, random prizes, automated repeat purchases or automatic task completion.

The canonical economic owner remains `public/app/cw-reward-ledger-v2.js`. `CivweaveCanonicalRewardsV2.burnBundle({acorns, buttons}, context)`:

- Requires explicit bounded `accountId`, `sourceId` and `sourceKey`; accepts non-negative finite amounts with at most two decimal places and at least one positive amount.
- Rejects transfer fields through the existing `CivweaveLedgerContractV1` rules.
- Requires browser Web Locks, sharing the reward ledger lock with every new canonical append. The normal pre-existing APIs retain their single-document fallback on browsers without Web Locks; this paid entry API fails closed there.
- Resolves matching prior receipts before checking the remaining balance. A changed or incomplete duplicate conflicts instead of consuming more currency.
- Builds and signs all entries against a private ledger draft, persists that draft in one localStorage write, and only then dispatches canonical notifications. A failed balance check, signing operation or storage write persists no fee entry.
- Records `sourceKind: 'arcade'` and `operation: 'burn'`. Burns have no celebratory grant delta.

Arcade never uses the sequential `issueRewardBundle` API for a multi-currency fee. The new atomic API does not change the existing bundle API's semantics.

This is the existing signed **device-local** ledger. The browser owns its storage and signing key. The change does not provide remote anti-cheat, a verified Guild balance, cross-device settlement or a server-authorized payment system.

## Round lifecycle and recovery

The round key is `civweave.arcade.session.v1:<encoded accountId>:<system>`. It holds the latest round for that account and guide: a shuffled twelve-card board, matched and revealed indices, turn count, stage and canonical fee receipt references. New records also retain the exact selected currency, amount and fee policy. Historical records with no fee choice still require their two original signed receipts: 1 Acorn and 1 Button. An unpaid old pending record can be paid using the newly selected currency, with no reissuance or ledger migration. It contains no separate economic balance.

Stages are `pending`, `playing` and `complete`:

1. An explicit entry action saves a new `pending` board before requesting a fee. If round storage is unavailable, no spending occurs.
2. Under the round's cross-document lock, the owner checks the canonical fee receipts. A missing receipt for a pending board calls the atomic ledger API with that board's stable ID. Existing matching receipts resume the same board.
3. After the selected fee entry persists, the round becomes `playing`. If this final round write fails or the page closes between writes, the pending board and matching ledger receipts remain sufficient to recover the already-paid round.
4. Every card change is saved under the round lock before rendering. Two unmatched cards remain visible until the next selection; the game has no ticking clock or background animation loop.
5. Finding six pairs marks the local round `complete`. It grants no currency. Another round requires the visible entry button again.

Closing or reopening never replaces an unfinished round. Accounts use the same `data-passport-account-id` convention as existing reward surfaces, falling back to `passport:local`; an account change after opening stops interaction until the arcade is reopened. Balance reads are always account-scoped.

Corrupt round records are retained and reported. Missing or inconsistent fee receipts never become proof of payment. A second document must load and mutate the latest saved round under the same lock, so concurrent entry attempts resume one paid board rather than replacing it.

## Presentation and verification

The native modal keeps keyboard focus within the game, supports Escape and a visible close control, and restores the invoking control. Buttons label hidden, revealed and matched cards. A status region announces results and storage errors. Slide and tile movement respect `prefers-reduced-motion`. The game has no inference, fetch, publishing, audio, polling or automatic ledger mutations.

Executable contracts:

```bash
node --test scripts/test-arcade-ledger-v1.mjs scripts/test-arcade-v1.mjs
node --test scripts/test-canonical-reward-grant-notification-v1.mjs
node scripts/verify-canonical-rewards-v2.mjs
node scripts/verify-civweave-fulfillment-ledger-v1.mjs
```

The contracts cover either-token sufficiency and explicit alternative selection, old paired receipts, atomic fees, insufficient balances, duplicate last-credit retries, storage failures, competing documents, account scope, all five themes, paid-round recovery, matching completion, and absence of implicit rewards or background work. The existing navigation owner is responsible for gesture and shortcut integration tests. The install/offline manifests must include the arcade script, CSS and existing guide artwork.

