// FEL NETPLAY — LOCAL LEAD: a prediction prototype for the drawing page's own player (lane/hoops-online, 2026-12-08). Pure.
//
// MEASURED (scripts/probes/hoops-online/evidence.mts, two browsers against a local netd): a page that DRAWS the shared game sees its own
// player answer its stick only once the input has gone to the running page and the world has come back and waited out the draw delay
// — round trip + a tick + the draw delay (66–250 ms), on top of the frame. The running page answers in a frame. This is the classic
// fix's cheapest form: draw this page's OWN body ahead of the world it was given, by the distance the stick says it has gone since —
// lead = the stick's direction (through this page's camera, as the hero reads it) × a run speed × that lag, eased in and out so a
// press or a let-go never snaps, and capped. Every other body is drawn exactly as before. Nothing is sent; the running page decides.
//
// PROTOTYPE, SHIPPED OFF (`net.predictLocal` 0 = today exactly). Known limits, said: a body held up by a wall or a defender is drawn
// ahead of where it stopped until the stick is let go (the cap bounds it); the ball in his hand is not led (it follows the world).
import { feel } from '../feel-panel/feel';

/** `net.predictLocal`: 1 = the drawing page leads its own player by its stick; 0 = today (drawn exactly as the world says). */
export const NET_PREDICT_LOCAL = 0;
/** `net.predictMaxM`: the most the own player is drawn ahead of the world (m). */
export const NET_PREDICT_MAX_M = 0.9;
/** The run speed the lead assumes (m/s): BasketballCore's RIVAL_DRIVE_SPEED, the 1v1 rival's drive and about a 3v3 body's run. */
export const LEAD_RUN_MPS = 4.6;
/** How fast the lead eases toward the stick's (s): about a body's own accel from a standstill. */
export const LEAD_EASE_SEC = 0.1;

export const netPredictLocal = (): boolean => feel('net.predictLocal', NET_PREDICT_LOCAL) >= 0.5;
export const netPredictMaxM = (): number => feel('net.predictMaxM', NET_PREDICT_MAX_M);

export interface FlatAxis { x: number; z: number }

export class LocalLead {
  x = 0; z = 0;
  /**
   * One frame: the stick (moveX / moveY, the hero's stick space), the camera's flat forward / right, how far behind the drawn world
   * is (s), and dt. Returns the lead to add to the own body's drawn root (world x / z, m).
   */
  step(stick: { moveX: number; moveY: number } | null, f: FlatAxis, r: FlatAxis, lagSec: number, dt: number, maxM = netPredictMaxM()): { x: number; z: number } {
    let tx = 0, tz = 0;
    if (stick) {
      const wx = f.x * stick.moveY + r.x * stick.moveX, wz = f.z * stick.moveY + r.z * stick.moveX;
      const m = Math.hypot(wx, wz);
      if (m > 0.15) { const s = Math.min(1, m) / m * LEAD_RUN_MPS * Math.max(0, lagSec); tx = wx * s; tz = wz * s; }
      const tl = Math.hypot(tx, tz);
      if (tl > maxM) { tx *= maxM / tl; tz *= maxM / tl; }
    }
    const k = 1 - Math.exp(-Math.max(0, dt) / LEAD_EASE_SEC);
    this.x += (tx - this.x) * k; this.z += (tz - this.z) * k;
    if (Math.hypot(this.x, this.z) < 1e-4) { this.x = 0; this.z = 0; }
    return { x: this.x, z: this.z };
  }
  reset(): void { this.x = 0; this.z = 0; }
}
