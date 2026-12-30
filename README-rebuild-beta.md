# DT Music Trainer Pro — rebuild beta (Phase 1 & 2)
Teacher-only beta, replacing the previous Pro entry point. The separate DT Music Trainer application and original Google Drive media remain untouched. Backup of previous Pro: branch backup-before-rebuild-2026-12-29.

## First connection
Open the live GitHub Pages app, select Connect Google Drive and choose the account used by regular DT Music Trainer. Uses the existing public Google OAuth client and per-file Drive scope, which are already present in the original public source. The new code dynamically finds DT-Music Trainer / Library and imports the original workspace JSON if it is accessible to the scoped app. No automatic folder creation, sharing changes, source uploads, renames or deletions. All audio/PDF downloads are from the connected account into the browser cache, verified against source file metadata before cache use. Explicit disconnect clears account-scoped cached blobs. Credentials remain in memory, not source, local storage or GitHub. Phase 1 is for the teacher only; student authentication/authorization is not yet built.

The new beta stores only separate sync metadata (DT-Music-Trainer-Pro-Sync-v1.json) in the existing Trainer root, on explicit Save sync. Original workspace and library bytes are never updated. Multiple same-name matching folders or sync documents stop with a clear error rather than choosing or creating duplicates. If the original manifest is unavailable, catalogue itself loads and you can select PDF manually. File paths / IDs and student data are not bundled publicly.

## Playback
Select a backing track and PDF (existing linked score preferred); Play launches HTMLAudioElement real playback and a pinned current PDF.js renderer. Pages render lazily. Playback speed preserves pitch, seek, rewind, A–B draggable handles, optional adjustable four-beat count-in, stop, full-screen and per-device PDF zoom. Dark charcoal and gold styling; light score by default and optional dark score.

Sync: existing legacy checkpoint format time/page/progress is preserved and imported where available. In real player, Edit sync pauses auto-scroll, lets teacher tap locations or Mark at playhead, edit times/page/Y%, set fallback range and save. Exit sync edit re-enables mapped playback; scroll mode interpolates between markers, page mode turns at markers. No marker means time-based scroll through selected page range. Local files do not upload to Drive; local test mappings are confined to browser.

## Verification
Catalogue pairing, legacy links + checkpoints, ambiguous pairing, scope validation, marker interpolation, loop boundaries, and account/file-version cache keys tested in Node. Browser UI tested with original synthetic two-page QA PDF and 24-second silent PCM WAV: actual PDF.js rendered both pages, decoded audio 24s, playback, +5s seek, 75% speed, loop boundary and repeat, visual sync marker and Save local mapping. Real Google authentication and end-to-end source file access require the teacher to connect the existing Google account; not yet verified in the developer browser. No student accounts, real homework, grading, or multi-device progress in this phase.

## December 30 update (v8)
- White PDF marker, Q shortcut while editing sync, and zoom anchor preservation on mixed-size multi-page PDFs.
- Hierarchical original library and combined media list, with explicitly confirmed teacher-only library management; logical folders and original asset IDs remain compatible with the regular Trainer.
- Account-service source and offline password hash helper included. The email/password service is **not active** until a secure server has been separately deployed and verified. Existing teacher Google OAuth is retained as the working fallback; student accounts are not yet available in production.
- Local tests use synthetic fixtures only. Real Drive destructive operations are never run during QA.
