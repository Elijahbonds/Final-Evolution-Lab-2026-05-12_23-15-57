import { describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSnapshot } from './schema';

const script = join(__dirname, '..', '..', '..', 'scripts', 'mini-control', 'collect.sh');

// Runs the collector only in a temporary HOME. Every external measurement, model request and screen command is a stub.
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'mini-control-collector-'));
  const home = join(root, 'home');
  const bin = join(root, 'bin');
  const out = join(home, 'Claude', 'mini-control');
  mkdirSync(out, { recursive: true });
  mkdirSync(bin);
  const stub = (name: string, body: string) => {
    writeFileSync(join(bin, name), '#!/bin/bash\n' + body + '\n');
    chmodSync(join(bin, name), 0o755);
  };
  for (const name of ['sysctl', 'vm_stat', 'top', 'ioreg']) stub(name, 'exit 1');
  for (const name of ['ps', 'scutil']) stub(name, 'echo forbidden >> "$HOME/forbidden"; exit 1');
  stub('df', 'echo "Filesystem 1M-blocks Used Available"; echo "/dev/sample 1000 100 900"');
  stub('curl', [
    'case "$*" in',
    '  */v1/models*) echo \'{"data":[{"id":"mlx-community/gemma-4-26b-a4b"}]}\' ;;',
    '  *) exit 1 ;;',
    'esac',
  ].join('\n'));
  stub('screencapture', [
    'echo capture >> "$HOME/captures"',
    '[ "$STUB_CAPTURE_FAIL" = 1 ] && exit 1',
    'for last; do :; done',
    'printf "fake jpeg data" > "$last"',
  ].join('\n'));
  stub('sips', 'exit 0');
  stub('osascript', 'echo notice >> "$HOME/notifications"; [ -f "$HOME/notification-fails" ] && exit 1; exit 0');
  stub('sleep', 'echo "$1" >> "$HOME/sleeps"; exec /bin/sleep 0.2');
  const run = (extra: Record<string, string> = {}, args: string[] = []) => spawnSync('/bin/bash', [script, ...args], {
    encoding: 'utf8',
    env: { PATH: bin + ':/usr/bin:/bin', HOME: home, NODE_ENV: 'test', STUB_CAPTURE_FAIL: '0', ...extra } as NodeJS.ProcessEnv,
    timeout: 15000,
  });
  const snap = () => JSON.parse(readFileSync(join(out, 'snapshot.json'), 'utf8'));
  const start = (extra: Record<string, string> = {}) => {
    const child = spawn('/bin/bash', [script, '--loop'], {
      detached: true,
      stdio: 'ignore',
      env: { PATH: bin + ':/usr/bin:/bin', HOME: home, NODE_ENV: 'test', STUB_CAPTURE_FAIL: '0', ...extra } as NodeJS.ProcessEnv,
    });
    const exited = new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));
    let done = false;
    void exited.then(() => { done = true; });
    const stop = async () => {
      if (!done) {
        child.kill('SIGTERM');
        await Promise.race([exited, delay(3000)]);
      }
      if (!done && child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already stopped */ }
        await exited;
      }
      return exited;
    };
    return { child, stop };
  };
  return { root, home, out, run, snap, start };
}

const linux = process.platform === 'linux';

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
async function until(check: () => boolean): Promise<void> {
  const end = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for collector');
    await delay(40);
  }
}
const count = (file: string) => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0;

describe('Mini Control collector', () => {
  it('passes a bash syntax check and reads no process command lines', () => {
    const r = spawnSync('/bin/bash', ['-n', script], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    const text = readFileSync(script, 'utf8');
    expect(text).toContain('set -euo pipefail');
    expect(text).not.toMatch(/\bps\s+-/);
    expect(text).not.toContain('.abandoned.$$');
  });

  it.runIf(linux)('defaults capture off, removes old frames and leftovers, and sanitizes labels', () => {
    const b = sandbox();
    mkdirSync(join(b.home, 'Claude', 'queue'));
    writeFileSync(join(b.home, 'Claude', 'queue', 'a-build'), '');
    writeFileSync(join(b.home, 'Claude', 'queue', 'b private name'), '');
    mkdirSync(join(b.home, 'Claude', 'locks', 'heavy'), { recursive: true });
    writeFileSync(join(b.home, 'Claude', 'locks', 'heavy', 'owner'), 'private holder\n');
    writeFileSync(join(b.out, 'screen.jpg'), 'old frame');
    writeFileSync(join(b.out, '.abandoned.12'), 'old data');
    writeFileSync(join(b.out, '.abandoned-screen.12'), 'old image');
    writeFileSync(join(b.out, '.collect-screen.old'), 'old image');
    chmodSync(b.out, 0o755);
    writeFileSync(join(b.out, 'viewer-heartbeat'), '');

    const elsewhere = join(b.root, 'elsewhere');
    const r = b.run({ MINI_CONTROL_OUT: elsewhere });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(existsSync(elsewhere)).toBe(false);
    expect(statSync(b.out).mode & 0o777).toBe(0o700);
    expect(readdirSync(b.out).sort()).toEqual(['snapshot.json', 'viewer-heartbeat']);
    const snap = b.snap();
    expect(parseSnapshot(snap)).not.toBeNull();
    expect(snap.screen.available).toBe(false);
    expect(snap.host.name).toBe('Mac Mini');
    expect(['Data volume', 'System']).toContain(snap.disk.volume);
    expect(snap.jobs.items.map((j: { name: string }) => j.name)).toEqual(['build', 'job 2']);
    expect(snap.heavyLock.holder).toBe('held');
    expect(snap.model.loaded).toBe('gemma-4-26b-a4b');
    expect(existsSync(join(b.home, 'captures'))).toBe(false);
    expect(existsSync(join(b.home, 'forbidden'))).toBe(false);
  });

  it.runIf(linux)('a single run collects statistics without capturing and removes an old frame', () => {
    const b = sandbox();
    writeFileSync(join(b.out, 'viewer-heartbeat'), '');
    writeFileSync(join(b.out, 'screen.jpg'), 'old frame');
    expect(b.run({ MINI_CONTROL_SCREEN: '1' }).status).toBe(0);
    expect(existsSync(join(b.out, 'screen.jpg'))).toBe(false);
    expect(existsSync(join(b.home, 'captures'))).toBe(false);
    expect(existsSync(join(b.home, 'notifications'))).toBe(false);
    expect(b.snap().screen.available).toBe(false);
  });

  it.runIf(linux)('loop does not capture or notify when capture is off by default', async () => {
    const b = sandbox();
    writeFileSync(join(b.out, 'viewer-heartbeat'), '');
    const loop = b.start();
    try {
      await until(() => count(join(b.home, 'sleeps')) >= 2);
      expect(b.snap().screen.available).toBe(false);
      expect(existsSync(join(b.home, 'captures'))).toBe(false);
      expect(existsSync(join(b.home, 'notifications'))).toBe(false);
      expect(readFileSync(join(b.home, 'sleeps'), 'utf8').split('\n')[0]).toMatch(/^[1-5]$/);
    } finally {
      await loop.stop();
    }
  });

  it.runIf(linux)('loop notifies once per viewing session, captures only for a fresh viewer, and deletes the frame on stop', async () => {
    const b = sandbox();
    const frame = join(b.out, 'screen.jpg');
    const beat = join(b.out, 'viewer-heartbeat');
    const sleeps = join(b.home, 'sleeps');
    const captures = join(b.home, 'captures');
    const notes = join(b.home, 'notifications');
    const cycles = async (n: number) => {
      const target = count(sleeps) + n;
      await until(() => count(sleeps) >= target);
    };
    const loop = b.start({ MINI_CONTROL_SCREEN: '1' });
    try {
      await cycles(2);
      expect(existsSync(frame)).toBe(false);
      expect(existsSync(captures)).toBe(false);
      expect(existsSync(notes)).toBe(false);

      writeFileSync(beat, '');
      await until(() => count(captures) >= 3 && existsSync(frame));
      expect(count(notes)).toBe(1);
      expect(statSync(frame).mode & 0o777).toBe(0o600);

      // A second collector cannot start and must not remove the running collector's frame.
      expect(b.run().status).not.toBe(0);
      expect(existsSync(frame)).toBe(true);

      const old = new Date(Date.now() - 30000);
      utimesSync(beat, old, old);
      await cycles(2);
      await until(() => !existsSync(frame));

      utimesSync(beat, new Date(), new Date());
      await until(() => count(notes) === 2 && existsSync(frame));
    } finally {
      await loop.stop();
    }
    expect(existsSync(frame)).toBe(false);
    expect(readdirSync(b.out).filter((n) => n.startsWith('.collect'))).toEqual([]);
  });

  it.runIf(linux)('loop does not capture if the notification fails, and removes frames after a failed capture', async () => {
    const b = sandbox();
    const frame = join(b.out, 'screen.jpg');
    writeFileSync(join(b.out, 'viewer-heartbeat'), '');
    writeFileSync(join(b.home, 'notification-fails'), '');
    const loop = b.start({ MINI_CONTROL_SCREEN: '1' });
    try {
      await until(() => count(join(b.home, 'notifications')) >= 1);
      await delay(250);
      expect(existsSync(join(b.home, 'captures'))).toBe(false);
      expect(existsSync(frame)).toBe(false);
    } finally {
      await loop.stop();
    }

    const c = sandbox();
    writeFileSync(join(c.out, 'viewer-heartbeat'), '');
    writeFileSync(join(c.out, 'screen.jpg'), 'old frame');
    const failed = c.start({ MINI_CONTROL_SCREEN: '1', STUB_CAPTURE_FAIL: '1' });
    try {
      await until(() => count(join(c.home, 'captures')) >= 1 && count(join(c.home, 'sleeps')) >= 1);
      expect(existsSync(join(c.out, 'screen.jpg'))).toBe(false);
      expect(c.snap().screen.available).toBe(false);
    } finally {
      await failed.stop();
    }
  });

  for (const scenario of ['repeated failed conversions', 'viewer leaves during conversion'] as const) {
    it.runIf(linux)('removes temporary captures after every cycle: ' + scenario, async () => {
      const b = sandbox();
      const heartbeat = join(b.out, 'viewer-heartbeat');
      writeFileSync(heartbeat, '');
      const override = (name: string, lines: string[]) => {
        writeFileSync(join(b.root, 'bin', name), ['#!/bin/bash', ...lines, ''].join('\n'));
        chmodSync(join(b.root, 'bin', name), 0o755);
      };
      override('sips', scenario === 'repeated failed conversions'
        ? ['echo conversion >> "$HOME/conversions"', 'exit 1']
        : [
            'echo conversion >> "$HOME/conversions"',
            'touch -t 200001010000 "$HOME/Claude/mini-control/viewer-heartbeat"',
            'exit 0',
          ]);
      // Record the directory at the end of each cycle, while the collector is still running.
      override('sleep', [
        'out="$HOME/Claude/mini-control"',
        'left=$(find "$out" -maxdepth 1 -name ".collect-*" | wc -l | tr -d " ")',
        'frame=0; [ -e "$out/screen.jpg" ] && frame=1',
        'echo "$left $frame" >> "$HOME/cycles"',
        '[ "$STUB_EXPIRE_VIEWER" = 1 ] && touch "$HOME/Claude/mini-control/viewer-heartbeat"',
        'exec /bin/sleep 0.2',
      ]);
      const loop = b.start({ MINI_CONTROL_SCREEN: '1', STUB_EXPIRE_VIEWER: scenario === 'viewer leaves during conversion' ? '1' : '0' });
      try {
        await until(() => count(join(b.home, 'cycles')) >= 3);
        expect(count(join(b.home, 'conversions'))).toBeGreaterThanOrEqual(3);
        const cycles = readFileSync(join(b.home, 'cycles'), 'utf8').trim().split('\n');
        for (const cycle of cycles) expect(cycle).toBe('0 0');
        expect(b.snap().screen.available).toBe(false);
      } finally {
        await loop.stop();
      }
      expect(readdirSync(b.out).filter((name) => name.startsWith('.collect-'))).toEqual([]);
    });
  }

  it.runIf(linux)('refuses arguments and symbolic links, and does not read a linked lock holder', () => {
    const b = sandbox();
    expect(b.run({}, [join(b.root, 'other')]).status).not.toBe(0);
    expect(existsSync(join(b.root, 'other'))).toBe(false);

    const secret = join(b.root, 'private');
    writeFileSync(secret, 'private-label');
    symlinkSync(secret, join(b.out, 'screen.jpg'));
    expect(b.run().status).not.toBe(0);
    expect(readFileSync(secret, 'utf8')).toBe('private-label');

    const c = sandbox();
    mkdirSync(join(c.home, 'Claude', 'locks'));
    symlinkSync(secret, join(c.home, 'Claude', 'locks', 'heavy'));
    expect(c.run().status).toBe(0);
    expect(c.snap().heavyLock.holder).toBe('held');

    const home = join(c.root, 'linked-home');
    mkdirSync(join(home, 'Claude'), { recursive: true });
    const d = sandbox();
    symlinkSync(d.out, join(home, 'Claude', 'mini-control'));
    expect(c.run({ HOME: home }).status).not.toBe(0);
    expect(existsSync(join(d.out, 'snapshot.json'))).toBe(false);
  });
});
