// NIGHTLY-CLIPS-1 — play ONE FEL mode on localhost on a fixed seed and save 10 s clips to the 500 GB drive.
//
//   # 1. a dev server on a free port that is NOT :3000 (AM's /try owns that one); stop it when you are done:
//   npx next dev -p 3107
//   # 2. the run (the switch is OFF unless set):
//   FEL_NIGHTLY_CLIPS_ENABLED=1 npm run nightly:clips
//
// Clips land in "/Volumes/500GB HDD/FEL/nightly-clips/<YYYY-MM-DD>/" as .webm, with a manifest.json beside them.
// Never uploaded or posted, never scheduled (no launchd/cron/routine ships with this), never written to the internal
// disk: a missing drive exits 3 with a message — there is no fallback path. Env knobs and the exit codes are
// documented in nightlyClips.mts. Heavy job (dev server + browser): hold ~/Claude/locks/take-heavy.sh first.
//
// Recording: Playwright's recordVideo needs playwright's own ffmpeg build, which this machine does not have (and the
// brief forbids downloading browsers). So the clip is recorded INSIDE the page — canvas.captureStream() into a
// MediaRecorder (VP9/VP8 webm), streamed back to this process in 1 s chunks and appended straight to the file on the
// drive. The 3D canvas is what gets recorded; DOM overlays (HUD, scoreboard) are not part of the canvas.
import { chromium, type Page } from 'playwright-core';
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, realpathSync, statSync, statfsSync, unlinkSync, writeSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join } from 'node:path';
import {
  EXIT, HDD_ROOT, assertUnderHdd, assertVolumeReady, buildPlan, chromeLaunchEnv, clipFileName, fdIsOnHdd,
  isAllowedNavUrl, isSeparateVolume, localTime, mkdirOnHdd, prepareOutDir, seededRandomInitScript, unlinkPartialClip,
  type ClipConfig, type VolumeIo,
} from './nightlyClips.mts';

const MIN_FREE_BYTES = 2 * 1024 ** 3;   // the drive needs 2 GiB free before a run starts
const WARMUP_MS = 3000;
const FPS = 30;
const BITS_PER_SECOND = 6_000_000;

function die(code: number, message: string): never {
  process.stderr.write(`[nightly-clips] ${message}\n`);
  process.exit(code);
}
const say = (m: string) => process.stdout.write(`[nightly-clips] ${m}\n`);

const plan = buildPlan(process.env);
if (!plan.run) {
  (plan.exit === 0 ? process.stdout : process.stderr).write(`[nightly-clips] ${plan.message}\n`);
  process.exit(plan.exit);
}
const cfg: ClipConfig = plan.config;

// ---- 1. the drive must be a real, separate, mounted volume — checked BEFORE anything is created ----------------------
function checkDrive(): void {
  let hdd: ReturnType<typeof statSync>;
  try { hdd = statSync(HDD_ROOT); } catch { die(EXIT.driveMissing, `the 500 GB drive is not mounted (${HDD_ROOT} does not exist). Plug it in and re-run; clips are never written to the internal disk.`); }
  if (!hdd.isDirectory()) die(EXIT.driveMissing, `${HDD_ROOT} is not a directory; refusing to run.`);
  if (!isSeparateVolume(statSync('/').dev, hdd.dev)) die(EXIT.driveMissing, `${HDD_ROOT} is on the same disk as / (a stray folder, not the drive); refusing to run.`);
  const fs = statfsSync(HDD_ROOT);
  if (fs.bavail * fs.bsize < MIN_FREE_BYTES) die(EXIT.driveMissing, `the drive has under 2 GiB free (${Math.floor((fs.bavail * fs.bsize) / 1024 ** 2)} MiB); refusing to run.`);
}
checkDrive();

const volumeIo: VolumeIo & { mkdir: (d: string) => void; unlink: (p: string) => void } = {
  rootDev: statSync('/').dev,
  hddRoot: HDD_ROOT,
  exists: existsSync,
  statDev: (p) => statSync(p).dev,
  realpath: realpathSync,
  mkdir: (d) => mkdirSync(d, { recursive: true }),
  unlink: unlinkSync,
};
const hddDev = () => statSync(HDD_ROOT).dev;

/** open a new file on the drive (wx, never overwrite); fstat the fd and refuse if it is not still the HDD */
function openClipOnHdd(file: string): number {
  const abs = assertVolumeReady(file, volumeIo);
  const fd = openSync(abs, 'wx');
  try {
    if (!fdIsOnHdd(fstatSync(fd).dev, volumeIo.rootDev, hddDev())) {
      closeSync(fd);
      try { unlinkPartialClip(abs, volumeIo); } catch { /* don't leave a boot-disk file if we can help it; unlink refused if off-drive */ }
      throw new Error(`open landed off the 500 GB drive: ${abs}`);
    }
  } catch (e) {
    if ((e as Error).message.startsWith('open landed')) throw e;
    try { closeSync(fd); } catch { /* */ }
    throw e;
  }
  return fd;
}

/** write a new file (thumbnail / manifest) only after the same volume + realpath + fd-device checks */
function writeFileOnHdd(file: string, data: Buffer | string): void {
  const abs = assertVolumeReady(file, volumeIo);
  const fd = openSync(abs, 'wx');
  try {
    if (!fdIsOnHdd(fstatSync(fd).dev, volumeIo.rootDev, hddDev())) throw new Error(`write landed off the 500 GB drive: ${abs}`);
    writeSync(fd, Buffer.isBuffer(data) ? data : Buffer.from(data));
    closeSync(fd);
  } catch (e) {
    try { closeSync(fd); } catch { /* */ }
    try { unlinkPartialClip(abs, volumeIo); } catch { /* */ }
    throw e;
  }
}

// ---- 2. Chrome, then a live dev server, THEN the dated folder (a no-server exit must not leave one behind) ----------
let ready: Awaited<ReturnType<typeof prepareOutDir>>;
try {
  ready = await prepareOutDir(cfg, {
    chromeExists: existsSync,
    serverAnswers: (p) => new Promise((ok) => {
      const s = createConnection({ host: '127.0.0.1', port: p }, () => { s.destroy(); ok(true); });
      s.setTimeout(4000, () => { s.destroy(); ok(false); });
      s.on('error', () => { s.destroy(); ok(false); });
    }),
    mkdir: (dir) => { mkdirOnHdd(dir, volumeIo); },
    realpath: realpathSync,
  });
} catch (e) {
  die(EXIT.driveMissing, (e as Error).message);
}
if (!ready.ok) die(ready.exit, ready.message);

const GL_ARGS = ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({
  executablePath: cfg.chrome,
  headless: true,
  env: chromeLaunchEnv(),
  args: [...GL_ARGS, '--autoplay-policy=no-user-gesture-required'],
}).catch((e: Error) => die(EXIT.noBrowser, `could not launch Chrome: ${e.message.split('\n')[0]}`));
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

let fd = -1;
let partial = '';   // the clip being written; removed again if the run fails mid-clip or on SIGINT
function cleanupPartial(): void {
  if (fd >= 0) { try { closeSync(fd); } catch { /* already closed */ } fd = -1; }
  if (partial) {
    try { unlinkPartialClip(partial, volumeIo); } catch { /* best effort: only ever this run's own half-written clip, and only if it is still on the drive */ }
    partial = '';
  }
}
process.on('SIGINT', () => { cleanupPartial(); void browser.close().finally(() => process.exit(130)); });

// F1: abort any request or navigation that is not http://localhost|127.0.0.1 at BASE_URL's port (including :3000)
function installOriginLock(p: Page, baseUrl: string): void {
  p.context().route('**/*', (route) => {
    const url = route.request().url();
    if (isAllowedNavUrl(url, baseUrl)) return route.continue();
    process.stderr.write(`[nightly-clips] blocked off-origin request: ${url}\n`);
    return route.abort('blockedbyclient');
  });
  p.on('framenavigated', (frame) => {
    if (frame !== p.mainFrame()) return;
    const url = frame.url();
    if (isAllowedNavUrl(url, baseUrl)) return;
    process.stderr.write(`[nightly-clips] blocked off-origin navigation: ${url}\n`);
    cleanupPartial();
    void browser.close().finally(() => die(EXIT.navLocked, `page left the allowed origin (${baseUrl}); was ${url}`));
  });
}
installOriginLock(page, cfg.baseUrl);

const logs: string[] = [];
let playing = false;
page.on('console', (m) => {
  const t = m.text();
  if (/FEL-READY\] \w+ → playing/.test(t)) playing = true;
  if (m.type() === 'error') logs.push(t.slice(0, 160));
});
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message.slice(0, 160)}`));
// tsx (esbuild keepNames) wraps the functions we hand to page.evaluate in a __name() helper that does not exist in the page
const NAME_SHIM = 'window.__name = window.__name || ((f) => f);';
await page.addInitScript(NAME_SHIM);
await page.addInitScript(seededRandomInitScript(cfg.seed));

type ClipResult = { file: string; bytes: number; recordedMs: number; rafFps: number; probedDurationSec: number | null; midFrameLuma?: number; midFrameStd?: number; blankFrame?: boolean; thumbnail?: string };
const clips: ClipResult[] = [];
let exitCode: number = EXIT.ok;
let stopDrive = false;
try {
  await page.goto(cfg.url, { waitUntil: 'domcontentloaded', timeout: 240_000 });
  if (!isAllowedNavUrl(page.url(), cfg.baseUrl)) die(EXIT.navLocked, `page left the allowed origin (${cfg.baseUrl}); was ${page.url()}`);
  await page.waitForSelector('canvas', { timeout: 240_000 });
  await page.waitForTimeout(2500);
  // Press START only at an actual gate: START is a TOGGLE, and pressing it while playing pauses the mode.
  const head = async () => ((await page.evaluate<string>('document.body.innerText')).split('\n')[0] ?? '');
  const body = await page.evaluate<string>('document.body.innerText');
  if (/TAP TO START/i.test(body)) await page.getByText(/TAP TO START/i).first().click({ force: true }).catch(() => {});
  else if (/·\s*(ready|loading)/i.test(await head())) await page.getByText(/^START$/).first().click({ force: true }).catch(() => {});
  await page.evaluate('document.activeElement && document.activeElement.blur()');
  for (let i = 0; i < 40 && !playing; i++) await page.waitForTimeout(500);   // best effort; the mode may not log the line
  say(`mode ${cfg.mode} loaded at ${cfg.url} (seed ${cfg.seed}); the "playing" console line is recorded in the manifest as sawPlayingLine`);

  // scripted drive, same verbs as scripts/capture-mode-play.mts: run at the foe, charge-and-release a shot, repeat
  const drive = (async () => {
    for (let rep = 0; !stopDrive; rep++) {
      const lean = rep % 2 === 0 ? 'a' : 'd';
      await page.keyboard.down('w'); await page.keyboard.down(lean);
      await page.waitForTimeout(900);
      await page.keyboard.up(lean); await page.keyboard.up('w');
      if (stopDrive) break;
      await page.keyboard.down(' '); await page.waitForTimeout(390); await page.keyboard.up(' ');
      await page.waitForTimeout(1400);
    }
  })().catch(() => {});
  await page.waitForTimeout(WARMUP_MS);

  // ---- 3. record N clips of S seconds straight onto the drive ------------------------------------------------------
  const runTime = localTime(new Date());
  await page.exposeFunction('__nightlyChunk', (b64: string) => { appendFileSync(fd, Buffer.from(b64, 'base64')); });
  for (let i = 0; i < cfg.clipCount; i++) {
    const name = clipFileName(cfg.mode, cfg.seed, runTime, i, cfg.clipSeconds);
    const file = assertVolumeReady(join(cfg.outDir, name), volumeIo);
    partial = file;
    fd = openClipOnHdd(file);
    const rec = await page.evaluate(async ({ ms, fps, bps }) => {
      const canvases = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height);
      const c = canvases[0];
      if (!c) throw new Error('no canvas to record');
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) throw new Error('MediaRecorder has no webm support');
      const stream = c.captureStream(fps);
      const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps });
      let chain: Promise<void> = Promise.resolve();
      mr.ondataavailable = (e) => {
        chain = chain.then(() => new Promise<void>((done, fail) => {
          const r = new FileReader();
          r.onload = () => { const s = String(r.result); (window as any).__nightlyChunk(s.slice(s.indexOf(',') + 1)).then(done, fail); };
          r.onerror = () => fail(r.error);
          r.readAsDataURL(e.data);
        }));
      };
      let frames = 0; let alive = true;
      const tick = () => { if (alive) { frames++; requestAnimationFrame(tick); } };
      requestAnimationFrame(tick);
      const started = performance.now();
      mr.start(1000);
      await new Promise((r) => setTimeout(r, ms));
      const stopped = new Promise<void>((r) => { mr.onstop = () => r(); });
      mr.stop();
      await stopped;
      await chain;
      alive = false;
      stream.getTracks().forEach((t) => t.stop());
      return { mime, rafFrames: frames, elapsedMs: performance.now() - started };
    }, { ms: cfg.clipSeconds * 1000, fps: FPS, bps: BITS_PER_SECOND });
    closeSync(fd); fd = -1; partial = '';
    const bytes = statSync(file).size;
    if (bytes < 10_000) throw new Error(`clip ${name} is only ${bytes} bytes — the canvas produced no frames`);
    clips.push({ file, bytes, recordedMs: Math.round(rec.elapsedMs), rafFps: Math.round((rec.rafFrames / (rec.elapsedMs / 1000)) * 10) / 10, probedDurationSec: null });
    say(`clip ${i + 1}/${cfg.clipCount}: ${file} (${(bytes / 1048576).toFixed(2)} MiB, ${(rec.elapsedMs / 1000).toFixed(1)} s, ${rec.mime}, page ${clips[i].rafFps} fps)`);
    await page.waitForTimeout(1500);
  }
  stopDrive = true;
  await drive;
} catch (e) {
  exitCode = EXIT.recordFailed;
  cleanupPartial();
  process.stderr.write(`[nightly-clips] recording failed: ${(e as Error).message}\n`);
} finally {
  stopDrive = true;
  // ---- 4. read each clip back in Chrome: its real duration (MediaRecorder webm has no duration header, so Chrome seeks to
  //         find it), one mid-clip still (a thumbnail beside the clip) and a blank-frame check ----------------------------
  await browser.close().catch(() => {});   // free the game browser first; the read-back uses its own short-lived one
  if (clips.length) {
    try {
      // file:// video taints a canvas unless local files share an origin — allowed here ONLY, in a browser that loads nothing but our own clips
      const probeBrowser = await chromium.launch({
        executablePath: cfg.chrome,
        headless: true,
        env: chromeLaunchEnv(),
        args: ['--allow-file-access-from-files'],
      });
      const probe = await probeBrowser.newPage();
      await probe.addInitScript(NAME_SHIM);
      for (const c of clips) {
        try {
          await probe.goto(`file://${encodeURI(c.file)}`, { waitUntil: 'load', timeout: 60_000 });
          const r = await probe.evaluate(async () => {
            const v = document.querySelector('video');
            if (!v) throw new Error('no video element');
            v.pause(); v.muted = true;
            if (v.readyState < 1) await new Promise((ok) => { v.onloadedmetadata = () => ok(null); });
            if (!Number.isFinite(v.duration)) {   // seek far past the end; Chrome then learns the real length (the last frame's time)
              v.currentTime = 1e6;
              for (let i = 0; i < 50 && !Number.isFinite(v.duration); i++) await new Promise((r) => setTimeout(r, 100));
            }
            if (!Number.isFinite(v.duration)) throw new Error('duration stayed unknown');
            const dur = v.duration;
            v.currentTime = dur / 2;
            await new Promise((ok) => { v.onseeked = () => ok(null); });
            const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360;
            const g = cv.getContext('2d')!; g.drawImage(v, 0, 0, 640, 360);
            const d = g.getImageData(0, 0, 640, 360).data;
            let sum = 0, sq = 0; const n = d.length / 4;
            for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sum += y; sq += y * y; }
            const mean = sum / n;
            return { dur: Math.round(dur * 100) / 100, mean: Math.round(mean * 10) / 10, std: Math.round(Math.sqrt(Math.max(0, sq / n - mean * mean)) * 10) / 10, png: cv.toDataURL('image/png') };
          });
          c.probedDurationSec = r.dur;
          c.midFrameLuma = r.mean; c.midFrameStd = r.std;
          c.blankFrame = r.std < 3;   // a flat frame (black / one colour) means the canvas recorded nothing useful
          c.thumbnail = c.file.replace(/\.webm$/, '.png');
          writeFileOnHdd(c.thumbnail, Buffer.from(r.png.slice(r.png.indexOf(',') + 1), 'base64'));
        } catch (e) { process.stderr.write(`[nightly-clips] could not read back ${c.file}: ${(e as Error).message.split('\n')[0]}\n`); }
      }
      await probeBrowser.close();
    } catch { /* the read-back is best effort */ }
  }
}

// ---- 5. manifest (on the drive, next to the clips) -----------------------------------------------------------------------
const manifest = { mode: cfg.mode, sawPlayingLine: playing, seed: cfg.seed, url: cfg.url, clipSeconds: cfg.clipSeconds, date: cfg.date, clips, pageErrors: logs.slice(0, 10), note: 'same seed, not bit-identical: frame and input timing vary' };
if (clips.length) writeFileOnHdd(join(cfg.outDir, `manifest-${localTime(new Date())}.json`), JSON.stringify(manifest, null, 2));
say(`${clips.length}/${cfg.clipCount} clips saved under ${cfg.outDir}; nothing was uploaded.`);
for (const c of clips) say(`  ${c.file}  ${c.bytes} bytes  probed duration ${c.probedDurationSec ?? 'n/a'} s${c.blankFrame ? '  WARNING: mid-clip frame is blank' : ''}`);
process.exit(clips.length === cfg.clipCount ? exitCode : exitCode || EXIT.recordFailed);
