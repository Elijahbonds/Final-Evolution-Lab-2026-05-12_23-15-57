import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  try {
    return readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return files(p);
      return /\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts') ? [p] : [];
    });
  } catch {
    return [];
  }
}

describe('the live call does not record', () => {
  it('no recorder under the call or session trees', () => {
    const roots = ['lib/coach-store/call', 'components/coach-store/call', 'app/session'];
    const hit = roots.flatMap(files).filter((f) => /MediaRecorder|captureStream|recordRTC/i.test(readFileSync(f, 'utf8')));
    expect(hit).toEqual([]);
  });

  // Owner, 2026-12-26: "video if both agree". Joining opens the microphone only; the camera is opened by the consent
  // sender, and only it puts a track on the video slot. The rule and the sender are tested in lib/coach/live.
  it('joining opens no camera, and video goes on the call only through the consent sender', () => {
    const src = readFileSync('components/coach-store/call/room.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/getUserMedia\(\{ audio: true, video: true \}\)/);
    expect(src).toContain('getUserMedia({ audio: true, video: false })');
    // the one camera request sits inside makeTrack, which only the sender is given
    expect([...src.matchAll(/getUserMedia\(\{ video: true/g)]).toHaveLength(1);
    expect(src.indexOf('getUserMedia({ video: true')).toBeGreaterThan(src.indexOf('const makeTrack = async ()'));
    expect([...src.matchAll(/makeTrack/g)]).toHaveLength(2);
    expect(src).toContain('new LiveVideoSender<MediaStreamTrack>({');
    // no track is added to the connection but the microphone's, and the video slot starts empty
    expect([...src.matchAll(/pc\.addTrack\(/g)]).toHaveLength(1);
    expect(src).toContain("pc.addTransceiver('video', { direction: 'sendrecv' })");
    // a screen share needs the same agreement
    expect(src.indexOf('getDisplayMedia({ video: true })')).toBeGreaterThan(src.indexOf('!senderRef.current?.sending'));
    // the other person's picture is on the page only while both agree
    expect(src).toContain('const want = agreed ? remoteStreamRef.current : null;');
  });
});
