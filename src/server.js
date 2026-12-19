#!/usr/bin/env node
'use strict';
/*
 * SYNTH.CLAUDE BRIDGE — a turnkey link between Android/Tasker and Claude Code.
 * Productizes the author's own Tasker setup so other people can reproduce it.
 * Uses src/synth-kit.js (config/token/auth/HTTP/health/status/static). Pure Node, no node_modules.
 *
 * Two directions:
 *  - Claude -> phone (outbound): `am broadcast -a <prefix><EVENT> [--es msg "..."]`, argv only,
 *    event allowlisted to a configurable prefix. This is what a Claude session calls when a
 *    task finishes (replaces a hardcoded `am broadcast -a de.synth.claude.DONE`). Tasker reacts.
 *  - phone -> Claude (inbound): Tasker drops an instruction file into the INBOX folder; this tool
 *    lists it and, on `pull`, hands the next one over and archives it to processed/. The tool NEVER
 *    executes the file — a human-supervised Claude session reads it and decides what to do.
 *
 * It also GENERATES ready-to-import Tasker profiles (.tsk.xml, deterministic templates — no AI)
 * wired to the user's exact prefix/folders, written into the import folder for one-tap import.
 *
 * SECURITY: loopback only; token+Origin on every mutating route (enforced by the kit). No shell,
 *  argv only. Event names are prefix-allowlisted and charset-restricted. Inbound files are data,
 *  never run. File writes stay inside the configured import/inbox folders.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const kit = require('./synth-kit');

const app = kit.create({ slug: 'claude-bridge', name: 'SYNTH.CLAUDE BRIDGE', version: '0.1.1', defaultPort: 4922, webDir: path.join(__dirname, '..', 'web') });

const DEFAULT_IMPORT_DIR = '/sdcard/Download/SynthOS (Claude Code)/';
const DEFAULT_INBOX_DIR = '/sdcard/Download/SynthOS (Claude Code)/inbox/';
const DEFAULT_PREFIX = 'de.synth.claude.';
const DEFAULT_SPOKEN = 'done';
const RING_MAX = 100;

// Opinionated event vocabulary for the generated profiles (end users can still send custom events).
const EVENTS = [
  { event: 'DONE', title: 'Task finished', say: true },
  { event: 'ERROR', title: 'Task failed', say: true },
  { event: 'PROGRESS', title: 'Progress update', say: false },
  { event: 'ASK', title: 'Claude needs input', say: true }
];

function cfg() {
  const c = app.loadConfig() || {};
  const str = (v, d, max) => (typeof v === 'string' && v.length && v.length <= (max || 300) && !v.includes('\0')) ? v : d;
  let prefix = str(c.prefix, DEFAULT_PREFIX, 120);
  if (!/^[A-Za-z0-9._]+\.$/.test(prefix)) prefix = DEFAULT_PREFIX; // must be dotted and end with a dot
  return {
    importDir: str(c.importDir, DEFAULT_IMPORT_DIR),
    inboxDir: str(c.inboxDir, DEFAULT_INBOX_DIR),
    prefix,
    spokenWord: str(c.spokenWord, DEFAULT_SPOKEN, 60),
    sessionLabel: str(c.sessionLabel, 'Claude Code', 60)
  };
}
function validConfig(c) {
  const out = cfg(); // start from defaults/current
  const str = (v, max) => { if (typeof v !== 'string' || !v.length || v.length > (max || 300) || v.includes('\0')) throw new Error('invalid value'); return v; };
  if (c.importDir != null) out.importDir = str(c.importDir);
  if (c.inboxDir != null) out.inboxDir = str(c.inboxDir);
  if (c.prefix != null) { const p = str(c.prefix, 120); if (!/^[A-Za-z0-9._]+\.$/.test(p)) throw new Error('prefix must be dotted and end with a dot, e.g. de.synth.claude.'); out.prefix = p; }
  if (c.spokenWord != null) out.spokenWord = str(c.spokenWord, 60);
  if (c.sessionLabel != null) out.sessionLabel = str(c.sessionLabel, 60);
  return out;
}

// ---- ring buffer of recently sent signals ----
const signals = [];
function pushSignal(rec) { signals.push(rec); if (signals.length > RING_MAX) signals.splice(0, signals.length - RING_MAX); }

// ---- validation ----
function validEvent(e) { return typeof e === 'string' && /^[A-Z0-9_]{1,64}$/.test(e); }
function cleanMsg(v) { if (v == null) return ''; v = String(v); if (v.includes('\0')) return ''; return v.slice(0, 1000); }

// ---- outbound: Claude -> phone (am broadcast, argv only) ----
function sendEvent(event, msg) {
  return new Promise(resolve => {
    const action = cfg().prefix + event;
    const args = ['broadcast', '-a', action];
    const extras = {};
    if (msg) { extras.msg = msg; args.push('--es', 'msg', msg); }
    extras.event = event; args.push('--es', 'event', event);
    const ts = new Date().toISOString();
    let out = '', done = false;
    const finish = (exitCode, error) => {
      if (done) return; done = true;
      const rec = { action, event, extras, ts, exitCode, output: out.trim().slice(0, 500) };
      if (error) rec.error = error;
      pushSignal(rec); resolve(rec);
    };
    let ch;
    try { ch = spawn('am', args, { stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { return finish(-1, e.message); }
    ch.stdout.on('data', d => { if (out.length < 4000) out += d.toString(); });
    ch.stderr.on('data', d => { if (out.length < 4000) out += d.toString(); });
    ch.on('error', e => finish(-1, e.message));
    ch.on('close', code => finish(code == null ? -1 : code));
  });
}

// ---- inbound: phone -> Claude (read-only listing + consume/archive) ----
function listDir(dir, filter) {
  const result = { dir, exists: false, files: [] };
  try {
    const st = fs.statSync(dir);
    if (!st.isDirectory()) { result.note = 'Path is not a directory.'; return result; }
    result.exists = true;
    for (const name of fs.readdirSync(dir)) {
      if (name === 'processed') continue;
      if (filter && !filter(name)) continue;
      try { const s = fs.statSync(path.join(dir, name)); if (s.isFile()) result.files.push({ name, size: s.size, mtime: s.mtime.toISOString() }); } catch (e) {}
    }
    result.files.sort((a, b) => b.mtime.localeCompare(a.mtime));
  } catch (e) { result.note = 'Folder not reachable (missing or no access).'; }
  return result;
}
function listInbox() { return listDir(cfg().inboxDir); }
function listProfiles() { return listDir(cfg().importDir, n => /\.tsk\.xml$/i.test(n)); }

// consume the OLDEST inbox file: read its text, move it to processed/, return the content.
function pullInbox() {
  const dir = cfg().inboxDir;
  const l = listDir(dir);
  if (!l.exists) return { ok: false, message: 'Inbox folder does not exist: ' + dir, dir };
  if (!l.files.length) return { ok: true, empty: true, dir };
  const oldest = l.files.slice().sort((a, b) => a.mtime.localeCompare(b.mtime))[0];
  const full = path.join(dir, oldest.name);
  let text = '';
  try { text = fs.readFileSync(full, 'utf8'); } catch (e) { return { ok: false, message: 'Could not read: ' + e.message, file: oldest.name }; }
  let archived = null;
  try {
    const pdir = path.join(dir, 'processed');
    fs.mkdirSync(pdir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(pdir, stamp + '__' + oldest.name);
    fs.renameSync(full, dest);
    archived = dest;
  } catch (e) { /* leave in place if archive fails; still return content */ }
  return { ok: true, empty: false, file: oldest.name, bytes: Buffer.byteLength(text), content: text.slice(0, 20000), archived };
}

// ---- deterministic Tasker profile generator (no AI) ----
function xmlEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// A minimal, import-valid Tasker profile: Intent Received (event action) -> task that Flashes
// and (optionally) Says a word plus the %msg extra. Kept deliberately simple and widely compatible.
function profileForEvent(ev, c) {
  const action = c.prefix + ev.event;
  const pname = 'SYNTH Claude ' + ev.event;
  const taskName = 'SYNTH_Say_' + ev.event;
  const sayText = ev.event === 'DONE' ? c.spokenWord : (ev.title);
  const actions = [];
  // Action 1: Flash (toast) — always, shows the message.
  actions.push(
    '    <Action sr="act0" ve="7">\n' +
    '      <code>548</code>\n' +
    '      <Str sr="arg0" ve="3">' + xmlEsc(ev.title) + ': %msg</Str>\n' +
    '      <Int sr="arg1" val="0"/>\n' +
    '    </Action>'
  );
  // Action 2: Say (TTS) — only for "say" events.
  if (ev.say) {
    actions.push(
      '    <Action sr="act1" ve="7">\n' +
      '      <code>559</code>\n' +
      '      <Str sr="arg0" ve="3">' + xmlEsc(sayText) + '</Str>\n' +
      '      <Int sr="arg1" val="3"/>\n' +
      '      <Int sr="arg2" val="5"/>\n' +
      '      <Int sr="arg3" val="5"/>\n' +
      '      <Int sr="arg4" val="0"/>\n' +
      '      <Int sr="arg5" val="0"/>\n' +
      '    </Action>'
    );
  }
  return (
    '<TaskerData sr="" dvi="1" tv="6.3.13">\n' +
    '  <Profile sr="prof1" ve="2">\n' +
    '    <cdate>1700000000000</cdate>\n' +
    '    <nme>' + xmlEsc(pname) + '</nme>\n' +
    '    <Event sr="con0" ve="2">\n' +
    '      <code>469</code>\n' +           // Intent Received
    '      <Str sr="arg0" ve="3">' + xmlEsc(action) + '</Str>\n' +
    '      <Int sr="arg1" val="0"/>\n' +
    '    </Event>\n' +
    '  </Profile>\n' +
    '  <Task sr="task1">\n' +
    '    <nme>' + xmlEsc(taskName) + '</nme>\n' +
    actions.join('\n') + '\n' +
    '  </Task>\n' +
    '</TaskerData>\n'
  );
}

function buildProfiles(c) {
  c = c || cfg();
  return EVENTS.map(ev => ({ event: ev.event, filename: 'SYNTH_Claude_' + ev.event + '.tsk.xml', xml: profileForEvent(ev, c) }));
}

// write the generated profiles into the import folder
function installProfiles(c) {
  c = c || cfg();
  const dir = c.importDir;
  fs.mkdirSync(dir, { recursive: true });
  const written = [];
  for (const p of buildProfiles(c)) {
    const full = path.join(dir, p.filename);
    fs.writeFileSync(full, p.xml, 'utf8');
    written.push({ filename: p.filename, path: full, bytes: Buffer.byteLength(p.xml) });
  }
  return { dir, written };
}

const APP_DEF = {
  onSetup(body) { try { return validConfig(body || {}); } catch (e) { return cfg(); } },
  async status() {
    const c = cfg();
    const inbox = listInbox();
    const profiles = listProfiles();
    return {
      config: c,
      events: EVENTS.map(e => ({ event: e.event, action: c.prefix + e.event, title: e.title, say: e.say })),
      signals: { count: signals.length, last: signals.length ? signals[signals.length - 1] : null },
      inbox: { dir: inbox.dir, exists: inbox.exists, count: inbox.files.length },
      profiles: { dir: profiles.dir, exists: profiles.exists, count: profiles.files.length }
    };
  },
  async routes(ctx) {
    const { req, res, url, method, pathname, json, readBody } = ctx;

    // --- read (open, loopback) ---
    if (method === 'GET' && pathname === '/api/v1/config') { json(res, 200, { ok: true, config: cfg() }); return true; }
    if (method === 'GET' && pathname === '/api/v1/signals') { json(res, 200, { ok: true, signals: signals.slice().reverse() }); return true; }
    if (method === 'GET' && pathname === '/api/v1/inbox') { json(res, 200, Object.assign({ ok: true }, listInbox())); return true; }
    if (method === 'GET' && pathname === '/api/v1/profiles') { json(res, 200, Object.assign({ ok: true }, listProfiles())); return true; }
    if (method === 'GET' && pathname === '/api/v1/profiles/preview') {
      json(res, 200, { ok: true, profiles: buildProfiles().map(p => ({ event: p.event, filename: p.filename, xml: p.xml })) }); return true;
    }
    if (method === 'GET' && pathname === '/api/v1/doctor') {
      const c = cfg();
      const checks = [];
      // am available?
      const amOk = await new Promise(r => { let ch; try { ch = spawn('am', [], { stdio: 'ignore' }); } catch (e) { return r(false); } ch.on('error', () => r(false)); ch.on('close', () => r(true)); });
      checks.push({ name: 'am (Android activity manager)', ok: amOk, hint: amOk ? '' : 'Run inside Termux on Android; am is required for broadcasts.' });
      const storage = (() => { try { return fs.statSync('/sdcard/Download').isDirectory(); } catch (e) { return false; } })();
      checks.push({ name: 'Shared storage (/sdcard/Download)', ok: storage, hint: storage ? '' : 'Run termux-setup-storage and grant storage access.' });
      const impl = listProfiles(); checks.push({ name: 'Import folder', ok: impl.exists, hint: impl.exists ? c.importDir : 'Will be created on first profile install: ' + c.importDir });
      const inb = listInbox(); checks.push({ name: 'Inbox folder', ok: inb.exists, hint: inb.exists ? c.inboxDir : 'Will be created on first inbox write: ' + c.inboxDir });
      const ok = amOk && storage;
      json(res, 200, { ok, checks, config: c });
      return true;
    }

    // --- mutating (token + origin already checked by the kit) ---
    if (method === 'POST' && pathname === '/api/v1/config') {
      const d = await readBody(req) || {};
      try { const merged = validConfig(d); app.saveConfig(Object.assign({}, app.loadConfig(), merged)); json(res, 200, { ok: true, config: cfg() }); }
      catch (e) { json(res, 400, { ok: false, message: e.message }); }
      return true;
    }
    // Claude -> phone
    if (method === 'POST' && pathname === '/api/v1/notify') {
      const d = await readBody(req) || {};
      const event = String(d.event || '').toUpperCase();
      if (!validEvent(event)) { json(res, 400, { ok: false, message: 'Event must be A-Z 0-9 _ (max 64).' }); return true; }
      const rec = await sendEvent(event, cleanMsg(d.msg));
      json(res, rec.exitCode === 0 ? 200 : 502, { ok: rec.exitCode === 0, signal: rec });
      return true;
    }
    // generate + write the Tasker profiles into the import folder
    if (method === 'POST' && pathname === '/api/v1/profiles/install') {
      try { json(res, 200, Object.assign({ ok: true }, installProfiles())); }
      catch (e) { json(res, 500, { ok: false, message: 'Could not write profiles: ' + e.message, dir: cfg().importDir }); }
      return true;
    }
    // consume the next inbox instruction (read + archive). Returns the text for a Claude session.
    if (method === 'POST' && pathname === '/api/v1/inbox/pull') {
      const r = pullInbox();
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    return false;
  }
};

if (require.main === module) app.serve(APP_DEF);
module.exports = { APP_DEF, cfg, validConfig, validEvent, cleanMsg, sendEvent, buildProfiles, installProfiles, listInbox, listProfiles, pullInbox, profileForEvent, EVENTS };
