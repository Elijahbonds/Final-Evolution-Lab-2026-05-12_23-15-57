import { NextResponse } from 'next/server';
import { isSameOriginRequest, requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { isSafeId, readScreenshot } from '@/lib/hub/changeQueue/store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
};
const notFound = () => NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });

/** GET /api/owner/change-queue/<id>/screenshot: the owner's own attached screenshot. Owner only, same gates. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireChangeQueueOwner())) return notFound();
  if (!isSameOriginRequest(request)) return notFound();
  const { id } = await ctx.params;
  if (!isSafeId(id)) return notFound();
  try {
    const img = await readScreenshot(id);
    if (!img) return notFound();
    const ext = img.type === 'image/png' ? 'png' : img.type === 'image/jpeg' ? 'jpg' : img.type === 'image/webp' ? 'webp' : null;
    if (!ext) return notFound();
    return new NextResponse(new Uint8Array(img.body), {
      headers: {
        ...NO_STORE,
        'Content-Type': img.type,
        'Content-Disposition': 'inline; filename="' + id + '.' + ext + '"',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  } catch {
    return notFound();
  }
}
