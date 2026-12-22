# Guild launch, management and selected-task workflows

The default Civweave application presents guild launch and management, with task boards as a core management tool. The shared navigation owner remains `public/app/themed-system-nav-v178.js`; the five capability systems remain available through their existing owners. The visible tool strip leads with the systems relevant to the current work in selected order, followed by the remaining practice systems in default order. Its permanent utilities are Guild, Tasks, Map and Settings. Games, Survival and Collective are not advertised in the launch/task navigation or invoked by rail gestures.

## Selection is a navigation preference

`CivweaveFamilyNavigationV178.setTaskContext` accepts a bounded kind (`launch`, `manage`, `tasks`, `make`, `learn`, `help`, `vote`, `contribute`, `quest`, or `guild-task`), identifiers, and a unique ordered list of known systems. Optional `paths` maps each relevant system to its exact path identifier. The owner stores only those references in the tab's `sessionStorage` key `civweave.navigation-task.v1`. It does not store task text, credentials, proof, member permissions or completion state.

The default strip is Civweave, Cerbanimo, Living School, FellowFare and Anarchadia. Entry presents Launch, Manage, Task board, Make, Learn, Find help, Vote and Contribute, in that order. Launch and management prioritize Civweave; Task board prioritizes Civweave and Cerbanimo. The remaining shortcuts delegate to their existing project workbench, learning continuation, market, governance and contribution quest respectively. No entry choice creates work or grants membership automatically. Selecting saved Quest work projects its declared dependency order using `CivweaveQuestPathwayMapV1.taskOrder`. Selecting a Guild request uses its authenticated publication snapshot when it matches the requested publication and revision; unavailable or stale evidence does not invent a tool path. Unknown, ambiguous or cyclic dependencies remain visibly blocked. Navigation does not activate or complete work.

The strip's rendered DOM, keyboard order and numbered presentation follow the same projection. Missing, invalid or cross-Guild navigation context returns to the default; signing out clears the preference. Embedded task presenters delegate to the same-origin, owning persistent shell rather than rendering another rail.

## Exact task handoffs

The Action Board's canonical projection preserves the selected plan, path and step. Its Open task control re-resolves that exact record through the existing saved Quest/review owners, validates the selected step, and focuses it. It cannot silently open a different current Quest when the selected item is stale.

Guild task cards expose an exact selected-task working view and preserve the existing recipient Start/Done/Skip and sender cancellation authorities. `guild-quest-client-v1.js` reads an exact authenticated task when its identifier is outside the current list page. A missing, inaccessible or changed task shows an error instead of selecting another row.

`system-routes-v227.js`, `persistent-system-shell-v1.js`, and the persistent shell's independent first-frame bootstrap preserve bounded `task` and `guild` references together with Quest lineage. Returning to a selected Guild task uses the fixed Guild tracker route. Each capability receives its own path mapping; a selected learning path is not copied into a work or resource path.

## Boards and ordering

`action-board-v1.mjs` retains personal capture and read-only Quest projections. `cerbanimo-intention-landscape-v1.js` retains Guild publication/task presentation. Both consume the existing task-lane organizer's stored ordering and priority, so organizing affects the real boards as well as the organizer dialog. The existing scoped preference store remains the sole layout owner.

Personal layout and Guild/member layout are separate device preferences. This release does not turn an organizer choice into a shared schedule or grant authority to alter someone else's work. Guild task statuses are coordination reports; accepted Quest proof and rewards remain separate.

## Verification

Relevant deterministic contracts cover the entry picker, contextual navigation, exact route preservation, dependency projection, selected Action Board work, scoped Guild task access, ordering persistence and the shared review handoff. The visual Guild browser gauntlet covers phone layouts and the existing launch, pairing, recovery and task flows using synthetic fixtures. Hosted provisioning and actual member work are not implied by fixture success.

