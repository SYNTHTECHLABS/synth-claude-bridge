# Changelog — SYNTH.CLAUDE BRIDGE

## [0.1.0] — 2026-12-12 — BETA
### Added
- Zero-dependency Node control server on 127.0.0.1:4922 (synth-kit core).
- Outbound Claude → phone: `POST /api/v1/notify` + `claude-bridge notify <EVENT> [msg]`
  → allowlisted `am broadcast -a <prefix><EVENT>` (argv only).
- Inbound phone → Claude: inbox listing + `POST /api/v1/inbox/pull` / `claude-bridge pull`
  (read + archive to processed/, never executed).
- Deterministic Tasker profile generator (DONE/ERROR/PROGRESS/ASK) + install into the
  import folder; preview via `GET /api/v1/profiles/preview`.
- Dashboard (paths, install profiles, test signal, inbox, settings), setup wizard, `doctor`.
- `docs/CLAUDE-TASKER-SETUP.md` with the exact end-to-end walkthrough and paths.

### Security
- Token + Origin on all mutating routes; event charset + dotted-prefix allowlist; inbound
  files treated as untrusted data and never run.

### Notes
- Does not provide Claude Code itself. Not yet device-tested → BETA.
