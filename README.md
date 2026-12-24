<p align="left"><a href="https://synthtechlabs.github.io/"><img src="docs/logo.png" width="84" alt="SYNTH Tech Labs"></a></p>

# SYNTH.CLAUDE BRIDGE

**Project page:** [synthtechlabs.github.io/projects/claude-bridge](https://synthtechlabs.github.io/projects/claude-bridge/) · **All SYNTH.UNIVERSE tools:** [synthtechlabs.github.io](https://synthtechlabs.github.io/) · **Help:** [support](https://synthtechlabs.github.io/support/)

> Part of **SYNTH.UNIVERSE** · Status: **ALPHA** — installed and set up through the SYNTH.CONTROL launcher on a Galaxy Fold 7 (Termux, Node 24); the doctor check, signal log and profile listing work. End-to-end with your own Tasker profiles depends on your Tasker setup and is not yet verified for other users. Screenshots to follow.

A turnkey, two-way link between **Android/Tasker** and **Claude Code** running in Termux —
the author's own Tasker setup, packaged so other people can reproduce it. A zero-dependency
Node control server (loopback + token) sends allowlisted Android broadcasts, reads an
inbox folder, and **generates ready-to-import Tasker profiles** wired to your exact paths.

```bash
bash install.sh && synth-claude-bridge start   # then open http://127.0.0.1:4922/ to set up
```

## The loop
- **Claude → phone (outbound):** `claude-bridge notify DONE "done"` runs
  `am broadcast -a de.synth.claude.DONE --es msg "done"`. A Tasker profile on that
  Intent reacts (speaks the word, flashes the message). Put it at the end of a Claude
  task — this replaces a hardcoded `am broadcast`.
- **Phone → Claude (inbound):** Tasker drops an instruction file into your **inbox
  folder**; `claude-bridge pull` prints the next one and archives it to `processed/`.
  The tool **never runs** the file — your own Claude session reads it and decides.

## ⚠ Prerequisites (you must install these)
- **Termux** on Android, with **Claude Code installed and signed in** (this tool only
  bridges — it does not provide Claude).
- **Tasker** (paid app) to react to broadcasts and to drop inbox files.
- `pkg install nodejs`, and `termux-setup-storage` so `/sdcard` is reachable.
Full walkthrough with the exact paths: **[docs/CLAUDE-TASKER-SETUP.md](docs/CLAUDE-TASKER-SETUP.md)**.

## Dashboard
Shows your paths, installs the Tasker profiles into the import folder, sends a test
signal, lists the inbox and lets you pull the next instruction, shows recent signals,
and edits settings. A green banner means `am` + shared storage are available.

## Generated Tasker profiles
Deterministic templates (no AI), one per event, written as `.tsk.xml` into your import
folder for one-tap import in Tasker (⋮ → Import):
`DONE` (say the spoken word), `ERROR` (notify), `PROGRESS` (flash), `ASK` (say).

## API (`/api/v1`)
| Method | Path | Auth |
|---|---|---|
| GET | `/health`, `/status`, `/doctor`, `/config`, `/signals`, `/inbox`, `/profiles`, `/profiles/preview` | open (read, loopback) |
| POST | `/config` | token + Origin |
| POST | `/notify` `{event,msg}` — Claude → phone | token + Origin |
| POST | `/profiles/install` — write Tasker profiles | token + Origin |
| POST | `/inbox/pull` — consume + archive next instruction | token + Origin |

## CLI
```bash
claude-bridge notify DONE "done"   # Claude -> phone (the key integration)
claude-bridge inbox                  # list pending phone -> Claude instructions
claude-bridge pull                   # print + archive the next instruction
claude-bridge profiles               # (re)generate Tasker profiles into the import folder
claude-bridge doctor
```

## Scope / limits
- Does **not** install or run Claude Code for you, and does **not** execute inbox files
  — inbound instructions are surfaced to a human-supervised Claude session.
- Broadcasts are argv-only and restricted to the configured dotted prefix; events are
  `A-Z 0-9 _`.
- Relationship to siblings: `synth-tasker-bridge` sends generic allowlisted broadcasts;
  `synth-tasker-gen` generates Tasker XML via the Gemini CLI. This tool is the
  opinionated **Claude Code ↔ Tasker** integration (fixed events, ready profiles, inbox
  consume, setup docs).

See `BLUEPRINT.md`, `SECURITY.md`, `docs/CLAUDE-TASKER-SETUP.md`, `CHANGELOG.md`. Licensed under Apache-2.0.

<!-- credits -->
## Credits

SYNTH.CLAUDE BRIDGE builds on the work of these projects. Thank you!

- [Tasker](https://tasker.joaoapps.com/) — João Dias (joaomgcd)
- [Termux](https://termux.dev/) — Termux contributors
- [Node.js](https://nodejs.org/) — OpenJS Foundation
- [Claude Code](https://www.anthropic.com/claude-code) — Anthropic

All credits: [synthtechlabs.github.io/credits/](https://synthtechlabs.github.io/credits/). Names and logos belong to their owners; this project is independent and not affiliated with them.
<!-- /credits -->
