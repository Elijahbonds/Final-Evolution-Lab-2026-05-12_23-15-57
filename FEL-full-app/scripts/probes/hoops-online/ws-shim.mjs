// lane/hoops-online PROBE ONLY: a minimal stand-in for the `ws` package, so the real netd (server/netd/src/index.ts) can run on this
// machine, which has no `ws` installed (server/netd/node_modules is absent and the app's node_modules does not carry it; the lane
// rules forbid installing). It speaks just what netd uses: WebSocketServer({ server }) 'connection', and per socket send / close /
// terminate / ping, 'message' / 'close' / 'error' / 'pong', readyState and WebSocket.OPEN. RFC 6455 text frames, masked from the
// client, ping/pong and close; fragments are joined. NEVER shipped: netd's Docker build installs the real `ws` (server/netd/package.json).
// Loaded by ws-shim-register.mjs (node --import), which maps the bare specifier 'ws' here.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export class WebSocket extends EventEmitter {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  constructor(socket) {
    super();
    if (typeof socket === 'string') { this._dial(socket); return; }
    this.readyState = 1;
    this._s = socket; this._buf = Buffer.alloc(0); this._frag = [];
    socket.setNoDelay(true);
    socket.on('data', (d) => { this._buf = Buffer.concat([this._buf, d]); this._read(); });
    socket.on('close', () => this._closed());
    socket.on('error', (e) => { this.emit('error', e); this._closed(); });
  }
  /** A client, as netd's own socket tests open one: `new WebSocket(url)` over Node's built-in WebSocket (lane/world-change). */
  _dial(url) {
    const w = new globalThis.WebSocket(url); this.readyState = 0;
    w.onopen = () => { this.readyState = 1; this.emit('open'); };
    w.onmessage = (e) => this.emit('message', Buffer.from(String(e.data)), false);
    w.onerror = () => this.emit('error', new Error('socket error'));
    w.onclose = (e) => { this.readyState = 3; this.emit('close', e.code, Buffer.from(e.reason ?? '')); };
    this.send = (d) => w.send(String(d)); this.close = (c, r) => w.close(c, r); this.terminate = () => w.close();
  }
  _closed() { if (this.readyState === 3) return; this.readyState = 3; this.emit('close', 1006, Buffer.alloc(0)); }
  _frame(op, payload) {
    const n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
    try { this._s.write(Buffer.concat([head, payload])); } catch { /* gone */ }
  }
  send(data) { if (this.readyState !== 1) return; this._frame(1, Buffer.from(String(data))); }
  ping() { if (this.readyState === 1) this._frame(9, Buffer.alloc(0)); }
  close(code = 1000, reason = '') {
    if (this.readyState >= 2) return;
    this.readyState = 2;
    const b = Buffer.alloc(2 + Buffer.byteLength(reason)); b.writeUInt16BE(code, 0); b.write(reason, 2);
    this._frame(8, b);
    setTimeout(() => { try { this._s.end(); } catch { /* gone */ } }, 50);
  }
  terminate() { try { this._s.destroy(); } catch { /* gone */ } this._closed(); }
  _read() {
    for (;;) {
      const b = this._buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      const mOff = off; if (masked) off += 4;
      if (b.length < off + len) return;
      let p = b.subarray(off, off + len);
      if (masked) { const m = b.subarray(mOff, mOff + 4); p = Buffer.from(p); for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3]; }
      this._buf = b.subarray(off + len);
      if (op === 8) { if (this.readyState === 1) { this.readyState = 2; this._frame(8, p.subarray(0, 2)); } try { this._s.end(); } catch { /* gone */ } this._closed(); return; }
      if (op === 9) { this._frame(10, p); continue; }
      if (op === 10) { this.emit('pong', p); continue; }
      if (op === 0 || op === 1 || op === 2) {
        this._frag.push(p);
        if (!fin) continue;
        const all = Buffer.concat(this._frag); this._frag = [];
        this.emit('message', all, op === 2);
      }
    }
  }
}

export class WebSocketServer extends EventEmitter {
  constructor({ server }) {
    super();
    /** The open sockets, as `ws` keeps them (netd's /healthz and its connection limit read the size; lane/world-change). */
    this.clients = new Set();
    server.on('upgrade', (req, socket) => {
      const key = req.headers['sec-websocket-key'];
      if (!key) { socket.destroy(); return; }
      const accept = createHash('sha1').update(key + GUID).digest('base64');
      socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
      const ws = new WebSocket(socket); this.clients.add(ws); ws.on('close', () => this.clients.delete(ws));
      this.emit('connection', ws, req);
    });
  }
}
export default { WebSocket, WebSocketServer };
