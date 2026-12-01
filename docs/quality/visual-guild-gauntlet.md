# Visual-first Civweave and Guild acceptance

The core routes are the public door, the installed shell and five guides, Guild setup, Guild Map, and the Guild Quest workspace. A picture helps identify a place; a native button or link still performs the action. The modes and canonical owners remain unchanged. No UI-only review is evidence that a real Guild service is available.

## What to look for

- Open on a 320 px and a 390 px phone, and at a desktop width. The first screen presents the current state and a clear, reachable main action, not a guide to every later step. Test on a real Android or iPhone as well as desktop viewport emulation.
- The same door, crest, compass, and other action icons keep the same meanings between screens. Long instructions stay subordinate to what can be done now. Icons are paired with short live text and accessible names. Color is never the only state cue. Controls admit keyboard and touch input, show focus, and provide useful recovery feedback.
- Check reduced motion before entering. No strobe or rapid flashes. If an arrival glow is used, it is finite and unnecessary to read state. Test 200% zoom and a long Guild name; ordinary controls must not move behind the mobile keyboard.
- Ask a willing tester familiar with ordinary phone symbols to identify the first action without instructions. Use adult proxies first; never imply the interface was tested by children if it was not. Record where text was necessary. Keep consequential actions explicitly labeled and confirmed.

## Guild flow and authority

| Role/state | Try | Pass condition |
| --- | --- | --- |
| Fresh browser, no Guild | Open the focused installer and create a test Guild | Can see the pending action; complete once; name and identity survive refresh. No cloud action starts on its own. |
| Local Guild | Open pairing, go Back, retry after a bad address or a refused permission | Local Guild survives; no credentials appear until an explicit reveal/copy. Canceling or retrying does not create another Guild. Explain location visibility before the user publishes it. |
| Paired Guild | Open same browser/origin, select Enter, interrupt connectivity | Existing identity is first; completed steps stay tucked away; failures preserve identity and give a useful retry. No duplicate seat or assumption that a paired edge has an authenticated member. |
| Existing guest/member | Find Guild by Map or code, review the correct Guild, sign in or restore | Guild/role is clear; exact target and consequences are visible. Guest and member do not gain Guildkeeper actions from presentation alone. |
| Guildkeeper | Find Guild settings, owner link, recovery/anchor and location controls | Existing scoped verification still applies. No key appears on load. Explicit location, cloud, leave, revoke, or destructive actions are not triggered by entering a page. Use only an isolated staging Guild. |
| Member and Guildkeeper | Create a draft, review, publish, assign, report and re-open | Draft/review/shared are different, non-color-only states. Permission checks stay with the canonical owner. For an authenticated proof, a second browser reopens the exact published revision and the first sees a single reported task. |
| Offline/missing/invalid | Test cold navigation, missing host, blocked storage and disabled connectivity | A clear local/saved/error state, working return/retry, and no silent fallback to the wrong Guild. |
| Desktop/Pi path | Start the desktop/Pi branch and view current anchor status | One visible next action; setup terminal details remain reachable; no infrastructure is provisioned automatically. |

Browser fixture: `node scripts/browser-visual-guild-gauntlet-v1.mjs` with Playwright Chromium installed (or set `CIVWEAVE_CHROMIUM` to its executable). It serves checked-out files on loopback and uses synthetic, isolated setup responses, never a live Guild. The existing installer download gauntlet, platform runtime tests and authenticated staging checks cover different boundaries. Record proof as **browser with fixtures**, **repository checks**, or **real staging handoff**, not as interchangeable results.
