import { NextResponse } from 'next/server';
import { requireMiniControlOwner } from '@/lib/hub/miniControl/access';
import { readScreenImage } from '@/lib/hub/miniControl/source';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
};

/**
 * GET /api/owner/mini-control/screen: the latest screen image of the Mac Mini, read-only.
 * Same two gates as the snapshot route: switch exactly '1' and owner, otherwise 404. The file name is fixed
 * (screen.jpg in the snapshot directory), so the request cannot choose a path.
 */
export async function GET(request?: Request) {
  if (!(await requireMiniControlOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  if (!request || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  const img = await readScreenImage();
  if (!img) return NextResponse.json({ error: 'no screen image' }, { status: 404, headers: NO_STORE });
  return new NextResponse(new Uint8Array(img.body), { headers: { ...NO_STORE, 'Content-Type': img.contentType } });
}
