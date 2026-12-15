import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { completeText } from '@/lib/cell-engine';
import { abacusAvailable, aiComingSoonResponse, AiDisabledError } from '@/lib/abacus/killSwitch';
import { rateLimit } from '@/lib/rate-limit';
import { isStudioModesEnabled } from '@/lib/flags';
import { readDobYear, type GateDb } from '@/lib/privacy/scanSaveGate';
import { AI_BUILDER_AGE_REFUSED, aiBuilderAllowed } from '@/lib/nexus-studio/aiAccess';
import { AI_MODE_LIMITS, aiModeSystem, aiModeUser, sanitizeAiModeEdits } from '@/lib/nexus-studio/aiModeEdits';
import { newModeDef, sanitizeModeDef } from '@/lib/nexus-studio/modeDef';
import { studioAudienceOk, studioNotFound } from '@/lib/nexus-studio/audience';

export const dynamic = 'force-dynamic';

/** Per account: a burst and a day (each answer is one model call). The venue builder's numbers (app/api/cell/venue), own keys. */
const MODE_AI_RATE = { minute: { limit: 6, windowMs: 60_000 }, day: { limit: 120, windowMs: 86_400_000 } } as const;
/** The request body's ceiling (a full mode is ~10 kB of JSON). */
const MODE_AI_MAX_BODY = 64_000;

/**
 * POST /api/cell/mode  { description: string, mode: StudioModeDef | null }  →  { edits: AiModeEdit[], dropped: number }
 *
 * finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.7): "Describe a mode". CELL answers a creator's description with MODE EDITS in a
 * closed vocabulary (lib/nexus-studio/aiModeEdits.ts) — never code — which the browser compiles into ONE command on the Studio's
 * undo stack. Beside the venue builder (app/api/cell/venue, unchanged), with the same gates in the same order, after its own flag:
 *   0. STUDIO_MODES_ENABLED (with NEXUS_STUDIO_ENABLED; lib/flags.ts isStudioModesEnabled) — off: a 404 before anything, today's
 *      behaviour; it stays off in production until the owner approves Privacy §1–§3 text naming mode requests;
 *   1. the ABACUS kill switch; 2. signed in; 2b. NEX-01: the Studio's audience (role from the database, founder or admin);
 *   3. a rate limit per account; 4. teens (13–17) and adults from the database's User.dobYear (aiAccess.ts); 5. the body: a capped
 *      description and a mode run through the import sanitiser.
 * What is sent: the description and the mode's data (modeBrief) — never the account, a character, a look, the venue or an age.
 * What comes back is sanitised here AND again in the browser; the model's text itself is never returned or executed, and the
 * route keeps no prompt.
 * PRACTICE ONLY: a Studio-made mode has no XP, currency, score submission or reward. This route touches no session, wallet, arena,
 * ladder or PRQ (lib/nexus-studio/modeInterpreter.wiring.test.ts holds its imports).
 */
export async function POST(req: Request) {
  if (!isStudioModesEnabled()) return studioNotFound();
  if (!abacusAvailable()) return aiComingSoonResponse('studio');
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await studioAudienceOk(prisma, userId))) return studioNotFound();

    for (const [name, w] of [['minute', MODE_AI_RATE.minute], ['day', MODE_AI_RATE.day]] as const) {
      const rl = rateLimit(`cell-mode:${name}:${userId}`, w.limit, w.windowMs);
      if (!rl.ok) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } });
    }

    if (!aiBuilderAllowed(await readDobYear(prisma as unknown as GateDb, userId, 'cell_mode'))) {
      return NextResponse.json({ ...AI_BUILDER_AGE_REFUSED }, { status: 403 });
    }

    const text = await req.text().catch(() => '');
    if (text.length > MODE_AI_MAX_BODY) return NextResponse.json({ error: 'body_too_large' }, { status: 413 });
    let body: unknown = null;
    try { body = JSON.parse(text); } catch { body = null; }
    const b = (body && typeof body === 'object' ? body : {}) as { description?: unknown; mode?: unknown };
    const description = typeof b.description === 'string' ? b.description.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
    if (!description) return NextResponse.json({ error: 'description_required' }, { status: 400 });
    if (description.length > AI_MODE_LIMITS.description) return NextResponse.json({ error: 'description_too_long' }, { status: 400 });
    // a new mode (null) is drafted from the defaults; anything else goes through the import sanitiser first
    const mode = b.mode === null || b.mode === undefined ? newModeDef('Target Attack', undefined, 'mode_draft') : sanitizeModeDef(b.mode);
    if (!mode) return NextResponse.json({ error: 'mode_invalid' }, { status: 400 });

    const answer = await completeText({
      role: 'builder', jsonMode: true, maxTokens: 2000,
      messages: [{ role: 'system', content: aiModeSystem() }, { role: 'user', content: aiModeUser(description, mode) }],
    });
    const { edits, dropped } = sanitizeAiModeEdits(answer);
    return NextResponse.json({ edits, dropped }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof AiDisabledError) return aiComingSoonResponse('studio');
    console.error('[cell/mode] error', e instanceof Error ? e.name : 'unknown');
    return NextResponse.json({ error: 'ai_failed' }, { status: 502 });
  }
}
