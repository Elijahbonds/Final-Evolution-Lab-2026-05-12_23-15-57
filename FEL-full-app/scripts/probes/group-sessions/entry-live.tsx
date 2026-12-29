// GROUP-SESSIONS (2026-12-29): the dev harness on the picture rig, with a made-up camera picture for the coach's tiles.
// The picture is a TEST CARD drawn on a canvas here, in the probe: a flat colour, the athlete's id and the size it
// would be sent at. No camera, no person, nothing recorded. The app's own files never make a stream from a canvas.
// Built by ./shots-live.mts.
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { GroupSessionHarness, type HarnessQuery } from '@/app/dev/group-session/harness';
import { GROUP_VIDEO } from '@/lib/group-sessions/liveStar';

const cards = new Map<string, MediaStream>();
const HUE: Record<string, number> = { a1: 200, a2: 20, a3: 140, a4: 280, a5: 60, a6: 330, a7: 100, a8: 240 };
function card(id: string, focused: boolean): MediaStream | null {
  const key = `${id}:${focused ? 'focus' : 'grid'}`;
  const had = cards.get(key);
  if (had) return had;
  const size = focused ? GROUP_VIDEO.focus : GROUP_VIDEO.grid;
  const c = document.createElement('canvas');
  // a phone held upright: the longer edge is the height
  c.height = size.longSide; c.width = Math.round(size.longSide * 3 / 4);
  const g = c.getContext('2d');
  if (!g || typeof c.captureStream !== 'function') return null;
  const draw = () => {
    g.fillStyle = `hsl(${HUE[id] ?? 0} 45% 28%)`; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, (c.height * i) / 4); g.lineTo(c.width, (c.height * i) / 4); g.stroke(); g.beginPath(); g.moveTo((c.width * i) / 4, 0); g.lineTo((c.width * i) / 4, c.height); g.stroke(); }
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = `bold ${Math.round(c.width / 7)}px sans-serif`; g.fillText('TEST CARD', c.width / 2, c.height * 0.42);
    g.font = `${Math.round(c.width / 11)}px sans-serif`;
    g.fillText(`${id}  ${c.width} x ${c.height}`, c.width / 2, c.height * 0.54);
    g.fillText(`${size.fps} a second, ${size.maxKbps} kbit/s`, c.width / 2, c.height * 0.64);
  };
  draw();
  window.setInterval(draw, 200);
  const s = c.captureStream(5);
  cards.set(key, s);
  return s;
}

try {
  const q = Object.fromEntries(new URLSearchParams(location.hash.slice(1))) as HarnessQuery & { cards?: string };
  createRoot(document.getElementById('root')!).render(h(GroupSessionHarness, { q, ...(q.cards === '1' ? { fakeStream: card } : {}) }));
} catch (e) { document.body.dataset.a11yError = String((e as Error)?.stack ?? e); }
