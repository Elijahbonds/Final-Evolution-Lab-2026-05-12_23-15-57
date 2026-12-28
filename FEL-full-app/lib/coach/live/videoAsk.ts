// lib/coach/live/videoAsk.ts — "Athlete is asked at the start of each session" (owner, 2026-12-28).
//
// The owner is the coach: "I'd rather I actually see the athlete too" (2026-12-27). Asked how the athlete's camera
// should come on, he chose: the athlete is asked at the start of each session. Adults only; under 18 never.
//
// WHAT THIS IS. Nothing about consent changes: video is still sent only while BOTH yeses stand
// (lib/coach/live/videoConsent.ts), and no camera track exists for the link before that
// (lib/coach/live/videoSender.ts). What changes is how each yes is said:
//   · THE COACH'S YES is the choice on the coach's own start screen, "Ask to see your client on camera", made each
//     session (it is not saved). Starting with it on says the coach's yes as the session opens. Starting with it off is
//     the session as it was: no question, and either can still press "Turn on video".
//   · THE CLIENT'S YES is their answer to one question on their own phone, put when the coach's yes arrives:
//     "Turn on video" (the same action as the standing button) or "Not now" (nothing is agreed; the question goes away
//     and the standing button stays). The question is put once a session, not on every reconnect.
//   · A client the door did not allow (under 18, age unknown) is never asked: the state is not eligible, the coach's
//     page has no choice to make, and no yes counts.
//
// Pure. The pages (components/coach/live) draw it.
import { VIDEO_WORDS, type VideoConsent } from './videoConsent';

/** DRAFTS, for the owner to read and change. `yes` is the approved button, by reference. */
export const VIDEO_ASK_WORDS = {
  ask: 'Your coach would like to see you on camera.',
  detail: 'You choose. You can stop at any time. Nothing is recorded.',
  yes: VIDEO_WORDS.agree,
  notNow: 'Not now',
  on: 'Camera on: your coach can see you',
  coachChoice: 'Ask to see your client on camera',
  coachChoiceOn: 'Your client is asked when the session starts. Video starts only if they turn it on.',
  coachChoiceOff: 'Your client is not asked. You see the stick figure and the rep count.',
} as const;

/** Put the question on the client's screen now? The coach asks, the client has not said yes, and has not answered it. */
export function videoAskShown(s: VideoConsent, answered: boolean): boolean {
  return s.eligible === true && s.coach === true && s.client !== true && answered !== true;
}

/** The coach's yes as the session opens: only when the door allowed video at all AND the coach chose to ask. */
export function coachAsksAtStart(eligible: boolean, askChosen: boolean): boolean {
  return eligible === true && askChosen === true;
}
