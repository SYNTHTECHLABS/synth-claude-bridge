# BLUEPRINT — SYNTH.CLAUDE BRIDGE

> Part of **SYNTH.UNIVERSE** · Status: **BETA** — not yet device-tested; screenshots to follow.

## Purpose
Reproduce the "SYNTH-Fold7" Tasker ↔ Claude Code setup as an installable tool, with the
exact paths documented so end users can wire their own phone to their own Claude session.

## Architecture
- `src/synth-kit.js` — shared core (paths, config + token, auth, HTTP, health/status, static).
- `src/server.js` — domain logic under `/api/v1`: config, outbound `notify` (am broadcast),
  inbox list + `pull`, deterministic Tasker-profile generator + install, `doctor`.
- `bin/claude-bridge` — CLI sharing the server's config: `notify/inbox/pull/profiles/doctor`.
  `notify DONE` is the hook a Claude session calls when a task finishes.
- `web/` — dashboard (paths, install profiles, test signal, inbox, settings) + setup wizard.

## The two directions
- **Outbound (Claude → phone):** `am broadcast -a <prefix><EVENT> --es msg "..." --es event <EVENT>`,
  argv only, event charset `A-Z 0-9 _`, prefix must be dotted and end with a dot.
- **Inbound (phone → Claude):** files in the inbox folder are listed read-only; `pull`
  reads the oldest, moves it to `inbox/processed/<stamp>__name`, and returns the text.
  The tool never executes inbound content.

## Tasker profiles (deterministic, no AI)
One `.tsk.xml` per event (`DONE/ERROR/PROGRESS/ASK`): a Profile with an **Intent Received**
event (code 469) on `<prefix><EVENT>` → a Task that **Flash**es (code 548) the message and,
for "say" events, speaks (code 559) the configured word. Written into the import folder.

## Data & config
- Config/token: `~/.config/synth/claude-bridge/config.json` (0600): importDir, inboxDir,
  prefix, spokenWord, sessionLabel, port, token. Overridable via `SYNTH_CLAUDE_BRIDGE_*`.
- Profiles + inbox live in shared storage (`/sdcard/...`) and are never deleted by uninstall.

## External prerequisites
Termux + Claude Code (installed & authenticated by the user), Tasker, `am`,
`termux-setup-storage`. See `docs/CLAUDE-TASKER-SETUP.md`.

## Security model
- Loopback bind; token + Origin on every mutating route (kit-enforced).
- No shell: `am` is spawned with argv. Events prefix-allowlisted and charset-restricted;
  message passed as an `--es` extra. Inbound files are data, never executed.
- File writes stay inside the configured import/inbox folders.

## Definition of Done
- [x] `node --check` (server, kit, CLI) green; `bash -n` green; smoke green (tmpdir-safe).
- [x] Profile XML validates as `<TaskerData>` with Intent Received event + task.
- [ ] Real device: import a profile in Tasker, fire `claude-bridge notify DONE`, phone reacts;
      drop an inbox file, `pull` returns it. Screenshots → STABLE.

## Next (separate feature)
Control-Center "App Studio": scaffold/develop new synth-kit apps & interfaces from the
Control Center (generator + Gemini) — a larger follow-on, not part of this blueprint.
