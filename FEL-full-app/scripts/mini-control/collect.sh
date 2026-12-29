#!/bin/bash
# Mini Control collector (docs/HUB-MINI-CONTROL.md). READ-ONLY on the Mac Mini.
#
# Takes one picture of the Mini and writes it as snapshot.json (schema fel.mini-control.snapshot v1) plus a
# downscaled screen.jpg into an output directory. It changes nothing else: it starts and stops no model, takes and
# releases no lock, and deletes nothing. Files are written to a temporary name in the output directory and then
# moved into place, so the hub never reads a half-written file.
#
# NOT YET RUN ANYWHERE. Committed for Cyber review before it is ever scheduled on the Mini.
#
# Usage:   collect.sh [OUTPUT_DIR]
# Default: OUTPUT_DIR = $MINI_CONTROL_OUT, else ~/Claude/mini-control
#
# Reads: vm_stat, sysctl, top, ps, df -m, ioreg (GPU "Device Utilization %", no sudo, unlike powermetrics),
#        a GET to the local MLX server on 127.0.0.1:11435, the heavy lock at ~/Claude/locks/heavy,
#        the job queue listing in $MINI_CONTROL_QUEUE_DIR (default ~/Claude/queue), and screencapture.
# Needs: macOS tools plus python3 (for JSON). No third-party app or package.
set -u
umask 077

OUT="${1:-${MINI_CONTROL_OUT:-$HOME/Claude/mini-control}}"
QUEUE_DIR="${MINI_CONTROL_QUEUE_DIR:-$HOME/Claude/queue}"
LOCK="$HOME/Claude/locks/heavy"
MLX_PORT=11435

mkdir -p "$OUT" || exit 1
TMP="$OUT/.snapshot.$$.tmp"
trap 'mv -f "$TMP" "$OUT/.abandoned.$$" 2>/dev/null; mv -f "$OUT/.screen.$$.jpg" "$OUT/.abandoned-screen.$$" 2>/dev/null' EXIT

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
HOST="$(scutil --get LocalHostName 2>/dev/null || hostname 2>/dev/null || echo '')"

# ---- memory (vm_stat pages) ----
PAGE="$(sysctl -n hw.pagesize 2>/dev/null || echo 16384)"
TOTAL_BYTES="$(sysctl -n hw.memsize 2>/dev/null || echo '')"
VM="$(vm_stat 2>/dev/null || true)"
page_count() { printf '%s\n' "$VM" | awk -v k="$1" 'index($0, k) == 1 { gsub(/\./, "", $NF); print $NF; exit }'; }
FREE_P="$(page_count 'Pages free')"; INACT_P="$(page_count 'Pages inactive')"; SPEC_P="$(page_count 'Pages speculative')"
PURGE_P="$(page_count 'Pages purgeable')"; ACTIVE_P="$(page_count 'Pages active')"; WIRED_P="$(page_count 'Pages wired down')"
COMP_P="$(page_count 'Pages occupied by compressor')"
SWAP="$(sysctl -n vm.swapusage 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i == "used") { v = $(i+2); sub(/M$/, "", v); print v; exit } }')"
PRESSURE_RAW="$(sysctl -n kern.memorystatus_vm_pressure_level 2>/dev/null || echo '')"

# ---- cpu ----
CORES="$(sysctl -n hw.ncpu 2>/dev/null || echo '')"
CPU_IDLE="$(top -l 2 -n 0 -s 1 2>/dev/null | awk '/CPU usage/ { v = $7 } END { sub(/%/, "", v); print v }')"
LOAD1="$(sysctl -n vm.loadavg 2>/dev/null | awk '{ print $2 }')"

# ---- gpu (ioreg, no sudo) ----
GPU="$(ioreg -r -d 1 -c IOAccelerator 2>/dev/null | awk '/"Device Utilization %"=/ { sub(/.*"Device Utilization %"=/, ""); match($0, /^[0-9.]+/); if (RSTART) print substr($0, 1, RLENGTH); exit }')"

# ---- disk ----
DISK_VOL=/System/Volumes/Data
[ -d "$DISK_VOL" ] || DISK_VOL=/
DISK_LINE="$(df -m "$DISK_VOL" 2>/dev/null | awk 'NR == 2 { print $2, $4 }')"

# ---- model: which local model server is listening, and its speed ----
LOADED=""; REACHABLE=false; TPS=""; TPS_SRC=""
PS_MODELS="$(ps -axo command= 2>/dev/null || true)"
if printf '%s\n' "$PS_MODELS" | grep -qi 'gemma-4'; then LOADED="gemma-4-26b-a4b"; fi
if [ -z "$LOADED" ] && printf '%s\n' "$PS_MODELS" | grep -qi 'qwen3-coder'; then LOADED="qwen3-coder"; fi
MODELS_JSON="$(curl -s --noproxy '*' -m 2 "http://127.0.0.1:$MLX_PORT/v1/models" 2>/dev/null || true)"
if [ -n "$MODELS_JSON" ]; then
  REACHABLE=true
  if [ -z "$LOADED" ]; then
    if printf '%s' "$MODELS_JSON" | grep -qi 'gemma-4'; then LOADED="gemma-4-26b-a4b";
    elif printf '%s' "$MODELS_JSON" | grep -qi 'qwen'; then LOADED="qwen3-coder"; fi
  fi
fi
# Tokens per second: only if the server publishes a Prometheus-style metric. Otherwise left empty (null).
METRICS="$(curl -s --noproxy '*' -m 2 "http://127.0.0.1:$MLX_PORT/metrics" 2>/dev/null || true)"
if [ -n "$METRICS" ]; then
  TPS="$(printf '%s\n' "$METRICS" | awk '/tokens_per_second/ && $1 !~ /^#/ { print $NF; exit }')"
  [ -n "$TPS" ] && TPS_SRC="server metrics"
fi

# ---- heavy lock (take-heavy.sh / release-heavy.sh use ~/Claude/locks/heavy) ----
LOCK_HELD=false; LOCK_HOLDER=""; LOCK_SINCE=""
if [ -e "$LOCK" ]; then
  LOCK_HELD=true
  if [ -d "$LOCK" ]; then
    LOCK_HOLDER="$(cat "$LOCK/owner" 2>/dev/null | head -c 80 || true)"
  else
    LOCK_HOLDER="$(head -c 80 "$LOCK" 2>/dev/null || true)"
  fi
  LOCK_SINCE="$(stat -f %m "$LOCK" 2>/dev/null || true)"
fi

# ---- job queue: names only, from a directory listing ----
QUEUE_LIST=""
if [ -d "$QUEUE_DIR" ]; then
  QUEUE_LIST="$(ls -1 "$QUEUE_DIR" 2>/dev/null | head -20 || true)"
fi

# ---- screen: capture, then downscale to a JPEG so the phone loads it quickly ----
SCREEN_TMP="$OUT/.screen.$$.jpg"
SCREEN_OK=false; SCREEN_AT=""
if [ "${MINI_CONTROL_SCREEN:-1}" = "1" ] && command -v screencapture >/dev/null 2>&1; then
  if screencapture -x -t jpg "$SCREEN_TMP" >/dev/null 2>&1 && [ -s "$SCREEN_TMP" ]; then
    sips -Z 1280 -s format jpeg -s formatOptions 60 "$SCREEN_TMP" >/dev/null 2>&1 || true
    SCREEN_OK=true; SCREEN_AT="$NOW"
  fi
fi

export MC_NOW="$NOW" MC_HOST="$HOST" MC_PAGE="$PAGE" MC_TOTAL="$TOTAL_BYTES" MC_FREE="$FREE_P" MC_INACT="$INACT_P" \
  MC_SPEC="$SPEC_P" MC_PURGE="$PURGE_P" MC_ACTIVE="$ACTIVE_P" MC_WIRED="$WIRED_P" MC_COMP="$COMP_P" MC_SWAP="$SWAP" \
  MC_PRESSURE="$PRESSURE_RAW" MC_CORES="$CORES" MC_IDLE="$CPU_IDLE" MC_LOAD1="$LOAD1" MC_GPU="$GPU" MC_DISK="$DISK_LINE" MC_DISK_VOL="$DISK_VOL" \
  MC_LOADED="$LOADED" MC_REACH="$REACHABLE" MC_TPS="$TPS" MC_TPS_SRC="$TPS_SRC" MC_LOCK="$LOCK_HELD" \
  MC_LOCK_HOLDER="$LOCK_HOLDER" MC_LOCK_SINCE="$LOCK_SINCE" MC_QUEUE="$QUEUE_LIST" MC_SCREEN="$SCREEN_OK" MC_SCREEN_AT="$SCREEN_AT"

python3 - "$TMP" <<'PY'
import json, os, sys, datetime

def f(name):
    v = os.environ.get(name, "").strip()
    try:
        return float(v) if v != "" else None
    except ValueError:
        return None

def mib_pages(pages, page):
    return None if pages is None or page is None else round(pages * page / 1048576)

page = f("MC_PAGE")
total = f("MC_TOTAL")
free, inact, spec, purge = f("MC_FREE"), f("MC_INACT"), f("MC_SPEC"), f("MC_PURGE")
active, wired, comp = f("MC_ACTIVE"), f("MC_WIRED"), f("MC_COMP")
avail_pages = None if free is None else free + (inact or 0) + (spec or 0)
used_pages = None if active is None else active + (wired or 0) + (comp or 0)
pressure = {1.0: "normal", 2.0: "warn", 4.0: "critical"}.get(f("MC_PRESSURE"))
idle = f("MC_IDLE")
disk = os.environ.get("MC_DISK", "").split()
queue = [q for q in os.environ.get("MC_QUEUE", "").splitlines() if q.strip()]

snap = {
    "schema": "fel.mini-control.snapshot",
    "version": 1,
    "capturedAt": os.environ["MC_NOW"],
    "sample": False,
    "host": {"name": os.environ.get("MC_HOST") or None},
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
        "volume": os.environ.get("MC_DISK_VOL") or "/",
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
        "queued": len(queue) if queue or os.path.isdir(os.environ.get("MINI_CONTROL_QUEUE_DIR", os.path.expanduser("~/Claude/queue"))) else None,
        "items": [{"name": q[:80], "state": "queued", "since": None} for q in queue],
    },
    "heavyLock": {
        "held": os.environ.get("MC_LOCK") == "true",
        "holder": os.environ.get("MC_LOCK_HOLDER") or None,
        "since": datetime.datetime.fromtimestamp(f("MC_LOCK_SINCE"), datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if f("MC_LOCK_SINCE") is not None else None,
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

if [ -s "$TMP" ]; then
  chmod 600 "$TMP"
  mv -f "$TMP" "$OUT/snapshot.json"
fi
if [ "$SCREEN_OK" = true ] && [ -s "$SCREEN_TMP" ]; then
  chmod 600 "$SCREEN_TMP"
  mv -f "$SCREEN_TMP" "$OUT/screen.jpg"
fi
trap - EXIT
exit 0
