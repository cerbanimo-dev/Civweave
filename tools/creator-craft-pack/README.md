# Full Craft Suite (optional local editor pack)

Civweave's quick media editors remain available. This pack runs the **complete upstream WebAssembly distributions**, not replacements for individual tools. The local editor origin is deliberately separate from authenticated Civweave.

## Install on your computer

Requires Python 3.10+ and a browser supported by the selected Craft release (GPU/CPU requirements vary). From the Civweave checkout:

```sh
python tools/creator-craft-pack/craft_pack.py discover photocraft filmcraft
# Or: discover all
# Review craft-releases.lock.json, the upstream release/license/security notes, and the SHA-256 values.
python tools/creator-craft-pack/craft_pack.py install
python tools/creator-craft-pack/craft_pack.py serve
```

On Windows, use `py -3` instead of `python` if needed. Open http://127.0.0.1:8765/ or the **Full Craft Suite** link in Creator Suite. The server binds only to loopback; it does not expose an upload API, run commands or share your authenticated Civweave origin. Keep the server running while using the editors. Never forward its port publicly.

Installed release directories stay separate under `~/.civweave/craft-pack/`. Re-running discovery does not update installed apps. Review a new lock before installation. If release assets lack a unique web archive or a published digest, that app is listed as unavailable rather than downloading an unverified substitute. Installation verifies the exact size and SHA-256, rejects archive traversal/symlinks and requires WebAssembly assets. Hash verification establishes asset integrity, not an independent security audit. Upstream releases are MIT OR Apache-2.0 per their source READMEs; preserve each release's notices and third-party notices. This script uses upstream `storytold` repositories because Civweave's forks were not accessible to the current connector.

## Project roundtrip

Choose the app and create a named Craft project on the Civweave Full Craft Suite page. Import/download the original file, open it in the complete local editor, save/export from the editor, then import the output as a new revision. All imported versions are saved in the existing Creator Suite IndexedDB store with digests, and are retrievable without overwriting older versions. Imports are external-origin, not falsely attributed as human/AI operations inside the external editor.

Supported app distributions: PhotoCraft, FilmCraft, LightCraft, VectorCraft, EffectCraft, DesignCraft, WordCraft, GridCraft, DeckCraft, CADCraft and PdfCraft. FilmCraft includes audio editing; no separate AudioCraft was located in the original catalog.

### Connected full editors and autosave

FilmCraft, WordCraft, GridCraft, DeckCraft, CADCraft and PdfCraft document a same-origin open/save host protocol. In Civweave create or open a named project, select **Connect full editor**, and approve the pairing in the new local window. Use **Open revision** to open an existing saved file; otherwise use the editor's own New/Save. The local host keeps recoverable copies of the saved bytes in its own IndexedDB and sends those bytes to the specific paired Civweave project for revision storage. If Civweave rejects a save or the popup loses its connection, use the local recovery download and reimport it manually.

For releases that advertise a callable `file.save` command in their web registry, once a named document is opened or saved, turn on **Autosave** in the local editor. The host requests checkpoints after a four-second idle interval when the editor reports unsaved changes. It requires actual document-save bytes and pauses on errors/timeouts. A save/export copy does not count as a verified document checkpoint. When the installed release lacks a documented save command, use the normal editor Save; its bytes still get captured if host mode is supported.

The first native AI command allowlist is intentionally narrow: WordCraft text insertion, GridCraft literal cell editing (no formulas), and DeckCraft rounded rectangle insertion with a text label. On a paired clean editor, enter a prompt in Civweave, inspect the model's structured proposal, approve it, and confirm in the local editor. Successful command execution is attributed to the selected provider/model; later save bytes are captured separately. Raw document content is not passed to the model. No arbitrary shell commands, filesystem paths, scripts or unrestricted MCP calls. Do not retry timed-out commands without inspecting the actual editor.

PhotoCraft, LightCraft, VectorCraft, EffectCraft and DesignCraft still require normal Save/export and manual import because their tested host protocols are not established. Their complete editors remain available. Native MCP and a larger command catalog remain follow-up integration, not a claimed feature. The lightweight Civweave image/audio/video workbenches support autosaved edit values and prompt-driven approved adjustments independently.

The Craft pairing page alone has popup-compatible COOP; the rest of Civweave retains its normal isolation. Some browser engines, local model runtimes that require cross-origin isolation, popup policies and installed releases may prevent connection or inference; use the configured server model route or manual file handoff if necessary. Do not embed unreviewed upstream script in the authenticated Civweave origin. A phone's loopback is the phone itself, not the desktop. Browser/offline/mobile behavior and real editor save/command fidelity require verification.

## CI

The separate Craft pack workflow discovers and checks the released archives in a read-only runner, then publishes each optional installed app as a downloadable workflow artifact when successful. It does not deploy apps to production or execute downloaded editor code. It also runs extraction tests with synthetic archives. The normal Civweave offline core remains unchanged.
