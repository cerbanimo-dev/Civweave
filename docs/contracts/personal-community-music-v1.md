# Personal community music

Anarchadia → **Music votes** opens a personal queue. Nothing plays by default. **Add** makes a track eligible for the current Passport’s local playlist; **Veto** keeps it out, or removes it if previously added. An explicit later vote replaces the previous one. Anarchadia electorate voting, external provider suggestions, and historical approvals never add sounds to this playlist.

## Supported intake

- **Submit original** accepts an actual local audio file and requires the creator’s explicit rights attestation and consent to keep a copy on this device. This is not a file upload and changes no collective playlist. It puts the track into Pending, including for its creator. All queue entries are device-local at the current site origin; there is no public publishing or cross-device delivery.
- The Cerbanimo creator owner can instead call `queueCerbanimoCommunitySong({track:{title,artist,durationSeconds},source:{system:'cerbanimo',sourceId,artifactHash,firstPartyProvenance:true,rights},audio,communityOptIn:true})` after the explicit handoff. `artifactHash` must be `sha256:` plus the digest of the bytes, and `rights` must be the existing family streaming and device-storage grant. The existing Cerbanimo created event also accepts this payload. Old Cerbanimo registry metadata and legacy media URLs do not satisfy intake; no released composer is required for the manual workflow.
- Input is a bounded supported audio Blob, not a URL. File content signature and SHA-256 are checked before saving and again before playback. Duplicate bytes do not create another queue item. No source in this owner fetches audio or synthesizes an approval for S.A.F.E. mode. File type checks are admissibility checks, not editorial approval or copyright verification.

## Consumers

`CivweaveCanonicalPlaylistsV1.personalMusicQueue()` returns metadata with `pending|add|veto`. `personalMusicPlaylist()` filters only Add. `personalMusicAudio(id)` returns a rechecked local Blob only after explicit Add by the current Passport; it returns null otherwise. The player owns object URL creation/revocation. Never accept an arbitrary or external URL for playback. `civweave:community-music:changed` is a generic same-origin change notification. Recheck on playback, Passport switches and veto. Votes are scoped by active Passport and isolated from the device-local fallback; storage is local, not a secure boundary between users sharing one browser profile.

The existing Review action can dispatch `civweave:playlist-governance-open`. The governance owner routes to Anarchadia with `feature=community-music` and opens the same in-page queue as Anarchadia → Voting → Music votes. No additional player, microphone, media service, collective ballot, or background scan is introduced.

Verification: `node --test scripts/test-personal-community-music-v1.mjs`, plus a browser pass in Anarchadia. Use only a synthetic or self-created local recording. Check empty → submit → pending → Add → local playback → Veto → stop/empty and verify a separate Passport is not affected.
