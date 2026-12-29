'use client';

// GROUP-SESSIONS (2026-12-26): one athlete's stick figure on a 2-D canvas. The Movement Screen's own drawer
// (app/play/mirror/assess/_components/skeleton.ts), as the 1-to-1 stage uses it. Numbers in, lines out: no picture of
// anyone is ever here. `read` is called on each animation frame, so a new pose costs no React render.
import { useEffect, useRef } from 'react';
import { drawSkeleton, SKELETON_COLOURS, type SkeletonState } from '@/app/play/mirror/assess/_components/skeleton';
import type { Lm } from '@/lib/pose/landmarks';

export function SkeletonTile({ read, state, label }: {
  /** The newest landmarks (normalised image coordinates), or null when there is nothing to draw. */
  read: () => readonly Lm[] | null;
  state: SkeletonState;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const live = useRef({ read, state });
  live.current = { read, state };
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
      if (!W || !H) return;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      const img = live.current.read();
      if (!img) return;
      // the figure keeps its shape: drawn in a centred box of the camera's 3:4, whatever the tile's
      const side = Math.min(W, H * 0.75);
      ctx.save();
      ctx.translate((W - side) / 2, (H - side / 0.75) / 2);
      ctx.scale(side / W, side / 0.75 / H);
      drawSkeleton(ctx, img as Lm[], { colour: SKELETON_COLOURS[live.current.state], lineWidth: Math.max(3, W / 60) });
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 h-full w-full" />;
}
