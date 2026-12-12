#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.CLAUDE BRIDGE — uninstall (program only; --purge also removes config/data).
# NOTE: your Tasker profiles and inbox live in shared storage (/sdcard) and are NEVER touched here.
set -Eeuo pipefail
SLUG="claude-bridge"
ENVP="SYNTH_$(echo "$SLUG" | tr 'a-z-' 'A-Z_')"
APP_DIR="$(eval echo \${${ENVP}_APP_DIR:-$HOME/synth/apps/$SLUG})"
DATA_DIR="$(eval echo \${${ENVP}_DATA_DIR:-$HOME/.local/share/synth/$SLUG})"
CONFIG_DIR="$(eval echo \${${ENVP}_CONFIG_DIR:-$HOME/.config/synth/$SLUG})"
BIN="$HOME/.local/bin/synth-$SLUG"; PURGE=0; [ "${1:-}" = "--purge" ] && PURGE=1
[ -x "$APP_DIR/scripts/synth-$SLUG" ] && "$APP_DIR/scripts/synth-$SLUG" stop 2>/dev/null || true
rm -f "$BIN" "$HOME/.local/bin/claude-bridge"; rm -rf "$APP_DIR"; echo "Program removed: $APP_DIR"
if [ "$PURGE" = 1 ]; then rm -rf "$DATA_DIR" "$CONFIG_DIR"; echo "Config/data removed."; else echo "Config/data kept: $DATA_DIR , $CONFIG_DIR (--purge removes them)"; fi
echo "Tasker profiles + inbox in /sdcard were not touched."
