import type { ReactNode } from 'react';
import type { DiskState, MiniControlResponse, MiniControlSnapshot } from '@/lib/hub/miniControl/types';
import { HEAVY_JOB_FLOOR_MIB, MODELS, SHIP_FLOOR_MIB } from '@/lib/hub/miniControl/types';
import { Title } from '@/components/ui/fel/title';

/** Mini Control view: mobile-first cards, readable on an iPhone, two columns on a wide screen. View-only. */

const NR = 'not reported';

export function fmtMiB(v: number | null): string {
  return v === null ? NR : v.toLocaleString('en-US') + ' MiB';
}
export function fmtPct(v: number | null): string {
  return v === null ? NR : (Math.round(v * 10) / 10).toLocaleString('en-US') + '%';
}
function pct(part: number | null, total: number | null): number {
  if (part === null || total === null || total <= 0) return 0;
  return Math.max(0, Math.min(100, (part / total) * 100));
}
function when(iso: string | null): string {
  if (!iso) return NR;
  return new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' PT';
}

const DISK_TEXT: Record<DiskState, string> = {
  ok: 'Above both floors',
  below_ship_floor: 'Below the ship floor: no ship can run',
  below_heavy_floor: 'Below the heavy-job floor: no heavy job and no ship can run',
};

function Card({ title, children, tone, id }: { title: string; children: ReactNode; tone?: 'alert' | 'warn'; id: string }) {
  const border = tone === 'alert' ? 'border-red-500' : tone === 'warn' ? 'border-amber-400' : 'border-zinc-800';
  return (
    <section data-card={id} aria-labelledby={'mc-' + id} className={'min-w-0 rounded-2xl border bg-zinc-900/80 p-4 shadow ' + border}>
      <h2 id={'mc-' + id} className="text-sm font-semibold uppercase tracking-wide text-zinc-300">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Bar({ value, color, label }: { value: number; color: string; label: string }) {
  return (
    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className="h-full rounded-full" style={{ width: value + '%', background: color }} />
    </div>
  );
}

function Big({ value, sub }: { value: string; sub?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-3xl font-bold tabular-nums text-white">{value}</span>
      {sub && <span className="text-sm text-zinc-300">{sub}</span>}
    </p>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <span className="text-zinc-300">{k}</span>
      <span className="text-right font-medium tabular-nums text-zinc-100">{v}</span>
    </div>
  );
}

function DiskCard({ s, state }: { s: MiniControlSnapshot; state: DiskState | null }) {
  const free = s.disk.freeMiB;
  const tone = state === 'below_heavy_floor' ? 'alert' : state === 'below_ship_floor' ? 'warn' : undefined;
  const color = state === 'below_heavy_floor' ? 'var(--fel-crimson)' : state === 'below_ship_floor' ? 'var(--fel-rarity-legendary)' : 'var(--fel-emerald)';
  const scale = Math.max(SHIP_FLOOR_MIB * 2, free ?? 0);
  return (
    <Card title="Disk free" id="disk" tone={tone}>
      <Big value={fmtMiB(free)} sub={s.disk.volume ?? undefined} />
      <div className="relative mt-3 h-3 w-full rounded-full bg-zinc-800" aria-hidden="true">
        <div className="h-full rounded-full" style={{ width: pct(free, scale) + '%', background: color }} />
        <span className="absolute -top-1 h-5 w-0.5 bg-red-400" style={{ left: pct(HEAVY_JOB_FLOOR_MIB, scale) + '%' }} />
        <span className="absolute -top-1 h-5 w-0.5 bg-amber-300" style={{ left: pct(SHIP_FLOOR_MIB, scale) + '%' }} />
      </div>
      <div className="mt-2">
        <Row k="Heavy-job floor" v={HEAVY_JOB_FLOOR_MIB.toLocaleString('en-US') + ' MiB'} />
        <Row k="Ship floor" v={SHIP_FLOOR_MIB.toLocaleString('en-US') + ' MiB'} />
      </div>
      <p data-disk-state={state ?? 'unknown'} role={tone ? 'alert' : undefined}
        className={'mt-2 rounded-lg px-3 py-2 text-sm font-semibold ' + (tone === 'alert' ? 'bg-red-600 text-white' : tone === 'warn' ? 'bg-amber-400 text-black' : 'bg-emerald-500/15 text-emerald-200')}>
        {state ? DISK_TEXT[state] : 'Free disk ' + NR}
      </p>
    </Card>
  );
}

function ModelCard({ s, data }: { s: MiniControlSnapshot; data: MiniControlResponse }) {
  const loaded = s.model.loaded ? MODELS[s.model.loaded] : null;
  const pre = data.swapPrecheck;
  const target = pre ? MODELS[pre.to] : null;
  return (
    <Card title="Local model" id="model">
      <Big value={loaded ? loaded.label : 'No model loaded'} />
      <div className="mt-2">
        <Row k="Speed" v={s.model.tokensPerSecond === null ? NR : s.model.tokensPerSecond.toLocaleString('en-US') + ' tokens/sec'} />
        {loaded?.port ? <Row k="Server port" v={String(loaded.port)} /> : null}
        <Row k="Model server" v={s.model.serverReachable === null ? NR : s.model.serverReachable ? 'answering' : 'not answering'} />
      </div>
      <div className="mt-4 rounded-xl border border-zinc-700 bg-zinc-950/60 p-3" data-swap="disabled">
        <button type="button" disabled aria-disabled="true"
          className="w-full cursor-not-allowed rounded-lg bg-zinc-700 px-4 py-3 text-base font-semibold text-zinc-300 opacity-70">
          {target ? 'Swap to ' + target.label : 'Swap model'}
        </button>
        <p className="mt-2 text-sm font-semibold text-amber-200">Needs security review. Swapping is switched off in this view-only version.</p>
        {pre && (
          <div className="mt-2" data-precheck={pre.result}>
            <p className="text-sm text-zinc-300">Memory pre-check the swap would use:</p>
            <Row k="Usable memory" v={fmtMiB(pre.usableMiB)} />
            <Row k={target ? target.label + ' needs about' : 'Needs about'} v={fmtMiB(pre.neededMiB)} />
            <p className={'mt-1 text-sm font-semibold ' + (pre.result === 'fits' ? 'text-emerald-300' : pre.result === 'does_not_fit' ? 'text-red-300' : 'text-zinc-300')}>
              {pre.result === 'fits' ? 'Would fit' : pre.result === 'does_not_fit' ? 'Would not fit' : 'Cannot tell: free memory ' + NR}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

function JobsCard({ s }: { s: MiniControlSnapshot }) {
  const lock = s.heavyLock;
  return (
    <Card title="Agent jobs and heavy lock" id="jobs" tone={lock.held ? 'warn' : undefined}>
      <div className="grid grid-cols-2 gap-3">
        <Big value={s.jobs.running === null ? NR : String(s.jobs.running)} sub="running" />
        <Big value={s.jobs.queued === null ? NR : String(s.jobs.queued)} sub="queued" />
      </div>
      <p data-lock={lock.held === null ? 'unknown' : lock.held ? 'held' : 'free'}
        className={'mt-3 rounded-lg px-3 py-2 text-sm font-semibold ' + (lock.held ? 'bg-amber-400 text-black' : 'bg-zinc-800 text-zinc-100')}>
        {lock.held === null ? 'Heavy lock ' + NR : lock.held ? 'Heavy lock held' + (lock.holder ? ' by ' + lock.holder : '') + (lock.since ? ' since ' + when(lock.since) : '') : 'Heavy lock free'}
      </p>
      {s.jobs.items.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800">
          {s.jobs.items.map((j, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              <span className="min-w-0 break-words text-zinc-100">{j.name}</span>
              <span className="shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200">{j.state}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ScreenCard({ s, tick }: { s: MiniControlSnapshot; tick: number }) {
  return (
    <Card title="Live screen" id="screen">
      {s.screen.available ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={'/api/owner/mini-control/screen?t=' + tick} alt="Latest screen image of the Mac Mini"
          className="h-auto w-full rounded-xl border border-zinc-800 bg-black" width={s.screen.width ?? 1280} height={s.screen.height ?? 800} />
      ) : (
        <p className="text-sm text-zinc-300">No recent screen image. Screen capture is off by default and runs only while this page is open.</p>
      )}
      <p className="mt-2 text-xs text-zinc-300">
        {s.screen.capturedAt ? 'Captured ' + when(s.screen.capturedAt) + '. ' : ''}Refreshes every 5 seconds while this page is open.
      </p>
    </Card>
  );
}

export function MiniControlView({ data, screenTick = 0, offline = false }: { data: MiniControlResponse; screenTick?: number; offline?: boolean }) {
  const s = data.snapshot;
  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl bg-zinc-950 px-4 pb-10 pt-6 text-zinc-100 sm:px-6">
      <header className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">Hub · owner only · view only</p>
        <Title className="mt-1">Mini Control</Title>
        <p className="mt-1 text-sm text-zinc-300" data-status>
          {s ? 'Reading from ' + when(s.capturedAt) + (data.ageSeconds !== null ? ' (' + data.ageSeconds + ' s ago)' : '') : 'No reading yet'}
          {s?.host.name ? ' · ' + s.host.name : ''}
        </p>
      </header>

      {s?.sample && (
        <p data-sample className="mb-4 rounded-xl border border-amber-400/60 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-200">
          Sample data: every number and the screen image on this page are made up for a preview.
        </p>
      )}
      {(data.stale || offline) && s && (
        <p data-stale role="status" className="mb-4 rounded-xl border border-amber-400/60 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-200">
          {offline ? 'Could not refresh. Showing the last reading.' : 'This reading is old. The collector on the Mini may have stopped.'}
        </p>
      )}

      {s && (data.diskState === 'below_heavy_floor' || data.diskState === 'below_ship_floor') && (
        <p data-disk-alert className={'mb-4 rounded-xl px-3 py-3 text-base font-semibold ' + (data.diskState === 'below_heavy_floor' ? 'bg-red-600 text-white' : 'bg-amber-400 text-black')}>
          Disk alert: {fmtMiB(s.disk.freeMiB)} free. {DISK_TEXT[data.diskState]}.
        </p>
      )}

      {!s ? (
        <p data-empty className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 text-base text-zinc-200">
          {data.reason === 'unreadable' ? 'The latest Mini reading could not be read.' : 'No Mini reading has arrived yet.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card title="Memory" id="memory" tone={s.memory.pressure === 'critical' ? 'alert' : s.memory.pressure === 'warn' ? 'warn' : undefined}>
            <Big value={fmtMiB(s.memory.usedMiB)} sub={s.memory.totalMiB !== null ? 'used of ' + fmtMiB(s.memory.totalMiB) : undefined} />
            <Bar value={pct(s.memory.usedMiB, s.memory.totalMiB)} color="var(--fel-rarity-rare)" label="Memory used" />
            <div className="mt-2">
              <Row k="Available" v={fmtMiB(s.memory.availableMiB)} />
              <Row k="Swap used" v={fmtMiB(s.memory.swapUsedMiB)} />
              <Row k="Pressure" v={s.memory.pressure ?? NR} />
            </div>
          </Card>

          <Card title="Processor and graphics" id="cpu">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-sm text-zinc-300">CPU</p>
                <Big value={fmtPct(s.cpu.usedPercent)} />
                <Bar value={s.cpu.usedPercent ?? 0} color="var(--fel-rarity-epic)" label="CPU used" />
              </div>
              <div>
                <p className="text-sm text-zinc-300">GPU</p>
                <Big value={fmtPct(s.gpu.usedPercent)} />
                <Bar value={s.gpu.usedPercent ?? 0} color="var(--fel-crimson-read)" label="GPU used" />
              </div>
            </div>
            <div className="mt-2">
              <Row k="Cores" v={s.cpu.cores === null ? NR : String(s.cpu.cores)} />
              <Row k="Load average (1 min)" v={s.cpu.loadAvg1 === null ? NR : String(s.cpu.loadAvg1)} />
            </div>
          </Card>

          <DiskCard s={s} state={data.diskState} />
          <ModelCard s={s} data={data} />
          <JobsCard s={s} />
          <ScreenCard s={s} tick={screenTick} />
        </div>
      )}
    </main>
  );
}
