# Questions for the owner: magic-fx

Nobody but the owner answers these.

**1 is answered (owner, 2026-12-29): yes.** One commit on its own branch, `fix/karate-endless-lock` at `608341ace`, from `main` at `17afe2b79`. The team lands it after the morning's release. **2 to 5 are open:** every switch stays off while the owner reviews them one at a time.

1. **Karate Endless on `main` (going live).** `main` (`17afe2b79`) and the release branch already hold an earlier state of this lane, with the three repairs that reach Karate Endless: the slam's crack on phones, kit models that did not draw, and the scene that can
   now become ready. You asked that Karate Endless look and play exactly as before. The fix is on `lane/magic-fx` only. **"May the small Karate Endless fix go to `main` and be deployed now, ahead of the rest of this lane?"**
   It is ready as `docs/handoff/karate-endless-lock-for-main.patch`: two guarded lines, one small file, one new test. `git apply` takes it on `main` and on the release branch; on `main`'s own code its test and the two tests beside it pass (8 of 8). It was not run through GitHub there.
2. **"Turn on the clearer wind and dodge (`fx.clearOne`)?"** Sheet 6. Phone cost while it plays: wind 2.6% of a frame (today 2.5%), the dodge 2.3% (today 1.8%). Recommended: yes.
3. **"Turn on the aura as a meter (`fx.auraOne`) in Karate VS, Showdown, the Duel and Mixed Combat?"** Sheet 6. It costs a phone nothing more. Recommended: yes, after a look on a real phone.
4. **"Turn on the streak that follows the striking fist or foot (`fx.limbOne`)?"** Sheet 7, filmed on the release branch's code. Today the streak is usually on the wrong end: in play a heavy had it on the striking hand in 42 of 195 frames, a cross in none; with the switch, 186 of 186 and 51 of 63. Recommended: yes. Kicks did not come up in the measured play.
5. **"Turn on hot air over fire spells (`fx.heatOne`), computers only?"** Hardly visible in pictures and it adds a full-screen pass. Recommended: leave it off.
