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

Several upstream apps document a same-origin parent bridge for open/save (FilmCraft, WordCraft, GridCraft, DeckCraft, CADCraft, PdfCraft). The initial isolated-origin integration intentionally uses explicit file handoff across the trust boundary; there is no automatic open/save bridge or registered MCP tool connection yet. Do not embed unreviewed upstream script in the authenticated Civweave origin. Browser/offline/mobile capabilities, release availability and full-file fidelity must be tested individually. A phone's loopback is the phone itself, not the desktop.

## CI

The separate Craft pack workflow discovers and checks the released archives in a read-only runner, then publishes each optional installed app as a downloadable workflow artifact when successful. It does not deploy apps to production or execute downloaded editor code. It also runs extraction tests with synthetic archives. The normal Civweave offline core remains unchanged.
