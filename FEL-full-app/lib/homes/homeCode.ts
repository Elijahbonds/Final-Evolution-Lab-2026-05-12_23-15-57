/**
 * HOMES: a home as a short line of text, to hand to somebody at the door (lane/homes-cities; `homes.visits`). A home of 200 parts and 50
 * things is about 30 kB as it is saved and about 2 kB here, so it fits one small frame of the party's own connection. Only places, turns,
 * colours and list numbers: nothing typed can travel, because nothing typed can be saved (doc.ts). Reading goes through `readBuild`,
 * the one reader that drops junk, so a line made by hand can hold nothing a home cannot. Pure.
 */
import { LIMITS, STEP, readBuild, type BuildDoc } from './doc';
import { PART_KINDS, THING_KINDS } from './catalog';

/** Kinds are sent by their place in the catalog, which only grows at the end: `VER` changes if that is ever not so. */
const VER = 'h1', ABC = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
export const HOME_CODE_MAX = 8000;
const one = (n: number): string => ABC[Math.max(0, Math.min(63, Math.round(n)))], two = (n: number): string => { const v = Math.max(0, Math.min(4095, Math.round(n))); return ABC[v >> 6] + ABC[v & 63]; };
const at1 = (s: string, i: number): number => ABC.indexOf(s[i] ?? ''), at2 = (s: string, i: number): number => { const a = at1(s, i), b = at1(s, i + 1); return a < 0 || b < 0 ? NaN : a * 64 + b; };
const three = (n: number): string => { const v = Math.max(0, Math.min(262143, Math.round(n))); return ABC[v >> 12] + ABC[(v >> 6) & 63] + ABC[v & 63]; }, at3 = (s: string, i: number): number => { const a = at1(s, i), b = at2(s, i + 1); return a < 0 || Number.isNaN(b) ? NaN : a * 4096 + b; };
const ROOFS = ['gable', 'hip', 'flat'] as const, MID = 2048;

export function homeCode(d: BuildDoc): string {
  const idx = new Map(d.items.map((i, n) => [i.id, n]));
  const head = [one(d.name[0]), one(d.name[1]), one(d.size[0]), one(d.size[1]), one(d.trim)].join('');
  const parts = d.parts.map((p) => one(PART_KINDS.indexOf(p.p)) + one(p.c[0]) + one(p.c[2]) + one(p.c[1] * 4 + p.t) + one(p.m) + one(p.col)).join('');
  const roofs = d.roofs.map((r) => one(ROOFS.indexOf(r.kind) * 2 + r.ax) + one(r.c[0]) + one(r.c[1]) + one(r.c[2]) + one(r.w) + one(r.d) + one(r.col)).join('');
  // a thing: two for its kind (there are more than 64), its place in steps, its height in millimetres
  const items = d.items.map((i) => two(THING_KINDS.indexOf(i.k)) + two(i.at[0] / STEP + MID) + two(i.at[2] / STEP + MID) + three(i.at[1] * 1000) + one(i.t) + one(i.col) + two(i.on ? (idx.get(i.on) ?? -1) + 1 : 0)).join('');
  return [VER, head, parts, roofs, items].join('.');
}
const cut = (s: string, n: number, max: number): string[] => { const out: string[] = []; for (let i = 0; i + n <= s.length && out.length < max; i += n) out.push(s.slice(i, i + n)); return out; };
/** The home a line stands for, or null. */
export function homeFromCode(code: unknown): BuildDoc | null {
  if (typeof code !== 'string' || code.length > HOME_CODE_MAX || !/^[\w.-]+$/.test(code)) return null;
  const [v, h, p, r, i, more] = code.split('.');
  if (v !== VER || h?.length !== 5 || p === undefined || r === undefined || i === undefined || more !== undefined) return null;
  const read = readBuild({
    kind: 'fel-build', v: 1, id: 'home.visit', template: 'blank', use: 'home', name: [at1(h, 0), at1(h, 1)], size: [at1(h, 2), at1(h, 3)], trim: at1(h, 4),
    parts: cut(p, 6, LIMITS.parts).map((q, n) => ({ id: `p.${n}`, p: PART_KINDS[at1(q, 0)], c: [at1(q, 1), at1(q, 3) >> 2, at1(q, 2)], t: at1(q, 3) & 3, m: at1(q, 4), col: at1(q, 5) })),
    roofs: cut(r, 7, LIMITS.roofs).map((q, n) => ({ id: `r.${n}`, kind: ROOFS[at1(q, 0) >> 1], ax: at1(q, 0) & 1, c: [at1(q, 1), at1(q, 2), at1(q, 3)], w: at1(q, 4), d: at1(q, 5), col: at1(q, 6) })),
    items: cut(i, 13, LIMITS.items).map((q, n) => { const on = at2(q, 11); return { id: `i.${n}`, k: THING_KINDS[at2(q, 0)], at: [(at2(q, 2) - MID) * STEP, at3(q, 6) / 1000, (at2(q, 4) - MID) * STEP], t: at1(q, 9), col: at1(q, 10), ...(on > 0 ? { on: `i.${on - 1}` } : {}) }; }),
    sockets: [],
  });
  return read.ok && read.doc.size[0] === 16 && read.doc.size[1] === 14 ? read.doc : null;   // a home's plot is one size: anything else would stand in the street
}
