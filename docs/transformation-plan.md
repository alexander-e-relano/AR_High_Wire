# High Wire transformation plan

Written after a full review of `main` at `699baac`, the live Pages build, the Balance Act reference clip, and bossROD Games. No gameplay or presentation code was changed before this plan was committed.

## Initial assessment

High Wire already has a complete contest: four ropes, a 60-second clock, three tries, three rivals, telegraphed blades, hop, shield, dash, encore, coins, runes, gusts, frays, pendulums, a deterministic lean model, five stages, scoring, and a carnival stage. The Core simulation is the source of truth and 36 xUnit tests pass.

The live build does not yet feel like a finished arcade game.

**Readability loses to the set.** The striped tent, marquee, ring, and HUD all compete at similar brightness. Ropes are thin. Blades read as short streaks. A falling walker's "YOU" tag can sit in the pit while the body is gone. The player is marked, but the four figures still cluster and overlap.

**The HUD fights itself.** The rope-progress bar covers the stage label. The legal footer runs through the lean dial and the ability cards. The dotted ticket texture makes small labels hard to read. On a phone the progress bar covers the timer, and the lean dial sits under the Shield button. Pause is a dim overlay with no card. Results rank by finish order, which is correct, but the breakdown is a dense formula and stars never appear.

**Balance is present and hard to use.** The lean model, wobble, save, and fall rules exist. The gauge is a small dial with a clipped "LEAN" label. Stage 1 can be crossed without lean input, which is the intended teaching rule, but a first-time player who never looks at the gauge still loses tries to blades. The hop landing kick is easy to miss because the pole, rope, and gauge do not sell the same tilt.

**The product shell is thin.** The title is a panel of buttons. How to Play is a long scroll with Controls below the fold. Stages show the word "locked" with no objective. Achievements are a locked/unlocked list. There is no first-run coach. Mouse is unused. Audio starts only when a round starts, and the bed is two held tones.

**What already works and stays.** The crossing rules, seeded 60 Hz Core, ability timings, scoring pieces, stage unlocks, quality toggle, mute, Pages deploy, and the footer "Fan-made, inspired by a carnival tightrope minigame. Not affiliated with Valve."

## Reference notes

The Balance Act clip is a dark pit, four bright lanes, glowing blades with trails, a camera that keeps incoming threats in view, and a theatrical finish. High Wire keeps only that mechanical and atmospheric shape. It does not copy names, characters, or interface.

What makes that crossing tense is readable lanes, a rising throw density, and a clear fail state. High Wire adds lean. The lean has to be as readable as a lane light, or it becomes noise.

bossROD Games treats each title as a product: a one-line hook, a genre card, keyboard and touch, and press-play onboarding. High Wire should open the same way, without adding multiplayer or unrelated systems.

## Creative direction

Night carnival, still theatrical, with a darker pit so the ropes, walkers, blades, and coins sit in front of the set.

Hook: **Walk. Lean. Cross.**

Hierarchy:

1. Ropes, walkers, blades, telegraphs, pickups, and the balance read.
2. Platforms, launchers, and the HUD.
3. Tent, ring, crowd, and midway.

The player is the ringmaster-acrobat. Wren, Holt, and Sable keep their silhouettes. Every walker carries a pole. Decor stays outside the rope lanes.

## Enhancement plan

Prioritized by player impact. Quality over feature count.

### 1. HUD and product shell

- Rebuild the play HUD so no two elements overlap on desktop or landscape phone.
- Move the progress bar under the timer. Give the lean gauge a labeled left/right read with wobble and fall marks.
- Lift the footer off the ability bar. Replace the dotted ticket fill with a solid panel.
- Title card: hook, genre, players, controls, Play.
- How to Play: controls first, then rules.
- Stages: objective, stars, and a lock state. Daily challenge gets one line of explanation.
- Pause card with resume, restart, leave, and the control list.
- Results: stars, objective, a readable score breakdown, and a clear fail or clear.
- First-run coach on Calm span: walk, hop a lit rope, lean against the tilt.
- Elimination banner and a Skip to results control.
- Mouse: click a neighbouring rope to hop, click ability slots, hold the sides of the lean gauge to lean.

### 2. Gameplay readability and feel

- Thicker glowing ropes. Larger blades with a bright trail. Stronger lane lights and launcher wind-up.
- Keep the "YOU" tag on the walker through a fall. Add short rival name tags.
- Lean the body, pole, and gauge together. Show a short "Lean left" or "Lean right" prompt while wobbling.
- Walk acceleration and braking, tuned so Stage 1 Normal still finishes if the player walks and never leans.
- Landing squash, hit punch, save flash, and finish confetti, all tied to simulation events.
- Camera stays wide enough for all four ropes, with a slightly closer play view so the figures read.

### 3. Mechanics

Keep the current rules. Add only what the hands can feel:

- Deterministic walk speed that eases toward the held direction.
- Hop landings keep their lean kick.
- Stage 1 Normal remains crossable without lean input.

No new hazards. No luck-based difficulty.

### 4. Audio

- Unlock audio on the first menu click.
- A short calliope phrase and a quiet crowd bed during a round.
- Footsteps, landings, and stings for wobble, save, hit, clear, and fail.
- Mute and volume still win. Nothing plays before a gesture.

### 5. Performance

- Keep instancing, merged static geometry, and Low quality on phones.
- Rebuild rope tubes only when a walker moves enough to change the sag.
- Cap particles. Shadows stay off on Low.

## Tests

Existing tests stay green. New tests cover walk acceleration, Stage 1 still finishing without lean, and any scoring or progress rule that changes. Stars and unlocks already have Core coverage; the client must call those rules instead of inventing a second star formula.

## Order of work

1. Commit this plan.
2. Fix HUD, menus, results, onboarding, and input.
3. Raise rope, blade, telegraph, walker, and balance readability.
4. Add walk acceleration, audio, and the matching tests.
5. Play the local build, fix, push `main`, wait for Pages, and verify the live URL.

## Out of scope for this pass

Networked multiplayer, copied reference assets, a full skeletal animation rig, and a new campaign beyond the five stages. Those can wait until the crossing itself is clear and satisfying.
