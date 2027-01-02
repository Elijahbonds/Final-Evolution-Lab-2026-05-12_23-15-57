import { NextResponse } from 'next/server';
import { isSameOriginRequest, requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { createRequest, listRequests, MAX_SCREENSHOT_BYTES, QueueError, sniffImage } from '@/lib/hub/changeQueue/store';
import { BodyTooLarge, hasMediaType, readStreamBounded } from '@/lib/hub/changeQueue/httpBody';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY_BYTES = MAX_SCREENSHOT_BYTES + 64 * 1024;

const MAX_CONCURRENT_UPLOADS = 2;
let activeUploads = 0;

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
  if (!hasMediaType(request, 'multipart/form-data')) {
    return NextResponse.json({ error: 'send the form as multipart/form-data' }, { status: 415, headers: NO_STORE });
  }
  if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
    return NextResponse.json({ error: 'too many uploads at once; try again' }, { status: 429, headers: NO_STORE });
  }
  activeUploads += 1;
  try {
    const body = await readStreamBounded(request, MAX_BODY_BYTES);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(body), { headers: { 'content-type': request.headers.get('content-type') ?? '' } }).formData();
    } catch {
      return NextResponse.json({ error: 'the form could not be read' }, { status: 400, headers: NO_STORE });
    }
    for (const key of Array.from(form.keys())) {
      if (key !== 'text' && key !== 'screenshot') {
        return NextResponse.json({ error: 'the form contains an unexpected field' }, { status: 400, headers: NO_STORE });
      }
    }
    if (form.getAll('text').length !== 1 || typeof form.get('text') !== 'string') {
      return NextResponse.json({ error: 'type the change you want' }, { status: 400, headers: NO_STORE });
    }
    const shots = form.getAll('screenshot');
    if (shots.length > 1) return NextResponse.json({ error: 'attach at most one screenshot' }, { status: 400, headers: NO_STORE });
    let screenshot: Buffer | null = null;
    if (shots.length === 1) {
      const shot = shots[0];
      if (typeof shot === 'string') return NextResponse.json({ error: 'the screenshot must be an image file' }, { status: 400, headers: NO_STORE });
      if (shot.size > MAX_SCREENSHOT_BYTES) return NextResponse.json({ error: 'the screenshot is too large (at most 5 MiB)' }, { status: 413, headers: NO_STORE });
      if (shot.size === 0) {
        // A browser sends an empty file with an empty name when no screenshot was chosen.
        if (shot.name !== '') return NextResponse.json({ error: 'the screenshot is empty' }, { status: 400, headers: NO_STORE });
      } else {
        const kind = sniffImage(Buffer.from(await shot.slice(0, 16).arrayBuffer()));
        if (!kind) return NextResponse.json({ error: 'the screenshot must be a PNG, JPEG or WebP image' }, { status: 415, headers: NO_STORE });
        screenshot = Buffer.from(await shot.arrayBuffer());
      }
    }
    const created = await createRequest({ text: form.get('text'), screenshot });
    return NextResponse.json({ request: created }, { status: 201, headers: NO_STORE });
  } catch (e) {
    if (e instanceof BodyTooLarge) return NextResponse.json({ error: 'the request is too large' }, { status: 413, headers: NO_STORE });
    if (e instanceof QueueError) return NextResponse.json({ error: e.message }, { status: e.status, headers: NO_STORE });
    return NextResponse.json({ error: 'could not save the request' }, { status: 500, headers: NO_STORE });
  } finally {
    activeUploads -= 1;
  }
}
