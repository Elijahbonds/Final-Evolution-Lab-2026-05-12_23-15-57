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
    // play-fixes (2026-12-23): `flick` is the good striker who only ever flicks (penalty), and hits a parry again as a person does: a
    // quarter of a second after the ball comes off the keeper, the stick still up the pitch
    // `hold` (velocitykart) is the good driver on a gas put down once, at 0.7, and never moved again, hit or not
    const good = kind === 'good' || kind === 'flick' || kind === 'hold';
    const counts = { presses: 0 };
    const idle = { tick() {}, status: () => ({ kind, ...counts }) };
    // nobody playing: nothing at all, except where a mode waits on one press before its game starts (Brain Brawl's pick card has no
    // timer with no pad seated): there the passive player presses A once, at 1 s, and never again
    // The dunk contest and the dunk duel never end without a run (the line waits for the dunker): the passive player there holds the
    // run when it is their turn and does nothing in the air (no trick, no slam) — the least a night can be played with.
    const START_ONLY = { brainbrawl: 'A' };
    // grade-c: music and the carnival wait on the player before anything is scored: the passive player there starts the set (music()) or
    // opens the night (A on its cards, nothing on any event) and plays nothing
    const RUN_ONLY = { dunk: true, dunkduel: true, music: true, carnival: true };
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
            // good, third cut (grade-b, 2026-12-22): the second cut's straight-only jump (16 m clear, within 0.2 rad) found one in
            // the run. Now a hop whenever the next gate is 11 m off and the board within 0.3 rad of it (2.5 s apart), and a GRAB in
            // the air (X tapped: a clean minimum grab, TrickMachine.MIN_TAP_GRAB_SEC) in place of the Y spin that needs a big air.
            if (good && st.grounded && f - lastJump > 150 && gd > 11 && Math.abs(err) < 0.3) { press('A'); release('A'); lastJump = f; airF = f; trickDone = false; counts.presses++; }
            if (good && airF > 0 && !st.grounded && !trickDone && f - airF >= 4) { press('X'); release('X'); trickDone = true; counts.tricks = (counts.tricks || 0) + 1; }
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
      // SKATE (grade-b, 2026-12-22): the good skater LINKS — grade-rig's rider landed 56 tricks but every landing ended the chain (best
      // x4). Through the mode's own read-only probe (__FEL_DEV__.skate: grounded, the manual and its needle): an ollie, two air tricks
      // (B, Y), and on the landing B for a manual held on the needle (the stick follows the needle's sign: BalanceChannel counters a
      // stick that MATCHES it) for 0.4 s, then the ollie out of it — the chain carries on. The poor skater is grade-rig's rider.
      // grade-c (2026-12-23): THE LINE THROUGH THE PLAZA. grade-b's skater tricked in place and met 2 of the 9 goals. This one rides the
      // plaza as a player who knows it: the golden patrol rail first (the pop just before it, onto the bar), then the coins (liveCoins),
      // then the flat bar over the gap and the hubba, with an ollie, two flips and a manual out of the landing wherever there is room before the next
      // mark. The heading is read off the board's own travel (rot.y carries the air spin and the switch half turn).
      skateboard() {
        if (!good) return rider(true);
        const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
        const cl = (v) => Math.max(-1, Math.min(1, v));
        let px = null, pz = 0, head = 0, prevHead = 0, steerX = 0, senseAcc = 0, sense = 1, coins = [], coin = null, coinAt = 0, wasGround = true, airAt = -1, landAt = -1, manualAt = -1, lastA = -99, lineAir = false, railTry = 0, railN = 0, railAt = -1;
        const tap = (b) => { press(b); release(b); counts.presses++; };
        return {
          tick(f) {
            const sk = dev() && typeof dev().skate === 'function' ? dev().skate() : null;
            if (!sk) { stick(0, -0.8); return; }
            const p = sk.pos;
            if (px !== null) { const dx = p.x - px, dz = p.z - pz; if (Math.hypot(dx, dz) > 0.02) { head = Math.atan2(dx, dz); const dy = wrap(head - prevHead); if (sk.grounded && Math.abs(steerX) > 0.3 && Math.abs(dy) < 0.2) { senseAcc = 0.95 * senseAcc + dy * steerX; if (Math.abs(senseAcc) > 0.02) sense = senseAcc > 0 ? 1 : -1; } prevHead = head; } }
            px = p.x; pz = p.z;
            if (f % 10 === 0) coins = liveCoins(dev().scene);
            if (sk.grindName && !/patrol/i.test(sk.grindName)) { counts.grinds = counts.grinds || {}; counts.grinds[sk.grindName] = (counts.grinds[sk.grindName] || 0) + 1; }
            // where to: a rail of the plaza's goals (skatePlaza at 56 m: the golden patrol rail as it stands now, the flat bar over the gap,
            // the pyramid's hubba), ridden up its own line with the pop just before it; between them the coins
            const steerTo = (x, z) => { const e = wrap(Math.atan2(x - p.x, z - p.z) - head); steerX = cl(1.8 * e * sense); return Math.abs(e); };
            let room = 99, line = false;
            const ax = sk.patrol.a._x ?? sk.patrol.a.x, az = Math.min(sk.patrol.a._z ?? sk.patrol.a.z, sk.patrol.b._z ?? sk.patrol.b.z);
            const RAILS = [{ x: ax, z: az, hx: 0, hz: 1, to: 1500 }, { x: -31.4, z: -11.2, hx: 0, hz: 1, to: 1100 }, { x: 24.1, z: 19.6, hx: 1, hz: 0, to: 1100 }];
            if (railAt < 0 && railN < RAILS.length && (railN === 0 || (counts.coins || 0) >= 11 || f > (railN === 1 ? 2300 : 3300))) { railAt = f; railTry = 0; }
            if (railAt >= 0) {
              const R = RAILS[railN], along = (p.x - R.x) * R.hx + (p.z - R.z) * R.hz, lat = (p.x - R.x) * R.hz - (p.z - R.z) * R.hx;
              const e0 = Math.abs(wrap(Math.atan2(R.hx, R.hz) - head));
              if (along < 2.5 && Math.abs(lat) < 2 + Math.max(0, -along) * 0.45 && e0 < 0.9) {
                line = true;
                const la = along + 4, e = steerTo(R.x + R.hx * la, R.z + R.hz * la);
                if (sk.grounded && -along < Math.max(1.2, sk.speed * 0.32) && Math.abs(lat) < 1.7 && e < 0.7 && sk.speed > 1.5 && f - lastA > 40) { tap('A'); lastA = f; lineAir = true; railTry++; }
              } else { const qx = R.x - R.hx * 16, qz = R.z - R.hz * 16; steerTo(qx, qz); room = Math.hypot(qx - p.x, qz - p.z); if (room < 7) steerTo(R.x, R.z); }
              const got = railN === 0 ? sk.onPatrol : sk.grinding && Math.abs(along) < 12 && Math.abs(lat) < 1.5;
              if (got || railTry >= 3 || f - railAt > R.to) { (counts.rails = counts.rails || []).push(`${railN}:${got ? 'on' : 'no'}@${f}/${railTry}`); railN++; railAt = -1; coin = null; }
            } else {
              if (coin && !coins.some((c) => Math.abs(c.x - coin.x) + Math.abs(c.z - coin.z) < 0.3)) { coin = null; counts.coins = (counts.coins || 0) + 1; }
              if (coin && f - coinAt > 420) coin = null;
              if (!coin || f % 30 === 0) {
                let best = null, bc = 1e9;
                for (const c of coins) { if (c.y > p.y + 1.2) continue; const d = Math.hypot(c.x - p.x, c.z - p.z), e = Math.abs(wrap(Math.atan2(c.x - p.x, c.z - p.z) - head)); const tight = e > 0.4 && d < 14 * Math.sin(Math.min(e, Math.PI / 2)); const cost = d + 6 * e + (tight ? 30 : 0) - (coin && Math.abs(c.x - coin.x) + Math.abs(c.z - coin.z) < 0.3 ? 4 : 0); if (cost < bc) { bc = cost; best = c; } }
                if (best && (!coin || best.x !== coin.x || best.z !== coin.z)) { coin = best; coinAt = f; }
              }
              if (coin && (counts.coins || 0) < 16) { steerTo(coin.x, coin.z); room = Math.hypot(coin.x - p.x, coin.z - p.z); }
              else { if (Math.hypot(p.x, p.z) > 34) steerTo(0, 0); else steerX = 0.35 * Math.sin(f / 60); room = 99; }
            }
            if (f % 60 === 0 && (counts.trace = counts.trace || []).length < 90) counts.trace.push(`${f}:${p.x.toFixed(0)},${p.z.toFixed(0)} v${sk.speed.toFixed(1)} h${head.toFixed(1)}${line ? ' L' : ''}${coin ? ` c${coin.x.toFixed(0)},${coin.z.toFixed(0)}` : ''}${sk.grinding ? ' G' : ''}${sk.bailing ? ' BAIL' : ''} s${sense}`);
            if (sk.manual) { const n = sk.manualNeedle || 0; stick(cl(n * 2.2), -0.2); } else if (sk.grinding) stick(cl((sk.grindNeedle || 0) * 2.2), -0.3); else stick(steerX, -0.8);
            if (!sk.grounded && wasGround) airAt = f;
            if (sk.grounded && !wasGround) { landAt = f; manualAt = -1; }
            wasGround = sk.grounded;
            if (sk.grounded && f - lastA > 20) lineAir = false;
            if (sk.grinding) { return; }
            if (!sk.grounded && airAt > 0) {   // the flips, never on the pop that is going for a rail
              if (lineAir) return;
              if (f === airAt + 10) tap('B');
              if (f === airAt + 22) tap('Y');
              return;
            }
            if (sk.bailing) return;
            if (landAt > 0 && f === landAt + 2 && !sk.manual && room > 9 && !line) { tap('B'); manualAt = f; counts.manuals = (counts.manuals || 0) + 1; return; }
            if (sk.manual && manualAt > 0 && f - manualAt >= 24 && f - lastA > 30) { tap('A'); lastA = f; lineAir = false; return; }
            if (!sk.manual && f - lastA > 90 && room > (coin && !line ? 9 : 14)) { tap('A'); lastA = f; lineAir = false; }
          },
          status: () => ({ kind, ...counts, railN }),
        };
      },
      // SURF (grade-b, 2026-12-22): grade-rig's generic rider held the trim forward (no pump ever: SurfBreakMode counts a pump when
      // the stick's y crosses from one committed side to the other inside PUMP_WINDOW_SEC 1.15 s) and threw B in the air (refused:
      // B is a wave move ON THE FACE). Good: the trim rocked back and forth every 0.45 s (the pump, and a worked tube: a stick off
      // centre is what makes a barrel pay), a wave move on the face (B, then X, a different held direction each time), a pop (A)
      // and an air (Y) off the lip. Poor: the trim held forward, a wave move every 5 s, no air. Reads scene.metadata.surf.state.
      surf() {
        let lastMove = -99, popF = -99, aired = true, n = 0;
        const tap = (b) => { press(b); release(b); counts.presses++; };
        return {
          tick(f) {
            const m = meta().surf; const st = m && m.state ? m.state() : null;
            if (f === 30) tap('A');
            if (!st) return;
            const y = good ? (Math.floor(f / 27) % 2 ? 0.85 : -0.85) : -0.6;
            const x = good ? 0.35 * Math.sin(f / 50) : 0.3 * Math.sin(f / 45);
            stick(x, y);
            if (st.wipedOut) return;
            if (st.grounded && f - lastMove > (good ? 80 : 300)) { const b = good && n % 2 ? 'X' : 'B'; n++; tap(b); lastMove = f; counts.moves = (counts.moves || 0) + 1; return; }
            if (good && st.grounded && f - popF > 170 && f - lastMove > 30) { tap('A'); popF = f; aired = false; return; }
            if (good && !aired && !st.grounded && f - popF >= 5) { tap('Y'); aired = true; counts.airs = (counts.airs || 0) + 1; }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // FREE RUN (grade-b, 2026-12-22): grade-rig's generic rider (a weave, A then B then a Y twist every 2 s) bailed 11 times: the
      // twist rarely came round, and the slab's GAPS (freeRunCourse gap(): the whole width, 2.7-3.7 m) dropped it to the checkpoint.
      // This runner reads the mode's own seam (scene.metadata.freerun.state: x/z, speed, state, the verbs the speed allows, the
      // vault's distance, the course pieces) and runs the LOW lane (x -6: vaults, bars, loose hazards): A to clear each gap,
      // A on the vault at its lead (FreeRunFlow VAULT.leadSec 0.16 s; good ±0.03 s, poor 0.1-0.25 s off), B under a bar, X
      // at a hazard, Y (the overdrive) on a full kinetic meter. The stick is camera-relative: its sense is measured (the
      // first 0.4 s of running). Poor: late on everything, no hazard kicks, no overdrive, half the gaps jumped late.
      freerun() {
        const LOW = -6;
        let lastBails = 0, prevState = '', latchAt = -99, basis = null, lastL = -99;
        let started = false, prevZ = null, prevX = 0, sense = 0, cal = 0, calX = 0, lastA = -99, lastB = -99, lastX = -99, lastY = -99, vErr = 0, vFor = null;
        const tap = (b) => { press(b); release(b); counts.presses++; };
        return {
          tick(f) {
            const m = meta().freerun; if (!m || !m.state) { if (f === 30) tap('A'); return; }
            const s = m.state();
            if (s.phase !== 'run') { if (!started && f % 60 === 30) tap('A'); return; }
            started = true;
            // the rig's read of where the run goes wrong: where each bail happened (the first 8), and what was ahead then
            if (s.bails > lastBails) { lastBails = s.bails; if ((counts.bailAt = counts.bailAt || []).length < 8) { const nx = s.pieces.filter((q) => q.z + q.d / 2 > s.z - 4 && q.z - q.d / 2 < s.z + 2).map((q) => `${q.kind}@${q.x},${q.z}/${q.w}x${q.d}`).join(' '); counts.bailAt.push(`${prevX.toFixed(1)},${(prevZ ?? 0).toFixed(1)} ${prevState} | ${nx}`); } }
            prevState = s.state;
            const dz = prevZ === null ? 0 : s.z - prevZ, dx = s.x - prevX; prevZ = s.z; prevX = s.x;
            // grade-b h2: the stick is CAMERA-relative on a basis LATCHED the frame it leaves the deadzone (CameraDirector
            // stickWorldLatched), and h1's bot never let go: the basis was the start shot's, and the runner went off the side of the
            // slab 53 times. Now the stick comes back to centre for one frame every 40 (a fresh latch), and the push is solved on the
            // camera's flat basis of that moment: world heading d = F·(−y) + R·x, so x = d·R, y = −d·F.
            void dz; void dx; void sense; void cal; void calX;
            const cam = dev() && dev().scene && dev().scene.activeCamera;
            if (!cam) return;
            if (f - latchAt >= 40 || !basis) {
              stick(0, 0); latchAt = f;
              const ax = cam.position.clone(); ax.set(0, 0, 1); const F = cam.getDirection(ax); ax.set(1, 0, 0); const R = cam.getDirection(ax);
              const nf = Math.hypot(F.x, F.z) || 1, nr = Math.hypot(R.x, R.z) || 1;
              basis = { fx: F.x / nf, fz: F.z / nf, rx: R.x / nr, rz: R.z / nr };
              return;
            }
            // h3: a gap with an anchor over it (the grapple's, GRAPPLE.reachM 9, 7.5 m up) is crossed under the anchor: the line is the
            // anchor's x from 14 m out; otherwise the low lane. h2's runner reached z 84 and fell into that gap 26 times from x −6,
            // out of the anchor's reach and short of the 2.7 m on a checkpoint's run-up.
            const anc = s.pieces.find((q) => q.kind === 'anchor' && q.z - s.z > 1 && q.z - s.z < 14);
            const lineX = anc ? anc.x : LOW;
            const a = Math.max(-0.35, Math.min(0.35, (lineX - s.x) * 0.12)), wx = Math.sin(a), wz = Math.cos(a);
            let sx = wx * basis.rx + wz * basis.rz, sy = -(wx * basis.fx + wz * basis.fz); const n = Math.hypot(sx, sy) || 1; sx /= n; sy /= n;
            stick(sx, sy);
            const ahead = (kind, lo, hi) => s.pieces.find((q) => q.kind === kind && (kind === 'gap' || Math.abs(q.x - s.x) < q.w / 2 + 0.6) && q.z - q.d / 2 - s.z >= lo && q.z - q.d / 2 - s.z <= hi);
            // h3: the grapple, on the ground or in the air (grapple() asks only for an anchor in reach): a gap ahead or under the runner
            // with the anchor in reach is swung across (h2's s9 grappled once and fell short of the same 2.7 m gap 23 times)
            if (good && s.anchor && f - lastL > 30 && (s.state === 'ground' || s.state === 'air') && s.pieces.some((q) => q.kind === 'gap' && q.d > 0 && q.z + q.d / 2 > s.z && q.z - q.d / 2 - s.z < 6)) { press('L1'); release('L1'); lastL = f; counts.grapples = (counts.grapples || 0) + 1; return; }
            if (s.state === 'ground') {
              const v = Math.max(1, s.speed);
              // a gap: jump so the take-off is 0.15 s (good) before its edge; poor: late, sometimes past it
              const g = ahead('gap', -0.2, 6);
              // h3: the take-off AT the lip (0.04 s, good): h2's 0.15 s gave away 0.15 × v of the jump on a gap a checkpoint's run-up barely clears
              if (g && f - lastA > 20) { const lead = (g.z - g.d / 2 - s.z) / v; if (lead <= (good ? 0.04 : 0.02 + rnd() * 0.08)) { tap('A'); lastA = f; return; } }
              if (s.verbs.includes('VAULT')) {
                if (vFor === null) { vFor = f; vErr = good ? gauss() * 0.03 : (rnd() < 0.5 ? -1 : 1) * (0.1 + rnd() * 0.15); }
                if (s.vaultDist / v - 0.16 <= vErr && f - lastA > 20) { tap('A'); lastA = f; vFor = null; return; }
              } else vFor = null;
              if (s.verbs.includes('SLIDE') && f - lastB > 30) { tap('B'); lastB = f; return; }
              if (good && ahead('hazard', 0.3, 2.2) && f - lastX > 30) { tap('X'); lastX = f; return; }
              if (good && s.kinetic >= 100 && f - lastY > 120) { tap('Y'); lastY = f; }
            }
          },
          status: () => ({ kind, sense, ...counts }),
        };
      },
      // PENALTIES (PenaltyMode, classic pens: the run asks for them with ?pens=classic, the choice the mode saves for a player): from
      // the HUD (__FEL_QA__.rawHud) — on our kick the stick puts the reticle (the 'reticle' mesh) on a corner, A starts the wave, A
      // again when kickPower reaches the bot's power (good: 55-62, driven and straight; poor: anywhere 15-98); on theirs (the dive
      // line up) one dive, left or right; A skips a result beat. Good and poor guess the dive the same way (a coin).
      penalty() {
        // play-fixes-b (2026-12-24): 'light' only leans on the stick (up the pitch, swaying): no button, on either side's kick
        if (kind === 'light') return { tick(f) { stick(0.5 * Math.sin(f / 40), -1); }, status: () => ({ kind, ...counts }) };
        // grade-b (2026-12-22), the GOOD player rewritten on the mode's read-only probe seam (scene.metadata.penaltyRead): grade-rig's
        // good kicker aimed 2.1 m off centre at chest height (inside the keeper's reach, KEEPER_REACH 0.9 round his 2.2 m dive) and
        // kept with a coin. Now the kick goes where the keeper's dive (always to a post) leaves room — 0.5 m off centre, 1 m up (h3; see
        // below) — a fresh coin for the side each kick, power 0.48-0.53 (a driven kick: no curl, little wobble), no feints (each one adds
        // wobble). In goal it reads the kicker's run-up across the spot (the tell, honest 70 % of the time in regulation): a lean
        // of 0.35 m or more is a corner, dived that way the frame the ball is struck (KeeperCore gradeDive: perfect inside
        // 0.09 s); a straight run-up stays big in the middle (▼). The poor player is grade-rig's.
        if (good) {
          let aimF = -1, side = 1, want = 58, fired = false, upAt = -1, lastA = 0, lean = 0, dived = false, wasKeeping = false, prevRX = 0, prevRY = 0, frozen = 0, brkNew = true, flickAt = 2.2, round = false, cutAt = 4.5, wide = 3, went = 0, slideF = -1, curler = false, looseAt = -1;
          const senseX = 1, cl1 = (v) => Math.max(-1, Math.min(1, v));
          const tapA = (f) => { press('A'); upAt = f + 3; lastA = f; counts.presses++; };
          const dp = (d) => { emit({ t: 'dpad', dir: d, pressed: true }); emit({ t: 'dpad', dir: d, pressed: false }); };
          return {
            tick(f) {
              if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
              const m = meta().penaltyRead; const s = m && m.state ? m.state() : null; if (!s) return;
              const h = hud();
              if (s.keeping) {
                if (!wasKeeping) { wasKeeping = true; dived = false; lean = 0; }
                if (s.struck && lean === 0) lean = s.kickerX || 1e-3;
                if (!dived && s.ballLive && lean !== 0) { dived = true; if (Math.abs(lean) >= 0.35) dp(lean > 0 ? 'right' : 'left'); else dp('down'); counts.dives = (counts.dives || 0) + 1; }
                stick(0, 0); return;
              }
              wasKeeping = false;
              // grade-c (2026-12-23): THE BREAKAWAY (the pens a player gets by default). Run at him, straight at the goal; he comes off his
              // line and goes to ground when the ball is 2.8 m off ("HE'S COMING OUT — flick it over him (A)"): A flicks it over him
              // (Breakaway.rainbowRead: 0.8-2.4 m ahead, within 1 m of the line), the stick leaning to a corner. Good is not perfect: the
              // flick is asked for somewhere between 2.35 and 1.95 m, so now and then he gets there first. A loose ball (a parry, the
              // frame) is hit again while it is in reach.
              if (s.phase === 'break') {
                if (brkNew) { brkNew = false; side = rnd() < 0.5 ? -1 : 1; flickAt = 2.35 - rnd() * 0.4; round = rnd() < 0.6 && kind !== 'flick'; cutAt = 4.5 + (rnd() - 0.5) * 0.8; wide = 3 + rnd(); went = 0; slideF = -1; curler = rnd() < 0.5; }
                if (s.shot || s.vaulting) return;
                // h5: a flick is saved better than half the time (his read, 0.62 and up) and its parry comes back while the striker is
                // still in the air ("IN THE AIR"), so flicks alone lost shootouts (h3, h4: 60-68 on three seeds of six). A good striker
                // also BEATS him ("…or beat him"): start 3-4 m wide, cut across as he comes, and finish into the corner he has left,
                // half the time off the slide (LT, then A: the slide-cancel curler). Three runs in five; the rest are the flick.
                if (round && !s.loose) {
                  const near = Math.hypot(s.ballX - s.keeperX, s.ballZ - s.keeperZ);
                  if (s.keeperSliding) went = 1; else if (went === 1) went = 2;
                  if (went === 0 && near > cutAt) { stick(cl1((-side * wide - s.x) * 1.2), -1); return; }
                  if (went < 2) { stick(side, 0); return; }
                  const c = s.keeperX > 0 ? -1 : 1;
                  if (slideF >= 0) { stick(c, 0); if (f - slideF === 6) emit({ t: 'trigger', side: 'L', value: 0 }); if (f - slideF >= 9 && f - lastA > 12) { tapA(f); (counts.kicks = counts.kicks || []).push('curler'); } return; }
                  if (s.z < 6.8) { stick(cl1(side - s.x), -1); return; }
                  if (curler) { slideF = f; stick(c, 0); emit({ t: 'trigger', side: 'L', value: 1 }); return; }
                  if (f - lastA > 12) { stick(c, 0); tapA(f); (counts.kicks = counts.kicks || []).push('round him'); }
                  return;
                }
                const toX = cl1((s.keeperX - s.x) * 0.5) * (senseX || 1);
                if (kind === 'flick' && s.loose) { if (looseAt < 0) { looseAt = f; counts.parried = (counts.parried || 0) + 1; } stick(side * 0.6, -1); if (f - looseAt >= 15 && f - lastA > 12 && f - looseAt < 60) { tapA(f); if (f - looseAt < 28) counts.again = (counts.again || 0) + 1; } return; }
                looseAt = -1;
                if (s.loose) { const dx = s.ballX - s.x, dz = s.ballZ - s.z; stick(cl1(dx), cl1(-dz)); if (Math.hypot(dx, dz) < 1.5 && f - lastA > 12) { stick(side * 0.6, 0); tapA(f); } return; }
                stick(Math.abs(s.keeperX - s.x) > 0.3 ? toX : 0, -1);
                const ahead = s.keeperZ - s.z, off = Math.abs(s.keeperX - s.x);
                if (ahead <= flickAt && ahead >= 0.8 && off <= 0.95 && f - lastA > 12) { stick(side * 0.5, -0.86); tapA(f); (counts.kicks = counts.kicks || []).push(`flick ${ahead.toFixed(2)}/${off.toFixed(2)}`); }
                else if (ahead < 0.8 && f - lastA > 12) { stick(side * 0.7, 0); tapA(f); (counts.kicks = counts.kicks || []).push('past him'); }
                return;
              }
              brkNew = true;
              if (s.style === 'breakaway') { stick(0, 0); if ((s.phase === 'aim' || s.phase === 'keep') && f - lastA > 60 && upAt < 0) tapA(f); return; }   // a result beat: A skips it
              if (s.phase === 'power' || typeof h.kickPower === 'number') {
                stick(0, 0);
                if (!fired && typeof h.kickPower === 'number' && h.kickPower >= want) { fired = true; tapA(f); stick(0, 0); (counts.kicks = counts.kicks || []).push(`${s.reticleX.toFixed(2)},${s.reticleY.toFixed(2)}@${h.kickPower}`); }
                return;
              }
              if (s.phase !== 'aim') { if (s.phase === 'keep' && f - lastA > 60 && upAt < 0) tapA(f); return; }   // a result beat: A skips it
              if (fired) { fired = false; aimF = -1; }
              if (aimF < 0) { aimF = f; side = rnd() < 0.5 ? -1 : 1; want = 48 + rnd() * 5; }   // h2: the press lands a frame or two after the read, and past 0.6 the meter curls the kick in (signed > 0.2): 48-53
              // h3: in the classic pen the keeper ALWAYS goes to a post (keeperTargetX = ±2.2, the side his read picks), so the netting at
              // 3.2 is inside his reach whenever he reads it (h2: 0 of 5) and the poor kicker's middles went in (10). The good kicker
              // goes where he has left: 0.5 m off centre, knee high, on the side of a fresh coin
              // h4: ONE feint first (a snap across and back inside 450 ms: the classic pen's style, paid on a goal; each adds
              // FEINT_WOBBLE, so one, not the two MAX_FEINTS allows), then the aim
              const fa = f - aimF;
              if (fa >= 4 && fa < 16) { stick(fa < 10 ? 1 : -1, 0); return; }
              const tx = side * 0.5, ty = 1.0;
              const ex = tx - s.reticleX, ey = ty - s.reticleY;
              stick(Math.max(-1, Math.min(1, ex / 0.4)), Math.max(-1, Math.min(1, -ey / 0.3)));
              // h3: the seam reads 'aim' through the result beat too (the reticle is frozen there): h2's 240-frame fallback A skipped the
              // beat and a second one 40 frames later kicked from wherever the reticle had got to (x 2.13 = 40 frames at 3.2 m/s, inside
              // the keeper's reach). Now a frozen reticle under a pushed stick is the beat: A skips it, and the aim starts again.
              const movedR = Math.abs(s.reticleX - prevRX) + Math.abs(s.reticleY - prevRY) > 1e-4; prevRX = s.reticleX; prevRY = s.reticleY;
              frozen = (Math.abs(ex) > 0.1 || Math.abs(ey) > 0.1) && !movedR ? frozen + 1 : 0;
              if (frozen > 20 && f - lastA > 30 && upAt < 0) { tapA(f); frozen = 0; aimF = f - 16; }
              else if (f - aimF > 40 && Math.abs(ex) < 0.08 && Math.abs(ey) < 0.08 && f - lastA > 30 && upAt < 0) tapA(f);
            },
            status: () => ({ kind, ...counts }),
          };
        }
        let side = 1, aimF = -1, want = 60, fired = false, dived = false, lastDive = '', upAt = -1, lastA = 0, lastSide = 0, running = false, shootZ = 0;
        const tapA = (f) => { press('A'); upAt = f + 3; lastA = f; counts.presses++; };
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
            const h = hud(); const sc = dev() && dev().scene;
            // grade-c: the poor striker on a breakaway runs straight up the middle and hits it early, from wherever, at the middle
            const pr = meta().penaltyRead; const ps = pr && pr.state ? pr.state() : null;
            if (ps && ps.phase === 'break') { if (!running) { running = true; shootZ = -5 + rnd() * 9; } stick(0, -1); if (!ps.shot && ps.z >= shootZ && f - lastA > 40) { stick(0, 0); tapA(f); } return; }
            running = false;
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
      // FOOTBALL (grade-b, 2026-12-22): grade-rig's blind runner (no read of the defence) landed no evades. This one reads the field
      // through the mode's read-only probe seam (scene.metadata.footballRead, published only on an agent run): the kick in the air
      // (move under where it comes down, A at the landing: KickoffReturn CATCH perfect within k 0.07), the snap (the stick
      // forward), then on the run the open lane (the x that keeps the most room from the defenders ahead), an evade when a man
      // is 1.8 m off (the juke AWAY from him, then a spin, then a hurdle: a style chain), and the truck (RT) through a man dead
      // ahead when it is ready. The stick is camera-relative: its sense is measured on the first 0.25 s it moves the runner.
      // Poor: no catch press, straight down the middle, an evade every 3 s whoever is near, no truck.
      football() {
        let sense = 0, cal = 0, calX = 0, lastEv = -99, evN = 0, truckOff = -1, caught = false, prevNi = -1, prevNd = 1e9;
        const cl = (v) => Math.max(-1, Math.min(1, v));
        const tap = (b) => { press(b); release(b); counts.presses++; };
        const calibrate = (s) => { if (cal === 0) calX = s.x; stick(0.7, s.kickUp ? 0 : -1); if (++cal >= 15) { if (Math.abs(s.x - calX) > 0.05) sense = s.x - calX > 0 ? 1 : -1; else cal = 0; } };
        return {
          tick(f) {
            const m = meta().footballRead; if (!m || !m.state) return;
            const s = m.state(); if (s.ended) return;
            // grade-c: 'light' only leans the stick from side to side while he runs: no forward push, no button
            if (kind === 'light') { stick(s.preSnap || s.downed || s.kickUp ? 0 : 0.5 * Math.sin(f / 40), 0); return; }
            if (truckOff > 0 && f >= truckOff) { emit({ t: 'trigger', side: 'R', value: 0 }); truckOff = -1; }
            if (s.kickUp) {
              if (good && sense === 0) { calibrate(s); return; }
              if (good) stick(cl((s.kickLand.x - s.x) * 0.6) * sense, cl(-(s.kickLand.z - s.z) * 0.6));
              if (good && !caught && s.kickK >= 0.985) { tap('A'); caught = true; counts.catches = (counts.catches || 0) + 1; }
              return;
            }
            caught = false;
            if (s.preSnap) { stick(0, -1); return; }
            if (s.downed) { stick(0, 0); return; }
            if (good && sense === 0) { calibrate(s); return; }
            const ahead = s.defenders.filter((d) => d.state !== 'downed' && d.z - s.z > -1 && d.z - s.z < 14);
            if (!good) {
              stick(0, -1);
              if (f % 180 === 0) { tap(['X', 'B', 'A'][evN++ % 3]); counts.evades = (counts.evades || 0) + 1; }
              return;
            }
            // the open lane: the x (every 2 m across the field) with the most room from the men ahead, nearer men counting more
            let bestX = s.x, best = -1e9;
            for (let x = -s.halfX + 2; x <= s.halfX - 2; x += 2) {
              let room = 99; for (const d of ahead) room = Math.min(room, Math.abs(d.x - x) * (1 + Math.max(0, d.z - s.z) * 0.12));
              const v = room - 0.15 * Math.abs(x - s.x); if (v > best) { best = v; bestX = x; }
            }
            // grade-c (2026-12-23): the open lane scores by itself (a light lean on the stick scores on every drive), so a good player takes the
            // men ON: he runs at the nearest man ahead while a move is ready, and only takes the open lane between moves. The hit comes when
            // the man's LEAD on him (Mob.update: where the runner will be in the time the man needs to get there, 0.6 s at most) is inside
            // 0.9 m, so head on it comes from 2-3 m away: grade-b's read of the bare gap pressed late, and half the moves met nobody.
            const SP = 5.2, hit = (d) => { const dist = Math.hypot(d.x - s.x, d.z - s.z), a = Math.min(dist / SP, 0.6); return Math.hypot((s.x - d.x) * 1.45 + s.vx * a, s.z + s.vz * a - d.z); };
            const men = s.defenders.map((d, i) => ({ d, i, h: hit(d) })).filter((o) => o.d.state !== 'downed');
            const live = men.filter((o) => o.d.state === 'pursuing');
            const t = ahead.filter((d) => d.z - s.z > 0.5).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
            if (t && !s.dodging && f - lastEv > 30) bestX = t.x;
            stick(cl((bestX - s.x) * 0.35) * sense, -1);
            const n = live.sort((a, b) => a.h - b.h)[0];
            const rate = n && n.i === prevNi ? (prevNd - n.h) * 60 : 0; prevNi = n ? n.i : -1; prevNd = n ? n.h : 1e9;
            if (n && !s.dodging && f - lastEv > 12 && rate > 0.5 && (n.h - 0.9) / rate < 0.1 + rnd() * 0.06) {
              if (s.truckReady && evN % 2 === 1) { emit({ t: 'trigger', side: 'R', value: 1 }); truckOff = f + 20; counts.trucks = (counts.trucks || 0) + 1; }
              else { tap(evN % 3 === 2 ? 'A' : 'B'); counts.evades = (counts.evades || 0) + 1; }
              evN++; lastEv = f;
            }
          },
          status: () => ({ kind, sense, ...counts }),
        };
      },
      // DANCE (grade-b, 2026-12-22): the cue lane's own read through the mode's read-only probe seam (scene.metadata.danceRead: the
      // heard song clock and the next step to be judged, with when it lands), on the audio clock the rig now drives off its
      // virtual clock (drive.mjs). A to start the count-in, then one tap per step: good within ±15 ms of the step, poor 80-200 ms
      // off and one step in three left alone.
      dance() {
        let done = -1, err = 0, armedFor = -1, upAt = -1, skip = false;
        return {
          tick(f) {
            if (upAt > 0 && f >= upAt) { upAt = -1; release('A'); }
            const m = meta().danceRead; const s = m && m.state ? m.state() : null;
            if (!s) return;
            if (s.phase === 'pick') { if (f % 90 === 45) { press('A'); upAt = f + 4; } return; }
            if (!s.next) return;
            const t = s.next.time;
            if (armedFor !== t) { armedFor = t; err = good ? gauss() * 0.015 : (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.12); skip = !good && rnd() < 0.33; }
            if (done !== t && !skip && upAt < 0 && s.heard >= t + err) { done = t; press('A'); upAt = f + 3; counts.presses++; }
          },
          status: () => ({ kind, ...counts }),
        };
      },
      // MUSIC (grade-c, 2026-12-23): PERFORM, the scored half of the room, played as a person plays it: a beat put in the grid first (kick on
      // the four beats, snare on 2 and 4, hats on the eighths: taps on the step grid), the PERFORM tab, PLAY, the lanes' keys (H J K L)
      // on the notes, END SET after 24 bars. The notes on their way and the heard clock come from the room's read-only seam
      // (window.__FEL_PERFORM__.read, an agent run only). Good: ±20 ms, one note in 30 missed; poor: 80-200 ms off and one in three left
      // alone; none: the set is started and nothing is played (a room nobody starts posts nothing at all).
      music() {
        const KEYS = ['h', 'j', 'k', 'l'];
        const q = (sel) => [...document.querySelectorAll(sel)];
        const click = (el) => { if (el) { el.click(); counts.presses++; } return !!el; };
        const btn = (re) => q('button').find((b) => re.test((b.innerText || '').trim()) && b.getBoundingClientRect().width > 0);
        const key = (k) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })); };
        const want = [[/kick/i, [0, 4, 8, 12]], [/snare/i, [4, 12]], [/hat/i, [0, 2, 4, 6, 8, 10, 12, 14]]];
        let step = 'build', at = 0, todo = null, seen = new Map();
        return {
          tick(f) {
            if (step === 'build') {
              if (f - at < 12) return; at = f;
              const rows = q('[data-qa="grid-row"]').map((e) => e.getAttribute('data-row')); if (!rows.length) return;
              if (!todo) { todo = []; for (const [re, steps] of want) { const row = rows.find((r) => re.test(r)); if (row) for (const st of steps) todo.push([row, st]); } counts.rows = rows.join(','); }
              const next = todo.find(([r, st]) => { const c = q(`[data-qa="cell"][data-row="${r}"][data-step="${st}"]`)[0]; return c && c.getAttribute('data-on') === '0'; });
              if (next) { click(q(`[data-qa="cell"][data-row="${next[0]}"][data-step="${next[1]}"]`)[0]); counts.hits = (counts.hits || 0) + 1; return; }
              const pages = q('[data-qa="grid-page"]'), cur = pages.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
              if (pages.length && cur < pages.length - 1) { click(pages[cur + 1]); return; }
              if (click(btn(/^PERFORM$/))) step = 'play';
              return;
            }
            const fp = window.__FEL_PERFORM__; const rd = fp && fp.read ? fp.read() : null;
            if (step === 'play') { if (f - at < 60) return; at = f; if (rd && rd.running) step = 'set'; else click(q('[data-qa="perform-play"]')[0]); return; }
            if (step !== 'set' || !rd) return;
            if (rd.steps >= 16 * 24) { step = 'done'; counts.bars = rd.steps / 16; click(btn(/^END SET$/)); return; }
            if (kind === 'none') return;
            for (const n of rd.open) {
              if (n.lane === null) continue;
              const id = n.lane + ':' + n.time.toFixed(3);
              let e = seen.get(id);
              if (!e) { e = { err: good ? gauss() * 0.02 : (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.12), skip: rnd() < (good ? 1 / 30 : 1 / 3), done: false }; seen.set(id, e); }
              if (!e.done && !e.skip && rd.heard >= n.time + e.err) { e.done = true; key(KEYS[n.lane]); counts.taps = (counts.taps || 0) + 1; }
            }
          },
          status: () => ({ kind, step, ...counts }),
        };
      },
      // CARNIVAL (grade-b, 2026-12-22): the night's six events, each its own verb, read only from what the mode shows: the event on
      // stage (scene.metadata.felCarnivalEvent), the HUD's clock, the rival's wind-up clip, the coins' meshes and the hero
      // (__FEL_QA__.hero). Good / poor per event:
      //   SLAM RUSH       RT squeezed to the gold band (0.85, SLAM_TOL 0.12) and let go / poor: anywhere 0.4-1
      //   STRIKE STORM    GO, TRICK, POWER in turn (the trio bonus) as fast as the strikes settle / poor: GO every half second
      //   TRICK GAUNTLET  pop, a flip at +10 frames, landed before the deck comes down / poor: a pop every 2 s
      //   HOT SHOT        the stick to a top corner, GO, GO again near the top of the meter / poor: dead centre, any power
      //   COIN STORM      the stick to the nearest coin, on the camera's latched basis (re-latched every 40 frames) / poor: a slow circle
      //   REVERSAL        GO 0.5 s into the wind-up (the window 0.35-0.65 s) / poor: 0.1-0.3 s in (too early)
      carnival() {
        let ev = null, evAt = 0, slamAt = -1, hotPhase = 0, hotAt = 0, side = 1, windAt = -1, answered = false, latchAt = -99, basis = null, trio = 0, trick = 0, lastBoard = '';
        const tap = (b) => { press(b); release(b); counts.presses++; };
        const sc = () => (dev() && dev().scene) || (window.__FEL_QA__ && window.__FEL_QA__.scene && window.__FEL_QA__.scene());
        return {
          tick(f) {
            const id = meta().felCarnivalEvent || null;
            const h = hud();
            if (typeof h.banner === 'string' && / · /.test(h.banner) && h.banner !== lastBoard) { lastBoard = h.banner; (counts.boards = counts.boards || []).push(h.banner.slice(0, 60)); }
            if (id !== ev) { ev = id; evAt = f; slamAt = -1; hotPhase = 0; windAt = -1; answered = false; basis = null; counts.events = (counts.events || 0) + (id ? 1 : 0); if (id) (counts.evs = counts.evs || []).push(id); }
            if (!id) { if (f % 90 === 45) tap('A'); return; }
            if (f - evAt > 26 * 60 && f % 90 === 45) { tap('A'); return; }   // the board after an event: GO for the next
            const t = (f - evAt);
            if (kind === 'none') return;
            switch (id) {
              case 'slam_rush': {
                if (slamAt < 0 || t - slamAt > 45) { slamAt = t; emit({ t: 'trigger', side: 'R', value: good ? 0.85 : 0.4 + rnd() * 0.6 }); }
                else if (t - slamAt === 12) emit({ t: 'trigger', side: 'R', value: 0 });
                break;
              }
              case 'strike_storm': {
                if (good ? t % 9 === 0 : t % 30 === 0) { tap(good ? ['A', 'B', 'Y'][trio++ % 3] : 'A'); }
                break;
              }
              case 'trick_gauntlet': {
                const cyc = good ? 64 : 120, k = t % cyc;
                // grade-c: the same flip every pop pays less each time (the machine's repeat): B, Y, then the spin (B with the stick over)
                if (k === 0) tap('A');
                if (good && k === 9) stick(trick % 3 === 2 ? 0.8 : 0, 0);
                if (k === 10) tap(good ? (trick % 3 === 1 ? 'Y' : 'B') : 'Y');
                if (good && k === 12) { stick(0, 0); trick++; }
                break;
              }
              case 'hot_shot': {
                if (hotPhase === 0) { side = good ? 1 : rnd() < 0.5 ? -1 : 1;   // grade-c (good): one corner, so the ring is already there for the next shot (15 s, the rival makes 3-7)
                  hotPhase = 1; hotAt = t; }
                // h4 (good): the reticle is NOT re-centred between shots, so h3's fixed 50-frame push from wherever it was left the
                // second shot near the middle (inside 0.9 m the keeper always saves). Now it steers the 'reticle' mesh to the corner
                // past 2.4 m (never saved; on target inside 3.6) at the goal's middle height, then shoots
                if (hotPhase === 1 && good) {
                  const r = sc() && sc().getMeshByName('reticle');
                  const ex = r ? side * 2.9 - r.position.x : 0, ey = r ? 1.3 - r.position.y : 0;
                  stick(Math.max(-1, Math.min(1, ex / 0.3)), Math.max(-1, Math.min(1, -ey / 0.3)));
                  if ((r && Math.abs(ex) < 0.1 && Math.abs(ey) < 0.1) || t - hotAt > 150) { stick(0, 0); tap('A'); hotPhase = 2; hotAt = t; }
                } else if (hotPhase === 1) { stick(0, 0); if (t - hotAt >= 10) { tap('A'); hotPhase = 2; hotAt = t; } }
                else if (hotPhase === 2 && t - hotAt >= (good ? 30 : 10 + Math.floor(rnd() * 60))) { tap('A'); hotPhase = 3; hotAt = t; }
                else if (hotPhase === 3 && t - hotAt >= (good ? 28 : 120)) hotPhase = 0;
                break;
              }
              case 'coin_storm': {
                const s = sc(); const q = window.__FEL_QA__; const hero = q && q.hero ? q.hero() : null; const cam = s && s.activeCamera;
                if (!s || !hero || !cam) break;
                if (!good) { stick(Math.cos(t / 60) * 0.5, Math.sin(t / 60) * 0.5); break; }
                if (t - latchAt >= 40 || !basis) {
                  stick(0, 0); latchAt = t;
                  const ax = cam.position.clone(); ax.set(0, 0, 1); const F = cam.getDirection(ax); ax.set(1, 0, 0); const R = cam.getDirection(ax);
                  const nf = Math.hypot(F.x, F.z) || 1, nr = Math.hypot(R.x, R.z) || 1; basis = { fx: F.x / nf, fz: F.z / nf, rx: R.x / nr, rz: R.z / nr };
                  break;
                }
                const hp = hero.getAbsolutePosition ? hero.getAbsolutePosition() : hero.position;
                let best = null, bd = 1e9;
                for (const p of liveCoins(s)) { const d = Math.hypot(p.x - hp.x, p.z - hp.z); if (d < bd) { bd = d; best = p; } }
                if (!best) { stick(0, 0); break; }
                const wx = (best.x - hp.x) / bd, wz = (best.z - hp.z) / bd;
                let sx = wx * basis.rx + wz * basis.rz, sy = -(wx * basis.fx + wz * basis.fz); const n = Math.hypot(sx, sy) || 1; stick(sx / n, sy / n);
                break;
              }
              case 'counter_strike': {
                const s = sc();
                const winding = !!(s && s.animationGroups.some((g) => g.isPlaying && /windup/i.test(g.name)));
                if (winding && windAt < 0) { windAt = t; answered = false; }
                if (!winding && windAt >= 0 && t - windAt > 50) windAt = -1;
                if (windAt >= 0 && !answered && t - windAt >= (good ? 30 : 6 + Math.floor(rnd() * 12))) { answered = true; tap('A'); }
                break;
              }
              default: if (t % 20 === 0) tap('A');
            }
            void h;
          },
          status: () => ({ kind, ev, ...counts }),
        };
      },
      brainbrawl() { return quizzer(() => { const m = meta(); return m.qaCard ? { key: m.qaCard.prompt + '|' + m.qaCard.options.join('|'), right: typeof m.qaAnswer === 'number' ? m.qaAnswer : 0, n: m.qaCard.options.length } : null; }); },
      // WHO SCENE IT (WhoSceneItMode): the same quiz bot; the right card is read from the question the mode is showing (the rig's
      // entry keeps the mode's BuzzMatch on window.__wsMatch). The pick screen starts itself with no pad seated.
      who_scene_it() { return quizzer(() => { const mt = window.__wsMatch; const q = mt && mt.question; return q ? { key: `${mt.questionNumber}|${q.id}`, right: Math.max(0, q.options.findIndex((o) => o.id === q.answer)), n: q.options.length } : null; }); },
    };
    // grade-c (2026-12-23): THE COINS. Every coin of a field is one thin instance of ONE mesh named 'coin' (core/Pickups CoinField), so
    // the earlier bots, which read the mesh's own position, chased the middle of the world. The live ones: the instances' matrices,
    // a taken coin's scaled to nothing.
    function liveCoins(sc) {
      const out = [];
      for (const m of (sc && sc.meshes) || []) {
        if (m.name !== 'coin' || !m.isEnabled() || !m.thinInstanceCount) continue;
        const a = m._thinInstanceDataStorage && m._thinInstanceDataStorage.matrixData; if (!a) continue;   // the live buffer: thinInstanceGetWorldMatrices() keeps its first copy, so a taken coin never left it
        for (let i = 0; i + 15 < a.length; i += 16) if (Math.hypot(a[i], a[i + 1], a[i + 2]) > 0.5) out.push({ x: a[i + 12], y: a[i + 13], z: a[i + 14] });
      }
      return out;
    }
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
        let gas = -1, brake = false, skipped = false, brakeOn = false, startAt = -1, slow = 0, top = 22, regas = -99, drift = false, driftAt = 0, itemAt = -99, wasOn = true, hitAt = -1;
        return {
          tick(f) {
            const m = meta()[seam]; if (!m || !m.state) return;
            const st = m.state();
            if (seam === 'aero' && st.flyover && !skipped && f % 30 === 0) { press('A'); release('A'); skipped = true; }
            if (st.done || st.finished) { if (gas !== 0) { emit({ t: 'trigger', side: 'R', value: 0 }); gas = 0; } stick(0, 0); return; }
            const go = typeof st.start === 'string' && !st.start.startsWith('count');
            // kart, good (grade-b): lift to 0.45 only when well over the corner's holdable speed (below)
            // h3: the kart's good driver BRAKES (LT 0.5, off the gas) when it is 2 m/s over the corner ahead's holdable speed: h2's lift (gas
            // 0.6) carried 26 m/s into a 23 m/s corner and the kart left the track at frame 2100 (lateral 15 m) and never found gate 6 again
            const lift = seam === 'kart' && good && kind !== 'hold' && typeof st.holdV === 'number' && st.speed > st.holdV + 2;
            if (seam === 'kart' && good && lift !== brakeOn) { emit({ t: 'trigger', side: 'L', value: lift ? 0.5 : 0 }); brakeOn = lift; }
            // grade-c (2026-12-23), kart, good: the start's throttle goes down as "2" lands and stays (RaceStart: the rocket window, the
            // first 0.8 s of the beat), and a squeezed trigger is squeezed AGAIN when the kart has died under it. A hit (a shell, a mine)
            // scales the held throttle away for the spin and nothing gives it back until the trigger moves (a finding, in FEEL-PANEL):
            // grade-b's driver held full gas and crawled at 0.6 m/s from lap 2 on. A person lets go and squeezes again; so does this.
            const kg = seam === 'kart' && good;
            if (kg && st.start === 'count 2' && startAt < 0) startAt = f + 8 + Math.floor(rnd() * 20);
            const revs = kg && startAt > 0 && f >= startAt && !go;
            if (kg && go) { slow = st.speed < 0.6 * top && !lift ? slow + 1 : 0; top = Math.max(12, Math.min(26, top * 0.999 + 0.001 * st.speed, Math.max(top, st.speed))); if (slow > 25 && f - regas > 40 && kind !== 'hold') { regas = f; emit({ t: 'trigger', side: 'R', value: 0 }); gas = 0; counts.regas = (counts.regas || 0) + 1; return; } }
            const g = kind === 'hold' ? (go || revs ? 0.7 : 0) : go ? (good ? (lift ? 0 : 1) : 0.7) : revs ? 1 : 0;
            if (seam === 'kart' && kind === 'hold') { const h = (st.events && ((st.events.hits || 0) + (st.events.punted || 0))) || 0; if (h > (counts.hits || 0)) { counts.hits = h; hitAt = f; } if (hitAt > 0 && f === hitAt + 240) (counts.after = counts.after || []).push(`${hitAt}:v${st.speed}`); }
            if (g !== gas) { emit({ t: 'trigger', side: 'R', value: g }); gas = g; }
            if (!go) return;
            let want;
            if (seam === 'kart') want = typeof st.aheadYaw === 'number' ? st.aheadYaw : st.tangentYaw;   // (h3 tried a lateral term on top: it swung the kart ±11 m)
            else { const t = st.tangent; if (!t) return; want = Math.atan2(t.x, t.z) - Math.max(-0.6, Math.min(0.6, 0.06 * (st.lateral || 0))); }
            const err = wrap(want - (st.heading || 0));
            // h2: the kart's good driver steers at 1.4 x the error (grade-rig's 2.2 overshot into the wall at speed: h1 stalled after 6 gates
            // while the poor driver's 1.1 lapped three times); the plane keeps 2.2
            let sx = good ? cl((seam === 'kart' ? 1.4 : 2.2) * err) : cl(1.1 * err + 0.35 * Math.sin(f / 40));
            let sy = 0;
            if (seam === 'aero' && st.pos) sy = cl(0.25 * ((st.lineY || 0) - st.pos.y));
            stick(sx, sy);
            // aero, good: a stunt (B, the roll) on a straight every 3.3 s - the recipe's stunts part, and the pilots who fly them
            if (seam === 'aero' && good && f % 200 === 0 && Math.abs(err) < 0.15) { press('B'); release('B'); counts.stunts = (counts.stunts || 0) + 1; }
            // kart, good (grade-b, 2026-12-22): grade-rig's good driver held the BRAKE whenever the speed was 1.5 over the corner's
            // holdable speed, and the line ahead almost always reads a tighter corner than the kart is in: it crawled 3 gates in
            // 151 s. Now it lifts (gas 0.45) only well over the holdable speed, burns the boost (R1) on a straight and fires
            // whatever item a balloon gave it (A) every 4 s.
            if (seam === 'kart' && f % 300 === 0 && (counts.trace = counts.trace || []).length < 32) counts.trace.push(`${f}:P${st.place} v${st.speed} d${st.along} L${st.lap}/${st.next} lat${st.lateral} hv${st.holdV} cr${st.cornerR} e${err.toFixed(2)} ${st.onRoad ? '' : 'OFF'}`);
            // the rig's read of where the kart leaves the road (the first 14 times)
            if (seam === 'kart' && good) { if (!st.onRoad && wasOn && (counts.off = counts.off || []).length < 14) counts.off.push(`${f}:v${st.speed} lat${st.lateral} hv${st.holdV} cr${st.cornerR} e${err.toFixed(2)}${drift ? ' DRIFT' : ''}${brake ? ' BOOST' : ''}${lift ? ' BRAKE' : ''} hits${Object.entries(st.events || {}).map(([k, v]) => k + v).join(',')}`); if (st.onRoad && !wasOn && counts.off) counts.off[counts.off.length - 1] += ` back${f}`; wasOn = !!st.onRoad; }
            if (seam === 'kart' && good) {
              const straight = Math.abs(err) < 0.08 && (st.cornerR || 0) > 60;
              if (straight !== brake) { if (straight) { press('R1'); counts.boosts = (counts.boosts || 0) + 1; } else release('R1'); brake = straight; }
              if (st.item && f - itemAt > 60) { itemAt = f; press('A'); release('A'); counts.items = (counts.items || 0) + 1; }
              // the drift (X, held with the stick over) through a real corner: it charges the boost and carries the speed
              const wantDrift = !drift ? (st.cornerR || 999) < 45 && Math.abs(err) > 0.22 && st.speed > 14 && st.onRoad : Math.abs(err) > 0.06 && f - driftAt < 90 && st.speed > 9 && Math.abs(st.lateral) < (st.halfWidth || 9) - 2;
              if (wantDrift !== drift) { drift = wantDrift; driftAt = f; if (drift) { press('X'); counts.drifts = (counts.drifts || 0) + 1; } else release('X'); }
            }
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
    // lane/fight-b (2026-12-23): THE HUNDRED. The duels' bot holds its guard at every swing, and with four agents swinging in turn it
    // never let go. The good player plays the mode's own verbs: strikes in reach, TAPS X as a swing is about to land (the dodge; a late
    // one is the perfect read), R1 at a full chi (the burst), L1 when the takedown is ready, Y now and then, and spends its shards in the
    // shop. The poor player is the duels' poor one: far, slow, a guard at random. It reads only the fight seam a player could see.
    function horde() {
      if (!good) return fighter();
      let upAt = -1, upBtn = '', nextHit = 0, nextY = 240, nextDodge = 0, sx = 9, sy = 9, alt = 0, buys = 0;
      Object.assign(counts, { strikes: 0, dodges: 0, bursts: 0, takedowns: 0, buys: 0 });
      const tap = (b, f, hold) => { press(b); upBtn = b; upAt = f + (hold || 4); counts.presses++; };
      return {
        tick(f) {
          const fi = meta().fight;
          if (!fi || typeof fi.landsIn !== 'function') return;
          if (upAt >= 0) { if (f >= upAt) { release(upBtn); upAt = -1; } return; }
          if (fi.shop && fi.shop()) { if (f % 40 === 0) { if (buys < 2) { tap('A', f); buys++; counts.buys++; } else tap('B', f); } return; }
          buys = 0;
          if (fi.down && fi.down()) return;
          const foe = fi.foe ? fi.foe() : null, cam = dev() && dev().scene && dev().scene.activeCamera;
          let x = 0, y = 0, d = 99;
          if (foe && cam) {
            d = Math.hypot(foe.dx, foe.dz);
            const t = cam.getTarget ? cam.getTarget() : null, p = cam.globalPosition || cam.position;
            let fx = t ? t.x - p.x : 0, fz = t ? t.z - p.z : 1; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
            if (d > 1.4) { const ux = foe.dx / d, uz = foe.dz / d; x = ux * fz - uz * fx; y = -(ux * fx + uz * fz); }
          }
          x = Math.round(x * 10) / 10; y = Math.round(y * 10) / 10;
          if (x !== sx || y !== sy) { sx = x; sy = y; stick(x, y); }
          const lands = fi.landsIn(), reads = nextDodge <= f && lands >= 0 && lands <= 0.14;
          if (reads) { nextDodge = f + 30; if (rnd() < 0.8) { tap('X', f, 3); counts.dodges++; return; } }   // one swing in five is missed
          if (fi.chi && fi.chi() >= 100 && fi.near && fi.near(4) >= 2) { tap('R1', f); counts.bursts++; return; }
          if (fi.ready && fi.ready() && d < 2.6) { tap('L1', f); counts.takedowns++; return; }
          if (f >= nextY && d < 2.4) { tap('Y', f); nextY = f + 180; counts.strikes++; return; }
          if (f >= nextHit && d < 2.2) { tap(alt++ % 3 === 2 ? 'B' : 'A', f); nextHit = f + 15 + Math.floor(rnd() * 6); counts.strikes++; }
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
    bots.karate = horde;   // lane/fight-b
    const make = bots[key];
    if (!make) return { tick() {}, status: () => ({ kind, noBot: key }) };
    return make();
  };
})();
