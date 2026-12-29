/**
 * Small code-built gear (lane/open-fire): turned and boxed shapes painted per vertex and joined into one mesh, no texture, no file.
 * `turn` is a lathe whose rings may be oval, may change colour, and may be pushed in and out by angle (a stitched seam, a chest).
 */
import { Color3, Mesh, PBRMaterial, VertexBuffer, VertexData, type Scene } from '@babylonjs/core';

export type Rgb = readonly [number, number, number];
/** A colour as the light sees it (the vertex colours go into a PBR material, which reads them linear). */
export const lin = (hex: string): Rgb => { const c = Color3.FromHexString(hex).toLinearSpace(); return [c.r, c.g, c.b]; };
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** One ring of a turned shape: height, half-width across x, half-depth across z (left out: round), colour from here up. */
export interface TurnRing { y: number; x: number; z?: number; c: Rgb }
export interface TurnOpts {
  seg?: number;
  /** Pushes the surface out (or in) by this share of the radius. `a` 0 = the front (+z), + toward +x. */
  push?: (a: number, y: number) => number;
  /** Shades the paint (1 = as given). */
  shade?: (a: number, y: number) => number;
  at?: readonly [number, number, number];
  /** Lay it down: turned about x, then about y (radians). */
  tip?: number; yaw?: number;
}

/** Collects the parts; `mesh` makes the one mesh. */
export class Gear {
  private readonly P: number[] = []; private readonly C: number[] = []; private readonly I: number[] = [];

  private add(p: number[], c: number[], i: number[], o: Pick<TurnOpts, 'at' | 'tip' | 'yaw'>): void {
    const base = this.P.length / 3, [ax, ay, az] = o.at ?? [0, 0, 0], ct = Math.cos(o.tip ?? 0), st = Math.sin(o.tip ?? 0), cy = Math.cos(o.yaw ?? 0), sy = Math.sin(o.yaw ?? 0);
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k], y = p[k + 1] * ct - p[k + 2] * st, z = p[k + 1] * st + p[k + 2] * ct;
      this.P.push(x * cy + z * sy + ax, y + ay, -x * sy + z * cy + az);
    }
    this.C.push(...c); for (const v of i) this.I.push(v + base);
  }

  turn(rings: readonly TurnRing[], o: TurnOpts = {}): this {
    const n = o.seg ?? 24, p: number[] = [], c: number[] = [], i: number[] = [];
    rings.forEach((r) => {
      for (let s = 0; s <= n; s++) {
        const a = (s / n) * Math.PI * 2, k = 1 + (o.push?.(a > Math.PI ? a - Math.PI * 2 : a, r.y) ?? 0), d = o.shade?.(a > Math.PI ? a - Math.PI * 2 : a, r.y) ?? 1;
        p.push(Math.sin(a) * r.x * k, r.y, Math.cos(a) * (r.z ?? r.x) * k); c.push(r.c[0] * d, r.c[1] * d, r.c[2] * d, 1);
      }
    });
    for (let q = 0; q + 1 < rings.length; q++) for (let s = 0; s < n; s++) { const a = q * (n + 1) + s, b = a + n + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
    this.add(p, c, i, o); return this;
  }

  box(size: readonly [number, number, number], c: Rgb, o: Pick<TurnOpts, 'at' | 'tip' | 'yaw'> = {}): this {
    const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2], p: number[] = [], col: number[] = [], i: number[] = [];
    const face = (a: number[], b: number[], e: number[], f: number[], k: number): void => { const at = p.length / 3; p.push(...a, ...b, ...e, ...f); for (let q = 0; q < 4; q++) col.push(c[0] * k, c[1] * k, c[2] * k, 1); i.push(at, at + 1, at + 2, at, at + 2, at + 3); };
    face([-w, h, -d], [-w, h, d], [w, h, d], [w, h, -d], 1);
    face([-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d], 0.5);
    face([-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d], 0.92);
    face([w, -h, -d], [-w, -h, -d], [-w, h, -d], [w, h, -d], 0.92);
    face([w, -h, d], [w, -h, -d], [w, h, -d], [w, h, d], 0.82);
    face([-w, -h, -d], [-w, -h, d], [-w, h, d], [-w, h, -d], 0.82);
    this.add(p, col, i, o); return this;
  }

  /** A flat sheet of `cells`² squares, painted square by square, with its rim turned down to the ground. */
  mat(half: number, top: number, cells: number, paint: (x: number, z: number) => Rgb, at: readonly [number, number, number], ground: (x: number, z: number) => number = () => 0): this {
    const p: number[] = [], c: number[] = [], i: number[] = [], n = cells + 2;   // the outer ring of points is the rim, on the ground
    for (let r = 0; r <= n; r++) for (let q = 0; q <= n; q++) {
      const g = (k: number): number => (Math.min(n - 1, Math.max(1, k)) - 1) / cells * 2 - 1, rim = r === 0 || q === 0 || r === n || q === n;
      const x = g(q) * half + (q === 0 ? -0.03 : q === n ? 0.03 : 0), z = g(r) * half + (r === 0 ? -0.03 : r === n ? 0.03 : 0), v = dim(paint(x, z), rim ? 0.6 : 1);
      p.push(x, ground(x, z) + (rim ? -0.06 : top), z); c.push(v[0], v[1], v[2], 1);
    }
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) { const a = r * (n + 1) + q, b = a + n + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
    this.add(p, c, i, { at }); return this;
  }

  get triangles(): number { return this.I.length / 3; }

  mesh(name: string, scene: Scene): Mesh {
    const N: number[] = []; VertexData.ComputeNormals(this.P, this.I, N);
    const m = new Mesh(name, scene), d = new VertexData();
    d.positions = this.P; d.indices = this.I; d.normals = N; d.applyToMesh(m);
    m.setVerticesData(VertexBuffer.ColorKind, this.C, false, 4);
    m.isPickable = false; m.receiveShadows = true;
    return m;
  }
}

/** The name a piece goes by. On a phone it starts with '__', which the light rig keeps out of the shadow map (LightRig, crowdStands): three draws
 *  each time the map is baked, and Venice's and the city's phone rows have none to spare. The mats carry a painted dark under each foot. */
export function gearName(scene: Scene, name: string): string { return ((scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' ? '__' : '') + name; }

/** Vinyl and rubber: painted by the vertices, a soft shine. */
export function gearMaterial(name: string, scene: Scene, rough: number): PBRMaterial {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.White(); m.metallic = 0; m.roughness = rough; m.backFaceCulling = false; m.twoSidedLighting = true;
  return m;
}
