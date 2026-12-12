# Third-party notices — SYNTH.CLAUDE BRIDGE

This project has **no bundled third-party source code and no npm dependencies** (pure
Node.js standard library). It interoperates with external software that is **not
redistributed** here and remains under its own license/terms:

- **Android `am`** (Android activity manager) — part of Android/Termux; used to send broadcasts.
- **Tasker** — third-party Android automation app (paid), installed by the user; imports the
  generated `.tsk.xml` profiles and reacts to broadcasts.
- **Claude Code** — installed and authenticated by the user in Termux; this tool only bridges.
- **Termux** — terminal environment providing `am` and shared-storage access.

The generated Tasker profiles are original SYNTH work (Apache-2.0).
