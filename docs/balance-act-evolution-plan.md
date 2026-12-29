# High Wire balance evolution plan

This plan was written after reviewing the current build at `7e17c98` and the reference clip, and before any gameplay change in this revision.

## Gameplay analysis

### Reference sideshow

The reference round is a short carnival crossing. Several parallel ropes run from a left platform to a right platform above a dark pit with turning machinery. The camera looks down at a slight angle. Walkers stay on the rope they occupy and hop to a neighbour. There is no balance meter and no lean animation. A hit spins the walker off the rope, costs progress, and returns them to the start.

Threats come from the right. About a second before a blade crosses, a glow marks that rope. Early in the minute the throws are sparse. Near the end they arrive in dense volleys. Coins sit on the ropes. A timer starts at one minute. Scores and remaining tries are visible. Finishers wait on the far platform. The tension comes from limited movement, readable telegraphs, and rising density, not from hidden randomness.

The reference clip also shows another game's interface, names, and characters. High Wire keeps only the mechanical shape of the crossing. It does not copy that presentation.

### Current High Wire

The live build already has the recognizable core: four ropes, a 60-second clock, telegraphed blades from finish-side launchers, hops, a 2-second shield with a 12-second cooldown, coins worth 40, three tries worth 200 each, 200 for the first finisher, respawn at the start, and results ranked from the round. The last overhaul added dash, encore, bumps, pendulums, gusts, frayed rope, haste and ward runes, and a larger carnival scene.

What it still lacks is a skill the hands can feel. Walking is a constant slide. A hop lands with no consequence beyond the lane change. Gusts and frays change speed or position, but they do not threaten balance. There is one round, one difficulty, and one personal best. The menu is a title card. A fall is only a blade, a pendulum, or the clock. Replay value stops at the seed.

## What stays

- Four ropes, start and finish sides, 60-second stages, three tries, respawn at the start.
- Telegraphed blades, hop, shield timing, coins, first-finisher bonus, and the existing score pieces.
- Dash, encore, bumps, pendulums, gusts, frays, haste, and ward.
- Seeded 60 Hz simulation in `HighWire.Core`, Three.js presentation, quality toggle, Pages deploy.
- The footer: "Fan-made, inspired by a carnival tightrope minigame. Not affiliated with Valve."

## What changes

### Balance

Each walker gains a lean angle and an angular velocity. The rope pulls the walker upright. Walking acceleration, braking, hop landings, dashes, rope sway, gusts, frayed footing, bumps, and the wind of a blade that passes close all add torque. The player counters by leaning the other way.

Past a warning angle the walker wobbles. Past the limit the walker falls, loses a try, and respawns. Damping and a short recovery window make a save possible if the counter-lean comes in time. The model is deterministic: the same seed and the same inputs produce the same lean.

Disturbances are telegraphed. Gusts show flags and particles before the push. Rope sway is visible in the rope. A near miss is the blade itself passing close.

Difficulty changes damping, disturbance strength, and how often disturbances arrive. It does not change the controls. Stage 1 on Easy or Normal can be crossed by a first-time player who walks, hops marked blades, and corrects a lean when the gauge warns.

### Controls

Walking and leaning cannot share a key.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Walk | A / D | Left, Right |
| Counter-lean | Hold Left / Right arrow | Lean left, Lean right |
| Hop up | Q or Up | Hop up |
| Hop down | S or Space | Hop down |
| Shield | W or Shift | Shield |
| Dash | E | Dash |
| Encore | R | Encore |
| Pause | Esc | — |

Arrow keys no longer walk. Down no longer hops, because the arrows are the lean keys. Hop, shield, dash, and encore presses buffer for a few ticks so a press during a landing still fires. How to Play and a short in-round hint list this mapping.

### Stages and difficulty

Five stages, each a 60-second crossing with its own twist:

1. **Calm span.** Blades, coins, and a gentle lean. The teaching stage.
2. **Gust line.** Gust flags and stronger pushes.
3. **Swaying ropes.** The ropes bounce on a fixed rhythm.
4. **Pendulum run.** Pendulums arrive more often, with the earlier hazards kept light.
5. **Finale.** Gusts, sway, pendulums, and denser blades together.

A stage intro card names the twist before the countdown. Clearing a stage unlocks the next. Unlocks, stars, and best scores stay in the browser. Easy, Normal, and Hard scale the balance tuning only.

A daily challenge uses the calendar date as the seed on the finale rules. It is optional and does not replace stage progress.

### Scoring and replay

The old score remains: 200 per remaining try, 40 per coin, 200 for the first finisher. New awards, each granted once:

- Balance: points for time spent inside the steady band while crossing.
- Combo: consecutive dodges, deflects, and clean landings without a wobble. The combo raises a multiplier and resets on a wobble or a fall.
- Save: a bonus when a wobble is recovered before the limit.
- Clear: a stage bonus scaled by difficulty.

Stars: one for finishing, two for finishing with no fall, three for the stage objective, such as no shield, every coin, or no fall. Achievements are a fixed list with a viewable screen. A steady rune adds damping for a few seconds.

No award is granted twice for the same event. A fall, a restart, or a new stage clears the combo.

### Screens and feedback

The title becomes a main menu: continue, stage select, how to play, achievements, settings. The round HUD adds a balance arc by the walker, a rope progress bar, stage, difficulty, combo, tries, and time. Pause can resume, restart the stage, or leave. Results can restart. Success and failure screens summarize the stage. Sounds cover footsteps, landings, creaks, wobble warnings, saves, collisions, success, and failure.

## Affected files

- `src/HighWire.Core/`: new balance, stage, combo, star, and achievement rules; updates to the walker, command, simulation, snapshot, schedule, and scoring.
- `src/HighWire.App/`: menu, stage select, intro, HUD, results, achievements, input, audio, and scene lean.
- `tests/HighWire.Core.Tests/`: balance thresholds and recovery, determinism, combo reset, stage scoring, unlock rules, and edge cases. Existing tests keep a calm default so dagger, shield, and coin rules still hold.
- `README.md` and How to Play.

## Order of work

1. Commit this plan.
2. Add the balance model, stages, scoring, and tests.
3. Wire menus, controls, HUD, audio, and lean animation.
4. Tune stage 1 so a simple crossing succeeds, and later stages so disturbances matter.
5. Run the suite, push `main`, wait for Pages, and play the live site.

## Expected impact

A crossing becomes a balance act the player can read and correct. Stages give a reason to return. Scores reward clean movement, not only survival. The original rules stay recognizable.
