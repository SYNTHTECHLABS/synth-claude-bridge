#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.CLAUDE BRIDGE — smoke test (no device / no real `am` needed).
# Proves: health, setup token, token gate, event validation, config update, Tasker-profile
#         generation (valid <TaskerData> on disk), inbox list + pull/archive, doctor shape.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="$HERE/src/server.js"
BASE="${TMPDIR:-$HOME/.cache}"; mkdir -p "$BASE"
TMP="$(mktemp -d "$BASE/cb-smoke.XXXXXX")"
export SYNTH_CLAUDE_BRIDGE_CONFIG_DIR="$TMP/config"
export SYNTH_CLAUDE_BRIDGE_DATA_DIR="$TMP/data"
IMPORT="$TMP/import"; INBOX="$TMP/inbox"; mkdir -p "$IMPORT" "$INBOX"
PORT=$(node -e "const n=require('net');const s=n.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>console.log(p))})"); FAIL=0
pass(){ echo "  ✓ $*"; }; fail(){ echo "  ✗ $*"; FAIL=1; }
wait_port(){ for i in $(seq 1 30); do curl -s -m1 "http://127.0.0.1:$1/api/v1/health" >/dev/null 2>&1 && return 0; node -e "setTimeout(function(){},300)" 2>/dev/null; done; return 1; }
jget(){ node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{let v=JSON.parse(s);for(const k of process.argv[1].split('.'))v=v&&v[k];console.log(v==null?'':v)}catch(e){console.log('')}})" "$1"; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }

echo "== SYNTH.CLAUDE BRIDGE smoke =="; echo "tmp: $TMP"

SYNTH_CLAUDE_BRIDGE_PORT=$PORT setsid nohup node "$SERVER" >"$TMP/s1.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "start"; cat "$TMP/s1.log"; kill $SRV 2>/dev/null; exit 1; }
H=$(curl -s "http://127.0.0.1:$PORT/api/v1/health")
[ "$(echo "$H" | jget ok)" = "true" ] && pass "health ok" || fail "health"
[ "$(echo "$H" | jget setup)" = "true" ] && pass "setup mode" || fail "setup flag"

R=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/setup" -H 'Content-Type: application/json' -d "{\"port\":$PORT}")
TOKEN=$(echo "$R" | jget token)
[ -n "$TOKEN" ] && pass "setup token" || fail "no token"
kill $SRV 2>/dev/null; node -e "setTimeout(function(){},500)" 2>/dev/null

SYNTH_CLAUDE_BRIDGE_PORT=$PORT setsid nohup node "$SERVER" >"$TMP/s2.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "restart"; cat "$TMP/s2.log"; kill $SRV 2>/dev/null; exit 1; }
AUTH=(-H "X-Synth-Token: $TOKEN" -H 'Content-Type: application/json')

DC=$(curl -s "http://127.0.0.1:$PORT/api/v1/doctor")
case "$(echo "$DC" | jget ok)" in true|false) pass "doctor returns ok field";; *) fail "doctor shape ($DC)";; esac

# token gate
C=$(code -X POST "http://127.0.0.1:$PORT/api/v1/notify" -H 'Content-Type: application/json' -d '{"event":"DONE"}')
[ "$C" = "401" ] && pass "notify without token -> 401" || fail "token gate ($C)"

# event validation
C=$(code -X POST "http://127.0.0.1:$PORT/api/v1/notify" "${AUTH[@]}" -d '{"event":"bad-event"}')
[ "$C" = "400" ] && pass "invalid event -> 400" || fail "event validation ($C)"

# valid event: am is absent on CI -> signal returned with ok false; body must carry a signal
NV=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/notify" "${AUTH[@]}" -d '{"event":"DONE","msg":"hi"}')
[ -n "$(echo "$NV" | jget signal.action)" ] && pass "notify returns a signal record" || fail "notify signal ($NV)"

# point folders at temp dirs
CF=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/config" "${AUTH[@]}" -d "{\"importDir\":\"$IMPORT\",\"inboxDir\":\"$INBOX\"}")
[ "$(echo "$CF" | jget config.importDir)" = "$IMPORT" ] && pass "config importDir set" || fail "config ($CF)"

# invalid prefix rejected
C=$(code -X POST "http://127.0.0.1:$PORT/api/v1/config" "${AUTH[@]}" -d '{"prefix":"nodot"}')
[ "$C" = "400" ] && pass "invalid prefix -> 400" || fail "prefix guard ($C)"

# install profiles
IN=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/profiles/install" "${AUTH[@]}")
[ "$(echo "$IN" | jget ok)" = "true" ] && pass "profiles installed" || fail "install ($IN)"
[ -f "$IMPORT/SYNTH_Claude_DONE.tsk.xml" ] && pass "DONE profile written" || fail "DONE profile missing"
grep -q '<TaskerData' "$IMPORT/SYNTH_Claude_DONE.tsk.xml" && grep -q 'de.synth.claude.DONE' "$IMPORT/SYNTH_Claude_DONE.tsk.xml" && pass "profile is valid TaskerData w/ action" || fail "profile content"
N=$(ls "$IMPORT"/*.tsk.xml 2>/dev/null | wc -l); [ "$N" -ge 4 ] && pass "all 4 profiles written ($N)" || fail "profile count ($N)"

# preview
PV=$(curl -s "http://127.0.0.1:$PORT/api/v1/profiles/preview")
echo "$PV" | grep -q 'TaskerData' && pass "profiles preview returns xml" || fail "preview"

# inbox: seed a file, list, pull, archive
printf 'please summarize my notes' > "$INBOX/note-1.txt"
IB=$(curl -s "http://127.0.0.1:$PORT/api/v1/inbox")
[ "$(echo "$IB" | jget exists)" = "true" ] && pass "inbox lists folder" || fail "inbox list ($IB)"
PL=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/inbox/pull" "${AUTH[@]}")
echo "$PL" | grep -q 'summarize my notes' && pass "pull returns instruction content" || fail "pull ($PL)"
[ ! -f "$INBOX/note-1.txt" ] && [ -d "$INBOX/processed" ] && pass "pulled file archived to processed/" || fail "archive"

kill $SRV 2>/dev/null; rm -rf "$TMP"
echo "========================"
[ "$FAIL" = 0 ] && { echo "ALL TESTS PASSED"; exit 0; } || { echo "FAILED"; exit 1; }
