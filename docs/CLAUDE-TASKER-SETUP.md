# Connect Tasker and Claude Code — step by step

This is the full walkthrough to reproduce the SYNTH setup: your phone reacts when Claude
finishes a task, and you can hand tasks from your phone to Claude. Everything runs locally
on your Android device in Termux.

> **The short version:** Claude runs `claude-bridge notify DONE "fertig"` → an Android
> broadcast `de.synth.claude.DONE` → a Tasker profile speaks/flashes. The other way:
> Tasker writes a text file into an **inbox folder** → your Claude session runs
> `claude-bridge pull` to read it.

---

## 0. Prerequisites (you install these once)
- **Termux** (from F-Droid) on Android.
- **Claude Code installed and signed in inside Termux.** This tool does *not* provide
  Claude — it only bridges to the Claude session you already run.
- **Tasker** (paid app from Play Store).
- In Termux:
  ```bash
  pkg install nodejs
  termux-setup-storage      # grant storage access so /sdcard is reachable
  ```

## 1. Install the bridge
```bash
bash install.sh
synth-claude-bridge start
```
Open `http://127.0.0.1:4922/` in your phone browser and finish the setup wizard. It mints
an access token (needed for changes) and lets you confirm the folders and prefix.

## 2. Note your paths
These are the exact paths the two sides must agree on (the dashboard shows them at the top):

| What | Default path |
|---|---|
| **Import folder** (Tasker reads profiles here) | `/sdcard/Download/SynthOS (Claude Code)/` |
| **Inbox folder** (phone → Claude instructions) | `/sdcard/Download/SynthOS (Claude Code)/inbox/` |
| **Broadcast prefix** | `de.synth.claude.` |

Change them in **Settings** if you like — but then use *your* values everywhere below.

## 3. Install the Tasker profiles
On the dashboard, click **"Install / refresh Tasker profiles"** (or run
`claude-bridge profiles`). This writes these files into your import folder:

- `SYNTH_Claude_DONE.tsk.xml` — on `de.synth.claude.DONE`, speaks your word (default "fertig") + flashes the message.
- `SYNTH_Claude_ERROR.tsk.xml` — on `…ERROR`, speaks/flashes.
- `SYNTH_Claude_PROGRESS.tsk.xml` — on `…PROGRESS`, flashes.
- `SYNTH_Claude_ASK.tsk.xml` — on `…ASK`, speaks.

Then in **Tasker**: ⋮ (top-right menu) → **Import** → browse to the import folder → pick
each `.tsk.xml`. Enable the profiles. (Grant Tasker storage access if it asks.)

## 4. Claude → phone (the key integration)
Make Claude tell your phone when it is done. At the **end of a Claude task**, run:
```bash
claude-bridge notify DONE "fertig"
```
This broadcasts `de.synth.claude.DONE` with `msg=fertig`; your DONE profile reacts.

Other events: `claude-bridge notify ERROR "build failed"`, `… PROGRESS "step 3/5"`,
`… ASK "need your OK"`. Any custom `A-Z 0-9 _` event works too — just add a matching
Tasker profile on `de.synth.claude.<EVENT>`.

**Make it automatic:** add that line as the last step of whatever you ask Claude to do, or
to your own "after task" routine, so you never forget it. (This is exactly the
"signal fertig after every finished task" convention.)

## 5. Phone → Claude (hand a task to Claude)
Create a small **Tasker** task that writes your instruction as a file into the **inbox
folder**:

1. Tasker → **Tasks** → **+** → name it e.g. *"Note to Claude"*.
2. Add action **File → Write File**:
   - **File:** `/sdcard/Download/SynthOS (Claude Code)/inbox/note-%TIMES.txt`
   - **Text:** `%par1` (or a variable from a *Get Voice* / input dialog action you add before it)
   - **Append:** off
3. (Optional) Add a **Get Voice** action before it and pass its `%VOICE` as the text, so you
   can dictate the task. Or trigger the task from a home-screen Tasker widget/shortcut.

Then, in your **Claude session** (or a cron), consume the next instruction:
```bash
claude-bridge pull
```
It prints the oldest inbox file and moves it to `inbox/processed/`. Paste/act on it in your
supervised Claude session. The bridge **never runs the file itself** — you stay in control.

## 6. Check it works
```bash
synth-claude-bridge doctor     # node/server/cli/am/config/port
claude-bridge notify DONE "test"   # phone should speak "fertig" + flash "Task finished: test"
```
Or use the dashboard: the banner turns green when `am` + shared storage are available, and
**"Send a test signal"** fires a DONE broadcast.

## Troubleshooting
- **Banner says "am missing":** you are not in Termux/Android, or `am` is unavailable. The
  broadcasts only work on the device.
- **Storage not ready:** run `termux-setup-storage` and grant access; confirm
  `/sdcard/Download` exists.
- **Tasker doesn't react:** check the profile's **Intent Received** action string matches
  exactly (`de.synth.claude.DONE`), the profile is enabled, and Tasker is allowed to run in
  the background (battery optimization off).
- **Nothing in `pull`:** confirm Tasker wrote into the **inbox** folder (not the import
  folder), and that the path matches your Settings.
- **Change the spoken word / paths / prefix:** dashboard → Settings, then re-install the
  profiles so the XML matches.

## Security note
Treat inbox text as untrusted input — review it before acting. Broadcasts are sent with
argv only (no shell), and events are restricted to your dotted prefix. The tool keeps no
keys and does not provide Claude Code itself.
