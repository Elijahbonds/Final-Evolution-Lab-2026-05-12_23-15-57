// THE BROW MENU ON THE FINISHED BODIES (lane/builder-bar, 2026-12-25). Pure. Their brows are painted into the face, hair by hair. A shape is that same picture read a little off
// its place: pulled open across the brow (thick), pressed together (thin), or laid along a straighter line. No new picture and no draw; "Natural" reads nothing. "Arched" is a
// face shape (faceMorphs.ts). On a face's sheet x runs down the face and y across it, the same on both sides of the middle.

/** Where one face paints its brow, in that face sheet's own 0..1: the middle of the face (y), the brow's inner and outer end from it, its line x = a + b·s + c·s² (s: 0 at the inner
 *  end, 1 at the outer), and half its thickness. Measured off the two files' pictures. */
export interface BrowPlace { mid: number; from: number; to: number; line: readonly [number, number, number]; half: number }
export const BROW_PLACE = {
  'kit-male': { mid: 0.499825, from: 0.01953, to: 0.0752, line: [0.53529, -0.04995, 0.04007], half: 0.00635 },
  'kit-female': { mid: 0.499825, from: 0.01953, to: 0.08203, line: [0.52988, -0.05794, 0.05294], half: 0.00488 },
} as const satisfies Record<string, BrowPlace>;
/** A face's place on a phone's one sheet. */
export const PHONE_FACE = [0.5, 0.7344] as const;

/** open: over 0 pulls it thicker, under 0 presses it thinner; straight: how far to a straight line; dark. assumption: by eye. */
export interface BrowStyle { open: number; straight: number; dark: number }
export const BROW_STYLES: Readonly<Record<string, BrowStyle>> = {
  Straight: { open: 0, straight: 0.85, dark: 0 }, Thick: { open: 0.46, straight: 0, dark: 0.12 }, Thin: { open: -1.1, straight: 0, dark: 0 }, Bold: { open: 0.56, straight: 0.45, dark: 0.55 },
};

/** A straight brow rises a little to the outside (a share of its own line's first slope): drawn level on the sheet, the forehead's curve let it fall to the temple, and with its inner end
 *  high it read worried. Its thin tail is painted to 1.25 of its length and goes along whole, or it hangs from the end as a hook. assumption: by eye. */
const BROW_TILT = 0.14;
const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What BROW_GLSL does, for the tests: how far down the face the picture is read from this place. */
export function browShift(p: BrowPlace, b: BrowStyle, x: number, y: number): number {
  const s = (Math.abs(y - p.mid) - p.from) / (p.to - p.from), q = Math.max(-0.1, Math.min(1.25, s)), [a, k, c] = p.line, at = a + k * q + c * q * q;
  const t = at + (a + k / 2 + c / 3 + BROW_TILT * k * (q - 0.5) - at) * b.straight, d = x - t, far = 0.3 * Math.min(1, 2 * b.straight), e = smooth(-0.22, 0.02, s) * (1 - smooth(0.98 + far, 1.22 + far, s)), wide = 1 + 0.9 * smooth(0.85, 1.15, s);
  return e * ((at - t) * Math.exp(-((d / (p.half * 3.2 * wide)) ** 2)) - b.open * d * Math.exp(-((d / (p.half * 2)) ** 2)));
}
/** felHpB0 = mid, from, to, half; felHpB1 = the line, straight; felHpB2 = open, dark, the face's size on its sheet. Gives the shift (x) and how much of a brow is here (y). */
export const BROW_GLSL = `
        vec2 felHpBrow(vec2 f) {
          float s = (abs(f.y - felHpB0.x) - felHpB0.y) / (felHpB0.z - felHpB0.y), q = clamp(s, -0.1, 1.25), at = felHpB1.x + felHpB1.y * q + felHpB1.z * q * q;
          float t = mix(at, felHpB1.x + felHpB1.y / 2.0 + felHpB1.z / 3.0 + ${BROW_TILT.toFixed(2)} * felHpB1.y * (q - 0.5), felHpB1.w), d = f.x - t, far = 0.3 * min(1.0, 2.0 * felHpB1.w), e = smoothstep(-0.22, 0.02, s) * (1.0 - smoothstep(0.98 + far, 1.22 + far, s));
          float g = d / (felHpB0.w * 3.2 * (1.0 + 0.9 * smoothstep(0.85, 1.15, s))), h = d / (felHpB0.w * 2.0), n = d / (felHpB0.w * 1.6);
          return vec2(e * ((at - t) * exp(-g * g) - felHpB2.x * d * exp(-h * h)), e * exp(-n * n * n * n));
        }`;
