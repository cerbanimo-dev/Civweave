# Mirror & Blade solo MUD

The opening adventure is a playable alternate continuity. Landry and Magnus keep separate position, practice and strain. They share evidence, allies and world changes. The classroom, Scribble’s forest, the walking monument, the concert and the Crimson Playbook are story anchors. The joint beacon puzzle and outcomes are game inventions. Landry’s impressions are subjective. Players may disengage without a check.

## Play and extend

- The [Achaea quest guide](https://www.achaea.com/game-help?what=quests-and-questing) informed conversations and discoverable favors. [Discworld’s introductory commands](https://discworld.atuin.net/lpc/playing/documentation.c?path=%2Fnewbie%2Fessentials) informed practice through play. [Aardwolf](https://aardwolf.com/) informed solo exploration and optional goals.
- In `public/app/shared/mud/world.mjs`, add rooms with stable IDs, positions, a cue, two sight layers and evidence. Adjacent positions connect. Story Path validates the connected graph and numbered cues. Use additional graphs for regions beyond the existing 24-room production limit.
- The renderer consumes `view(state).scene` for coordinates, light, connections, entities and perception. Send player input to `act`. Keep animation clocks and visual effects outside the simulation. Reload saved state with `restore`. Increment the scoped cache version when the shell or an imported module changes.
- A d20 plus practice rank, evidence, tactic match and allies, minus half current strain rounded down, meets a target of 10 for inspection, 11 for social practice, 12 for detours or 13 for pressure. Missing by up to three succeeds at a cost. Other misses still improve practice. Grounding reduces strain by three, or five with a local ally.
- The seed and accepted commands determine checks. AI prose and offered choices are external inputs saved in the snapshot. The existing interactive model answers only on demand. The adapter accepts a reply and two bounded offers, never mutations. Network use needs session consent. Local model assets require prior setup. An unavailable model keeps the scripted result.

## Save boundaries

The scoped worker caches only the play shell and its static imports. The device stores the local snapshot and optional sync key. Each approved Guild gets a separate authenticated request to GET or POST `/api/node/quests/mud/save`. A fresh AES-GCM nonce wraps each snapshot. The server stores one opaque box per membership with a transactional revision check. The device relays saves between selected Guilds while visible, every minute and on reconnection. A closed PWA does no background work. Invalid keys and expired memberships leave that replica unchanged. A second device needs the same key and membership. Ancestry is bounded to 128 checkpoints. Older or divergent histories require an explicit choice and preserve a local backup. Disconnecting forgets the key and leaves encrypted remote copies. Protect the browser profile and save the key separately.

Run `node --test scripts/test-mud.mjs scripts/test-guild-quest-publications-v1.mjs scripts/test-story-path-v1.mjs`. Also check the installed app offline, interleaved hero turns, an interrupted AI request, cross-device login and conflicting saves before widening access.

## Game startup and AI selection

The Pages build runs `buildMudPage` on the output directory. It embeds the game, styles and shared settings owners in the first response. Source modules remain the development entry points. A missing 2D context leaves the text adventure playable. The MUD installs under its own icon and can enter full screen on request. Browsers which cannot hide their tabs offer home screen instructions.

The AI button opens the adventure preferences. “Choose or change AI” calls the same Civweave settings panel as the main app. The interactive selection persists for the current origin and browser profile. Switching models stops pending generation and clears the previous permission. Dialogue improvisation is a separate session switch. Confirm external requests before sending the scene. Run `node --test scripts/test-mud-page.mjs` after installing build dependencies to exercise the actual published HTML with external requests disabled.
