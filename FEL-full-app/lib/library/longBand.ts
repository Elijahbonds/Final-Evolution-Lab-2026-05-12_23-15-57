// A LONG BAND AND AN ANCHOR, OR A PARTNER (lane/workout-moves, owner 2026-12-31: "A pjf band with an anchor point or partner should be most of our
// database"). The band meant is an extra-long loop: round the hips or in the hands at one end, the other end tied to something that cannot move or held by a
// partner. Most of the library can be done with one, so each exercise says how, instead of the library being copied out twice. Rules by family, from the entry's
// own fields; an exercise a band does not suit (a stretch, a box jump, a clean, a free throw, a cardio machine) has none, and says nothing.
// No brand or person is named in what a player reads. Wellness wording only. Pure.

export type BandHold = 'anchor' | 'partner';
/** Where the near end is on the body, and where the far end is (body frame, metres: +x right, +y up, +z front). */
export interface BandRun { on: 'hips' | 'hands' | 'feet' | 'kneeR' | 'left' | 'right' | 'footL' | 'footR'; at: readonly [number, number, number] }
export interface LongBandWay {
  id: BandWayId; run: BandRun;
  /** the band is the load (put the bar, the dumbbells or the cable down), or comes on top of the movement as it is */ load: 'instead' | 'added';
  /** set up on an anchor */ anchor: string;
  /** set up with a partner; null where nobody can hold it well */ partner: string | null;
  cue: string;
}
interface Ways { run: BandRun; load?: 'instead'; anchor: string; partner: string | null; cue: string }
const WAYS = {
  drive: { run: { on: 'hips', at: [0, 1.0, -1.9] }, anchor: 'Loop the band around your hips and tie the far end behind you at hip height. Walk forward until it is snug.', partner: 'Loop the band around your hips. Your partner stands behind you, holds the far end at hip height, and moves with you.', cue: 'Push the ground back and drive your hips away from the band.' },
  hips: { run: { on: 'hips', at: [0, 1.0, -1.9] }, load: 'instead', anchor: 'Loop the band around your hips and tie the far end behind you at hip height. Step forward until it is snug.', partner: 'Loop the band around your hips. Your partner stands behind you and holds the far end at hip height.', cue: 'Let the band pull your hips back, then stand tall and push them through it.' },
  side: { run: { on: 'hips', at: [1.9, 1.0, 0] }, anchor: 'Loop the band around your hips and tie the far end beside you at hip height. Step out until it is snug. Swap sides.', partner: 'Loop the band around your hips. Your partner stands to your side, holds the far end at hip height, and moves with you. Swap sides.', cue: 'Push off the leg nearest the band and stay low.' },
  brake: { run: { on: 'hips', at: [0, 1.0, 1.9] }, anchor: 'Loop the band around your hips and tie the far end in front of you at hip height. Step back until it is snug.', partner: 'Loop the band around your hips. Your partner stands in front, holds the far end at hip height, and moves with you.', cue: 'Sit your hips back and stop the band from pulling you forward.' },
  row: { run: { on: 'hands', at: [0, 1.15, 1.7] }, load: 'instead', anchor: 'Tie the band in front of you at chest height, one side in each hand. Step back until your arms are long and the band is snug.', partner: 'Your partner faces you and holds the far end at chest height. Take one side in each hand and step back until it is snug.', cue: 'Drive your elbows toward your back pockets.' },
  face: { run: { on: 'hands', at: [0, 1.55, 1.7] }, load: 'instead', anchor: 'Tie the band in front of you at face height, one side in each hand. Step back until it is snug.', partner: 'Your partner faces you and holds the far end as high as their chest. Take one side in each hand and step back until it is snug.', cue: 'Pull the band apart as it comes toward you.' },
  high: { run: { on: 'hands', at: [0, 2.1, 0.55] }, load: 'instead', anchor: 'Tie the band above you, on a bar or the top of a rack. Take one side in each hand, arms long.', partner: null, cue: 'Pull your elbows down to your ribs.' },
  press: { run: { on: 'hands', at: [0, 1.25, -1.7] }, load: 'instead', anchor: 'Tie the band behind you at chest height, one side in each hand by your chest. Step forward until it is snug.', partner: 'Your partner stands behind you and holds the far end at chest height. Take one side in each hand and step forward until it is snug.', cue: 'Push the band away from your chest and bring it back slow.' },
  under: { run: { on: 'hands', at: [0, 0.10, -0.42] }, load: 'instead', anchor: 'Run the band under the bench, or under your back on the floor, one side in each hand.', partner: null, cue: 'Press up through the band and lower it slower than you pushed it.' },
  lowfront: { run: { on: 'hands', at: [0, 0.12, 1.3] }, load: 'instead', anchor: 'Tie the band low in front of you, one side in each hand. Step back until it is snug with your arms long.', partner: 'Your partner stands in front and holds the far end low, by their knees. Take one side in each hand and step back until it is snug.', cue: 'Keep the band tight at the bottom too.' },
  lowback: { run: { on: 'hands', at: [0, 0.12, -1.1] }, load: 'instead', anchor: 'Tie the band low behind you, one side in each hand. Step forward until it is snug.', partner: 'Your partner stands behind you and holds the far end low, by their knees. Take one side in each hand and step forward until it is snug.', cue: 'Keep your ribs over your hips as the band pulls back.' },
  turn: { run: { on: 'hands', at: [1.7, 1.15, 0.1] }, load: 'instead', anchor: 'Stand side-on to the anchor, the band at chest height in both hands. Step out until it is snug. Swap sides.', partner: 'Stand side-on to your partner, who holds the far end at chest height. Take the band in both hands and step out until it is snug. Swap sides.', cue: 'Turn from your hips and do not let the band turn you back.' },
  heels: { run: { on: 'feet', at: [0, 0.20, 1.9] }, load: 'instead', anchor: 'Tie the band low past your feet and loop it around your heels. Slide back until it is snug.', partner: 'Your partner kneels past your feet and holds the far end low. Loop the band around your heels and slide back until it is snug.', cue: 'Pull your heels toward you and let them back slow.' },
  lift: { run: { on: 'kneeR', at: [0, 2.2, 0.2] }, anchor: 'Loop the band over the bar and rest one knee in the bottom of it. It helps most at the bottom.', partner: null, cue: 'Let the band start the lift, then finish it yourself.' },
  floor: { run: { on: 'hips', at: [0, 0.10, -0.95] }, load: 'instead', anchor: 'Tie the band low behind your head end and lay the near end across the crease of your hips.', partner: null, cue: 'Push the band to the ceiling with your hips and pause.' },
} as const satisfies Record<string, Ways>;
export type BandWayId = keyof typeof WAYS;
export const BAND_WAYS: readonly BandWayId[] = Object.keys(WAYS) as BandWayId[];
/** For an exercise whose own words already tie a band to an anchor: a partner can stand there instead. */
export const PARTNER_FOR_ANCHOR = 'Your partner stands where the anchor would be, in a firm split stance, and holds the far end with both hands.';
/** The "equipment" a search can ask for: everything a long band with an anchor or a partner will do. */
export const LONG_BAND_KIT = { id: 'long-band', label: 'Long band + anchor or partner' } as const;
/** Said with every way. */
export const BAND_CHECK = 'Check the band for nicks first, tie it to something that cannot move, and stop before it is at full stretch.';

interface E { name: string; family: string; pattern: string; category: string; plane: string; equipment: readonly string[]; variation: string }
const F = (s: string) => new Set(s.split(' '));
const DRIVE = F('acceleration agility-patterns cut-matrix curve-run change-of-direction ladder ladder-2 quick-feet sprint-development sprint-drill sprint-mechanics sprint-starts court-conditioning conditioning-intervals sprint-conditioning sled-push skip-builds basketball-warmup bounding broad-jump broad-jump-builds pogo vertical-jump vertical-jump-builds jump jump-combos jump-land-matrix line-and-single-leg-hops rebound-jump kb-swing '
  + 'finish-series finishing finishing-reads finishing-touch footwork post-moves triple-threat-series off-dribble-shooting handle-combo handle-combos moving-handles full-court-handles one-hand-dribble ball-handling two-ball-handling ladder-dribble rebounding rebounding-2 shooting-footwork catch-and-shoot-cuts football-footwork march');
const SIDE = F('lateral-movement lateral-bound defense defense-drills-2 closeout-series court-movement net-footwork racket-footwork shuffle-backpedal-2');
const BRAKE = F('deceleration decel-2');
const HIPS = F('squat lunge split-squat single-leg-squat step-up step-down db-lower kb-lower landmine-lower sandbag deadlift rdl good-morning hinge-pattern single-leg-hinge db-hinge hinge-accessory spanish-squat');
const NEVER = /stretch|smr|breath|isometric chest|wrist|finger|neck/i;
const lying = (e: E) => e.equipment.includes('bench') || /bench|floor|lying|decline|incline|skull|guillotine|jm |tate/i.test(e.name);

function pick(e: E): BandWayId | null {
  const has = (...q: string[]) => q.some((x) => e.equipment.includes(x)), n = e.name.toLowerCase();
  if (has('treadmill', 'bike', 'jump-rope', 'suspension-trainer', 'stability-ball', 'foam-roller', 'hurdle') || NEVER.test(e.name) || e.category === 'mobility' || e.category === 'recovery') return null;
  if (e.family === 'pull-up' || e.family === 'dip') return /weight/.test(n) ? null : 'lift';
  if (e.family === 'pull-hold') return 'lift';
  if (HIPS.has(e.family)) return /reverse band|smith|seated|zercher/.test(n) && !/smith/.test(n) ? null : /back extension|hyper|frog/.test(n) ? null : 'hips';
  if (DRIVE.has(e.family)) return has('box', 'step') || /depth|kneeling|in water|seated/.test(n) ? null : 'drive';
  if (SIDE.has(e.family)) return /backpedal|retreat|back up/.test(n) ? 'brake' : 'side';
  if (BRAKE.has(e.family)) return has('box') ? null : 'brake';
  if (/pallof/.test(n)) return 'turn';
  if (has('machine') && /leverage deadlift|calf/.test(n)) return e.family === 'deadlift' ? 'hips' : null;
  switch (e.family) {
    case 'row': case 'standing-cable': return /press/.test(n) ? 'press' : 'row';
    case 'rear-delt-face-pull': case 'upper-back': return 'face';
    case 'pulldown': case 'vertical-pull': return 'high';
    case 'pull-extra': return /pull-up|chin/.test(n) ? 'lift' : 'high';
    case 'bench-press': case 'fly': case 'db-press': return lying(e) && !(has('machine') && !/smith/.test(n)) ? 'under' : 'press';
    case 'push-up': return null;   // (the band goes across the back and under the hands: the entry's own band versions say so)
    case 'push-extra': case 'overhead-press': return /push-up/.test(n) ? null : 'lowback';
    case 'triceps': case 'triceps-accessory': return /push-up|dip/.test(n) ? null : /push ?down|press ?down/.test(n) ? 'high' : lying(e) && !/overhead/.test(n) ? 'under' : 'lowback';
    case 'curl': case 'arm-accessory': case 'upright-row-shrug': return /triceps/.test(n) ? 'lowback' : 'lowfront';
    case 'raise': return /rear|reverse|bent/.test(n) ? 'face' : /front/.test(n) ? 'lowback' : 'lowfront';
    case 'db-upper': return e.pattern === 'pull' ? 'row' : lying(e) ? 'under' : 'lowback';
    case 'rotation': case 'anti-rotation': case 'med-ball-throw-matrix': case 'rotational-power': case 'med-ball-power': return e.pattern === 'rotation' || e.plane === 'transverse' ? 'turn' : /slam|overhead/.test(n) ? 'high' : 'press';
    case 'pallof-matrix': return 'turn';
    case 'throw': return /slam|overhead|down/.test(n) ? 'high' : /rotation|side|twist|scoop/.test(n) ? 'turn' : /supine|lying/.test(n) ? null : 'press';
    case 'shoulder-care': case 'scap-work': case 'shoulder-rotation': case 'rotator': return /plank|push-up|prone|wall|lying/.test(n) ? null : 'face';
    case 'leg-curl': case 'hamstring-curl': return /ball|nordic|glute.?ham|slider/.test(n) ? null : 'heels';
    case 'bridge': case 'bridge-thrust': return /ball|single.?leg|step|bench|elevated/.test(n) ? null : 'floor';
    case 'carry': return /yoke|atlas|keg|log|bell|tire|wheel|stone/.test(n) ? null : 'drive';
    default: return null;
  }
}

/** How this exercise is done with a long band, or null where a band does not suit it. An entry that already names a band keeps its own words. */
export function longBandFor(e: E): LongBandWay | null {
  if (e.equipment.includes('band') || e.equipment.includes('mini-band')) return null;
  const id = pick(e); if (!id) return null; const w: Ways = WAYS[id];
  return { id, run: w.run, load: w.load && loaded(e) ? 'instead' : 'added', anchor: w.anchor, partner: w.partner, cue: w.cue };
}
const WEIGHTS = new Set(['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'ez-bar', 'landmine', 'trap-bar', 'sandbag', 'plate', 'medicine-ball', 'sled', 'strongman', 'smith']);
const loaded = (e: E) => e.equipment.some((q) => WEIGHTS.has(q));
/** Done with a long band: its own, or this file's way of doing it. */
export const takesLongBand = (e: E): boolean => e.equipment.includes('band') || longBandFor(e) !== null;
/** The kit left to find once the band is the load: nothing but what the body sits on, plays with or runs round. */
export const withBandKit = (e: E): string[] => { const w = longBandFor(e); if (!w) return [...e.equipment]; return [...(w.load === 'instead' ? e.equipment.filter((q) => !WEIGHTS.has(q)) : e.equipment), 'band']; };
