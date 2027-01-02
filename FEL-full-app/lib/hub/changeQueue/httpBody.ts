/** Bounded stream reading and exact media-type checks for the Hub Change Queue. */
export class BodyTooLarge extends Error {
  constructor() { super('body exceeds the size limit'); }
}

export function hasMediaType(request: Request, expected: 'application/json' | 'multipart/form-data'): boolean {
  const raw = request.headers.get('content-type');
  if (!raw) return false;
  if (expected === 'application/json') return raw === 'application/json';
  return /^multipart\/form-data;\s*boundary=(?:"[A-Za-z0-9'()+_,./:=?-]{1,70}"|[A-Za-z0-9'()+_,./:=?-]{1,70})$/i.test(raw);
}

/** Reads a body while counting bytes, and cancels the stream as soon as the limit is exceeded. */
export async function readStreamBounded(
  message: { headers: Headers; body: ReadableStream<Uint8Array> | null },
  max: number,
): Promise<Buffer> {
  const declared = message.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared) && Number(declared) > max) {
    void message.body?.cancel().catch(() => undefined);
    throw new BodyTooLarge();
  }
  if (!message.body) return Buffer.alloc(0);
  const reader = message.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        void reader.cancel().catch(() => undefined);
        throw new BodyTooLarge();
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } catch (e) {
    void reader.cancel().catch(() => undefined);
    throw e;
  } finally {
    try { reader.releaseLock(); } catch { /* the stream already ended */ }
  }
  return Buffer.concat(chunks, total);
}
