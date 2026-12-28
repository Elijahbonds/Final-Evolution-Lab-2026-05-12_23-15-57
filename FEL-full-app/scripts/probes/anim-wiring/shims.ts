// The browser a mode needs to run in plain node on a NullEngine (lane/anim-wiring): files over XMLHttpRequest / fetch from public/,
// a window, a clock the runner owns, and a no-op for everything that only draws or sounds. Nothing here touches an animation.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Where public/ is read from (a light checkout has no models: FEL_PUBLIC=<another checkout>/public). */
export const PUBLIC = process.env.FEL_PUBLIC ?? (existsSync('/home/user/wt/smoke/FEL-full-app/public/models') ? '/home/user/wt/smoke/FEL-full-app/public' : join(process.cwd(), 'public'));
const OWN = join(process.cwd(), 'public');
export const missingFiles = new Set<string>();

function fileOf(url: string): Buffer | null {
  const p = decodeURIComponent(url.replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, ''));
  for (const root of [OWN, PUBLIC]) { const f = join(root, p); if (existsSync(f)) return readFileSync(f); }
  missingFiles.add(p);
  return null;
}

/** A thing that swallows every read, call and write (the light rig, the juice kit's DOM…). */
export const noop: any = new Proxy(function () { /* nothing */ }, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === Symbol.iterator ? function* () { /* none */ } : noop),
  apply: () => noop, construct: () => noop, set: () => true, has: () => true,
});

// ── the clock ──
const realNow = performance.now.bind(performance), realDate = Date.now.bind(Date);
const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout, realSetI = globalThis.setInterval, realClearI = globalThis.clearInterval;
interface T { id: number; at: number; every: number; fn: (...a: unknown[]) => void; args: unknown[] }
export const clock = { on: false, now: 0, timers: [] as T[], id: 1e9 };
export function startClock(): void {
  clock.now = realNow(); clock.on = true;
}
export function stopClock(): void { clock.on = false; clock.timers = []; }
export async function advance(ms: number): Promise<void> {
  clock.now += ms;
  for (let guard = 0; guard < 500; guard++) {
    const due = clock.timers.filter((t) => t.at <= clock.now).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    if (due.every > 0) due.at += Math.max(1, due.every); else clock.timers = clock.timers.filter((t) => t !== due);
    due.fn(...due.args);
  }
  await new Promise((r) => setImmediate(r));   // let awaits resolve between frames
}

export function installShims(): void {
  performance.now = () => (clock.on ? clock.now : realNow());
  const d0 = realDate() - realNow();
  Date.now = () => (clock.on ? Math.round(d0 + clock.now) : realDate());
  const add = (every: boolean) => (fn: any, ms = 0, ...args: unknown[]): any => {
    if (!clock.on) return every ? realSetI(fn, ms, ...args) : realSet(fn, ms, ...args);
    const id = clock.id++;
    clock.timers.push({ id, at: clock.now + Math.max(0, ms || 0), every: every ? Math.max(1, ms || 1) : 0, fn, args });
    return id;
  };
  const drop = (real: (x: any) => void) => (id: any) => { if (typeof id === 'number' && id >= 1e9) clock.timers = clock.timers.filter((t) => t.id !== id); else if (id != null) real(id); };
  Object.assign(globalThis, { setTimeout: add(false), setInterval: add(true), clearTimeout: drop(realClear), clearInterval: drop(realClearI) });

  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(), key: () => null, length: 0 };
  const g = globalThis as any;
  const win: any = {
    location: { search: process.env.FEL_SEARCH ?? '', pathname: '/play', href: 'http://localhost/play', origin: 'http://localhost', hostname: 'localhost', protocol: 'http:', hash: '' },
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true,
    localStorage: storage, sessionStorage: storage, matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }),
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, performance,
    setTimeout: (...a: any[]) => (globalThis.setTimeout as any)(...a), clearTimeout: (x: any) => globalThis.clearTimeout(x),
    setInterval: (...a: any[]) => (globalThis.setInterval as any)(...a), clearInterval: (x: any) => globalThis.clearInterval(x),
    requestAnimationFrame: (f: any) => (globalThis.setTimeout as any)(() => f(performance.now()), 16), cancelAnimationFrame: (x: any) => globalThis.clearTimeout(x),
  };
  g.window = win; g.localStorage = storage; g.sessionStorage = storage;
  g.requestAnimationFrame = win.requestAnimationFrame; g.cancelAnimationFrame = win.cancelAnimationFrame;
  class XHR {
    readyState = 0; status = 0; statusText = ''; response: any = null; responseText = ''; responseType = ''; responseURL = '';
    onreadystatechange: any = null; onload: any = null; onerror: any = null; private url = ''; private ls: Record<string, any[]> = {};
    open(_m: string, u: string): void { this.url = u; this.readyState = 1; }
    setRequestHeader(): void { /* none */ } getResponseHeader(): null { return null; } getAllResponseHeaders(): string { return ''; } overrideMimeType(): void { /* none */ } abort(): void { /* none */ }
    addEventListener(t: string, f: any): void { (this.ls[t] ??= []).push(f); } removeEventListener(t: string, f: any): void { this.ls[t] = (this.ls[t] ?? []).filter((x) => x !== f); }
    send(): void {
      setImmediate(() => {
        const b = fileOf(this.url);
        this.status = b ? 200 : 404; this.statusText = b ? 'OK' : 'Not Found'; this.readyState = 4; this.responseURL = this.url;
        if (b) { if (this.responseType === 'arraybuffer') this.response = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); else { this.responseText = b.toString('utf8'); this.response = this.responseText; } }
        const ev = { target: this };
        this.onreadystatechange?.(ev); for (const f of this.ls.readystatechange ?? []) f(ev);
        if (b) { this.onload?.(ev); for (const f of this.ls.load ?? []) f(ev); } else { this.onerror?.(ev); for (const f of this.ls.error ?? []) f(ev); }
        for (const f of this.ls.loadend ?? []) f(ev);
      });
    }
  }
  g.XMLHttpRequest = XHR; win.XMLHttpRequest = XHR;
  g.fetch = async (u: any) => {
    const url = String(u?.url ?? u);
    if (url.startsWith('/api') || /^https?:\/\/(?!localhost)/.test(url)) return new Response('{}', { status: 401 });
    const b = fileOf(url);
    return b ? new Response(new Uint8Array(b)) : new Response('', { status: 404 });
  };
  win.fetch = g.fetch;
  const grad = { addColorStop: () => undefined };
  const ctx2d = () => new Proxy({} as any, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k === 'canvas') return { width: 0, height: 0 };
      if (k === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (k === 'getImageData' || k === 'createImageData') return (...a: number[]) => { const w = a.length > 2 ? a[2] : a[0], h = a.length > 2 ? a[3] : a[1]; return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
      return () => (k.startsWith('create') ? grad : undefined);
    },
    set(t, k: string, v) { t[k] = v; return true; },
  });
  (globalThis as any).OffscreenCanvas = class { constructor(public width: number, public height: number) {} getContext(): unknown { return ctx2d(); } };
}
