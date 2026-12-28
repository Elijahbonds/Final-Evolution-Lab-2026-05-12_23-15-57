/**
 * A STAND-IN FOR THE BROWSER'S CANVAS, for tests that run Babylon on a NullEngine under Node.
 *
 * Node has no `OffscreenCanvas`, which Babylon's `DynamicTexture` reaches for, so a scene that draws any text — the
 * agent yard's nameplates, for one — cannot be built in a unit test without one.
 *
 * It stands in for the BROWSER, never for the code under test. The first version returned `undefined` from every
 * method, including `measureText`, so the moment a nameplate started measuring its own text to lay the rest out, the
 * tests failed on the stub rather than on anything real. The lesson is the one that keeps biting: a probe is only
 * worth what it faithfully reproduces, and the fix for an unfaithful probe is a better probe, never a weaker
 * assertion or a production line bent to satisfy it.
 *
 * What is NOT guaranteed: pixels. Nothing is rasterised, so whether text READS has to be measured on a real canvas —
 * `scripts/probes/agent-yard/shot.mts` does that on real pixels in a real browser.
 */

/** Rough width of `text` in a proportional sans at `font`, so layout maths gets a plausible number to work with. */
function measure(font: string, text: string): { width: number } {
  const px = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
  const bold = /bold/i.test(font);
  return { width: text.length * px * (bold ? 0.58 : 0.5) };
}

class StubContext2D {
  font = '10px sans-serif';
  fillStyle: unknown = '#000';
  strokeStyle: unknown = '#000';
  textBaseline: unknown = 'alphabetic';
  textAlign: unknown = 'start';
  globalAlpha = 1;
  lineWidth = 1;
  constructor(readonly canvas: { width: number; height: number }) {}
  measureText(text: string) { return measure(this.font, String(text ?? '')); }
  clearRect() {}
  fillRect() {}
  strokeRect() {}
  fillText() {}
  strokeText() {}
  beginPath() {}
  closePath() {}
  moveTo() {}
  lineTo() {}
  arc() {}
  rect() {}
  fill() {}
  stroke() {}
  save() {}
  restore() {}
  translate() {}
  rotate() {}
  scale() {}
  drawImage() {}
  createLinearGradient() { return { addColorStop() {} }; }
  getImageData(_x: number, _y: number, w: number, h: number) {
    return { data: new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4), width: w, height: h };
  }
  putImageData() {}
}

class StubOffscreenCanvas {
  constructor(public width: number, public height: number) {}
  getContext(kind?: string) { return kind === undefined || kind === '2d' ? new StubContext2D(this) : null; }
}

/**
 * Install the stand-in, once, if the runtime has no `OffscreenCanvas` of its own. A real browser keeps its own —
 * this never replaces one. Call it at the top of a test file, before importing anything that builds a scene.
 */
export function installStubCanvas(): void {
  const g = globalThis as unknown as { OffscreenCanvas?: unknown };
  if (!g.OffscreenCanvas) g.OffscreenCanvas = StubOffscreenCanvas;
}
