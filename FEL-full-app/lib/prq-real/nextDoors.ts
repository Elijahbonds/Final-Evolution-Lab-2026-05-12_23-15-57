// Which training this adult can open today, for "What to do next" (nextMove.ts). Two reads the app already has; one that fails offers nothing.
import 'server-only';
import { accountRead } from '@/lib/program-ask/accountServer';
import { defaultDeps, programsOverview, signatureViewer } from '@/lib/signature/server';
import { NO_DOORS, type Doors } from './nextMove';

export async function nextDoors(user: { id: string; role?: string }): Promise<Doors> {
  try {
    const deps = defaultDeps();
    const [o, kept] = await Promise.all([
      signatureViewer(user.id, user.role, deps).then((v) => programsOverview(v, deps)).catch(() => null),
      accountRead(user).catch(() => null),
    ]);
    return { programs: o?.ready ? o.programs.filter((p) => !p.draft).map((p) => ({ id: p.id, title: p.title })) : [], plan: !kept || !!kept.body.saved };
  } catch { return NO_DOORS; }
}
