// "Athlete is asked at the start of each session" (owner, 2026-12-28). The question is a way to SAY a yes; it is never a
// yes. Pinned here on the real pieces: the consent state, the sender that makes the camera track, and a real LiveLink
// pair on the fake peer connection, so "no track exists before the athlete taps" is read off the link itself.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePC, installFakePeer, settle, signalPair } from '@/tests/helpers/fakePeer';
import { initialVideoConsent, videoAgreed, videoConsentStep, type VideoConsent, type VideoConsentEvent } from './videoConsent';
import { LiveVideoSender } from './videoSender';
import { coachAsksAtStart, VIDEO_ASK_WORDS, videoAskShown } from './videoAsk';
import type { Ctl } from './wire';

let undo = () => {};
beforeEach(() => { undo = installFakePeer(); vi.useFakeTimers(); });
afterEach(() => { undo(); vi.useRealTimers(); });
const { LiveLink } = await import('./link');

const run = (s: VideoConsent, events: VideoConsentEvent[]) => events.reduce(videoConsentStep, s);
const coachYes: VideoConsentEvent = { t: 'choose', who: 'coach', agree: true };
const clientYes: VideoConsentEvent = { t: 'choose', who: 'client', agree: true };

describe('when the question is on the client\'s screen', () => {
  it('only while the coach asks, the client has not said yes, and has not answered', () => {
    const asked = run(initialVideoConsent(true), [coachYes]);
    expect(videoAskShown(initialVideoConsent(true), false)).toBe(false);          // the coach has not asked
    expect(videoAskShown(asked, false)).toBe(true);
    expect(videoAskShown(asked, true)).toBe(false);                               // "Not now"
    expect(videoAskShown(run(asked, [clientYes]), false)).toBe(false);            // already yes
    expect(videoAskShown(run(asked, [{ t: 'gone', who: 'coach' }]), false)).toBe(false);
    expect(videoAskShown(run(asked, [{ t: 'end' }]), false)).toBe(false);
  });

  it('UNDER 18 OR AGE UNKNOWN: the question is never put, whatever the coach chose and whatever arrives', () => {
    expect(coachAsksAtStart(false, true)).toBe(false);
    const s = run(initialVideoConsent(false), [coachYes, clientYes]);
    expect(videoAskShown(s, false)).toBe(false);
    expect(videoAskShown({ eligible: false, coach: true, client: false }, false)).toBe(false);   // a forged state
    expect(videoAgreed(s)).toBe(false);
  });

  it('the coach\'s yes at the start is the coach\'s own choice: on asks, off does not; nothing is truthy by accident', () => {
    expect(coachAsksAtStart(true, true)).toBe(true);
    expect(coachAsksAtStart(true, false)).toBe(false);
    for (const v of [undefined, null, 1, 'true']) { expect(coachAsksAtStart(v as never, true)).toBe(false); expect(coachAsksAtStart(true, v as never)).toBe(false); }
  });

  it('THE QUESTION IS NOT A YES: with the coach asking, video is still not agreed until the client\'s own yes', () => {
    const asked = run(initialVideoConsent(true), [coachYes]);
    expect(videoAgreed(asked)).toBe(false);
    expect(videoAgreed(run(asked, [clientYes]))).toBe(true);
  });

  it('the new words are drafts for the owner; the yes button is the approved "Turn on video"', () => {
    expect(VIDEO_ASK_WORDS).toEqual({
      ask: 'Your coach would like to see you on camera.',
      detail: 'You choose. You can stop at any time. Nothing is recorded.',
      yes: 'Turn on video',
      notNow: 'Not now',
      on: 'Camera on: your coach can see you',
      coachChoice: 'Ask to see your client on camera',
      coachChoiceOn: 'Your client is asked when the session starts. Video starts only if they turn it on.',
      coachChoiceOff: 'Your client is not asked. You see the stick figure and the rep count.',
    });
  });
});

describe('on a real link: no camera track exists before the client taps', () => {
  const mic = { kind: 'audio', id: 'mic' } as unknown as MediaStreamTrack;
  type Cam = MediaStreamTrack & { stopped: boolean };

  /** Both pages' wiring, as components/coach/live does it: hello, each side's own `video` message, the sender on the client. */
  async function session(o: { eligible: boolean; coachAsks: boolean }) {
    const [sa, sb] = signalPair();
    const made: Cam[] = [];
    let coachState = initialVideoConsent(o.eligible);
    if (coachAsksAtStart(o.eligible, o.coachAsks)) coachState = videoConsentStep(coachState, coachYes);
    const client = { link: null as InstanceType<typeof LiveLink> | null };
    const sender = new LiveVideoSender<Cam>({
      eligible: o.eligible,
      makeTrack: async () => { const c = { kind: 'video', id: `cam${made.length}`, stopped: false, stop() { this.stopped = true; } } as unknown as Cam; made.push(c); return c; },
      setLinkVideo: (t) => client.link?.setVideo(t),
    });
    const coach: InstanceType<typeof LiveLink> = new LiveLink({
      role: 'coach', iceServers: [], signaller: sa.api, local: { audio: mic }, onPose() {}, onRemote() {},
      onCtl: (m: Ctl) => {
        if (m.t === 'hello' && m.role === 'client') { coachState = videoConsentStep(coachState, { t: 'gone', who: 'client' }); coach.sendCtl({ t: 'video', role: 'coach', agree: coachState.coach }); }
        if (m.t === 'video' && m.role === 'client') coachState = videoConsentStep(coachState, { t: 'choose', who: 'client', agree: m.agree });
      },
      onMode: (m) => { if (m === 'direct') { coach.sendCtl({ t: 'hello', role: 'coach', video: false }); coach.sendCtl({ t: 'video', role: 'coach', agree: coachState.coach }); } },
    });
    const cl: InstanceType<typeof LiveLink> = new LiveLink({
      role: 'client', iceServers: [], signaller: sb.api, local: { audio: mic }, onPose() {}, onRemote() {},
      onCtl: (m: Ctl) => {
        if (m.t === 'hello' && m.role === 'coach') { sender.apply({ t: 'gone', who: 'coach' }); cl.sendCtl({ t: 'video', role: 'client', agree: sender.state.client }); }
        if (m.t === 'video' && m.role === 'coach') sender.apply({ t: 'choose', who: 'coach', agree: m.agree });
      },
      onMode: (m) => { if (m === 'direct') { cl.sendCtl({ t: 'hello', role: 'client', video: false }); cl.sendCtl({ t: 'video', role: 'client', agree: sender.state.client }); } },
    });
    client.link = cl;
    await coach.start(); await cl.start(); await settle(80);
    const slot = () => (cl.peer as unknown as FakePC).transceivers.find((t) => t.receiver.track.kind === 'video')!;
    /** The client's tap: the page's chooseVideo. */
    const tap = async (agree: boolean) => { sender.apply({ t: 'choose', who: 'client', agree }); cl.sendCtl({ t: 'video', role: 'client', agree }); await settle(80); };
    return { coach, cl, sender, made, slot, tap, coachState: () => coachState };
  }

  it('the coach asks at the start: the client is asked, and until they tap there is no track, on the phone or on the link', async () => {
    const x = await session({ eligible: true, coachAsks: true });
    expect(videoAskShown(x.sender.state, false)).toBe(true);
    expect(x.made).toHaveLength(0);                                   // the camera track was never made
    expect(x.slot().sender.track).toBeNull();
    expect(x.slot().sender.history.filter(Boolean)).toHaveLength(0);  // and nothing was ever put on the link
    expect(x.slot().direction).toBe('inactive');
    expect(x.cl.sendingVideo).toBe(false);
    expect(videoAgreed(x.coachState())).toBe(false);
  });

  it('"Not now" (no message, no yes): still no track', async () => {
    const x = await session({ eligible: true, coachAsks: true });
    expect(videoAskShown(x.sender.state, true)).toBe(false);          // the page marked it answered
    await settle(80);
    expect(x.made).toHaveLength(0);
    expect(x.slot().sender.history.filter(Boolean)).toHaveLength(0);
  });

  it('"Turn on video": the one tap makes the track and puts it on the link; both pages agree it is on', async () => {
    const x = await session({ eligible: true, coachAsks: true });
    await x.tap(true);
    expect(x.made).toHaveLength(1);
    expect(x.slot().sender.track).toBe(x.made[0]);
    expect(x.slot().direction).toBe('sendonly');
    expect(videoAgreed(x.sender.state)).toBe(true);
    expect(videoAgreed(x.coachState())).toBe(true);
    await x.tap(false);                                               // and one tap stops it
    expect(x.slot().sender.track).toBeNull();
    expect(x.made[0].stopped).toBe(true);
  });

  it('the coach did not ask: nobody is asked, and the session is as it was (the client\'s yes alone sends nothing)', async () => {
    const x = await session({ eligible: true, coachAsks: false });
    expect(videoAskShown(x.sender.state, false)).toBe(false);
    await x.tap(true);
    expect(x.made).toHaveLength(0);
    expect(x.slot().sender.history.filter(Boolean)).toHaveLength(0);
  });

  it('UNDER 18 OR AGE UNKNOWN: the coach\'s choice does nothing, the client is not asked, and a tap makes no track', async () => {
    const x = await session({ eligible: false, coachAsks: true });
    expect(x.coachState()).toEqual({ eligible: false, client: false, coach: false });
    expect(videoAskShown(x.sender.state, false)).toBe(false);
    await x.tap(true);
    expect(x.made).toHaveLength(0);
    expect(x.slot().sender.history.filter(Boolean)).toHaveLength(0);
    expect(videoAgreed(x.coachState())).toBe(false);
  });
});
