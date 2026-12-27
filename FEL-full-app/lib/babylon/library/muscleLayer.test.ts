import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { readLayer, whoseFace } from './muscleLayer';
import { MUSCLES } from '@/lib/library/vocab';
import { NOT_DRAWN, layerShows } from '@/lib/library/muscleLayerKnob';

const DIR = 'public/models/muscle/', idx = JSON.parse(readFileSync(`${DIR}muscles.json`, 'utf8')) as { muscles: { id: string; keys: string[] }[]; bones: string[]; bodies: Record<string, { face: number[] }> };
const open = (f: string) => { const b = readFileSync(DIR + f); return readLayer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };

describe('muscleLayer files (lane/muscle-view)', () => {
  it('a man, a woman and the finished player each have both files, on the 22 bones', () => {
    expect(Object.keys(idx.bodies).sort()).toEqual(['hero-one', 'kit-female', 'kit-male']); expect(idx.bones).toHaveLength(22);
    for (const b of Object.keys(idx.bodies)) for (const t of ['', '.mobile']) expect(existsSync(`${DIR}${b}${t}.felm`), b + t).toBe(true);
  });
  it('every file reads: indices in range, weights whole, muscles known', () => {
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.felm'))) {
      const m = open(f), n = m.position.length / 3; let top = 0, id = 0; for (const i of m.index) top = Math.max(top, i); expect(top, f).toBeLessThan(n);
      for (let i = 0; i < n; i++) { const w = m.boneWeight[i * 4] + m.boneWeight[i * 4 + 1] + m.boneWeight[i * 4 + 2] + m.boneWeight[i * 4 + 3]; if (w !== 255) throw new Error(`${f} vertex ${i} weighs ${w}`); id = Math.max(id, m.own[i * 4 + 1]); }
      expect(id, f).toBeLessThanOrEqual(idx.muscles.length); expect(idx.muscles.length).toBeLessThan(64); expect(m.wristX).toBeGreaterThan(0.5); expect(m.ankleY).toBeLessThan(0.15);
    }
  });
  it('knows whose head it is, and refuses a stranger', () => {
    for (const [id, b] of Object.entries(idx.bodies)) expect(whoseFace(b.face.map((x) => x + 0.0005), idx.bodies)).toBe(id);
    expect(whoseFace(idx.bodies['kit-male'].face.map((x) => x * 1.05), idx.bodies)).toBeNull();
  });
  it('every muscle the library can name is on the body, but for the two it says it does not draw', () => {
    const drawn = new Set(idx.muscles.flatMap((m) => m.keys)); const missing = [...new Set(Object.values(MUSCLES).map((m) => (m as { anatomyKey: string }).anatomyKey))].filter((k) => !drawn.has(k)); expect(missing.sort()).toEqual([...NOT_DRAWN].sort());
    expect(layerShows(['foot'])).toBe(false); expect(layerShows(['foot', 'calves'])).toBe(true);
  });
  it("a phone's share stays small: its pictures and one body together", () => {
    const kb = (f: string) => statSync(DIR + f).size / 1024; expect(['muscle.color.mobile.webp', 'muscle.relief.mobile.webp', 'muscle.which.mobile.webp', 'muscles.json', 'hero-one.mobile.felm'].reduce((a, f) => a + kb(f), 0)).toBeLessThan(900);
  });
});
