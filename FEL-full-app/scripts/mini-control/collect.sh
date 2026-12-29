#!/bin/bash
# Mini Control collector (docs/HUB-MINI-CONTROL.md). Monitoring only.
#
# Takes one picture of the Mini and writes it as snapshot.json (schema fel.mini-control.snapshot v1) into
# ~/Claude/mini-control. It starts and stops no model, and takes and releases no heavy lock. It removes only its own
# temporary files and its own screen.jpg. Files are written to a temporary name in the output directory and then
# moved into place, so the hub never reads a half-written file.
#
# NOT YET RUN ON THE MAC MINI. Committed for Cyber review before it is ever scheduled there.
# Installing a LaunchAgent or granting macOS Screen Recording permission needs AM and an Elijah card.
#
# Usage: collect.sh --loop   collects about every 5 seconds until stopped; required for screen capture
#        collect.sh          collects system statistics once, without screen capture
# The output directory is always $HOME/Claude/mini-control.
# Screen capture is OFF unless MINI_CONTROL_SCREEN=1, and then happens only while viewer-heartbeat is fresh.
# Before the first capture of each viewing session, macOS shows a notification on the Mini. If the notification
# command fails, no capture is taken. The collector deletes screen.jpg whenever it stops.
#
# Reads: vm_stat, sysctl, top, df -m, ioreg (GPU "Device Utilization %", no sudo, unlike powermetrics),
#        a GET to the local MLX server on 127.0.0.1:11435, the heavy lock at ~/Claude/locks/heavy,
#        the job queue listing in ~/Claude/queue, and, only when enabled, screencapture.
# Needs: macOS tools plus python3 (for JSON). No third-party app or package.
set -euo pipefail
umask 077

fail() { printf 'collect.sh: %s\n' "$1" >&2; exit 1; }

LOOP=0
if [ "$#" -eq 1 ] && [ "$1" = "--loop" ]; then
  LOOP=1
elif [ "$#" -ne 0 ]; then
  fail "usage: collect.sh [--loop]; output is always ~/Claude/mini-control"
fi
case "${HOME:-}" in
  /*) ;;
  *) fail "HOME must be an absolute path" ;;
esac

BASE="$HOME/Claude"
OUT="$BASE/mini-control"
MLX_PORT=11435

[ ! -L "$BASE" ] || fail "~/Claude is a symbolic link"
[ ! -L "$OUT" ] || fail "~/Claude/mini-control is a symbolic link"
mkdir -p "$BASE"
[ ! -L "$BASE" ] && [ -d "$BASE" ] || fail "~/Claude is not a safe directory"
if [ ! -d "$OUT" ]; then mkdir -m 700 "$OUT"; fi
[ ! -L "$OUT" ] && [ -d "$OUT" ] && [ -O "$OUT" ] || fail "~/Claude/mini-control must be a directory owned by the current user"
cd -P "$OUT"
[ "$(pwd -P)" = "$(cd -P "$BASE" && pwd -P)/mini-control" ] || fail "output directory changed"
chmod 700 .
OUT="$(pwd -P)"

for name in snapshot.json screen.jpg viewer-heartbeat; do
  [ ! -L "$OUT/$name" ] || fail "$name in the output directory is a symbolic link"
  if [ -e "$OUT/$name" ] && [ ! -f "$OUT/$name" ]; then fail "$name in the output directory is not a regular file"; fi
done

TMP=""
SCREEN_TMP=""
RUN_LOCK="$OUT/.collector-run"
HAVE_LOCK=0
SLEEP_PID=""
NOTIFIED=0
cleanup() {
  if [ -n "$SLEEP_PID" ]; then kill "$SLEEP_PID" 2>/dev/null || true; fi
  if [ -n "$TMP" ]; then rm -f -- "$TMP"; fi
  if [ -n "$SCREEN_TMP" ]; then rm -f -- "$SCREEN_TMP"; fi
  if [ "$HAVE_LOCK" = 1 ]; then
    rm -f -- "$OUT/screen.jpg"
    rm -f -- "$RUN_LOCK/pid"
    rmdir "$RUN_LOCK" 2>/dev/null || true
  fi
  return 0
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# One collector at a time. A lock left by a killed run is recovered only if its process no longer exists.
if [ -L "$RUN_LOCK" ]; then fail "collector run lock is a symbolic link"; fi
if ! mkdir -m 700 "$RUN_LOCK" 2>/dev/null; then
  [ -d "$RUN_LOCK" ] && [ ! -L "$RUN_LOCK" ] || fail "cannot create collector run lock"
  [ ! -L "$RUN_LOCK/pid" ] || fail "collector run lock is a symbolic link"
  PREV=""
  if [ -f "$RUN_LOCK/pid" ]; then PREV="$(cat "$RUN_LOCK/pid")"; fi
  case "$PREV" in
    ''|*[!0-9]*) fail "another collector run may be starting" ;;
  esac
  if kill -0 "$PREV" 2>/dev/null; then fail "another collector run is active"; fi
  rm -f -- "$RUN_LOCK/pid"
  rmdir "$RUN_LOCK"
  mkdir -m 700 "$RUN_LOCK"
fi
HAVE_LOCK=1
printf '%s\n' "$$" > "$RUN_LOCK/pid"

# Remove leftover temporary files from earlier versions and from killed runs.
shopt -s nullglob
for leftover in "$OUT"/.abandoned.* "$OUT"/.abandoned-* "$OUT"/.collect-*; do
  if [ -f "$leftover" ] || [ -L "$leftover" ]; then rm -f -- "$leftover"; fi
done
shopt -u nullglob

# A frame left by a previous collector (for example one killed with SIGKILL) is never reused.
rm -f -- "$OUT/screen.jpg"

collect_once() {
TMP="$(mktemp "$OUT/.collect-snapshot.XXXXXX")"

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
# ---- memory (vm_stat pages) ----
PAGE="$(sysctl -n hw.pagesize 2>/dev/null || echo 16384)"
TOTAL_BYTES="$(sysctl -n hw.memsize 2>/dev/null || echo '')"
VM="$(vm_stat 2>/dev/null || true)"
page_count() { printf '%s\n' "$VM" | awk -v k="$1" 'index($0, k) == 1 { gsub(/\./, "", $NF); print $NF; exit }'; }
FREE_P="$(page_count 'Pages free')"; INACT_P="$(page_count 'Pages inactive')"; SPEC_P="$(page_count 'Pages speculative')"
PURGE_P="$(page_count 'Pages purgeable')"; ACTIVE_P="$(page_count 'Pages active')"; WIRED_P="$(page_count 'Pages wired down')"
COMP_P="$(page_count 'Pages occupied by compressor')"
SWAP="$(sysctl -n vm.swapusage 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i == "used") { v = $(i+2); sub(/M$/, "", v); print v; exit } }' || true)"
PRESSURE_RAW="$(sysctl -n kern.memorystatus_vm_pressure_level 2>/dev/null || echo '')"

# ---- cpu ----
CORES="$(sysctl -n hw.ncpu 2>/dev/null || echo '')"
CPU_IDLE="$(top -l 2 -n 0 -s 1 2>/dev/null | awk '/CPU usage/ { v = $7 } END { sub(/%/, "", v); print v }' || true)"
LOAD1="$(sysctl -n vm.loadavg 2>/dev/null | awk '{ print $2 }' || true)"

# ---- gpu (ioreg, no sudo) ----
GPU="$(ioreg -r -d 1 -c IOAccelerator 2>/dev/null | awk '/"Device Utilization %"=/ { sub(/.*"Device Utilization %"=/, ""); match($0, /^[0-9.]+/); if (RSTART) print substr($0, 1, RLENGTH); exit }' || true)"

# ---- disk ----
DISK_VOL=/System/Volumes/Data
[ -d "$DISK_VOL" ] || DISK_VOL=/
DISK_LINE="$(df -m "$DISK_VOL" 2>/dev/null | awk 'NR == 2 { print $2, $4 }' || true)"

# ---- model: ask only the local model server; never read process command lines ----
MODELS_JSON="$(curl -q -sf --noproxy '*' --connect-timeout 1 --max-time 2 --max-filesize 65536 "http://127.0.0.1:$MLX_PORT/v1/models" 2>/dev/null || true)"
REACHABLE=false
LOADED=""
if [ -n "$MODELS_JSON" ]; then
  REACHABLE=true
  LOADED="$(printf '%s' "$MODELS_JSON" | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
    entries = data.get("data", []) if isinstance(data, dict) else []
    found = set()
    for e in entries if isinstance(entries, list) else []:
        name = e.get("id", "") if isinstance(e, dict) else ""
        if not isinstance(name, str):
            continue
        name = name.lower()
        if "gemma-4" in name:
            found.add("gemma-4-26b-a4b")
        elif "qwen3-coder" in name:
            found.add("qwen3-coder")
    # If the server lists both models, it does not tell us which one is loaded.
    if len(found) == 1:
        print(found.pop())
except (ValueError, TypeError):
    pass
' || true)"
fi
# Tokens per second: only if the server publishes a Prometheus-style metric. Otherwise left empty (null).
TPS=""; TPS_SRC=""
METRICS="$(curl -q -sf --noproxy '*' --connect-timeout 1 --max-time 2 --max-filesize 65536 "http://127.0.0.1:$MLX_PORT/metrics" 2>/dev/null || true)"
if [ -n "$METRICS" ]; then
  TPS="$(printf '%s\n' "$METRICS" | awk '/tokens_per_second/ && $1 !~ /^#/ && !done { print $NF; done = 1 }' || true)"
  if [ -n "$TPS" ]; then TPS_SRC="server metrics"; fi
fi

# ---- screen: off by default; only while the owner has the page open ----
viewer_present() {
  python3 - "$OUT/viewer-heartbeat" <<'PY'
import os, stat, sys, time
try:
    st = os.lstat(sys.argv[1])
    age = time.time() - st.st_mtime
    ok = stat.S_ISREG(st.st_mode) and 0 <= age <= 15
except OSError:
    ok = False
sys.exit(0 if ok else 1)
PY
}

SCREEN_OK=false; SCREEN_AT=""
INDICATED=false
if [ "$LOOP" = 1 ] && [ "${MINI_CONTROL_SCREEN:-0}" = "1" ] && command -v screencapture >/dev/null 2>&1 && viewer_present; then
  if [ "$NOTIFIED" = 1 ]; then
    INDICATED=true
  elif command -v osascript >/dev/null 2>&1 && osascript -e 'display notification "Mini Control is capturing this screen while the owner has the Hub page open." with title "Mini Control screen capture"' >/dev/null 2>&1; then
    NOTIFIED=1
    INDICATED=true
  fi
else
  NOTIFIED=0
fi
if [ "$INDICATED" = true ] && viewer_present; then
  SCREEN_TMP="$(mktemp "$OUT/.collect-screen.XXXXXX")"
  if screencapture -x -t jpg "$SCREEN_TMP" >/dev/null 2>&1 && [ -s "$SCREEN_TMP" ] \
     && sips -Z 1280 -s format jpeg -s formatOptions 60 "$SCREEN_TMP" >/dev/null 2>&1 \
     && [ -s "$SCREEN_TMP" ] && viewer_present; then
    SCREEN_OK=true
    SCREEN_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  fi
fi
if [ "$SCREEN_OK" != true ]; then
  rm -f -- "$OUT/screen.jpg"
  # Discard a failed, empty or abandoned capture now, including the full-size image after a failed downscale.
  if [ -n "$SCREEN_TMP" ]; then
    rm -f -- "$SCREEN_TMP"
    SCREEN_TMP=""
  fi
fi

export MC_NOW="$NOW" MC_PAGE="$PAGE" MC_TOTAL="$TOTAL_BYTES" MC_FREE="$FREE_P" MC_INACT="$INACT_P" \
  MC_SPEC="$SPEC_P" MC_PURGE="$PURGE_P" MC_ACTIVE="$ACTIVE_P" MC_WIRED="$WIRED_P" MC_COMP="$COMP_P" MC_SWAP="$SWAP" \
  MC_PRESSURE="$PRESSURE_RAW" MC_CORES="$CORES" MC_IDLE="$CPU_IDLE" MC_LOAD1="$LOAD1" MC_GPU="$GPU" MC_DISK="$DISK_LINE" MC_DISK_VOL="$DISK_VOL" \
  MC_LOADED="$LOADED" MC_REACH="$REACHABLE" MC_TPS="$TPS" MC_TPS_SRC="$TPS_SRC" MC_SCREEN="$SCREEN_OK" MC_SCREEN_AT="$SCREEN_AT"

python3 - "$TMP" "$HOME" <<'PY'
import json, os, re, stat, sys, datetime, math

def f(name):
    v = os.environ.get(name, "").strip()
    try:
        n = float(v) if v != "" else None
        return n if n is not None and math.isfinite(n) else None
    except ValueError:
        return None

def mib_pages(pages, page):
    return None if pages is None or page is None else round(pages * page / 1048576)

def iso(seconds):
    return datetime.datetime.fromtimestamp(seconds, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

# The output contains only these fixed categories, never the original job or lock text.
CATEGORIES = [
    ("tests", {"test", "tests", "testing", "vitest"}),
    ("build", {"build", "builds", "typecheck", "compile"}),
    ("render", {"render", "renders", "trailer"}),
    ("capture", {"capture", "screenshot", "screenshots"}),
    ("model", {"model", "models", "mlx", "qwen", "gemma"}),
    ("release", {"release", "ship", "deploy"}),
    ("maintenance", {"maintenance", "cleanup"}),
]

def category(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9._-]{1,40}", value):
        return None
    tokens = set(re.split(r"[._-]", value.lower()))
    for name, words in CATEGORIES:
        if tokens.intersection(words):
            return name
    return None

home = sys.argv[2]
claude = os.path.join(home, "Claude")

# Job queue: only labels pass through. The content of queue entries is never read.
queue_dir = os.path.join(claude, "queue")
queue = None
try:
    if stat.S_ISDIR(os.lstat(queue_dir).st_mode):
        raw = sorted(n for n in os.listdir(queue_dir) if not n.startswith("."))
        queue = [category(n) or "job %d" % (i + 1) for i, n in enumerate(raw)]
except OSError:
    queue = None

# Heavy lock: read only a regular file, without following symbolic links.
lock_path = os.path.join(claude, "locks", "heavy")
lock_held = False
lock_holder = None
lock_since = None

def read_lock_file(fd_dir, name):
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd_dir)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            return ""
        return os.read(fd, 128).decode("utf-8", "replace")
    finally:
        os.close(fd)

try:
    locks_fd = os.open(os.path.join(claude, "locks"), os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
except OSError:
    locks_fd = None

if locks_fd is not None:
    try:
        st = os.stat("heavy", dir_fd=locks_fd, follow_symlinks=False)
        lock_held = True
        lock_since = iso(st.st_mtime)
        value = ""
        try:
            if stat.S_ISDIR(st.st_mode):
                dfd = os.open("heavy", os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=locks_fd)
                try:
                    value = read_lock_file(dfd, "owner")
                finally:
                    os.close(dfd)
            elif stat.S_ISREG(st.st_mode):
                value = read_lock_file(locks_fd, "heavy")
        except OSError:
            value = ""
        if value.endswith("\n"):
            value = value[:-1]
        lock_holder = category(value) or "held"
    except FileNotFoundError:
        pass
    finally:
        os.close(locks_fd)

page = f("MC_PAGE")
total = f("MC_TOTAL")
free, inact, spec, purge = f("MC_FREE"), f("MC_INACT"), f("MC_SPEC"), f("MC_PURGE")
active, wired, comp = f("MC_ACTIVE"), f("MC_WIRED"), f("MC_COMP")
avail_pages = None if free is None else free + (inact or 0) + (spec or 0)
used_pages = None if active is None else active + (wired or 0) + (comp or 0)
pressure = {1.0: "normal", 2.0: "warn", 4.0: "critical"}.get(f("MC_PRESSURE"))
idle = f("MC_IDLE")
disk = os.environ.get("MC_DISK", "").split()
volume = {"/System/Volumes/Data": "Data volume", "/": "System"}.get(os.environ.get("MC_DISK_VOL", ""))

snap = {
    "schema": "fel.mini-control.snapshot",
    "version": 1,
    "capturedAt": os.environ["MC_NOW"],
    "sample": False,
    "host": {"name": "Mac Mini"},
    "memory": {
        "totalMiB": None if total is None else round(total / 1048576),
        "usedMiB": mib_pages(used_pages, page),
        "availableMiB": mib_pages(avail_pages, page),
        "swapUsedMiB": None if f("MC_SWAP") is None else round(f("MC_SWAP")),
        "pressure": pressure,
    },
    "cpu": {
        "usedPercent": None if idle is None else round(max(0.0, min(100.0, 100.0 - idle)), 1),
        "cores": None if f("MC_CORES") is None else int(f("MC_CORES")),
        "loadAvg1": f("MC_LOAD1"),
    },
    "gpu": {"usedPercent": f("MC_GPU"), "source": "ioreg" if f("MC_GPU") is not None else None},
    "disk": {
        "volume": volume,
        "totalMiB": int(disk[0]) if len(disk) == 2 and disk[0].isdigit() else None,
        "freeMiB": int(disk[1]) if len(disk) == 2 and disk[1].isdigit() else None,
    },
    "model": {
        "loaded": os.environ.get("MC_LOADED") or None,
        "tokensPerSecond": f("MC_TPS"),
        "tokensPerSecondSource": os.environ.get("MC_TPS_SRC") or None,
        "serverReachable": os.environ.get("MC_REACH") == "true",
    },
    "jobs": {
        "running": None,
        "queued": None if queue is None else len(queue),
        "items": [{"name": q, "state": "queued", "since": None} for q in (queue or [])[:20]],
    },
    "heavyLock": {
        "held": lock_held,
        "holder": lock_holder,
        "since": lock_since,
    },
    "screen": {
        "available": os.environ.get("MC_SCREEN") == "true",
        "capturedAt": os.environ.get("MC_SCREEN_AT") or None,
        "width": None,
        "height": None,
    },
}
with open(sys.argv[1], "w") as fh:
    json.dump(snap, fh, indent=2)
PY

if [ ! -s "$TMP" ]; then
  rm -f -- "$OUT/screen.jpg"
  fail "snapshot was not written"
fi
chmod 600 "$TMP"

if [ "$SCREEN_OK" = true ] && [ -s "$SCREEN_TMP" ]; then
  chmod 600 "$SCREEN_TMP"
  mv -f -- "$SCREEN_TMP" "$OUT/screen.jpg"
  SCREEN_TMP=""
else
  rm -f -- "$OUT/screen.jpg"
fi
mv -f -- "$TMP" "$OUT/snapshot.json"
TMP=""

# End of every cycle: remove any unpublished temporary files before sleeping, without waiting for the collector to exit.
if [ -n "$SCREEN_TMP" ]; then
  rm -f -- "$SCREEN_TMP"
  SCREEN_TMP=""
fi
shopt -s nullglob
for leftover in "$OUT"/.collect-*; do
  if [ -f "$leftover" ] || [ -L "$leftover" ]; then rm -f -- "$leftover"; fi
done
shopt -u nullglob
}

if [ "$LOOP" = 0 ]; then
  collect_once
  exit 0
fi

while true; do
  STARTED=$SECONDS
  collect_once
  DELAY=$((5 - (SECONDS - STARTED)))
  if [ "$DELAY" -lt 1 ]; then DELAY=1; fi
  # Background sleep lets a termination signal stop the collector immediately.
  sleep "$DELAY" &
  SLEEP_PID=$!
  wait "$SLEEP_PID" || true
  SLEEP_PID=""
done
