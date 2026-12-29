// components/group-sessions/words.ts — GROUP-SESSIONS (2026-12-26): every word the two session screens draw.
//
// ALL OF THESE ARE NEW ON-SCREEN WORDS, written by the build as plain labels for the owner to read and change
// (docs/GROUP-SESSIONS-PLAN.md section 15 lists them). NONE IS THE COACH'S VOICE: what he says to the group lives in
// the template's voice slots (lib/group-sessions/template.ts), which are all [PLACEHOLDER] and draw nothing.
// Station names are the library's own. Shout-outs are the squads' own five (lib/groups/types.ts REACTIONS).
import type { Grading } from '@/lib/group-sessions/template';
import type { SegmentKind } from '@/lib/group-sessions/timeline';

export const SEGMENT_WORD: Record<SegmentKind, string> = {
  countIn: 'Get ready',
  work: 'Work',
  rest: 'Rest',
  rotate: 'Move on',
  roundBreak: 'Round break',
  partBreak: 'Break',
  test: 'Test',
  finisher: 'Finisher',
  done: 'Session over',
};

/** Under the count, what the number is. */
export const COUNT_WORD: Record<Grading, string> = {
  camera: 'clean reps',
  jump: 'cm, best jump',
  coach: 'your coach scores this',
  none: 'Not scored',
};

export const W = {
  blockOf: (i: number, n: number) => `Block ${i} of ${n}`,
  roundOf: (i: number, n: number) => `Round ${i} of ${n}`,
  counted: (n: number) => `${n} counted`,
  next: 'Next',
  station: 'Station',
  board: 'This round',
  marks: 'Your marks',
  standings: 'Standings',
  points: 'points',
  you: 'You',
  start: 'Start',
  hold: 'Hold',
  go: 'Go',
  skip: 'Skip',
  end: 'End',
  close: 'Close',
  waiting: 'Waiting for your coach to start',
  waitingCoach: 'Start when the crew is here',
  paused: 'On hold',
  coachAway: 'Coach reconnecting. Keep going.',
  status: { working: 'Working', resting: 'Resting', away: 'Away', notInFrame: 'Not in frame' },
  shout: 'Shout-out',
  shoutAll: 'To everyone',
  score: 'Score',
  save: 'Save',
  recap: 'Session recap',
  place: (n: number) => `Place ${n}`,
  cleanReps: 'Clean reps',
  blocksWon: 'Stations won',
  bestOfCrew: 'Best of the crew',
  firstMark: 'First mark',
  best: 'Personal best',
  was: (n: number) => `was ${n}`,
  attendance: 'Attendance',
  attended: (v: number, of: number) => `${v} of ${of} stations`,
  attendanceWord: ['Whole session', 'Joined late', 'Left early', 'Part of the session'],
  test: 'Test',
  noScore: 'No score',
  simulated: 'Simulated athletes',
  slot: (id: string) => `[PLACEHOLDER] coach line: ${id}`,
} as const;

/**
 * VIDEO (owner, 2026-12-28: "Athlete is asked at the start of each session"; "Yes, I see each athlete's video on my
 * board"). DRAFTS: every line here is new and written by the build for the owner to read and change. "Turn on video"
 * and "Stop video" are the 1-to-1 session's approved buttons (lib/coach/live/videoConsent.ts VIDEO_WORDS).
 */
export const VIDEO_W = {
  ask: 'Your coach would like to see you on camera.',
  askDetail: 'Only your coach sees it. The other athletes do not. You can stop at any time. Nothing is recorded.',
  yes: 'Turn on video',
  notNow: 'Not now',
  stop: 'Stop video',
  on: 'Camera on: your coach can see you',
  off: 'Your coach sees your stick figure',
  coachAsk: 'Ask to see athletes on camera',
  coachStop: 'Stop asking for video',
  tileOn: 'Video',
} as const;

/**
 * THE LIVE PAGE'S OWN LINES (2026-12-29; ./athlete-live.tsx). NEW WORDS, plain labels for the owner to read and change.
 * They are about the camera being read on the phone for the stick figure and the count, not about sending a picture.
 * There is no sentence here explaining what the camera is used for: that wording is the owner's (and a lawyer's), and
 * until it exists nothing stands in for it.
 */
export const LIVE_W = {
  cameraOff: 'Camera off: reps are not counted',
  cameraStart: 'Start camera',
  cameraFailed: 'The camera did not start',
} as const;
