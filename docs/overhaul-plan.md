# High Wire overhaul plan

This plan was written after reviewing the build at `cc75cb5` and before any gameplay or presentation code was changed. The live game is a complete tightrope loop. It still plays and looks like a small diorama.

## What the review found

The rules in `HighWire.Core` are a 60 Hz crossing: walk left or right, hop one rope, raise a two-second shield, collect coins, and fall when a dagger overlaps. That loop is fair and tested. It is also almost the entire decision space.

**The fight has one verb and one threat.** Every attack is the same dagger, spawned at the right edge of a rope after a one-second glow. There is no visible attacker, no wind-up, and no second kind of danger. A walker who learns "leave the lit rope" has learned the whole game. Position along the rope barely matters, because the only safe answers are hop, shield, or step back.

**Rivals are scenery that happens to move.** Wren, Holt, and Sable read telegraphs and jump. They never occupy the same space as the player in a way that changes a choice. Two walkers can share a rope and pass through each other. Coins are the only pickup, and a coin only adds score. Nothing on the rope changes how the next few seconds are played.

**Actions have little weight.** Walking is a constant slide. A hop is a short arc. A shield is a translucent sphere. A hit is an immediate fall with a small shake and a handful of spheres. There is no dash, no deflect, no stagger, no targeting mark, and no status readout over a walker's head. The HUD is a scoreboard, a clock, and three numbers.

**The world is a box.** The pit floor, chasm walls, platforms, curtains, and posts are untextured primitives. The crowd is identical capsules. The camera sits in one high three-quarter pose and follows the player by a small fraction of their travel, so the crossing never opens into a larger place. Lighting is a hemisphere, one key, and two sweeping spots. Materials are flat colors. There is no terrain, no distant structure, no weather of embers or banners, and no machinery that reads as the source of the attack.

**Readability is thin for the camera distance.** Walkers are scaled primitives with a sine-wave stride. From the play camera they read as colored blocks. The player is marked, which helps, but rivals do not have strong silhouettes, and nothing on the ground shows where the next blade will travel.

The presentation benchmark is a readable 3D contest: elevation, a camera that explains the space, distinct figures, ground telegraphs, ability cooldowns, and impacts you can feel. High Wire should reach that standard with its own carnival machinery, its own walkers, and its own rules. It should not borrow another game's characters, names, art, or interface.

## What stays

The core contest stays intact:

- Four parallel ropes, a start side and a finish side, a 60-second clock.
- The player and three rivals, three tries each, respawn at the start, elimination at zero.
- Telegraphed blades that travel a rope, a hop to a neighbouring rope, a timed shield.
- Coins worth 40, 200 per remaining try, 200 for first place split on a tie.
- Seeded schedules, rival skill bands, scoring, personal best, quality toggle, mute, and the existing Pages deploy.
- The footer line: "Fan-made, inspired by a carnival tightrope minigame. Not affiliated with Valve."

Changes below add decisions inside that contest. They do not replace it.

## Gameplay depth

All new rules live in `HighWire.Core`, advance on the same seeded 60 Hz tick, and get an xUnit test.

### Diegetic launchers

Each rope ends at a mechanical carnival launcher on the finish side. A telegraph becomes a wind-up: the launcher turns toward its rope, the rope lights along its length, and only then does the blade leave. The simulation owns launcher state (`idle`, `winding`, `firing`) so the renderer animates the machine the rules already decided. Blade timing stays readable: about one second of warning, then a horizontal flight toward the start.

### Ability bar

Mana-free abilities, shown as a bar with hotkeys and cooldown sweeps:

| Ability | Role |
| --- | --- |
| Hop | Existing lane change. Still the main dodge. |
| Shield | Two seconds of protection, twelve-second cooldown. A blade that meets an active shield is destroyed and thrown off the rope. |
| Dash | A short forward burst along the current rope, with a mark showing the landing point. Grounded only. Cooldown about six seconds. The burst is brief protection, so a timed dash can slip a blade. |
| Encore | Once per round. A short haste, a brief grace, and nearby blades on the walker's rope are cleared. |

Directional hop keys stay available so a rope change does not depend on a single ability key. Old shield aliases stay as secondary bindings. The how-to page and touch buttons list the new bar.

### Rival contact

Walkers no longer pass through each other. When two grounded walkers share a rope and overlap, they shove apart. The walker farther from the finish is staggered briefly and cannot hop or dash during the stagger. An active shield ignores the stagger. Each walker then has a short bump immunity so contact cannot lock someone in place. The counterplay is to hop off the shared rope, shield through the shove, or dash clear.

### Varied hazards

The schedule gains three hazards beside the blades. Each is telegraphed before it can hurt or hinder.

- **Pendulum.** A blade swings across one rope at a marked point. A ground arc appears before the strike. Contact costs a try unless the walker is shielded, dashing, or in grace.
- **Gust.** A wind lane pushes walkers on that rope back toward the start for a short time. A gust never costs a try. The answer is to walk against it or hop to another rope.
- **Fray.** A marked stretch of rope slows anyone standing on it. It does not kill. The choice is to cross slowly or spend a hop to a clearer rope.

### Pickups

Coins stay. Two runes sit on ropes and change the next seconds:

- **Haste** raises walk speed for a few seconds.
- **Ward** grants a short shield, including when the shield ability is cooling down.

Rivals seek a rune on their own rope when it is close and the rope is not immediately threatened. That creates races for the same pickup without adding a new score rule. Runes do not change the coin total.

### Rivals

Rival brains keep their reaction delay and mistake chance. They also leave a rope that is about to be struck by a pendulum, step out of a gust when a neighbouring rope is safe, dash when a blade is close and the dash is ready, and use Encore rarely when a last try is under threat. They still cannot leave the ropes.

## Presentation

The renderer stays a snapshot consumer. It does not invent hits, cooldowns, or hazard timing.

**World.** Rocky chasm walls with ledges, cliffs falling away under the ropes, raised start and finish keeps with steps, distant tents, a turning wheel and a carousel silhouette, banners, torches, drifting embers, fog layers, birds, turning pit machinery, and a crowd on terraces that lifts when someone finishes. Textures are generated on canvas for wood, stone, cloth, and metal. Warm key light, cool fill, and shadows on High quality.

**Camera.** A high three-quarter perspective view, wide enough to feel the span, with a smooth follow, a small look-ahead toward incoming blades, a slight zoom on a hit or a finish, and shake on impact. All four ropes stay in frame. Posts and keep geometry stay outside the walkers so the player is not hidden.

**Figures.** Clearer proportions and a distinct silhouette per walker: the player with a hat, ring, and name; Wren with a scarf; Holt with a cape; Sable with a balancing pole. Idle, walk, balance, hop, hit, fall, and finish poses. A hit flash, a floating try loss, a selection ring, and small status marks for shield and haste.

**Combat read.** Lane lights, pendulum arcs, gust streaks, fray marks, dash landing marks, and launcher wind-up all come from snapshot state. Impacts throw sparks, play a sound, and shake the camera. Particle counts are capped. Low quality drops shadows and thins particles. Crowds and embers use instancing where the count is high. Static scenery is merged where that stays simple.

**Interface.** The play HUD keeps the clock, tries, gold, and scoreboard, and adds the ability bar. Results, settings, pause, portrait rotate prompt, and the footer stay.

## Controls after the overhaul

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | A / D or Left / Right | Left, Right |
| Hop up | Q or Up | Hop up |
| Hop down | S, Down, or Space | Hop down |
| Shield | W or Shift | Shield |
| Dash | E | Dash |
| Encore | R | Encore |
| Pause | Esc | — |

The ability bar labels those keys. Up, Down, Space, and Shift stay as aliases. W no longer hops up; the how-to page states the new shield key.

## Tests and verification

Existing tests stay green. New tests cover dash distance and cooldown, shield deflect, Encore's once-per-round clear, bump stagger and shield counterplay, pendulum hits, gust push without a lost try, fray slowdown, haste and ward pickups, launcher telegraph state, rival bounds on a full generated schedule, and seed determinism with the new schedule.

After the suite passes, a headless play-through runs against the deployed site: every ability, a hazard, a pickup, rival contact, hit, fall, respawn, finish, results, settings, and mobile touch. Console errors fail the check. Screenshots cover the title, a wide establishing view, ability targeting, a wind-up and an impact, a hazard, a pickup, rival contact, a fall, results, and mobile.

## Order of work

1. Commit this plan.
2. Extend the simulation, schedule, snapshot, and rival brain.
3. Add the new tests and keep the old ones passing.
4. Rebuild the scene, camera, figures, effects, ability bar, audio, and how-to text.
5. Run the suite and a local play-through, push `main`, wait for Pages, and verify the live URL.

## Limits accepted up front

The game stays a tightrope crossing, not a free-roaming arena. Walkers move on ropes and hop between them. Effects stay cheap enough for the Low quality path. This environment's browser uses software WebGL, so a live frame-rate reading here will understate a mid-range GPU.
