// lib/coach/live/videoConsent.ts — who has agreed to video in a live session, and whether any may be sent.
//
// THE OWNER'S RULE (fitness service card 2, 2026-12-26): "Skeleton and rep count by default, video if both agree."
//
//   · A session starts with video OFF. The coach receives the stick figure, the rep count and the form flags.
//   · Video is sent only after BOTH people say yes, each on their own screen. Nothing is saved between sessions.
//     OWNER, 2026-12-28 ("Athlete is asked at the start of each session"): the coach's yes may be said on the coach's
//     own start screen, each session, and the client is then asked once on their phone (lib/coach/live/videoAsk.ts).
//     The client's yes is still only ever the client's own tap, during the session.
//   · Either person can take their yes back at any moment. Video is off from that instant.
//   · An under-18, or an account whose age is not known, can never turn video on. The server's door decides that
//     (lib/coach/live/gate.ts `clientVideo`: a verified adult client; the coach is always a verified adult). When the
//     door says no, every yes is ignored and the state can never be on.
//   · When the other person leaves or their page starts again, their yes is gone and they must give it again.
//   · Both screens show the same three facts: mine, theirs, and whether video is on.
//   · ONE COACH AND ONE ATHLETE PER AGREEMENT. This state has two voices and no more, so one person's yes can never
//     stand for another's. OWNER, 2026-12-28 ("Yes, I see each athlete's video on my board"): a group session now holds
//     ONE of these states PER ATHLETE (lib/group-sessions/coach.ts), each athlete's picture goes to the coach only,
//     and an athlete never receives another athlete's (lib/group-sessions/star.ts). This replaces the rule of
//     2026-12-26 that a group session never carried athlete video. videoConsent.test.ts pins the two voices.
//
// Pure: a state and an event in, a state out. No DOM, no network. The camera track itself is made and stopped by
// lib/coach/live/videoSender.ts, which reads this state and nothing else.

import type { LiveRole } from './gate';

export interface VideoConsent {
  /** The door's answer: both people are verified adults. False can never become true inside a session. */
  eligible: boolean;
  client: boolean;
  coach: boolean;
}

export type VideoConsentEvent =
  /** One person's own choice, made on their own screen or received from the other's. */
  | { t: 'choose'; who: LiveRole; agree: boolean }
  /** That person left, or their page started again: their yes is gone. */
  | { t: 'gone'; who: LiveRole }
  /** The session ended. */
  | { t: 'end' };

/** Where every session starts: nobody has agreed. */
export function initialVideoConsent(eligible: boolean): VideoConsent {
  return { eligible: eligible === true, client: false, coach: false };
}

/** The next state. A session that is not eligible stays at "nobody has agreed" whatever arrives. */
export function videoConsentStep(s: VideoConsent, e: VideoConsentEvent): VideoConsent {
  if (!s.eligible) return s.client || s.coach ? { eligible: false, client: false, coach: false } : s;
  switch (e.t) {
    case 'choose': {
      if (e.who !== 'client' && e.who !== 'coach') return s;
      const agree = e.agree === true;
      return s[e.who] === agree ? s : { ...s, [e.who]: agree };
    }
    case 'gone':
      if (e.who !== 'client' && e.who !== 'coach') return s;
      return s[e.who] ? { ...s, [e.who]: false } : s;
    case 'end':
      return s.client || s.coach ? { ...s, client: false, coach: false } : s;
    default:
      return s;
  }
}

/** May video be sent right now? Only when the door allowed it and both people have said yes. */
export function videoAgreed(s: VideoConsent): boolean {
  return s.eligible === true && s.client === true && s.coach === true;
}

/** May this session ever show the video choice? */
export function videoChoiceOffered(s: VideoConsent): boolean {
  return s.eligible === true;
}

// ── the words on screen (new, for the owner to approve: docs/COACH-LIVE.md "Video by agreement") ────────────────────────

export const VIDEO_WORDS = {
  on: 'Video: on',
  off: 'Video: off',
  agree: 'Turn on video',
  stop: 'Stop video',
  you: 'You',
  coach: 'Coach',
  client: 'Client',
  yes: 'yes',
  no: 'no',
  hint: 'Video starts when you both agree. Either of you can stop it at any time.',
  lobby: 'Video is off unless you both turn it on during the session.',
} as const;

/** The state as one line, the same facts on both screens: "Video: off · You: yes · Coach: no". */
export function videoStateLine(s: VideoConsent, me: LiveRole): string {
  const other: LiveRole = me === 'coach' ? 'client' : 'coach';
  const word = (b: boolean) => (b ? VIDEO_WORDS.yes : VIDEO_WORDS.no);
  return `${videoAgreed(s) ? VIDEO_WORDS.on : VIDEO_WORDS.off} · ${VIDEO_WORDS.you}: ${word(s[me])} · ${other === 'coach' ? VIDEO_WORDS.coach : VIDEO_WORDS.client}: ${word(s[other])}`;
}
