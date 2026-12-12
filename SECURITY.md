# Security — SYNTH.CLAUDE BRIDGE

## Network & auth
- Binds **127.0.0.1** only; never exposed to the network.
- Every mutating request (`POST`) requires the access token (`X-Synth-Token` or `?token=`)
  **and** a matching local Origin. Read/`doctor` routes are loopback-only.
- Token minted by the setup wizard, stored in `~/.config/synth/claude-bridge/config.json` (0600, git-ignored).

## Broadcasts (Claude → phone)
- Sent with `am` via **argv only** (no shell), so message content cannot inject commands.
- The event name must match `^[A-Z0-9_]{1,64}$`; the broadcast action is `<prefix><EVENT>`
  where the prefix is a configured dotted string ending in a dot. Messages are passed as an
  `--es msg` extra, length-capped, null-bytes stripped.

## Inbox (phone → Claude) — never auto-executed
- Inbound files are **data**, not code. The tool lists them and, on `pull`, reads the text
  and moves the file to `inbox/processed/`. It does **not** run them, spawn Claude, or act
  on their content. A human-supervised Claude session decides what to do — treat inbound
  text as untrusted input.

## File writes
- Writes stay inside the configured import/inbox folders (generated `.tsk.xml` profiles,
  inbox archiving). Uninstall never touches `/sdcard` content.

## Not provided here
- This tool does not install, authenticate or run Claude Code, and ships no keys.

## Reporting
Private blueprint — report issues via the internal SYNTH.UNIVERSE channel.
