// copy — the Quick Screen's fixed words (SCREEN-SHIP, 2026-09-29; SCREEN-FIX, 2026-09-29): the safety copy, the pain
// gate, the grown-up step, the camera card, the end of the results and the privacy page. The safety lines are the
// Research & Advisor draft's, verbatim ("Safety copy (shows before the screen and on every result)"); the rest are the
// briefs'. Red never says "injured", "failed" or the like (lib/screen/copy.test.ts scans every string here, the
// PROPOSED file's labels and cues, and the screen's components).
//
// Pure data.
import type { TrustLevel, TrustReason } from './trust-rows';
import type { CheckId } from './PROPOSED-thresholds';

/** Before the screen and on every result, above the fold. */
export const DISCLAIMER = 'This is a free movement check, not a medical exam.';
/**
 * On the results and the program page too (owner, 2026-09-29 7:53 AM PT). CHANGED (SCREEN-FIX-2, retest 1 S-13): was
 * "Not a medical exam. If anything hurts, stop.", which stacked a second "not a medical exam" under DISCLAIMER. The
 * page says that once (DISCLAIMER); this line keeps the stop.
 */
export const STOP_LINE = 'If anything hurts, stop.';
/** EVERY-SCREEN P6: the start screen's privacy line, moved here word for word so it can be an approved notice (lib/every-screen/notices.ts). */
export const DEVICE_ONLY_LINE = 'Everything runs on this device. The picture never leaves it, and nothing is sent anywhere.';

/** The pain gate, before the camera. */
export const PAIN_QUESTION = 'Does anything hurt right now?';
/** A "yes" ends here: no camera, no checks, nothing saved, no network. */
export const PAIN_STOP = 'Talk to a coach or a medical pro before training through pain.';

/**
 * The take-off foot tap (SCREEN A): asked once, after the pain answer and before the camera card, by tap. "Not sure"
 * answers null, and the sided results are then read with no jumping leg. An under-18 answer lives in page memory only.
 */
export const TAKEOFF_QUESTION = 'Which foot do you take off from when you jump?';
export const TAKEOFF_OPTIONS = [
  { side: 'left', label: 'Left' },
  { side: 'right', label: 'Right' },
  { side: null, label: 'Not sure' },
] as const;

/**
 * The age question: the first thing asked, before any network or storage. Four answers in age order, none pre-picked,
 * none styled as the expected one, and no hint about which one lets you in (lib/screen/age.ts says what each allows).
 */
export const AGE_QUESTION = 'How old are you?';
export const AGE_OPTIONS = [
  { band: 'under-13', label: 'Under 13' },
  { band: '13-17', label: '13–17' },
  { band: '18+', label: '18 or older' },
  { band: 'unknown', label: 'I\'d rather not say' },
] as const;

/**
 * The grown-up step (under 18, or an age not given): one checkbox. Its version is recorded with the checkbox, so a gate
 * record kept under an older wording (the screen-v1 parent checkbox) no longer reads.
 */
// CHANGED (SCREEN-FIX-2): v2 → v3 with the body below. v2 said "Results stay on this device until you clear them or close
// this tab", which is no longer true for anyone who sees this step: under 18, nothing but the age answer is kept.
export const GROWN_UP_TEXT_VERSION = 'screen-grown-up-v3-2026-09-29';
export const GROWN_UP_TITLE = 'Get a grown-up';
export const GROWN_UP_BODY = 'Ask a parent, a guardian or your coach to stay with you for this check. It uses the camera on '
  + 'this device. The picture never leaves the device and nothing is sent anywhere. Your results are not saved: they go '
  + 'away when you reload or close this page.';
export const GROWN_UP_CHECKBOX = 'A grown-up is with me';

/**
 * SCREEN-MINOR-LOCK (2026-10-21): the camera-free card for under 18, "rather not say" or no age, right after the age
 * answer. No camera is asked for or opened, so it shows no number. Verbatim from SCREEN-18PLUS-GATE (6eeb4ec0), whose
 * WORDING still needs Elijah's look. The card's one button reads "Continue without the camera" (it returns to the start).
 */
export const KID_NO_CAMERA_TITLE = 'The camera check is for 18 or older';
export const KID_NO_CAMERA_BUTTON = 'Continue without the camera';
export const KID_NO_CAMERA_BODY = 'The camera was not turned on, so there are no numbers to show. Nothing was sent anywhere.';

/** The camera card (S-3): after "no" to pain and before the browser asks for the camera, for every age. */
export const CAMERA_INFO_TITLE = 'Next: the camera';
export const CAMERA_INFO_LINES = [
  'The camera watches how you move, so the screen can count your reps and read each check.',
  'The video stays on this device. It is never recorded, and never sent anywhere.',
  'Your browser will now ask to use the camera. Choose Allow to start.',
] as const;
export const CAMERA_INFO_BUTTON = 'Turn on the camera';

/** The checks listed on the start card, in plain words (S-7). The engine's own names stay as they are. */
export const SCREEN_TEST_NAMES = {
  T1: 'Overhead squat',
  T2: 'Ankle bend (knee-to-wall)',
  T3: 'Single-leg squat',
  T5: 'Hands-on-hips jump',
} as const;

/** The two ways in, on /screen and the assess start card. The jump is first. */
// VERTICAL-EASY (2026-10-27): the one front door's name (lib/vertical/copy.ts MEASURE_VERTICAL), with its time.
export const JUMP_ONLY_BUTTON = 'Measure my vertical (about 1 min)';
export const FULL_SCREEN_BUTTON = 'Full movement screen (about 5 min)';
/** After a jump-only result: continue this run through T1–T3 and keep the jump. */
export const JUMP_DO_FULL = 'Do the full screen';
/** Adults only. Same-origin lane page. Not the removed results constant. */
export const JUMP_BUILD_PROGRAM = 'Build my Dunk Program';
/** Adults only. Same-origin free play. The screen itself stays signed-out. */
export const JUMP_PLAY_FREE = 'Play free (Brain Brawl)';
/** Adults only. Height has no band in the register: this is the existing personal-best sentence. */
export const JUMP_MEANING = 'Your best jump today: the number to beat next time.';
/** MIRROR flight-time step: what the number is (an estimate from video) and what it measures. No outside comparisons. */
/** MIRROR flight-time (PM): on-screen only, under the jump setup; the recorded voice line is unchanged. */
export const JUMP_LAND_TALL = 'Land tall, legs straight';
export const JUMP_ESTIMATE_LINE = 'An estimate from video: your time in the air, turned into jump height. A slower camera gives a wider range.';
/** Shown while the pose model and its runtime load, which starts only after Start. */
export const COACH_READY = 'Getting the camera coach ready…';


/** "PROPOSED · preview" in plain words (S-7). The PROPOSED file keeps its own label; the screen shows these. */
export const EARLY_VERSION = 'Early version';
export const EARLY_VERSION_LINE = 'Coaches are still checking how this is scored';

/** The results screen's end (A2-3, A4-6). */
export const SCREENSHOT_LINE = 'Screenshot this to keep your results.';
export const DONE_CLEAR = 'Done, clear my results';
/** 18 or older, a screen with nothing to rank yet (a check not read clearly). */
export const NOTHING_TO_RANK = 'Not every check was read clearly, so there is nothing to rank yet.';

/**
 * 18 or older: the results' ONE next step (retest 1 L5, 2026-09-29), until the email waitlist can save safely. "Build
 * my Dunk Program" and "Play the Dunk Game, free" are gone from the results. THE ONE ABSOLUTE URL IN THE SCREEN: kept in
 * this one constant and rendered only as a plain link's href (lib/screen/offsite.test.ts allows it by name).
 * assumption: the label wording (the brief's example).
 */
export const KINDLE_BOOK_URL = 'https://www.amazon.com/dp/B0H5J1M18H';
// LANG-PASS B9 (owner 2026-12-17): no retailer named in the label (was "… (Kindle)"). The link itself is unchanged: it is the
// screen's one pinned offsite link (lib/screen/offsite.test.ts); pointing it at the owner's own store (/press/blueprint) is a
// follow-up that moves that pin, left for the owner.
export const KINDLE_BOOK_LABEL = 'Get the book: The Neuro-Mechanic\'s Blueprint';

/**
 * Under 18, or "rather not say" (SCREEN-FIX-2, Research 2026-09-29 11:01 AM PT): their own number, how it changed since
 * their last screen on this page, and a line to keep it themselves (nothing is kept for them). assumption: the
 * save-your-number wording (the brief's example).
 */
export const KID_JUMP = 'Your jump';
export const KID_NO_JUMP = 'We couldn\'t read your jump this time';
export const KID_SAME_AS_LAST = 'Same as last time';
export const KID_SAVE_LINE = 'Screenshot this or write your number down. Next time, you\'ll see how it changed.';
export const RUN_IT_AGAIN = 'Run it again';

/** Under 13, or "rather not say": in place of every link out of the screen (Cyber 3). */
export const PARENT_TITLE = 'Have a parent open this';
export const PARENT_BODY = 'Ask a parent or guardian to review these results with you. Show them this screen, or take a '
  + 'screenshot to share later.';

/** A4-4: only after a real, completed screen where every graded check is green. */
export const WIN_LINE = 'Clean screen. You\'re ready for Dunking & Plyometrics.';

/** A4-6: a missing session (refresh after clear, a new tab, a deep link). */
export const NOT_SAVED_TITLE = 'Your results aren\'t saved. Run the screen again';
export const NOT_SAVED_BODY = 'Results live only in this tab, and only until you clear them. Nothing was sent anywhere.';
export const RUN_AGAIN = 'Run the screen again';
export const BACK_TO_RESULTS = 'Back to my results';
/** EDU-LINKS (2026-10-07), owner decision "drill demos: reuse the 3D ExerciseDemo": the slot that said "Demo coming (20–30 s)"
 *  opens the 3D demo (app/play/mirror/assess/_components/drill-demo.tsx). */
export const DEMO_WATCH = 'Watch the demo';
export const DEMO_NOTE = 'A 3D demo to move along with. The cue above is the drill.';

/** Squad gate 2: tracking lost with no framing cause (the model cannot read the body, though the shot looks fine). */
export const TRACKING_LOSS_PROMPT = 'Step back into the light';

/**
 * SCREEN A: one short spoken fix per framing cause, said instead of the tracking-loss prompt while the camera can see
 * WHY the shot is wrong (lib/mirror/framing.ts names the cause; a 'turned' athlete hears the runner's existing facing
 * cue instead, so a side station can name the side). Kept short: these are spoken from across the room, mid-run.
 */
export const FRAMING_FIX_LINES = {
  tooClose: 'Step back.',
  tooFar: 'Come closer.',
  cutOffBottom: 'Feet in the shot.',
  cutOffTop: 'Head in the shot.',
  offCentre: 'Move to the middle.',
  noBody: 'Step into the shot.',
  dim: 'More light please. Face a window.',
} as const;

/** After each test (SCREEN A): asked by voice, answered with one big tap; it waits — no timeout, no default. */
// SCREEN-EASY (2026-10-28): both hands up is the "no", from where the athlete stands (lib/screen-easy/handsUp.ts); it was
// 'Any pain in that one? Tap yes or no when you walk back.' — a walk to the device and back after every test.
export const PAIN_CHECK_LINE = 'Any pain? If not, put both hands up. If it hurts, tap Yes.';

/** The first counted rep of a run (SCREEN A): what the beep means. Said once per run. */
export const BEEP_MEANS_COUNTED = 'Beep means it counted.';

/** A part that has already restarted itself the allowed number of times (SCREEN A): it waits, silent, for the athlete. */
export const RESTART_WAIT_LINE = "Take your time. Walk back into the shot when you're ready.";

/** The calibration stand-stills, said with the reason (SCREEN A); the hold timings are unchanged. */
export const CALIBRATE_FRONT_LINE = 'Stand still, arms down, while I measure you. Three, two, one.';
export const CALIBRATE_SIDE_LINE = 'Stay still, side-on, while I measure you. Two, one.';

/** A screen with no program pick yet (a check not finished, no flag to start from). */
export const NO_PICK_LINE = 'Finish every check to get your program pick.';

/** S-6: the browser's Back in the middle of the screen asks first. */
export const LEAVE_TITLE = 'Leave the screen?';
export const LEAVE_BODY = 'Your answers and checks so far will not be kept.';
export const LEAVE_STAY = 'Keep going';
export const LEAVE_GO = 'Leave';
/** The back arrow while a check runs: the camera stops and the camera card comes back. */
export const STOP_CHECKS_TITLE = 'Stop the checks?';
export const STOP_CHECKS_BODY = 'The camera turns off, and the checks so far will not be kept.';
export const STOP_CHECKS_GO = 'Stop the checks';

/** S-5: the camera check for everyone outside development: plain words, no numbers. */
export const SLOW_DEVICE_LINE = 'This device may be slow, so the screen may read less clearly.';

/** Where the screen's privacy page says to write. One constant, so it is easy to change (owner, 2026-09-29). */
export const SCREEN_CONTACT_EMAIL = 'FinalEvolution.us@gmail.com';

/**
 * The privacy page (/screen/privacy): plain words, no form, no request, no storage write, and no link out of the
 * screen. CHANGED (SCREEN-FIX-2, retest 1 S-11 and Cyber F1; the second bullet from the FE PM + Research amend, 11:50 AM
 * PT): the owner's text, verbatim: one heading, five bullets, one closing line (the address is plain text).
 */
export const PRIVACY_TITLE = 'How this screen keeps things private';
export const PRIVACY_LINK = 'How this screen keeps things private';
export const PRIVACY_POINTS = [
  'The screen runs on your phone. The camera is only used to see how you move. The video isn\'t uploaded, recorded or saved.',
  'If you\'re under 18, we don\'t save or send anything about you. The only thing kept is your age answer, in this tab, so the screen shows the right version. It\'s gone when you close the tab.',
  'If you\'re 18 or older, your results stay in this browser tab only, until you close it.',
  'No sign-in, no ads and no outside trackers.',
  DISCLAIMER,
] as const;
export const PRIVACY_CLEARED = 'Cleared. No results from the screen are left in this tab.';
export const PRIVACY_CONTACT = `Questions? Final Evolution LLC, ${SCREEN_CONTACT_EMAIL}`;

/**
 * MIRROR step 2 (plan #6, FAULT REPLAY): the caption under the top priority's worst-rep skeleton (adults only).
 * Screening words only: no measured angle, no injury wording (MIRROR-PLAN-REVIEW §3-4).
 */
export const REPLAY_TITLE = 'Your worst rep, as a stick figure';
export const REPLAY_NOTE = 'The ringed joints and the dashed line show what this check looks at. Drawn from this screen only, never saved, gone when you leave.';

/** MIRROR replay follow-up: the replay's controls and the two sides' labels. */
export const REPLAY_PLAY = 'Play';
export const REPLAY_PAUSE = 'Pause';
export const REPLAY_SCRUB = 'Move through the rep';
export const REPLAY_WORST = 'Worst rep';
export const REPLAY_BEST = 'Best rep';
/** Framing helper: the "you're in the shot" badge, so the state is never shown by colour alone (UX advice §2). */
export const FRAMING_IN_FRAME = 'In frame';
/** Reading-quality badge (UX advice §3): two states only, never a percentage — there is no validated accuracy number. */
export const READ_CLEAR = 'Clear read';
export const READ_PARTIAL = 'Partial read';

/**
 * MIRROR-TRUST-RATING: the trust chip's words, one line per reason, and the one line above "Your checks". Low reads
 * grey, never like a Red band. Worked out on this device, nothing sent: the line says so, in the screen's plain words.
 */
export const TRUST_WORDS: Record<TrustLevel, string> = { high: 'High trust', medium: 'Medium trust', low: 'Low trust' };
export const TRUST_REASON_LINES: Record<TrustReason, string> = {
  lowVisibility: 'a joint was hidden or blurry',
  dim: 'more light, or a plainer background',
  wrongView: 'camera angle off — set up the way the test shows',
  cutOff: 'part of the body was out of the picture',
  distance: 'too close, too far or off-center',
  tooFewFrames: 'only part of the movement was read clearly',
  lowPoseHz: 'the camera gave too few frames each second',
  fewValidReps: 'not enough clean reps',
  jumpFpsLow: 'the camera was too slow to time the jump',
  under240: 'the camera is too slow to time a jump exactly',
  notRead: 'not read clearly',
};
export const TRUST_INFO_LINE = 'Trust shows how clearly the camera saw each check. It is worked out on this device; nothing is sent.';

/**
 * CUE-REWRITE (2026-10-27): WHAT IT MEANS, per check — the middle part of every result card (docs/CUE-STYLE.md: what we
 * saw / what it means / what to do next). Before, a card said the row's name, a band word and "Try this: <drill list>",
 * and nothing about why it mattered. Movement words only: no cause inside the body, no condition, no promise (the
 * screen's own rule, lib/screen/copy.test.ts). "Often" where a usual reason is named, because it is not measured.
 */
export const CHECK_MEANING: Readonly<Record<CheckId, string>> = {
  'ohs.kneeCave': 'Your knees moved in as you went down. Knees that stay over your toes make landing and cutting easier to control.',
  'ohs.forwardLean': 'Your chest tipped forward as you went down. Often the ankles or hips need more bend.',
  'ohs.armsForward': 'Your arms came forward from overhead. Often the upper back or shoulders need more reach.',
  'ohs.heelLift': 'Your heels came off the floor. Often the ankles need more bend.',
  'ohs.depth': 'Your squat stayed high. More depth gives your legs more room to push from.',
  'ohs.lateralShift': 'Your weight moved toward one foot. Even weight lets both legs share the work.',
  'ktw.shinAngle': 'Your knee did not travel far past your toes with the heel down. Ankle bend helps you squat and land.',
  'ktw.lrGap': 'One ankle bent further than the other. Closing the gap helps both legs share landings.',
  'sls.kneeCave': 'On one leg, your knee moved in. Control on one leg matters for running, cutting and jumping.',
  'sls.hipDrop': 'On one leg, the hip on the free side dropped. Level hips mean steadier running and landing.',
  'sls.trunkLean': 'On one leg, you leaned to one side to keep your balance.',
  'sls.lrGap': 'One leg did clearly better than the other. Work on the harder side first.',
  'jump.landingKneeCave': 'Your knees moved in as you landed. Landing with knees over toes is easier to control.',
  'jump.stiffLanding': 'You landed with nearly straight legs. Bending your knees softens the landing.',
  'jump.landingWeightShift': 'You landed with more weight on one leg.',
  'jump.height': 'Your best jump today. Beat it next time.',
};

/** A Green card's meaning and next step (a check with nothing to work on still says what to do). */
export const GREEN_MEANING = 'Nothing here needs work right now.';
export const GREEN_NEXT = 'Keep it in your warm-up, and check again in a month.';
/** A card the camera could not read. */
export const UNREAD_MEANING = 'The camera could not see this check clearly, so it has no result.';
export const UNREAD_NEXT = 'Run the screen again with your whole body in the shot and good light.';
/** The "Try this:" label in front of a card's drill. */
export const TRY_THIS = 'Try this:';
/** The jump card's meaning and next step (the number is "about", from video: lib/screen/jump.ts aboutInches). */
export const JUMP_BEST_MEANS = 'Your best of today\'s jumps, estimated from video.';
export const JUMP_BEST_NEXT = 'Run the screen again in a few weeks and try to beat it.';
