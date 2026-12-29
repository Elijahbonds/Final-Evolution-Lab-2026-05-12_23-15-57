import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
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
  const run = (extra: Record<string, string> = {}, args: string[] = []) => spawnSync('/bin/bash', [script, ...args], {
    encoding: 'utf8',
    env: { PATH: bin + ':/usr/bin:/bin', HOME: home, NODE_ENV: 'test', STUB_CAPTURE_FAIL: '0', ...extra } as NodeJS.ProcessEnv,
    timeout: 15000,
  });
  const snap = () => JSON.parse(readFileSync(join(out, 'snapshot.json'), 'utf8'));
  return { root, home, out, run, snap };
}

const linux = process.platform === 'linux';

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
    expect(snap.jobs.items.map((j: { name: string }) => j.name)).toEqual(['a-build', 'job 2']);
    expect(snap.heavyLock.holder).toBe('held');
    expect(snap.model.loaded).toBe('gemma-4-26b-a4b');
    expect(existsSync(join(b.home, 'captures'))).toBe(false);
    expect(existsSync(join(b.home, 'forbidden'))).toBe(false);
  });

  it.runIf(linux)('captures only when enabled and the viewer heartbeat is fresh, and removes failed captures', () => {
    const b = sandbox();
    const on = { MINI_CONTROL_SCREEN: '1' };
    const frame = join(b.out, 'screen.jpg');
    const beat = join(b.out, 'viewer-heartbeat');

    expect(b.run(on).status).toBe(0);
    expect(existsSync(frame)).toBe(false);
    expect(existsSync(join(b.home, 'captures'))).toBe(false);

    writeFileSync(beat, '');
    expect(b.run(on).status).toBe(0);
    expect(existsSync(frame)).toBe(true);
    expect(b.snap().screen.available).toBe(true);
    expect(statSync(frame).mode & 0o777).toBe(0o600);

    expect(b.run({ ...on, STUB_CAPTURE_FAIL: '1' }).status).toBe(0);
    expect(existsSync(frame)).toBe(false);
    expect(b.snap().screen.available).toBe(false);

    expect(b.run(on).status).toBe(0);
    expect(existsSync(frame)).toBe(true);
    const old = new Date(Date.now() - 30000);
    utimesSync(beat, old, old);
    expect(b.run(on).status).toBe(0);
    expect(existsSync(frame)).toBe(false);

    utimesSync(beat, new Date(), new Date());
    expect(b.run(on).status).toBe(0);
    expect(b.run({ MINI_CONTROL_SCREEN: '0' }).status).toBe(0);
    expect(existsSync(frame)).toBe(false);
  });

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
