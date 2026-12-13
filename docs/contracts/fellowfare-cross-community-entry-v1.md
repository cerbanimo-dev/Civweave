# FellowFare cross-community exchange entry

The existing marketplace renders a Cross-community exchange panel. A user enters the trusted exchange HTTPS origin, reviews the destination, then explicitly opens a separate browser context with no opener/referrer. No session token, Guild identity, contact list or wallet information crosses the launch boundary. No external listing is copied into local marketplace authority. The exchange service must implement authenticated neutral listing review and cross-node agreements; Kingdom PR #1026 supplies that pilot. This is a navigation entry, not native Guild authentication or local listing import. Verify the server address out-of-band with the operator.

Verification: `node scripts/verify-fellowfare-cross-community-entry-v1.mjs`.

No production server, release materialization or automatic publication is included.
