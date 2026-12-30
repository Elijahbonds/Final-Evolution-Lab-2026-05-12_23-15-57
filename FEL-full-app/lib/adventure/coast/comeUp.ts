/**
 * A TOWNSPERSON'S FIRST SECOND (lane/world-integrate, world.one). A body lands in a dozen parts, is joined into one a moment later (core/bodyMerge), and
 * its first drawing holds the picture. So it waits under its spot, still switched on so that the joining goes on, until it is one body and has been drawn
 * ahead out of sight; then it stands up, whole. No Babylon import: the body is handed in.
 */
/** How far under its spot it waits (m), and the longest it waits to be joined (s). [TUNE] */
export const WAIT_BELOW_M = 60, WAIT_MERGE_SEC = 5;

export interface ComeUp {
  /** Its parts are still being joined. */
  joining(): boolean;
  /** Asks for the next part's shader; once a frame while it waits. The joined body draws with its parts' own shaders, so by then they are there. */
  part?(): void;
  /** Draws it ahead; resolves when it has been. */
  ahead(): Promise<void>;
  /** The body or its town is gone. */
  gone(): boolean;
  /** Call again next frame. */
  next(fn: () => void): void;
  /** The town's clock (s). */
  now(): number;
}
/** Resolves once it stands (or is gone). */
export async function comeUp(body: { position: { y: number } }, o: ComeUp): Promise<void> {
  const y = body.position.y, from = o.now();
  body.position.y = y - WAIT_BELOW_M;
  while (!o.gone() && o.joining() && o.now() - from < WAIT_MERGE_SEC) { o.part?.(); await new Promise<void>((r) => o.next(r)); }
  if (!o.gone()) await o.ahead();
  if (!o.gone()) body.position.y = y;
}

interface Seen { isInFrustum?: unknown }
/**
 * NOT DRAWN WHILE IT WAITS (lane/world-on). Under its spot is not out of the picture: from across the coast an upright phone sees 60 m down, and drew each
 * waiting body in its dozen pieces behind the hill (85 meshes beside your home there, against 81 allowed). Deeper would stretch the sun's shadow box. So
 * its parts answer "not in view" until it stands up. `more()` takes in parts that have come since. The joining and the drawing ahead do not ask.
 */
export function keepUnseen(body: { getChildMeshes(): readonly Seen[] }): { more(): void; end(): void } {
  const kept = new Set<Seen>(), no = (): boolean => false;
  const more = (): void => { for (const m of body.getChildMeshes()) if (!kept.has(m)) { kept.add(m); m.isInFrustum = no; } };
  more();
  return { more, end() { for (const m of kept) if (m.isInFrustum === no) delete m.isInFrustum; kept.clear(); } };
}

/**
 * Round and round (lane/world-on). A part asked once for its shader, and drawn by nobody, kept the one made for the lights of that moment: the lights
 * changed, it never matched the joined body's, the joining gave up after four seconds and that person stood in ten pieces for good.
 */
export function inTurn<T>(list: T[], gone: (x: T) => boolean): () => T | null {
  return () => { while (list.length) { const x = list.shift()!; if (gone(x)) continue; list.push(x); return x; } return null; };
}

/** On a phone a townsperson farther from the eye than this is not drawn (m): about fifteen pixels tall there, and nine draws. Back in view 5 m nearer. [TUNE] */
export const FOLK_FAR_M = 80;
/** Who is too far to draw, looked at four times a second. They keep their place, their joining and their idle; only the camera passes them by. */
export function farFolk(bodies: () => readonly { position: { x: number; z: number }; isDisposed(): boolean; getChildMeshes(): readonly Seen[] }[], eye: () => { x: number; z: number } | null, farM = FOLK_FAR_M): (dt: number) => void {
  const off = new Map<object, ReturnType<typeof keepUnseen>>(); let since = 1;
  return (dt) => {
    since += dt; if (since < 0.25) return; since = 0;
    const e = eye(); if (!e) return;
    for (const b of bodies()) {
      const u = off.get(b), d = Math.hypot(b.position.x - e.x, b.position.z - e.z);
      if (b.isDisposed()) off.delete(b); else if (!u && d > farM) off.set(b, keepUnseen(b)); else if (u && d < farM - 5) { u.end(); off.delete(b); } else u?.more();
    }
  };
}
