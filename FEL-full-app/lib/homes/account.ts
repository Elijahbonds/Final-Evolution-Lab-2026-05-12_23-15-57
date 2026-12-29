/**
 * HOMES: a copy on the account (lane/homes-cities). `homes.account` ships 0 and nothing imports this file until it is 1: the owner has not
 * said yes yet (docs/HOMES-CITIES-PLAN.md section 12 has the question). No new table, route or server rule: a home travels as ONE ordinary
 * Studio project with a fixed id, holding one building, through the routes "Save to account" already has, so their rules hold as they are:
 * signed in, 13 and over, the server switch STUDIO_CLOUD_SAVE_ENABLED, the size caps, the export of my data, deletion with the account.
 *
 * The device stays first. The first copy is made only when the player asks. After that, leaving the build tool sends a change, but only on
 * top of the copy this device last saw. When the account holds another home, nothing is chosen for the player: both ways are offered, and
 * the home that is replaced here goes into the spare slot. A device that never kept a home never sends its starter cottage.
 */
import { deviceSync, fetchAccountApi, removeFromAccount, type AccountApi, type DeviceSync, type SyncCtx } from '../nexus-studio/cloudSync';
import { projectFingerprint, syncAction } from '../nexus-studio/cloudSave';
import { IDENTITY, STUDIO_DOC_KIND, STUDIO_DOC_VERSION, type StudioProject } from '../nexus-studio/doc';
import type { KV } from '../nexus-studio/storage';
import { readBuild, type BuildDoc } from './doc';
import { HOMES_KEY, homeStorage, type HomeStore } from './save';

export const HOME_PROJECT_ID = 'home_v1';
const BORN = '2026-01-01T00:00:00.000Z';   // fixed: when a home was begun is nobody's business, and it must not read as a change

/** The home as a Studio project. The same home is always the same project (updatedAt aside). */
export function homeProject(doc: BuildDoc, now = new Date()): StudioProject {
  return {
    kind: STUDIO_DOC_KIND, version: STUDIO_DOC_VERSION, id: HOME_PROJECT_ID, name: 'Your home', createdAt: BORN, updatedAt: now.toISOString(),
    venues: [{ id: 'home_plot', name: 'Your plot', base: { spec: 'venice', target: 'onevone' }, mood: 'goldenHour', baseDressing: 'keep', weather: 'natural', intro: 'none', replayAngles: [], glossyFloor: false,
      objects: [{ id: 'home_house', name: 'Your home', type: 'building', template: doc.template, doc, t: IDENTITY }] }],
    activeVenueId: 'home_plot', characters: [], scripts: [],
  };
}
/** The home inside a project read back; null when there is none (someone opened it in the Studio and took the house away). */
export function homeOfProject(p: StudioProject): BuildDoc | null {
  for (const v of p.venues) for (const o of v.objects) if (o.type === 'building' && o.doc) { const r = readBuild(o.doc); if (r.ok) return r.doc; }
  return null;
}
/** The home this device really keeps; null when it never kept one or cannot read it (loadHome would answer the starter cottage, and that must
 *  never pass for the player's own home here). */
export function keptHome(store: HomeStore | null = homeStorage()): BuildDoc | null {
  try { const raw = store?.getItem(HOMES_KEY), r = raw ? readBuild((JSON.parse(raw) as { home?: unknown } | null)?.home) : null; return r?.ok ? r.doc : null; } catch { return null; }
}

/** none: no copy yet. same: the copy is this home. ahead: only this device changed. other: the account holds a different home. */
export type CopyState = 'none' | 'same' | 'ahead' | 'other';
export interface HomeCopy { state: CopyState; /** May this account save now (age, switch)? Reading back and deleting never ask. */ can: boolean; here: boolean; rev: number }

export class HomeAccount {
  private ctx: SyncCtx | null = null;
  constructor(private readonly api: AccountApi = fetchAccountApi(), private readonly device: DeviceSync = deviceSync(homeStorage() as KV | null), private readonly kept: () => BuildDoc | null = () => keptHome()) {}

  /** Null: a guest, or no answer (the home on this device is untouched either way). */
  async look(): Promise<HomeCopy | null> {
    const l = await this.api.list();
    if (!l.ok) return null;
    this.ctx = { api: this.api, device: this.device, account: l.account };
    const mine = this.kept(), row = l.projects.find((p) => p.projectId === HOME_PROJECT_ID) ?? null, can = l.saving.enabled && l.saving.allowed;
    const out = (state: CopyState): HomeCopy => ({ state, can, here: !!mine, rev: row?.rev ?? 0 });
    if (!row) return out('none');
    if (!mine) { this.device.forget(l.account, HOME_PROJECT_ID); return out('other'); }   // whatever is built here next is another home: ask, never send it over the copy
    const a = syncAction(homeProject(mine), this.device.record(l.account, HOME_PROJECT_ID), row);
    return out(a.kind === 'none' ? 'same' : a.kind === 'push' ? 'ahead' : 'other');
  }
  /** The player asked: this device's home goes to the account, on top of the copy they were shown (`rev`), never of a newer one. */
  async keep(rev: number): Promise<boolean> {
    const mine = this.kept();
    if (!this.ctx || !mine) return false;
    const p = homeProject(mine), r = await this.api.put(p, rev);
    if (!r.ok) return false;
    this.agree(p, r.rev);
    return true;
  }
  /** The home on the account, for this device to take (the caller puts the one here into the spare slot). */
  async bring(): Promise<BuildDoc | null> {
    if (!this.ctx) return null;
    const g = await this.api.get(HOME_PROJECT_ID), doc = g.ok ? homeOfProject(g.project) : null;
    if (g.ok && doc) this.agree(homeProject(doc), g.rev);
    return doc;
  }
  remove(): Promise<boolean> { return this.ctx ? removeFromAccount(this.ctx, HOME_PROJECT_ID) : Promise.resolve(false); }
  /** Leaving the build tool: send a change on top of the copy this device last saw. Anything else waits for the player. */
  async follow(): Promise<HomeCopy | null> {
    const s = await this.look();
    if (!s || !s.can || s.state !== 'ahead') return s;
    return (await this.keep(s.rev)) ? { ...s, state: 'same', rev: s.rev + 1 } : this.look();
  }
  private agree(p: StudioProject, rev: number): void { if (this.ctx) this.device.setRecord(this.ctx.account, { projectId: p.id, rev, fingerprint: projectFingerprint(p) }); }
}
