import { NextResponse } from 'next/server';
import { isSameOriginRequest, requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { createRequest, listRequests, MAX_SCREENSHOT_BYTES, QueueError } from '@/lib/hub/changeQueue/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY_BYTES = MAX_SCREENSHOT_BYTES + 64 * 1024;

const notFound = () => NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });

/**
 * GET /api/owner/change-queue: the queued change requests, read-only.
 * OWNER ONLY, AND SWITCHED OFF BY DEFAULT (HUB_CHANGE_QUEUE_ENABLED exactly '1' and the Mini Control owner pin).
 */
export async function GET(request: Request) {
  if (!(await requireChangeQueueOwner())) return notFound();
  if (!isSameOriginRequest(request)) return notFound();
  try {
    return NextResponse.json({ requests: await listRequests() }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'queue unavailable' }, { status: 500, headers: NO_STORE });
  }
}

/**
 * POST /api/owner/change-queue: L1 intake. multipart/form-data with "text" and an optional "screenshot".
 * Stores one JSON file (and the image) in the file queue. Runs nothing.
 */
export async function POST(request: Request) {
  if (!(await requireChangeQueueOwner())) return notFound();
  if (!isSameOriginRequest(request)) return notFound();
  try {
    const len = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(len) && len > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'the request is too large' }, { status: 413, headers: NO_STORE });
    }
    if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) {
      return NextResponse.json({ error: 'send the form as multipart/form-data' }, { status: 415, headers: NO_STORE });
    }
    const form = await request.formData();
    const shots = form.getAll('screenshot').filter((v) => typeof v !== 'string' && (v as File).size > 0) as File[];
    if (shots.length > 1) return NextResponse.json({ error: 'attach at most one screenshot' }, { status: 400, headers: NO_STORE });
    let screenshot: Buffer | null = null;
    if (shots.length === 1) {
      if (shots[0].size > MAX_SCREENSHOT_BYTES) return NextResponse.json({ error: 'the screenshot is too large (at most 5 MiB)' }, { status: 413, headers: NO_STORE });
      screenshot = Buffer.from(await shots[0].arrayBuffer());
    }
    const created = await createRequest({ text: form.get('text'), screenshot });
    return NextResponse.json({ request: created }, { status: 201, headers: NO_STORE });
  } catch (e) {
    if (e instanceof QueueError) return NextResponse.json({ error: e.message }, { status: e.status, headers: NO_STORE });
    return NextResponse.json({ error: 'could not save the request' }, { status: 500, headers: NO_STORE });
  }
}
