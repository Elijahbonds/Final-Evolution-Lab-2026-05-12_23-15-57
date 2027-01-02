import 'server-only';
import net from 'node:net';

// Qwen (127.0.0.1:11440) and Flint (127.0.0.1:8082) must never run together.
// This only detects Flint; it never starts or stops it.
export const FLINT_HOST = '127.0.0.1';
export const FLINT_PORT = 8082;
const FLINT_CHECK_TIMEOUT_MS = 1000;

export function assertFlintNotServing(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let done = false;
    let socket: net.Socket | undefined;
    const finish = (code?: 'INFRA_FLINT_CONFLICT' | 'INFRA_FLINT_CHECK_FAILED'): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket?.destroy();
      if (code) reject(new Error(code));
      else resolve();
    };
    const timer = setTimeout(() => finish('INFRA_FLINT_CHECK_FAILED'), FLINT_CHECK_TIMEOUT_MS);
    try {
      socket = net.connect({ host: FLINT_HOST, port: FLINT_PORT });
      socket.once('connect', () => finish('INFRA_FLINT_CONFLICT'));
      socket.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'ECONNREFUSED') finish();
        else finish('INFRA_FLINT_CHECK_FAILED');
      });
      socket.once('close', () => {
        if (!done) finish('INFRA_FLINT_CHECK_FAILED');
      });
    } catch {
      finish('INFRA_FLINT_CHECK_FAILED');
    }
  });
}
