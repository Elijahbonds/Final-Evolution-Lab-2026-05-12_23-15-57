// grade-rig page bots (lane/grade-rig, 2026-12-22): evaluated in the page by ./drive.mjs after the clock starts. One bot per mode, run
// INSIDE every frame (window.__botTick, before the frame's callbacks), so a seed plays the same game on every run. A bot reads what the
// mode already shows a probe (scene.metadata's read-only probes, the HUD) and answers through the mode's own input bus
// (window.__FEL_DEV__.input: the same FelInput a pad, the keys or the touch deck send). kind: 'good' (on time, small error), 'poor' (late
// and loose: the same play with a big error), 'none' (nobody touches anything).
(() => {
  window.__mkBot = (key, kind, seed) => {
    let r = (0x9E3779B9 ^ (seed * 2654435761)) >>> 0 || 1;
    const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const dev = () => window.__FEL_DEV__ || null;
    const bus = () => (dev() && dev().input) || null;
    const meta = () => { const d = dev(); return (d && d.scene && d.scene.metadata) || {}; };
    const emit = (e) => { const b = bus(); if (b) b.emit(e); };
    const press = (btn) => emit({ t: 'button', btn, pressed: true });
    const release = (btn) => emit({ t: 'button', btn, pressed: false });
    const stick = (x, y, side = 'L') => emit({ t: 'stick', side, x, y });
    const good = kind === 'good';
    const counts = { presses: 0 };
    const idle = { tick() {}, status: () => ({ kind, ...counts }) };
    // nobody playing: nothing at all, except where a mode waits on one press before its game starts (Brain Brawl's pick card has no
    // timer with no pad seated): there the passive player presses A once, at 1 s, and never again
    // The dunk contest and the dunk duel never end without a run (the line waits for the dunker): the passive player there holds the
    // run when it is their turn and does nothing in the air (no trick, no slam) — the least a night can be played with.
    const START_ONLY = { brainbrawl: 'A' };
    const RUN_ONLY = { dunk: true, dunkduel: true };
    // …and where a mode waits on the player's press for every shot (golf's swing), the passive player is a masher: A every 0.7 s, never
    // reading anything — the least that moves the game to its end card
    const MASH = { golf: 'A' };
    if (kind === 'none' && MASH[key]) return { tick(f) { if (f % 42 === 0) { press(MASH[key]); counts.presses++; } if (f % 42 === 4) release(MASH[key]); }, status: () => ({ kind, mash: true, ...counts }) };
    if (kind === 'none' && !RUN_ONLY[key]) return START_ONLY[key] ? { tick(f) { if (f === 60) press(START_ONLY[key]); if (f === 64) release(START_ONLY[key]); }, status: () => ({ kind, startOnly: true }) } : idle;

    const bots = {
      // THREE-POINT CONTEST (ThreePointMode, hold-release): hold SHOOT when a ball is loaded, let go when the meter reaches its green
      // (felHoops.probe: t, green, half). Good: within a quarter of the green's half-width; poor: one and a half half-widths off.
      threepoint() {
        let held = false, target = 0, heldFor = 0, cool = 0;
        return {
          tick() {
            const pr = meta().felHoops && meta().felHoops.probe ? meta().felHoops.probe() : null;
            if (!pr) return;
            if (cool > 0) { cool--; return; }
            if (!held) {
              if (pr.phase === 'shoot' && !pr.active) {
                press('X'); held = true; heldFor = 0; counts.presses++;
                target = pr.green + gauss() * pr.half * (good ? 0.25 : 1.5) + (good ? 0 : 0.6 * pr.half);
              }
              return;
            }
            heldFor++;
            if ((pr.active && pr.t >= target) || pr.phase !== 'shoot' || heldFor > 240) { release('X'); held = false; cool = 12; }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // DUNK CONTEST (DunkMode) and DUNK DUEL (DunkDuelMode): the rival's own pad (DunkMode.rivalDrive), on the player's turn: on the
      // runway, stick up and RUN held (the line launches the jump); in the air, RUN let go, then SLAM (A) at the beat (clipTime =
      // EASTBAY_TIMING.extend, 1.25 s; felHoops.probe: phase, clipTime, turn). Good: ±0.03 s; poor: 0.1–0.3 s late (mostly outside the
      // window). The duel is pass-and-play on one device: the bot holds both pads, P1 at its own kind and P2 at the other (a good P1 meets
      // a weaker friend, a poor P1 a stronger one); the hand-off card is skipped with A as a player does.
      dunk() { return dunker(false); },
      dunkduel() { return dunker(true); },
      // TENNIS, the TIEBREAK variant and VOLLEYBALL (NetSportMode; its QA seam scene.metadata.net.state: awaitingHuman, flightT, shot
      // {toX, duration}, footX, serving, tossT, steerSign). The feet: the stick toward where the ball is going (screen-relative: steerSign),
      // home to the middle between balls. The swing: A at the contact (flightT = 1; RallyCore bands perfect ±0.09 s, good ±0.20); the
      // serve: A at the top of the toss (VolleyPlay TOSS_SEC 1.1 s). Good: ±0.04 s; poor: 0.1–0.3 s late, feet half as quick.
      tennis() { return netter(); }, tiebreak_v: () => netter(), volleyball: () => netter(),
      // SPRINT (SprintMode; scene.metadata.sprint.state: the core's phase, distanceM): after the gun (phase Go), alternate ← → on the
      // core's beat (SPRINT_TUNING.targetIntervalMs, 200 ms), d-pad UP inside the last metres (the dip). Good: off the gun in ~0.2 s,
      // ±12 ms; poor: ~0.5 s off the gun, ±70 ms around 260 ms, a same-foot tap now and then.
      sprint() {
        let next = -1, side = 'left', dipped = false, goAt = -1;
        const tapDir = (d) => { emit({ t: 'dpad', dir: d, pressed: true }); emit({ t: 'dpad', dir: d, pressed: false }); counts.presses++; };
        return {
          tick(f) {
            const s = meta().sprint && meta().sprint.state ? meta().sprint.state() : null;
            if (!s) return;
            const ph = s.phase;
            if (ph !== 'Go' && ph !== 'Run') return;
            if (goAt < 0) { goAt = f; next = f + Math.round((good ? 0.19 + rnd() * 0.04 : 0.45 + rnd() * 0.2) * 60); }
            if (!dipped && s.distanceM >= 97.5) { dipped = true; tapDir('up'); return; }
            if (f >= next) {
              tapDir(side);
              const stumble = !good && rnd() < 0.06;
              if (!stumble) side = side === 'left' ? 'right' : 'left';
              const ms = good ? 200 + gauss() * 12 : 260 + gauss() * 70;
              next = f + Math.max(4, Math.round(ms * 60 / 1000));
            }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // BRAIN BRAWL (BrainBrawlMode): the answer key the mode puts on scene.metadata for its mechanics probe (qaAnswer, qaCard: "a player
      // who KNOWS the answer is the bar a random masher must lose to"). The bot reads the card, thinks (good ~1 s, poor ~3 s), then presses
      // the face button of its pick (A B X Y = options 0..3) every half second until the card changes (a press also spins the wheel and
      // passes the pick screen). Good: the right one 9 times in 10; poor: 4 in 10.
      // GOLF (GolfMode, three-press swing; all from the HUD): on a new shot (hole / strokes / pin changed) wait for the meter's eleven
      // lines (meterTicks: the carry, or a putt's roll, at power 0, 0.1 … 1), pick the power whose line reaches the pin (shots aim the
      // carry at 85 % of the way, putts the roll 0.3 m past the cup), A to start the wave, A when it reaches that power (meterT), A
      // again in the accuracy band on the way down (ACCURACY_CENTER 0.28, half 0.1). Good: ±0.02 on both; poor: power 0.15-0.35 off,
      // the band missed by 0.12-0.25.
      golf() {
        const ACC = 0.28;
        let st = 'wait', lastTicks = '', lastPin = '', idle = 0, p = 1, errA = 0, prevT = 0, upAt = -1;
        const tap = (f) => { press('A'); upAt = f + 3; counts.presses++; };
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
            const h = hud();
            idle++;
            if (st === 'wait') {
              // a shot is ready when the meter's lines and the pin distance are both new since the last swing (the ball has stopped)
              if (h.swingPhase || idle < 60 || upAt > 0 || ((h.meterTicks === lastTicks || String(h.pin) === lastPin) && idle < 600)) return;   // 10 s on the same lie: a replay from the same spot (out of bounds) is a new shot too
              const ticks = typeof h.meterTicks === 'string' ? h.meterTicks.split(',').map(Number) : [];
              const pin = parseFloat(String(h.pin || '0'));
              if (ticks.length < 2 || !(pin > 0)) return;
              const putt = h.club === 'putter';
              const want = putt ? pin + 0.3 : pin * 0.85;
              p = 1;
              for (let i = 1; i < ticks.length; i++) if (ticks[i] >= want) { const a = ticks[i - 1], b = ticks[i]; p = ((i - 1) + (b > a ? (want - a) / (b - a) : 0)) / (ticks.length - 1); break; }
              p = Math.max(0.03, Math.min(1, p + (good ? gauss() * 0.02 : (rnd() < 0.5 ? -1 : 1) * (0.15 + rnd() * 0.2))));
              errA = good ? gauss() * 0.02 : (rnd() < 0.5 ? -1 : 1) * (0.12 + rnd() * 0.13);
              tap(f); st = 'power'; idle = 0; prevT = 0;
              return;
            }
            if (st === 'power') {
              if (h.swingPhase !== 'power') { if (idle > 60) { st = 'wait'; idle = 30; } return; }
              if (idle <= 1 || lastPin !== String(h.pin)) { lastTicks = h.meterTicks; lastPin = String(h.pin); }
              if (typeof h.meterT === 'number' && h.meterT >= p - 0.005) { tap(f); st = 'acc'; idle = 0; prevT = h.meterT; }
              return;
            }
            if (st === 'acc') {
              const t = typeof h.meterT === 'number' ? h.meterT : prevT;
              if (h.swingPhase !== 'accuracy' && idle > 30) { st = 'wait'; idle = 0; return; }
              if (t < prevT && t <= ACC + errA) { tap(f); st = 'wait'; idle = 0; }
              prevT = t;
            }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // HOME RUN DERBY (DerbyMode) and BASEBALL (BaseballInningsMode): the pitch read from the ball itself (the scene's 'bball' /
      // 'baseball_ball' mesh): its speed from frame to frame, the time it needs to reach the contact point (z 0.3), and A when that
      // time is the bot's error. The derby also wants the PCI (the 'reticle' mesh) over the ball where it will cross: the stick
      // steers it to the predicted crossing (straight in x, the derby's gravity -6 in y). Good: ±20 ms, the PCI on the line; poor:
      // 80-200 ms early or late, the PCI left where it is.
      derby() { return batter('bball', true, -6); },
      baseball() { return batter('baseball_ball', false, 0); },
      // VELOCITY KART and AERO ACES (the racers' read-only probe seams, scene.metadata.kart / .aero): gas after the count, the stick
      // toward the line ahead (the kart's aheadYaw; the plane's line tangent, pulled back toward the line by its lateral offset, and
      // its height toward the line's). Good: that, with the brake into a corner faster than it holds (kart); poor: half the steering
      // with a slow weave and the gas at 70 %.
      velocitykart() { return racer('kart'); },
      aeroaces() { return racer('aero'); },
      // SNOWBOARD SLALOM: steer for the next gate (scene.metadata.qaNextGate, the mode's own QA intent read) from the rider's
      // travel (the hero's position frame to frame). The stick's sense is measured, not assumed: the first half second holds the
      // stick right and reads which way the travel turned. Good: a jump (A) every few seconds away from a gate, a trick (Y) in the
      // air, the tuck on; poor: half the steering, a slow weave, no tricks.
      snowboard_slalom() {
        const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
        const cl = (v) => Math.max(-1, Math.min(1, v));
        let prev = null, yawM = null, cal = 0, calYaw = null, sense = 1, airF = -1, lastJump = 0, trickDone = false;
        return {
          tick(f) {
            const d = dev(); const h = d && d.hero ? d.hero() : null; const m = meta();
            if (!h || !m.snow) return;
            const p = h.position;
            if (prev) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-4) yawM = Math.atan2(dx, dz); }
            prev = { x: p.x, z: p.z };
            if (yawM === null) return;
            if (cal < 30) { if (cal === 0) calYaw = yawM; stick(0.6, 0); cal++; if (cal === 30) sense = wrap(yawM - calYaw) >= 0 ? 1 : -1; return; }
            const st = m.snow.state();
            const g = m.qaNextGate;
            // good (second cut, 2026-12-22): the first good line (gain 2.5, a full tuck, a jump every 3.3 s) hit 16 of 30 gates while the
            // weaving poor line hit 30 - it overshot. Now the poor line's gain without the weave, no tuck, and a jump only on a long
            // straight (the gate 16 m off and the board within 0.2 rad of it) with one trick in the air.
            let sx = 0, err = 9;
            if (g) { const want = Math.atan2(g.x - p.x, g.z - p.z); err = wrap(want - yawM); sx = good ? cl(1.3 * err * sense) : cl(1.2 * err * sense + 0.4 * Math.sin(f / 35)); }
            const gd = g ? Math.hypot(g.x - p.x, g.z - p.z) : 99;
            if (good && st.grounded && f - lastJump > 200 && gd > 16 && Math.abs(err) < 0.2) { press('A'); release('A'); lastJump = f; airF = f; trickDone = false; counts.presses++; }
            if (good && airF > 0 && !st.grounded && !trickDone && f - airF >= 6) { stick(0, 0); press('Y'); release('Y'); trickDone = true; counts.tricks = (counts.tricks || 0) + 1; return; }
            stick(sx, 0);
          },
          status: () => ({ kind, sense, ...counts }),
        };
      },
      // BIG AIR (AirSessionMode; scene.metadata.bigair.state: phase, speed, spinTurns, spinning): the run-up alternates ◀ ▶ on the
      // push rhythm (big-air-constants cadenceTargetMs 260) until the launch speed is in the landing's window (~24.9-28.3 m/s,
      // aim 26.5); in the air A starts the spin and A plants it at a whole or half turn (a different size each attempt: a repeat pays
      // less), and B sticks the landing ~0.1 s before the touchdown the bot forecasts from the rider's own flight (the hill's
      // shape: big-air-constants BIG_AIR_HILL). Good: ±10 ms strides, the plant on the turn, the stick on time; poor: ±80 ms around
      // 330 ms, a plant anywhere, no stick.
      bigair() {
        const SIZES = [1, 1.5, 0.5, 2, 1];
        const groundAt = (z) => z > -86 ? 0 : z > -96 ? Math.min(10, (-86 - z)) : z > -117 ? 10 : Math.max(0, 10 - (-117 - z) * Math.tan(20 * Math.PI / 180));
        let next = 0, side = 'left', airN = 0, inAir = false, planted = false, started = false, stuck = false, target = 1, hist = [];
        const tapDir = (d) => { emit({ t: 'dpad', dir: d, pressed: true }); emit({ t: 'dpad', dir: d, pressed: false }); counts.presses++; };
        return {
          tick(f) {
            const m = meta().bigair; if (!m || !m.state) return;
            const st = m.state(); const d = dev(); const h = d && d.hero ? d.hero() : null;
            if (st.phase === 'Run') {
              inAir = false;
              if (st.speed < (good ? 26.5 : 30) && f >= next) {
                tapDir(side); side = side === 'left' ? 'right' : 'left';
                next = f + Math.max(4, Math.round((good ? 260 + gauss() * 10 : 330 + gauss() * 80) * 60 / 1000));
              }
              return;
            }
            if (st.phase === 'Air') {
              if (!inAir) { inAir = true; started = false; planted = false; stuck = false; hist = []; target = good ? SIZES[airN % SIZES.length] : 0.5 + rnd() * 1.5; airN++; }
              if (!started) { press('A'); release('A'); started = true; counts.presses++; return; }
              if (!planted && Math.abs(st.spinTurns) >= target - (good ? 0.02 : 0)) { press('A'); release('A'); planted = true; counts.presses++; return; }
              if (good && h) {
                hist.push({ y: h.position.y, z: h.position.z }); if (hist.length > 3) hist.shift();
                if (!stuck && hist.length === 3) {
                  const dt = 1 / 60, a = hist[0], b = hist[1], c = hist[2];
                  const vy = (c.y - b.y) / dt, vz = (c.z - b.z) / dt, g = Math.min(-1, ((c.y - b.y) - (b.y - a.y)) / (dt * dt));
                  let tt = -1; for (let t = 0; t <= 0.4; t += 1 / 120) { const y = c.y + vy * t + 0.5 * g * t * t, z = c.z + vz * t; if (y <= groundAt(z) + 0.02) { tt = t; break; } }
                  if (tt >= 0 && tt <= 0.1) { press('B'); release('B'); stuck = true; counts.presses++; }
                }
              }
            }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // SKATE, SURF and FREE RUN: a first, generic rider (no seam read): the stick forward with a slow carve side to side, the pop
      // (A) on a beat and a trick (B, then Y) in the air it makes; skate pushes (X) between pops. Good: every 2 s; poor: every 5 s,
      // no second trick, no push. If a mode needs more reading than this to be played well, its run says so and it ships 0.
      skateboard() { return rider(true); },
      surf() { return rider(false); },
      freerun() { return rider(false); },
      // PENALTIES (PenaltyMode, classic pens: the run asks for them with ?pens=classic, the choice the mode saves for a player): from
      // the HUD (__FEL_QA__.rawHud) — on our kick the stick puts the reticle (the 'reticle' mesh) on a corner, A starts the wave, A
      // again when kickPower reaches the bot's power (good: 55-62, driven and straight; poor: anywhere 15-98); on theirs (the dive
      // line up) one dive, left or right; A skips a result beat. Good and poor guess the dive the same way (a coin).
      penalty() {
        let side = 1, aimF = -1, want = 60, fired = false, dived = false, lastDive = '', upAt = -1, lastA = 0, lastSide = 0;
        const tapA = (f) => { press('A'); upAt = f + 3; lastA = f; counts.presses++; };
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
            const h = hud(); const sc = dev() && dev().scene;
            const diveLine = typeof h.dive === 'string' ? h.dive : '';
            if (diveLine.startsWith('THEIR KICK')) {
              if (diveLine !== lastDive) { lastDive = diveLine; dived = false; }
              if (!dived) { dived = true; const d = rnd() < 0.5 ? 'left' : 'right'; emit({ t: 'dpad', dir: d, pressed: true }); emit({ t: 'dpad', dir: d, pressed: false }); counts.dives = (counts.dives || 0) + 1; }
              aimF = -1; return;
            }
            lastDive = diveLine;
            if (typeof h.kickPower === 'number') {
              if (!fired && h.kickPower >= want) { fired = true; tapA(f); stick(0, 0); }
              return;
            }
            if (fired) { fired = false; aimF = -1; }   // the kick is away: the next aim is a new kick (a new side, a new power)
            // good: never the same corner three times (the keeper reads a habit), and two feints (a snap across and back) first
            if (aimF < 0) { aimF = f; side = good && lastSide && rnd() < 0.6 ? -lastSide : rnd() < 0.5 ? -1 : 1; lastSide = side; want = good ? 55 + rnd() * 7 : 15 + rnd() * 83; }
            const r = sc && sc.getMeshByName('reticle');
            const fa = f - aimF;
            if (good && fa >= 4 && fa < 28) { const ph = Math.floor((fa - 4) / 6); stick(ph % 2 ? -1 : 1, 0); return; }
            if (r && good) { const tx = side * 2.1, ty = 1.0; stick(Math.max(-1, Math.min(1, (tx - r.position.x) / 0.4)), Math.max(-1, Math.min(1, -(ty - r.position.y) / 0.3))); }
            if (f - aimF > 50 && f - lastA > 40 && upAt < 0) { tapA(f); if (f - aimF > 400) aimF = -1; }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // FOOTBALL (FootballRushMode; no probe seam outside a dev build, so no read of the defense): straight downfield with a weave,
      // the evades on a cycle (juke X, spin B, hurdle A) and the truck (RT) every 2.5 s. Good: an evade every 0.75 s; poor: one every
      // 3 s, no truck. If running blind does not play it well, it ships 0 until a bot can read the defense.
      football() {
        const DODGES = ['X', 'B', 'A'];
        let n = 0;
        return {
          tick(f) {
            stick(Math.sin(f / 50) * 0.5, -1);
            const every = good ? 45 : 180;
            if (f % every === 0) { const b = DODGES[n++ % 3]; press(b); release(b); counts.presses++; }
            if (good && f % 150 === 75) emit({ t: 'trigger', side: 'R', value: 1 });
            if (good && f % 150 === 100) emit({ t: 'trigger', side: 'R', value: 0 });
          },
          status: () => ({ kind, ...counts }),
        };
      },
      brainbrawl() { return quizzer(() => { const m = meta(); return m.qaCard ? { key: m.qaCard.prompt + '|' + m.qaCard.options.join('|'), right: typeof m.qaAnswer === 'number' ? m.qaAnswer : 0, n: m.qaCard.options.length } : null; }); },
      // WHO SCENE IT (WhoSceneItMode): the same quiz bot; the right card is read from the question the mode is showing (the rig's
      // entry keeps the mode's BuzzMatch on window.__wsMatch). The pick screen starts itself with no pad seated.
      who_scene_it() { return quizzer(() => { const mt = window.__wsMatch; const q = mt && mt.question; return q ? { key: `${mt.questionNumber}|${q.id}`, right: Math.max(0, q.options.findIndex((o) => o.id === q.answer)), n: q.options.length } : null; }); },
    };
    // what the mode put on its HUD (every key's latest value): the harness's own read for an intent driver (__FEL_QA__.rawHud, published
    // when the agent hooks are allowed, as the rig's entry allows them)
    function hud() { const q = window.__FEL_QA__; return q && q.rawHud ? q.rawHud() : {}; }
    function batter(ballName, aim, g) {
        let prev = null, swung = false, errT = 0, upAt = -1, steering = false;
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
            const sc = dev() && dev().scene; if (!sc) return;
            const ball = sc.getMeshByName(ballName); if (!ball) return;
            const on = ball.isEnabled(), z = ball.position.z, x = ball.position.x, y = ball.position.y;
            const p0 = prev; prev = on ? { x, y, z } : null;
            if (!on) swung = false;   // hidden between pitches
            if (!on || !p0) { if (steering) { stick(0, 0); steering = false; } return; }
            if (z > p0.z + 1) { swung = false; return; }                     // a new pitch (back in the pitcher's hand)
            const dt = 1 / 60, vz = (z - p0.z) / dt;
            if (vz > -1 || z < -2) { if (steering) { stick(0, 0); steering = false; } return; }
            if (!swung && errT === 0) errT = good ? gauss() * 0.02 : (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.12);
            const tc = (z - 0.3) / -vz;
            if (aim && good && z > 0.3) {
              const vx = (x - p0.x) / dt, vy = (y - p0.y) / dt;
              const xc = x + vx * tc, yc = y + vy * tc + 0.5 * g * tc * tc;
              const r = sc.getMeshByName('reticle');
              if (r) { const sx = Math.max(-1, Math.min(1, (xc - r.position.x) / 0.3)), sy = Math.max(-1, Math.min(1, -(yc - r.position.y) / 0.25)); stick(sx, sy); steering = true; }
            }
            if (!swung && tc <= errT + 1e-3) { swung = true; errT = 0; press('A'); upAt = f + 4; counts.presses++; }
          },
          status: () => ({ kind, ...counts }),
        };
    }
    function racer(seam) {
        const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
        const cl = (v) => Math.max(-1, Math.min(1, v));
        let gas = -1, brake = -1, skipped = false;
        return {
          tick(f) {
            const m = meta()[seam]; if (!m || !m.state) return;
            const st = m.state();
            if (seam === 'aero' && st.flyover && !skipped && f % 30 === 0) { press('A'); release('A'); skipped = true; }
            if (st.done || st.finished) { if (gas !== 0) { emit({ t: 'trigger', side: 'R', value: 0 }); gas = 0; } stick(0, 0); return; }
            const go = typeof st.start === 'string' && !st.start.startsWith('count');
            const g = go ? (good ? 1 : 0.7) : 0;
            if (g !== gas) { emit({ t: 'trigger', side: 'R', value: g }); gas = g; }
            if (!go) return;
            let want;
            if (seam === 'kart') want = typeof st.aheadYaw === 'number' ? st.aheadYaw : st.tangentYaw;
            else { const t = st.tangent; if (!t) return; want = Math.atan2(t.x, t.z) - Math.max(-0.6, Math.min(0.6, 0.06 * (st.lateral || 0))); }
            const err = wrap(want - (st.heading || 0));
            let sx = good ? cl(2.2 * err) : cl(1.1 * err + 0.35 * Math.sin(f / 40));
            let sy = 0;
            if (seam === 'aero' && st.pos) sy = cl(0.25 * ((st.lineY || 0) - st.pos.y));
            stick(sx, sy);
            // aero, good: a stunt (B, the roll) on a straight every 3.3 s - the recipe's stunts part, and the pilots who fly them
            if (seam === 'aero' && good && f % 200 === 0 && Math.abs(err) < 0.15) { press('B'); release('B'); counts.stunts = (counts.stunts || 0) + 1; }
            if (seam === 'kart') { const b = good && typeof st.holdV === 'number' && st.speed > st.holdV + 1.5 ? 1 : 0; if (b !== brake) { emit({ t: 'trigger', side: 'L', value: b }); brake = b; } }
          },
          status: () => ({ kind, ...counts }),
        };
    }
    function rider(push) {
        const every = good ? 120 : 300;
        let at = 30;
        return {
          tick(f) {
            stick(Math.sin(f / 45) * (good ? 0.7 : 0.4), -0.6);
            if (push && good && f % 40 === 20) { press('X'); release('X'); }
            if (f === at) { press('A'); release('A'); counts.presses++; }
            if (f === at + 12) { press('B'); release('B'); counts.presses++; }
            if (good && f === at + 24) { press('Y'); release('Y'); counts.presses++; }
            if (f > at + 30) at = f + every - 30 + (good ? 0 : Math.round(rnd() * 120));
          },
          status: () => ({ kind, ...counts }),
        };
    }
    function quizzer(read) {
        const FACE = ['A', 'B', 'X', 'Y'];
        let card = null, pick = -1, at = 0, upAt = -1, btn = 'A';
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release(btn); }
            const c = read();
            const key = c ? c.key : null;
            if (key !== card) {
              card = key;
              const right = c ? c.right : 0;
              const n = c ? c.n : 4;
              pick = rnd() < (good ? 0.9 : 0.4) ? right : (right + 1 + Math.floor(rnd() * Math.max(1, n - 1))) % Math.max(1, n);
              at = f + Math.round((good ? 0.8 + rnd() * 0.6 : 2.5 + rnd() * 2) * 60);
            }
            if (f >= at && upAt < 0) { btn = FACE[Math.max(0, pick)] || 'A'; press(btn); upAt = f + 4; at = f + 30; counts.presses++; }
          },
          status: () => ({ kind, ...counts }),
        };
    }
    function netter() {
      let swungFor = null, upAt = -1, served = -1, lastX = 9;
      let err = 0;
      // The press is judged on the frame it lands (dt = (flightT - 1) x duration) and a ball that reaches flightT 1 unswung is the
      // point, so a press can only be early: good 10-50 ms early (the perfect band is +-90 ms); poor either a scramble 0.2-0.33 s early
      // (an early, short return) or a panic 0.36-0.55 s early (tennis locks that ball out; volleyball refuses it).
      const pickErr = () => (good ? -(0.01 + Math.abs(gauss()) * 0.02) : rnd() < 0.5 ? -(0.2 + rnd() * 0.13) : -(0.36 + rnd() * 0.19));
      return {
        tick(f) {
          const n = meta().net && meta().net.state ? meta().net.state() : null;
          if (!n || n.ended) return;
          if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
          const tx = n.awaitingHuman && n.shot ? n.shot.toX : 0;
          let x = Math.max(-1, Math.min(1, (tx - n.footX) * (good ? 1.6 : 0.8))) * (n.steerSign || 1);
          if (Math.abs(tx - n.footX) < 0.15) x = 0;
          if (Math.abs(x - lastX) > 0.05) { stick(x, 0); lastX = x; }
          if (n.serving === 'me') {
            if (served < 0) { served = 1; err = pickErr(); }
            if (n.tossT >= 1.1 + (good ? 0 : err) && upAt < 0) { press('A'); upAt = f + 4; counts.presses++; served = -1; }
            return;
          }
          if (n.awaitingHuman && n.shot) {
            const key = `${n.shot.toX.toFixed(3)}:${n.shot.duration.toFixed(3)}`;
            if (swungFor !== key) { if (swungFor === null || !swungFor.startsWith('armed:') || swungFor.slice(6) !== key) { swungFor = 'armed:' + key; err = pickErr(); } }
            if (swungFor === 'armed:' + key && (n.flightT - 1) * n.shot.duration >= err && upAt < 0) { press('A'); upAt = f + 4; counts.presses++; swungFor = key; }
          }
        },
        status: () => ({ kind, ...counts }),
      };
    }
    // lane/fight-perf (2026-12-22): THE FIGHTS (Showdown, Duel, Mixed Combat, Karate VS, the Hundred). The fight seam every fight
    // publishes (scene.metadata.fight: landsIn() = seconds until the rival's swing lands, -1 none; foe() = the rival's (the nearest
    // agent's) offset from you; the Hundred adds shop()). The stick walks you in along the camera's ground axes; in reach A and B in
    // turn; Y (the heavy, a special or a super where the meter buys one) every 3 s; X held for 0.4 s is the guard. Good: the guard goes
    // up when a swing lands inside 0.15 s and strikes come every 0.25 s; poor: the guard goes up at random (about one swing in eight
    // read) and strikes come every 0.9 s from farther out (mostly whiffs). The shop between the Hundred's waves is closed with B. In the
    // Duel the good player picks the blade on the weapon card.
    function fighter() {
      let xUntil = -1, upAt = -1, upBtn = '', nextHit = 0, nextY = 180, sx = 9, sy = 9, alt = 0;
      counts.guards = 0; counts.strikes = 0;
      return {
        tick(f) {
          const fi = meta().fight;
          if (!fi || typeof fi.landsIn !== 'function') return;
          if (upAt >= 0 && f >= upAt) { release(upBtn); upAt = -1; }
          // the Duel's weapon card (A fists, B blade, Y staff; 20 s, then the fists): the good player takes the blade
          if (key === 'duel' && f === 240 && good) { press('B'); upBtn = 'B'; upAt = f + 4; return; }
          if (fi.shop && fi.shop()) { if (upAt < 0 && f % 60 === 0) { press('B'); upBtn = 'B'; upAt = f + 4; } return; }
          const foe = fi.foe ? fi.foe() : null;
          let x = 0, y = 0, d = 99;
          const cam = dev() && dev().scene && dev().scene.activeCamera;
          if (foe && cam) {
            d = Math.hypot(foe.dx, foe.dz);
            const t = cam.getTarget ? cam.getTarget() : null, p = cam.globalPosition || cam.position;
            let fx = t ? t.x - p.x : 0, fz = t ? t.z - p.z : 1; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
            if (d > (good ? 1.4 : 2.6)) { const ux = foe.dx / d, uz = foe.dz / d; x = ux * fz - uz * fx; y = -(ux * fx + uz * fz); }
          }
          x = Math.round(x * 10) / 10; y = Math.round(y * 10) / 10;
          if (x !== sx || y !== sy) { sx = x; sy = y; stick(x, y); }
          const lands = fi.landsIn();
          if (xUntil < 0 && lands >= 0 && (good ? lands <= 0.15 : rnd() < 0.02)) { press('X'); xUntil = f + 24; counts.guards++; }
          if (xUntil >= 0) { if (f >= xUntil) { release('X'); xUntil = -1; } return; }
          if (upAt >= 0) return;
          if (f >= nextY && d < 2.4) { press('Y'); upBtn = 'Y'; upAt = f + 4; nextY = f + 180; counts.strikes++; return; }
          if (f >= nextHit && d < (good ? 2.2 : 3.2)) { upBtn = alt++ % 3 === 2 ? 'B' : 'A'; press(upBtn); upAt = f + 4; nextHit = f + (good ? 15 : 54) + Math.floor(rnd() * 6); counts.strikes++; }
        },
        status: () => ({ kind, ...counts }),
      };
    }
    function dunker(duel) {
      const EXTEND = 1.25;
      let runOn = false, released = false, slammed = false, slamAt = 0, upAt = -1, lastPhase = '', cardPress = 0;
      const TRICKS = [['up', 'Y'], ['right', 'B'], ['down', 'Y'], ['right', 'Y']];   // tomahawk, 360, eastbay, scorpion
      let trickStep = -1, trickN = 0, trickF = 0, trickDir = 'up', trickBtn = 'Y';
      return {
        tick(f) {
          const pr = meta().felHoops && meta().felHoops.probe ? meta().felHoops.probe() : null;
          if (!pr) return;
          if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
          const mine = duel ? true : pr.turn === 'player';
          const meGood = duel ? (pr.turn === 0 ? good : !good) : good;
          if (pr.phase !== lastPhase) { lastPhase = pr.phase; if (pr.phase === 'approach') { runOn = false; released = false; slammed = false; } }
          if (!mine) return;
          if (duel && pr.phase === 'handoff') { if (++cardPress % 90 === 45) { press('A'); upAt = f + 4; } return; }
          if (pr.phase === 'approach' || pr.phase === 'charge') {
            if (!runOn) { runOn = true; stick(0, -1); emit({ t: 'trigger', side: 'R', value: 1 }); counts.presses++; slamAt = EXTEND + (meGood ? gauss() * 0.03 : 0.1 + rnd() * 0.2); }
            return;
          }
          if (pr.phase === 'cinematic') {
            if (!released) { released = true; emit({ t: 'trigger', side: 'R', value: 0 }); stick(0, 0); trickStep = meGood && kind !== 'none' ? 0 : -1; }
            // the good player throws a trick in the rise (hold a d-pad direction, tap its button: DunkSystem DUNK_TRICKS, a different
            // one each dunk, never an A trick since A is the slam); armed early it fires on its own beat. The poor player throws none.
            if (trickStep === 0 && pr.clipTime >= 0.08) { const t = TRICKS[trickN++ % TRICKS.length]; trickDir = t[0]; trickBtn = t[1]; emit({ t: 'dpad', dir: trickDir, pressed: true }); trickStep = 1; trickF = f; }
            else if (trickStep === 1 && f >= trickF + 3) { press(trickBtn); trickStep = 2; trickF = f; counts.tricks = (counts.tricks || 0) + 1; }
            else if (trickStep === 2 && f >= trickF + 4) { release(trickBtn); emit({ t: 'dpad', dir: trickDir, pressed: false }); trickStep = 3; }
            if (!slammed && kind !== 'none' && pr.clipTime >= slamAt) { slammed = true; press('A'); upAt = f + 5; counts.presses++; }
          }
        },
        status: () => ({ kind, duel, ...counts }),
      };
    }
    for (const k of ['showdown', 'duel', 'mixedcombat', 'karatevs', 'karate']) bots[k] = fighter;   // lane/fight-perf
    const make = bots[key];
    if (!make) return { tick() {}, status: () => ({ kind, noBot: key }) };
    return make();
  };
})();
