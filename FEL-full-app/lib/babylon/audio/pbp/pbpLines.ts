// THE BOOTH — the play-by-play's lines (lane/hoops-sound, owner queue "beat the 3v3 streetball benchmark", item 4, 2026-12-08).
//
// Every line here is ORIGINAL, written for an original persona: THE BOOTH, a broadcast play-by-play caller who sits above the
// court and calls the game while the court's MC works the crowd on the PA (tools/voice/PERSONAS.md "booth"). Nobody real is
// named, quoted or imitated; no line borrows anyone's catchphrase; the player is "you" and the other side "they" (Side by Side:
// "player one", "player two"), never a name, so any player can be anyone.
//
// The lines follow the voice script's rules (lib/babylon/audio/mic/scriptRules.ts lintLine: clean streetball language, no
// gendered pronoun, no digits, no all-caps words, no stage directions) and each event's word limit below (a live call has to be
// over before the next play). pbpLines.test.ts holds them to both.
//
// A key is `<event>.<side>`: side `us` (you, your team), `them` (the other side), `p1` / `p2` (Side by Side, two people on one
// screen) or `any` (fits every side, and Side by Side). The director (PlayByPlay.ts) asks the side's pool first, then `any`.
//
// Delivery: tools/voice/script-pbp/booth.csv is the production script built from this file (one row per line, the voice-service
// workflow of tools/voice/README.md); a rendered take in public/audio/voice/v1/booth/pbp.json plays in the game with no code
// change. Until a line is rendered it is the CAPTION only (the MC chip's lower third, the CC switch), and only the context calls
// (the lead, the tie, the run, game point, the result, the bracket) are shown that way: a plain bucket is the MC's call, voiced.

export type PbpSide = 'us' | 'them' | 'p1' | 'p2' | 'any';

/** Each event: what happened, its word limit, and whether it is a CONTEXT call (shown as a caption while it has no rendered take)
 *  or a PLAY call (heard only once rendered: until then the MC's own voiced call covers the play). */
export interface PbpEventSpec { id: string; say: string; maxWords: number; context: boolean }

export const PBP_EVENTS: readonly PbpEventSpec[] = [
  // ── plays: what just happened ─────────────────────────────────────────────────────────────────────────────────────
  { id: 'make.jumper', say: 'A two from the floor (a jumper).', maxWords: 8, context: false },
  { id: 'make.three', say: 'A three.', maxWords: 8, context: false },
  { id: 'make.layup', say: 'A finish at the rim: layup, floater, reverse.', maxWords: 8, context: false },
  { id: 'make.dunk', say: 'A dunk in a game.', maxWords: 8, context: false },
  { id: 'make.poster', say: 'A dunk ON a defender.', maxWords: 8, context: false },
  { id: 'make.andone', say: 'Scores through the foul.', maxWords: 8, context: false },
  { id: 'make.assist', say: '3v3: a pass sets up a team-mate.', maxWords: 8, context: false },
  { id: 'make.alleyoop', say: '3v3: an alley-oop.', maxWords: 8, context: false },
  { id: 'make', say: 'Any bucket (the other side scores).', maxWords: 8, context: false },
  { id: 'steal', say: 'A steal.', maxWords: 8, context: false },
  { id: 'block', say: 'A blocked shot.', maxWords: 8, context: false },
  { id: 'ankles', say: 'A crossover drops the defender.', maxWords: 8, context: false },
  { id: 'bite', say: 'The defender bit on a fake.', maxWords: 8, context: false },
  { id: 'airball', say: 'An airball.', maxWords: 8, context: false },
  { id: 'foul', say: 'A whistle.', maxWords: 8, context: false },
  // ── context: what the bucket means ────────────────────────────────────────────────────────────────────────────────
  { id: 'first', say: 'The first bucket of the game.', maxWords: 10, context: true },
  { id: 'lead', say: 'The bucket gives this side the lead (a lead change).', maxWords: 10, context: true },
  { id: 'tie', say: 'The bucket ties the game.', maxWords: 10, context: true },
  { id: 'extend', say: 'The lead grows past five.', maxWords: 10, context: true },
  { id: 'cut', say: 'A side that was down four or more is back within two.', maxWords: 10, context: true },
  { id: 'drought', say: 'The first bucket after three empty trips.', maxWords: 10, context: true },
  { id: 'run', say: 'Three or more buckets unanswered.', maxWords: 10, context: true },
  { id: 'streak.warming', say: 'The hot-hand meter: warming up.', maxWords: 10, context: true },
  { id: 'streak.hot', say: 'The hot-hand meter: hot.', maxWords: 10, context: true },
  { id: 'streak.fire', say: 'The hot-hand meter: on fire.', maxWords: 10, context: true },
  { id: 'streak.cold', say: 'A cold stretch.', maxWords: 10, context: true },
  { id: 'point', say: 'Game point: one bucket from the win.', maxWords: 10, context: true },
  { id: 'clutch', say: 'Ten seconds left in a close game (3v3 clock).', maxWords: 10, context: true },
  { id: 'clock', say: 'Ten seconds left, not close.', maxWords: 10, context: true },
  // ── the result ────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'final.win', say: 'You win (any margin).', maxWords: 16, context: true },
  { id: 'final.win.close', say: 'You win by two or less.', maxWords: 16, context: true },
  { id: 'final.win.comeback', say: 'You win after trailing by five or more.', maxWords: 16, context: true },
  { id: 'final.win.wire', say: 'You win without ever trailing.', maxWords: 16, context: true },
  { id: 'final.win.blowout', say: 'You win by eight or more.', maxWords: 16, context: true },
  { id: 'final.loss', say: 'They win.', maxWords: 16, context: true },
  { id: 'final.loss.close', say: 'They win by two or less.', maxWords: 16, context: true },
  { id: 'final.draw', say: '3v3 ends level.', maxWords: 16, context: true },
  { id: 'final', say: 'Side by Side: this player wins.', maxWords: 16, context: true },
  // ── the open, and Last Form Standing ──────────────────────────────────────────────────────────────────────────────
  { id: 'tip.ones', say: 'A one-on-one run opens.', maxWords: 16, context: true },
  { id: 'tip.threes', say: 'A three-on-three run opens.', maxWords: 16, context: true },
  { id: 'tip.sbs', say: 'Side by Side: two people, one screen, head to head.', maxWords: 16, context: true },
  { id: 'cup.first', say: 'A Last Form Standing game in FIRST FORM (the opening round).', maxWords: 16, context: true },
  { id: 'cup.evolved', say: 'A Last Form Standing game in EVOLVED (the semi-final).', maxWords: 16, context: true },
  { id: 'cup.final', say: 'A Last Form Standing game in FINAL FORM (the final).', maxWords: 16, context: true },
  { id: 'cup.advance', say: 'Won a bracket game, not the final: on to the next round.', maxWords: 16, context: true },
  { id: 'cup.out', say: 'Lost a bracket game: out.', maxWords: 16, context: true },
  { id: 'cup.champion', say: 'Won FINAL FORM: the last form standing.', maxWords: 16, context: true },
  // ── 3-Point ───────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'three.go', say: 'The shootout clock starts.', maxWords: 10, context: true },
  { id: 'three.streak', say: 'Three or four in a row.', maxWords: 8, context: true },
  { id: 'three.money', say: 'A money ball goes in.', maxWords: 8, context: true },
  { id: 'three.lastrack', say: 'The last rack.', maxWords: 10, context: true },
  { id: 'three.final', say: 'The final round.', maxWords: 16, context: true },
  { id: 'three.clinch', say: 'Passed the number: it is won.', maxWords: 10, context: true },
  { id: 'three.champion', say: 'The three-point champion.', maxWords: 16, context: true },
  { id: 'three.out', say: 'Out in qualifying.', maxWords: 16, context: true },
  // ── the hook for hoops-powers (evolutions and rule cards): PbpPowerEvent in PlayByPlay.ts ──────────────────────────────
  { id: 'evo.ready', say: 'This side\'s evolution meter is full.', maxWords: 10, context: true },
  { id: 'evo.on', say: 'This side evolves (the power is on).', maxWords: 10, context: true },
  { id: 'evo.counter', say: 'This side countered the other side\'s evolution.', maxWords: 10, context: true },
  { id: 'evo.knocked', say: 'This side\'s evolved player was stripped or blocked: knocked back.', maxWords: 10, context: true },
  { id: 'evo.end', say: 'This side\'s evolution runs out.', maxWords: 10, context: true },
  { id: 'rule.card', say: 'The house rule for this game is drawn (shown before the tip).', maxWords: 14, context: true },
];
export const pbpEventSpec = (id: string): PbpEventSpec | undefined => PBP_EVENTS.find((e) => e.id === id);

/** The lines, by `<event>.<side>`. */
export const PBP_LINES: Readonly<Record<string, readonly string[]>> = {
  // ── plays ────────────────────────────────────────────────────────────────────────────────────────────────────────
  'make.jumper.us': [
    'Rises up, cash from the elbow.', 'Pull-up jumper, all net.', 'Stops on a dime and drains it.', 'Fades away and finds the bottom.',
    'Short corner, soft touch, good.', 'Off the bounce, and that is money.', 'Pure from mid-range.', 'Step-back two, right on line.',
  ],
  'make.jumper.them': [
    'They hit the jumper over the top.', 'Pull-up from their side, good.', 'They find the bottom from the wing.',
    'Mid-range for them, no hesitation.', 'A tough fade, and it drops for them.', 'They knock it down off the catch.',
  ],
  'make.three.us': [
    'From deep, got it!', 'Splash from downtown.', 'Long range, nothing but nylon.', 'Way beyond the arc, and it counts.',
    'Lets it fly, bottoms out.', 'Three ball, wet.', 'Catch, rise, splash.', 'Pulls from the logo, good!',
  ],
  'make.three.them': [
    'They answer from deep.', 'Three for the other side, good.', 'They let it fly and it falls.', 'Long ball drops for them.', 'Deep shot, and they are on the board.',
  ],
  'make.layup.us': [
    'Gets to the rim, lays it in.', 'Up and under, good.', 'Kisses it high off the glass.', 'Floater drops in soft.',
    'Reverse on the far side, beautiful.', 'Finger roll, easy money.', 'Euro step, finish.',
  ],
  'make.dunk.us': [
    'Throws it down!', 'Hammer dunk!', 'Rises and flushes it!', 'Two hands, all rim!', 'Slams it home!',
    'Cleared the lane and threw it down!', 'Lights out, dunk!', 'Way up, and down it goes!',
  ],
  'make.dunk.them': [
    'They throw it down.', 'Big dunk for them.', 'They find a lane and flush it.', 'A slam on their end.', 'They get to the rim with authority.', 'Dunk on the other side.',
  ],
  'make.poster.us': [
    'On the defender! Poster!', 'Right over the top of them!', 'Frame that one!', 'No fear, straight through the contest!', 'Put that on the wall!', 'A poster, and the whole court saw it!',
  ],
  'make.andone.us': [
    'Through the contact, and one!', 'Bucket and the foul!', 'Fouled and it still goes!', 'Takes the hit, finishes anyway!', 'Strong to the rim, plus the whistle!',
  ],
  'make.assist.us': [
    'Great find for the bucket.', 'The pass made that one.', 'Unselfish, and it pays off.', 'Threads the needle, easy two.', 'Sees it early, sets it up.', 'Ball movement, buckets.',
  ],
  'make.alleyoop.us': [
    'Lob up, slam down!', 'Alley-oop, right on time!', 'Up top, and finished!', 'Toss and throw down!', 'Perfect lob, perfect finish!',
  ],
  'make.them': [
    'They score.', 'Bucket on the other end.', 'They put one in.', 'They find the rim.', 'Two for them.', 'They get on the board.', 'That one counts for them.', 'They convert.',
  ],
  'steal.us': [
    'Clean pick at the top!', 'Jumps the lane, steal!', 'Pokes it free and takes it!', 'Hands like glue, steal!', 'Reads the pass, takes it away!',
    'Strips it and runs!', 'Takeaway at the top!', 'Quick hands, turnover!',
  ],
  'steal.them': [
    'They pick your pocket.', 'Stripped from behind.', 'They read the pass.', 'Turnover, and they are running.', 'They poke it loose and take it.', 'Lost the handle, their ball.',
  ],
  'block.us': [
    'Rejected!', 'Not in here!', 'Swatted away!', 'Get that out of here!', 'Pinned on the glass!', 'Blocked at the rim!', 'Timed it perfectly, block!', 'Sends it back!',
  ],
  'block.them': [
    'They get a hand on it.', 'Blocked on the way up.', 'They send it back.', 'Shot gets swatted.', 'They meet it at the rim.', 'Rejected by the help.',
  ],
  'ankles.us': [
    'The defender is on the floor!', 'Crossed up!', 'Ankles gone!', 'Left the defender sitting!', 'Wrong way, and down they go!',
    'Shake and bake, they hit the deck!', 'That handle is unfair!', 'Froze them solid!',
  ],
  'bite.us': [
    'The fake works.', 'Sold it, they bit.', 'Got them in the air.', 'Pump fake, and they jump.', 'Hesitation, and they are off balance.',
  ],
  'airball.us': [
    'Air ball. It happens.', 'Missed everything.', 'Short of the rim, way short.', 'That one found only air.',
  ],
  'foul.any': [
    'Whistle on the play.', 'The call goes the other way.', 'Ref steps in.', 'There is the whistle.', 'Contact, and a call.', 'Play stops, a foul.',
  ],
  // ── context ──────────────────────────────────────────────────────────────────────────────────────────────────────
  'first.us': ['First bucket of the day is yours.', 'You open the scoring.', 'On the board first.', 'Draw first, and the run is on.', 'You strike first.'],
  'first.them': ['They open the scoring.', 'First points go to them.', 'They strike first.', 'They are on the board first.'],
  'first.p1': ['Player one opens the scoring.', 'First bucket, player one.', 'Player one strikes first.'],
  'first.p2': ['Player two opens the scoring.', 'First bucket, player two.', 'Player two strikes first.'],
  'lead.us': [
    'That puts you in front.', 'And that is a lead change.', 'You take the lead.', 'In front now, for the first time in a while.',
    'Flips the lead your way.', 'Lead changes hands, yours now.', 'Back on top.', 'The lead is yours.',
  ],
  'lead.them': [
    'They take the lead.', 'Lead change, they are in front.', 'They nose ahead.', 'That flips it, they lead.', 'They go up.', 'Lead changes hands again.', 'They are back on top.',
  ],
  'lead.p1': ['Player one takes the lead.', 'Lead change, player one in front.', 'Player one goes ahead.', 'Now player one leads.'],
  'lead.p2': ['Player two takes the lead.', 'Lead change, player two in front.', 'Player two goes ahead.', 'Now player two leads.'],
  'tie.us': ['And that ties it.', 'All square again.', 'You pull level.', 'Even game now.', 'Tied up, start over.', 'Level, and the noise is up.'],
  'tie.them': ['They tie it.', 'All even again.', 'They pull level.', 'Knotted up.', 'They erase the lead.', 'Back to even.'],
  'tie.any': ['Tie game.', 'All square.', 'Perfectly even.', 'Level again.'],
  'extend.us': ['The lead keeps growing.', 'Pulling away now.', 'That is a cushion.', 'Building some room.', 'Daylight on the scoreboard.', 'They need an answer, and fast.'],
  'extend.them': ['They are pulling away.', 'Their lead grows.', 'You need a stop, and a bucket.', 'They build some room.', 'Gap getting wide.'],
  'cut.us': ['Chipping away.', 'Right back in this.', 'Lead is almost gone.', 'Within striking distance now.', 'That is a ballgame again.', 'Comeback brewing.'],
  'cut.them': ['They claw back.', 'They are right back in it.', 'The lead is almost gone.', 'They make it a game again.'],
  'drought.us': ['Finally, the dry spell is over.', 'That breaks the drought.', 'First bucket in a while, needed that.', 'The lid comes off the rim.', 'Back in the scorebook.'],
  'run.us': ['That is a run.', 'Unanswered, and rolling.', 'Bucket after bucket.', 'They cannot stop it right now.', 'The run keeps going.', 'Somebody call a timeout.'],
  'run.them': ['They are on a run.', 'Unanswered points for them.', 'You need to slow them down.', 'They keep coming.', 'Momentum is all theirs.'],
  'run.p1': ['Player one is on a run.', 'Unanswered, player one.', 'Player one keeps stacking buckets.', 'All player one right now.'],
  'run.p2': ['Player two is on a run.', 'Unanswered, player two.', 'Player two keeps stacking buckets.', 'All player two right now.'],
  'streak.warming.us': ['Starting to feel it.', 'Getting loose out there.', 'Rhythm is coming.', 'That touch is waking up.'],
  'streak.hot.us': ['You are heating up.', 'Hot hand alert.', 'Feeling it now.', 'Everything is falling.'],
  'streak.fire.us': ['On fire!', 'Cannot miss right now!', 'Somebody guard that!', 'Red hot and rolling!', 'Unstoppable at the moment!'],
  'streak.cold.us': ['The rim is not friendly right now.', 'Cold stretch, keep shooting.', 'Shots just are not falling.', 'Need one to drop.'],
  'point.us': [
    'Game point. One more.', 'One bucket away.', 'Next one wins it.', 'Right at the door.', 'Close it out.', 'One stop, one score, done.',
  ],
  'point.them': [
    'Their game point.', 'They are one away.', 'One bucket from the loss.', 'Need a stop, right now.', 'Backs against the wall.', 'Their next one ends it.',
  ],
  'point.p1': ['Game point, player one.', 'Player one is one away.', 'One more for player one.'],
  'point.p2': ['Game point, player two.', 'Player two is one away.', 'One more for player two.'],
  'clutch.any': ['Ten seconds, and it is close.', 'Clock is running down, tight game.', 'Final seconds, anything can happen.', 'Here is the last look.', 'Down to the wire.', 'Last possession could decide it.'],
  'clock.any': ['Ten seconds left.', 'Clock winding down.', 'Final seconds.', 'Running out of time.'],
  // ── the result ───────────────────────────────────────────────────────────────────────────────────────────────────
  'final.win.any': [
    'Game over, and the win is yours.', 'That is the ballgame. You take it.', 'Winner stays on, and that is you.', 'Put it in the book, a win.',
    'All done here. Victory.', 'You close it out. Good game.',
  ],
  'final.win.close.any': ['Down to the last bucket, and you take it.', 'A thriller, and you win it by a hair.', 'Closest game of the day, and it is yours.', 'Nervy finish, but a win is a win.', 'Every point mattered. You got the last one.'],
  'final.win.comeback.any': ['From down big to the win. What a comeback.', 'Nobody gave you a chance, and you took it anyway.', 'Dug out of a hole and won it.', 'Trailed by plenty, finished on top.', 'That is a comeback for the ages.'],
  'final.win.wire.any': ['Led from the start, never looked back.', 'Wire to wire, a clean win.', 'Never trailed. Not once.', 'In front all game long. Done.'],
  'final.win.blowout.any': ['That one was never close.', 'A statement win.', 'Total control from start to finish.', 'Dominant. That is the only word.'],
  'final.loss.any': ['They take this one. Run it back.', 'Game goes to them. Grab next.', 'Not your day. Shake hands, go again.', 'They close it out. Rematch soon.', 'The win is theirs this time.'],
  'final.loss.close.any': ['So close. One bucket the difference.', 'Lost it by a whisker.', 'A coin flip, and it went their way.', 'Right down to the end. They edge it.'],
  'final.draw.any': ['Level at the horn. Nobody blinked.', 'All square when time ran out.', 'A draw. Both sides earned it.', 'Neither side would give an inch.'],
  'final.p1': ['Player one wins it.', 'That is the game, player one.', 'Player one takes the head to head.', 'Bragging rights to player one.'],
  'final.p2': ['Player two wins it.', 'That is the game, player two.', 'Player two takes the head to head.', 'Bragging rights to player two.'],
  // ── the open, and the bracket ────────────────────────────────────────────────────────────────────────────────────
  'tip.ones.any': ['One on one. Nowhere to hide.', 'Just two players and a hoop. Here we go.', 'One on one. Check it up and let it fly.', 'Make it, take it. One on one starts now.', 'Two players, one ball, no help. Game on.'],
  'tip.threes.any': ['Three on three, half court. Move the ball.', 'Three a side, one hoop. Let us play.', 'Three on three is live. Find your team-mates.', 'Half court, three on three, here we go.', 'Three versus three. Spacing, passing, buckets.'],
  'tip.sbs.any': ['Two players, one screen. Head to head.', 'Couch rivals, here we go.', 'Side by side, and only one leaves happy.', 'Same couch, different sides. Play ball.', 'Friends now, rivals for the next few minutes.'],
  'cup.first.any': ['First form. Win or go home.', 'Opening round of the bracket. No second chances.', 'First form starts now. Survive and advance.', 'The bracket begins. Lose and you are out.'],
  'cup.evolved.any': ['Evolved. Two wins from the title.', 'The semi-final. Only the strong move on.', 'Evolved round. The field is getting thin.', 'Halfway to the top. Keep evolving.'],
  'cup.final.any': ['Final form. One game for everything.', 'This is it. The last form standing wins.', 'The final. Everything on one game.', 'Final form. Leave nothing out there.', 'One more win, and nobody is left.'],
  'cup.advance.any': ['Survive and advance.', 'On to the next round.', 'Through. The bracket gets tougher.', 'One step closer to final form.'],
  'cup.out.any': ['Bracket run ends here.', 'Knocked out. Next bracket is yours.', 'That is the end of the road this time.', 'Out of the bracket, but not for long.'],
  'cup.champion.any': ['Last form standing!', 'Champions of the bracket!', 'Nobody left to beat. You are the last one standing.', 'Final form, final win, title.', 'The whole bracket, conquered.'],
  // ── 3-Point ──────────────────────────────────────────────────────────────────────────────────────────────────────
  'three.go.any': ['Clock is running. Let it fly.', 'Here we go, rack one.', 'Shooters, the clock is live.', 'Start your shooting.', 'Go time. Find your rhythm.'],
  'three.streak.any': ['Three straight.', 'Locked in now.', 'Rhythm found.', 'Stringing them together.', 'Hot from the corner.'],
  'three.money.any': ['Money ball, good!', 'Cash the money ball.', 'The money ball drops!', 'Double value, and in.'],
  'three.lastrack.any': ['Last rack. Finish strong.', 'Final rack, keep the rhythm.', 'One rack left.', 'The last five balls.'],
  'three.final.any': ['The final round. The number is posted.', 'Final round. You know what you need.', 'Last shooter, and the target is set.', 'The final. Beat the number.'],
  'three.clinch.any': ['Past the number! It is won!', 'That clinches it!', 'Over the top, champion!', 'You passed it! Nobody catches you now!'],
  'three.champion.any': ['Three-point champion!', 'Best shooter on the court today.', 'The crown goes to the sharpshooter.', 'Champion from deep.'],
  'three.out.any': ['Not enough this time.', 'Out in qualifying. The stroke will come back.', 'Short of the cut. Run it back.'],
  // ── the evolutions and the rule cards (the hoops-powers hook) ─────────────────────────────────────────────────────
  'evo.ready.us': ['Your meter is full.', 'Evolution is ready when you are.', 'Power is charged.', 'Ready to evolve.'],
  'evo.ready.them': ['Their meter is full. Watch out.', 'They are ready to evolve.', 'Their power is charged.', 'Heads up, they can evolve.'],
  'evo.on.us': ['You evolve!', 'Evolution on. Make it count.', 'Power up, here it comes.', 'Evolved, and dangerous.', 'Next form unlocked.'],
  'evo.on.them': ['They evolve. Find the counter.', 'Their power is on.', 'They change form. Adjust.', 'Evolved on their side. Stay sharp.', 'They powered up.'],
  'evo.counter.us': ['Countered! Their power is shut down.', 'You found the answer.', 'That is the counter.', 'Smart defense beats the power.'],
  'evo.counter.them': ['They found the counter.', 'Your power just got answered.', 'They shut it down.', 'Countered. Change it up.'],
  'evo.knocked.us': ['Knocked out of form.', 'Stripped while evolved. Power drained.', 'Lost the form on that one.'],
  'evo.knocked.them': ['Knocked them out of form!', 'Their power is broken!', 'Stopped them while evolved!'],
  'evo.end.us': ['Your evolution runs out.', 'Back to normal form.', 'Power is spent.'],
  'evo.end.them': ['Their evolution is over.', 'They are back to normal form.', 'Their power fades.'],
  'rule.card.any': ['A house rule is in play this game.', 'New rule on the board. Read it.', 'The card is drawn. Play by it.', 'Different rules today. Adjust.', 'House rules, everybody.', 'The rule card changes everything.'],
};

/** Every line, flat, with a stable id (`<key>.<nn>`). */
export interface PbpLine { id: string; key: string; event: string; side: PbpSide; text: string }
export function allPbpLines(): PbpLine[] {
  const out: PbpLine[] = [];
  for (const [key, lines] of Object.entries(PBP_LINES)) {
    const dot = key.lastIndexOf('.'), event = key.slice(0, dot), side = key.slice(dot + 1) as PbpSide;
    lines.forEach((text, i) => out.push({ id: `${key}.${String(i + 1).padStart(2, '0')}`, key, event, side, text }));
  }
  return out;
}
