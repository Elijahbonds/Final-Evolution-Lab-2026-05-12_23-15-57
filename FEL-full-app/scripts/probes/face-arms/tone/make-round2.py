# round two of the tone rule on builder-bar's heroOnePaint.ts.  python3 tone2patch.py <file in> <file out> HUE BLOOD DEEPKEEP DEEPCON GLOW FILL
import sys
src,out,HUE,BLOOD,KEEP,CON,GLOW,FILL=sys.argv[1:9]; t=open(src).read()
def r(a,b):
    global t; assert t.count(a)==1,(a[:70],t.count(a)); t=t.replace(a,b)
r("export const SKIN_CONTRAST: readonly [number, number] = [1.35, 0.32];",f"export const SKIN_CONTRAST: readonly [number, number] = [{CON}, 0.42];")
i=t.index("export function skinContrast(tone: RGB): number {"); j=t.index("\n}\n",i)+3
t=t[:j]+f'''/** lane/cast-face-arms (2026-12-26, the owner: "Let's fix the faces"): that share is for the skin's own light and dark. Hair on skin (a beard, the brows) and the
 *  dark round the eyes are as dark on a light skin as on a deep one, and the one share washed them out: on the tan every account starts with, his brow stood at
 *  0.69 of the skin's light where it is painted 0.52, his beard at 0.57 for 0.38. So what is darker than `from` of the skin gets most (`keep`) of its own back.
 *  `made`: a texel's light over the mean skin's as painted; gives the light it has in the tone. assumption: both numbers, by eye. */
export const SKIN_DARKS = {{ from: 0.8, keep: 0.8 }} as const;
export function skinLight(made: number, contrast: number): number {{ return Math.max(made, 0.02) ** contrast * Math.min(made / SKIN_DARKS.from, 1) ** (SKIN_DARKS.keep * Math.max(0, 1 - contrast)); }}
/** Blood shows where the paint is truly redder than the skin (lips, a little on the nose and ears): from `from` to `full` times the skin's red over green its hue counts
 *  `most` times. Everything else keeps the hue as before: strengthened everywhere, the face went redder than the neck and the map's colour noise showed as
 *  blotches on pale skin (seen in the 1v1, 2026-12-26). assumption: by eye. */
export const SKIN_BLOOD = {{ from: 1.07, full: 1.18, most: {BLOOD} }} as const;
/** The deepest skins have to show their forms by the light ON them, not by a paler colour: a softer, warm shine off the sky and a little more of the light
 *  thrown back by the court. All of it at the deepest swatch, none from a brown one up (`until`, the tone's own light). assumption: by eye, in the 1v1's low sun. */
export const DEEP_LIGHT = {{ until: 0.10, glow: {GLOW}, fill: {FILL}, warm: [1.18, 0.98, 0.80] }} as const;
'''+t[j:]
r("DEEP_KEEP = 0.45, SKIN_HUE = 0.35;",f"DEEP_KEEP = {KEEP}, SKIN_HUE = {HUE};")
a="vec3(mix(0.55, 1.1, clamp((felHpTone.w - 0.32) / 1.03, 0.0, 1.0)))"; assert t.count(a)==1
r(a,"vec3(mix(0.55, 1.1, clamp((felHpTone.w - ${SKIN_CONTRAST[1].toFixed(2)}) / ${(SKIN_CONTRAST[0] - SKIN_CONTRAST[1]).toFixed(2)}, 0.0, 1.0)) * mix(1.0, ${SKIN_BLOOD.most.toFixed(2)}, smoothstep(${SKIN_BLOOD.from.toFixed(2)}, ${SKIN_BLOOD.full.toFixed(2)}, h.r / max(h.g, 1e-3))))")
r("min(felHpTone.rgb * h * pow(dl, felHpTone.w), vec3(0.95))","min(felHpTone.rgb * h * pow(dl, felHpTone.w) * pow(min(dl / ${SKIN_DARKS.from.toFixed(2)}, 1.0), ${SKIN_DARKS.keep.toFixed(2)} * max(0.0, 1.0 - felHpTone.w)), vec3(0.95))")
r("        // (an eye in its socket mirrors","""        #if defined(FEL_HP_SKIN) && defined(REFLECTION)
        {
          float felHpDeep = 1.0 - smoothstep(0.03, ${DEEP_LIGHT.until.toFixed(3)}, felHpLum(felHpTone.rgb)) * step(1e-4, felHpTone.w); if (felHpTone.w <= 0.0) felHpDeep = 0.0;
          finalRadianceScaled *= mix(vec3(1.0), ${DEEP_LIGHT.glow.toFixed(2)} * vec3(${DEEP_LIGHT.warm.map((v) => v.toFixed(2)).join(', ')}), felHpDeep);
          finalIrradiance *= mix(1.0, ${DEEP_LIGHT.fill.toFixed(2)}, felHpDeep);
        }
        #endif
        // (an eye in its socket mirrors""")
open(out,'w').write(t)
