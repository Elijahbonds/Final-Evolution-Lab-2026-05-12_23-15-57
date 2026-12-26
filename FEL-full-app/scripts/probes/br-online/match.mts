// lane/br-online PROBE: one whole battle royale over REAL websockets against a REAL local netd, six pages' worth of the app's own net code
// in this process (lib/net/br/attach.ts connectBr: exactly what the page builds, without the page). Real time: a match is about 3 minutes.
//
//   /home/user/wt/gate-run.sh 600 npx tsx scripts/probes/br-online/match.mts            the netd in this checkout, on :3984 (started and stopped here)
//   NETD=old ...                                                                        the netd before the party (what is deployed at the least)
//   LEAVE=30                                                                            the page that runs the match leaves after 30 s
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as attachNs from '../../../lib/net/br/attach';
import * as kitNs from '../../../lib/net/br/testkit';
import type { BrLink } from '../../../lib/net/br/attach';

const pick = <T,>(ns: unknown, k: string): T => ((ns as Record<string, unknown>)[k] ?? ((ns as { default?: Record<string, unknown> }).default ?? {})[k]) as T;
const connectBr = pick<typeof attachNs.connectBr>(attachNs, 'connectBr');
const brLinkLine = pick<typeof attachNs.brLinkLine>(attachNs, 'brLinkLine');
const thumbs = pick<typeof kitNs.thumbs>(kitNs, 'thumbs');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PORT = Number(process.env.NETD_PORT ?? 3984), URL_ = `ws://127.0.0.1:${PORT}`;
const OLD = process.env.NETD === 'old', LEAVE = Number(process.env.LEAVE ?? 0);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const oldFile = path.join(ROOT, 'server/netd/src/.probe-old-index.ts');
if (OLD) fs.writeFileSync(oldFile, execFileSync('git', ['show', '6c438074^:FEL-full-app/server/netd/src/index.ts'], { cwd: ROOT, encoding: 'utf8' }));
const netd = spawn(process.execPath, ['--import', path.join(ROOT, 'scripts/probes/hoops-online/ws-shim-register.mjs'), '--import', 'tsx', OLD ? 'src/.probe-old-index.ts' : 'src/index.ts'],
  { cwd: path.join(ROOT, 'server/netd'), env: { ...process.env, PORT: String(PORT), PARTY_TICKET_SECRET: 'rig-secret' }, stdio: 'inherit' });
const clean = (): void => { try { netd.kill(); } catch { /* gone */ } try { if (OLD) fs.unlinkSync(oldFile); } catch { /* none */ } };
process.on('exit', clean);
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { up = (await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok; } catch { /* not yet */ } if (!up) await sleep(250); }
if (!up) { console.log('netd did not start'); process.exit(1); }

const IDS = ['habc', 'net1', 'net2', 'net3', 'net4', 'net5'], room = `rig-${Date.now().toString(36)}`;
const links: BrLink[] = [];
for (const [i, id] of IDS.entries()) {
  const l = connectBr({ url: URL_, peer: id, room, phone: i === 2 || i === 5, expected: 6, name: `P${i + 1}`, onStatus: (s) => { if (s.kind === 'error' || s.kind === 'refused') console.log(id, JSON.stringify(s)); } });
  l.online.setLocalInput(thumbs(100 + i));
  l.online.setReady();
  links.push(l);
}
const t0 = performance.now(), sec = () => (performance.now() - t0) / 1000;
if (OLD) {
  await sleep(4000);
  for (const [i, l] of links.entries()) console.log(IDS[i], l.state(), l.online.phase, '·', brLinkLine(l.state()));
  const ok = links.every((l) => l.state() === 'server_old' && l.online.phase === 'gather');
  console.log(ok ? 'PASS every page says it needs a server update, and starts nothing' : 'FAIL');
  links.forEach((l) => l.dispose()); await sleep(300); process.exit(ok ? 0 : 1);
}
let last = performance.now(), slow = 0, playStart = 0, said = 0;
let live = [...links];
while (sec() < 420) {
  await sleep(8);
  const n = performance.now(), dt = (n - last) / 1000; last = n;
  if (dt > 0.05) slow++;
  for (const l of live) l.online.frame(Math.min(dt, 0.1));
  if (!playStart && live.every((l) => l.online.phase === 'play')) { playStart = sec(); console.log(`all six in the match after ${playStart.toFixed(1)} s, run by ${live[0].online.runner}`); }
  if (LEAVE && playStart && live.length === 6 && sec() - playStart > LEAVE) { const at = live.find((l) => l.online.running)!; console.log(`the running page (${at.online.selfId}) leaves at ${at.online.match.tSec.toFixed(1)} s of the match`); at.dispose(); live = live.filter((l) => l !== at); }
  if (sec() > said + 30) { said = sec(); console.log(`${said.toFixed(0)} s`, live.map((l) => `${l.online.selfId}${l.online.running ? '*' : ''} ${l.online.match.tSec.toFixed(1)}/${l.online.match.alive}`).join('  ')); }
  if (live.every((l) => l.online.phase === 'over')) break;
}
await sleep(500);
const res = (l: BrLink) => { const m = l.online.match; return JSON.stringify([m.winnerTeam, m.overAtSec === null ? null : Math.round(m.overAtSec * 100), m.fighters.map((f) => [f.status, f.place, f.outAtSec === null ? null : Math.round(f.outAtSec * 100), f.kos])]); };
const same = new Set(live.map(res)).size === 1, over = live.every((l) => l.online.phase === 'over');
const played = sec() - playStart;
for (const l of live) { const s = l.online.stats; console.log(l.online.selfId, l.online.running ? 'ran it' : 'played', `down ${(s.rx / 1000 / played).toFixed(1)} KB/s up ${(s.tx / 1000 / played).toFixed(1)} KB/s rtt ${l.rttMs()} ms corrections ${s.corrections} hard ${s.hard} asked ${s.needs} takeovers ${s.takeovers}`); }
console.log(res(live[0]));
console.log(`frames over 50 ms in this process: ${slow}; sim errors ${live.map((l) => l.online.match.errors.length).join(',')}`);
console.log(over && same ? `PASS ${live.length} pages, one result, ${played.toFixed(0)} s` : `FAIL over ${over} same ${same}`);
live.forEach((l) => l.dispose()); await sleep(300);
process.exit(over && same ? 0 : 1);
