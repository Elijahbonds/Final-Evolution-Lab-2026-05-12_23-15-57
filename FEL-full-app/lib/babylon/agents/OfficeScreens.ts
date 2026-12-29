/**
 * lib/babylon/agents/OfficeScreens.ts — the office's big displays, built into the yard's scene.
 *
 * Owner, 2026-12-29: "Put the agent bodies at their desks, with their live screens shown on the office's big
 * displays." The bodies were already at their desks; this is the wall.
 *
 * DEFAULT OFF (AGENT_OFFICE_SCREENS_ENABLED, exact '1', the same convention as the doorway). Unset, nothing in here
 * is ever called and the office looks exactly as it did.
 *
 * Where the panels hang and what they say are decided by the pure `lib/agents/officeScreens.ts`; this file only
 * builds meshes and paints canvases. It is a GUEST in the hub's scene, like the yard itself, so:
 *   - every object it makes is named `__agent_screen_*`, which is what the leak census already looks for, and
 *   - dispose() takes the textures with it (material.dispose(FALSE, TRUE)) — Babylon's material.dispose() leaves
 *     them, which is how 28 nameplate textures once survived a stand-down unnoticed.
 */

import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, type Scene } from '@babylonjs/core';
import { STATE_COLOUR } from '@/lib/agents/agentState';
import {
  MAX_SCREENS, SCREEN_H, SCREEN_W, WALL_IDLE_WORDS, pickScreenRows, screenLinesOf, screenSlots, wallHeadline,
  type ScreenRow,
} from '@/lib/agents/officeScreens';

/** Canvas pixels per panel, matching the 14x8 m panel's shape so nothing is stretched. */
export const PANEL_PX_W = 1024;
export const PANEL_PX_H = 576;

const OFF_HEX = '#15121c';

export interface ScreenWallHandle {
  readonly root: TransformNode;
  /** How many panels the wall built. */
  readonly panels: number;
  /** Repaint from the current rows. Safe to call every refresh: a panel whose content is unchanged is left alone. */
  repaint(rows: readonly ScreenRow[]): void;
  /** What the wall is saying right now, for the readout and for a probe to assert on. */
  headline(): string;
  dispose(): void;
}

interface Panel {
  readonly mesh: ReturnType<typeof MeshBuilder.CreatePlane>;
  readonly tex: DynamicTexture;
  /** The last thing painted, so an unchanged panel is not redrawn 120 times a minute. */
  last: string;
}

function paintPanel(tex: DynamicTexture, lines: readonly string[], accentHex: string): void {
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = OFF_HEX;
  c.fillRect(0, 0, PANEL_PX_W, PANEL_PX_H);
  // update() with NO argument, exactly as the name tags do. The parameter is invertY and it defaults to true; the
  // first version of this file passed `false`, which flipped every panel's canvas vertically. Together with the
  // billboard turn that read as text rotated 180 degrees, and it survived four other "fixes" aimed at the geometry,
  // because the geometry was never what was wrong.
  if (lines.length === 0) { tex.update(); return; }           // a switched-off monitor: dark, and nothing else

  // a bar down the left edge in the agent's state colour, the same language the nameplates use
  c.fillStyle = accentHex;
  c.fillRect(0, 0, 18, PANEL_PX_H);

  c.textBaseline = 'top';
  c.textAlign = 'left';
  // the name, as large as fits
  let px = 104;
  c.fillStyle = '#f2eef8';
  c.font = `bold ${px}px sans-serif`;
  while (px > 48 && c.measureText(lines[0]).width > PANEL_PX_W - 110) { px -= 5; c.font = `bold ${px}px sans-serif`; }
  c.fillText(lines[0], 56, 40, PANEL_PX_W - 110);

  // and the rest beneath it, smaller and dimmer
  let y = 40 + px + 26;
  for (const line of lines.slice(1)) {
    c.fillStyle = '#bdb5c9';
    c.font = '58px sans-serif';
    c.fillText(line, 56, y, PANEL_PX_W - 110);
    y += 76;
  }
  tex.update();
}

/**
 * Hang the wall. `centreX` and `wallZ` place it; the caller passes the yard's own numbers so this file knows nothing
 * about where the yard is.
 */
export function mountOfficeScreens(
  scene: Scene,
  opts: { readonly centreX: number; readonly wallZ: number; readonly parent?: TransformNode },
): ScreenWallHandle {
  const root = new TransformNode('__agent_screen_root', scene);
  if (opts.parent) root.parent = opts.parent;

  const panels: Panel[] = screenSlots(opts.centreX, opts.wallZ).map((slot, i) => {
    const mesh = MeshBuilder.CreatePlane(
      `__agent_screen_${i}`,
      // SINGLE-SIDED, deliberately. DOUBLESIDE was the first try, meant as insurance against guessing which way a
      // Babylon plane faces — but Babylon gives the back face FLIPPED UVs, so whichever side you looked at, the text
      // read backwards, and turning the panel only swapped one mirrored face for another. A display is a thing with
      // a front; it gets a front, and from behind it is simply not drawn.
      { width: SCREEN_W, height: SCREEN_H },
      scene,
    );
    mesh.position.set(slot.x, slot.y, slot.z);
    // Turn to the room, the same way the name tags do (BILLBOARDMODE_Y in AgentYard.plate).
    //
    // Measured, after three wrong guesses about which way a Babylon plane faces: unturned and single-sided the
    // panels are INVISIBLE from the yard (their front looks north, away from everyone); DOUBLESIDE makes them
    // visible but Babylon gives the back face flipped UVs, so the text reads backwards; and a flat PI turn about Y
    // leaves it upside down. The nameplates had already solved this and have been legible all along — so the wall
    // uses their solution rather than a fourth guess. It also means a panel stays readable from wherever the owner
    // is standing, which for a thing whose whole job is to be read is the behaviour worth having.
    mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
    mesh.parent = root;
    const tex = new DynamicTexture(
      `__agent_screen_tex_${i}`, { width: PANEL_PX_W, height: PANEL_PX_H }, scene,
      false,                            // no mipmaps …
      Texture.BILINEAR_SAMPLINGMODE,    // … so say so in the sampling mode too, or the texture is incomplete
    );
    const mat = new StandardMaterial(`__agent_screen_m_${i}`, scene);
    mat.diffuseTexture = tex;
    // a display emits its own light: lit by the scene it would read as a painted board
    mat.emissiveTexture = tex;
    mat.disableLighting = true;
    mat.specularColor = Color3.Black();
    // THE WHOLE TRICK, and the thing four guesses missed: backFaceCulling=false on SINGLE-SIDED geometry draws the
    // back with the SAME uvs, so the text reads the right way round from either side. `sideOrientation: DOUBLESIDE`
    // looks like the same idea and is not — it builds real backside geometry with FLIPPED uvs, which is the mirrored
    // text. The name tags have used this exact recipe since the first pass; the wall now uses it too.
    mat.backFaceCulling = false;
    mesh.material = mat;
    const p: Panel = { mesh, tex, last: '\u0000' };
    return p;
  });

  let headlineNow = WALL_IDLE_WORDS;

  const handle: ScreenWallHandle = {
    root,
    panels: panels.length,
    headline: () => headlineNow,
    repaint(rows) {
      const shown = pickScreenRows(rows, MAX_SCREENS);
      const live = rows.filter((r) => r.state === 'working' || r.state === 'blocked' || r.state === 'review').length;
      headlineNow = wallHeadline(panels.length, live);
      panels.forEach((p, i) => {
        const row = shown[i];
        // Nobody working at all: say so on the first panel rather than leave a dark wall that could read as broken.
        const lines = row ? screenLinesOf(row) : (i === 0 && shown.length === 0 ? [WALL_IDLE_WORDS] : []);
        const accent = row ? STATE_COLOUR[row.state] : '#3a3345';
        const key = `${accent}|${lines.join('\u001f')}`;
        if (key === p.last) return;                              // unchanged: do not redraw
        p.last = key;
        paintPanel(p.tex, lines, accent);
      });
    },
    dispose() {
      for (const p of panels) {
        // (false, true): take the TEXTURES too. material.dispose() alone leaves a 1024x576 canvas per panel behind.
        p.mesh.material?.dispose(false, true);
        p.mesh.dispose();
      }
      root.dispose();
    },
  };
  handle.repaint([]);
  return handle;
}
