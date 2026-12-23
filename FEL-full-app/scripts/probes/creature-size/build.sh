#!/bin/bash
# CREATURE-SIZE (lane/creature-size, 2026-12-23): every static page this lane pictures and measures, built BEFORE a gate hold:
#   /home/user/wt/cpu-run.sh 900 bash scripts/probes/creature-size/build.sh <site>
#   story.js + play/adventure/   the story (adv-phone's phone-rig.mts JOB=bundle)     zone.html, garden.html   the Coast, the Sanctuary
#   perf.html?mode=<id>          a registry mode (the yard `adventure`, `adventure_br`)   gallery.html   one body on a stage (models-audit)
# Run it on the tree before a change and after it, into two folders, and the two sides are the two builds.
set -eu
cd "$(dirname "$0")/../../.."
SITE=$1; mkdir -p "$SITE"
OUT="$SITE/.o" JOB=bundle SITE="$SITE" npx tsx scripts/probes/adv-phone/phone-rig.mts; rm -rf "$SITE/.o"
[ -f "$SITE/story.js" ] || { echo "no story.js"; exit 4; }
node scripts/probes/sanctuary-finish/build.mjs "$SITE"
ENTRY=perf-entry.mjs node scripts/probes/hoops-gap/build.mjs "$SITE" perf
node -e '
const path = require("path"), fs = require("fs"), site = process.argv[1], app = process.cwd();
require("esbuild").build({ absWorkingDir: app, entryPoints: [path.join(app, "scripts/probes/models-audit/gallery-entry.ts")], bundle: true, minify: true, format: "iife", platform: "browser", target: "es2020",
  tsconfig: path.join(app, "tsconfig.json"), define: { "process.env.NODE_ENV": "\"production\"" }, banner: { js: "window.process=window.process||{env:{NODE_ENV:\"production\"}};" },
  loader: { ".glb": "dataurl", ".png": "dataurl", ".jpg": "dataurl", ".wasm": "dataurl" }, logLevel: "error", outfile: path.join(site, "gallery.js") })
  .then(() => fs.writeFileSync(path.join(site, "gallery.html"), "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id=\"c\"></canvas><script src=\"gallery.js\"></script></body></html>"));
' "$SITE"
ls -la "$SITE"
