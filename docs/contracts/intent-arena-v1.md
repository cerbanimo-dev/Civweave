# Guild work choices

`public/app/intent-arena-v1.js` is the existing entry-choice presenter, used by the Working Campus and its brand menu. Its three picture controls are **Launch a Guild**, **Manage Guild**, and **Task board**. The former character selection, practice fight, countdown, and unrelated intent deck have been removed from this owner.

Each explicit choice supplies a bounded navigation preference to `CivweaveFamilyNavigationV178.setTaskContext`, then calls that owner's `activateFeature`:

| Choice | Context | Destination |
| --- | --- | --- |
| Launch a Guild | `launch`, Civweave only | Existing installer Guild creation section |
| Manage Guild | `manage`, Civweave only | Existing selected-Guild drawer and authenticated management |
| Task board | `tasks`, Civweave then Cerbanimo | Existing Guild task tracker |

A choice never creates a server, logs in, assigns work, calls a model, publishes, spends, changes permissions, or completes a task. If the navigation owner is unavailable, the dialog stays open with a retry message. Closing returns focus without any action.

The choice dialog opens at most once per browser tab from the normal top-level cold home launch. It preserves the existing `civweave.intent-arena.seen.v1` marker so people who already dismissed the old intro are not forced through a replacement. Deep links, refresh, history restoration, installer/manage routes, and embedded documents do not open it automatically. The Home menu always presents the same three choices. The canonical `open()` remains available for explicit callers; there is no second intro launcher or mandatory animation.

The ordinary home retains **Tasks**, **Plan**, and **Saved**. Tasks delegates to this presenter; Plan and Saved retain their existing Quest owners. Unrelated reader, family, calming, support, and tour controls are absent from the default home/menu. Existing optional capabilities retain their own owners and stored data.

See `guild-task-workflows-v1.md` for selected-task navigation, persistence and exact task routing. Executable entry contract: `scripts/test-intent-arena-v1.mjs`; browser coverage: `scripts/browser-visual-guild-gauntlet-v1.mjs`.
