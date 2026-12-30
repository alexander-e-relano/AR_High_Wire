# High Wire v2 bug review

Running list for the v2 polish and the full-game review. Updated as bugs are confirmed and fixed.

## Fixed

| Bug | Repro | Fix | Commit |
| --- | --- | --- | --- |
| Stage 3 objective passed when rivals collected the remaining coins | Stage 3, player collects some coins, rivals collect the rest, player finishes | Objective requires the player to collect every stage coin | `9cef83a` |
| Quality toggle recreated audio and rebound the hop listener | Toggle High/Low repeatedly | Create audio once and bind the canvas once | `9cef83a` |
| Pause Restart dropped touch and FPS settings | Pause, Restart, with touch or FPS on | Restart with the current settings | `9cef83a` |
| Held keys survived pause or blur and kept walking | Hold D, pause or blur, resume | Clear held input on pause and stop | `9cef83a` |
| Daily or seeded restart picked a new seed | Start `?seed=` or daily, pause, Restart | Replay the launched seed and daily flag | `9cef83a` |
| Portrait rotate overlay covered menus | Open How to Play in portrait | Show the rotate overlay only during a round | `9cef83a` |
| Corrupt progress storage could throw | Set `highwire-progress` to invalid JSON | Validate parsed storage and fall back | `9cef83a` |
| Hash changes did not change the screen | Open How to Play, set hash to `#/settings` | `hashchange` calls `OnHashScreen` | `9cef83a` |
| FPS overlay showed 0 below 1 fps | Enable the overlay in a slow renderer | Use raw frame time and one decimal below 10 fps | `9cef83a` |
| Countdown camera sat above the tent roof | Start a round and watch the countdown | Keep the start camera outside the open front of the tent | `9cef83a` |
| Walkers shared one start silhouette | Start any round | Distinct home lanes, a short spawn stagger, and a start camera that frames all four ropes | `9cef83a` |
| Missing volume keys were read as 0 | Clear `highwire-volume` and reload | Treat a missing key as the default volume | `9cef83a` |
| `highwire-best` of `null` crashed boot | Set `highwire-best` to `null` and reload | Reject non-object best records | `9cef83a` |
| Negative saved stars crashed the stage list | Save `stars: { "1": -3 }` and open Stages | Clamp saved stars to 0–3 | `9cef83a` |
| Saved difficulty was ignored on boot | Save Hard, reload, start from a seed link | Restore difficulty from progress during boot | `9cef83a` |
| Daily finish rewrote stage 5 stars and best | Finish the daily challenge | Daily awards only the daily achievement | `9cef83a` |
| Double-clicking a stage restarted the countdown | Double-click an unlocked stage | Ignore a second start while a round is already running | `9cef83a` |
| Rivals stopped short of the finish | Empty span, or any round where a rival reaches about x=0.98 | Rivals keep walking until x reaches 1 | `9cef83a` |
| A key still held across Escape stopped walking after Resume | Hold D, press Escape, click Resume, keep holding D | Keep keyboard state on Escape. Blur and a hidden tab still clear it | `9fcd338` |
| Countdown opened on 4 | Start any round | Start the countdown at 3 and never label a number above 3 | `9fcd338` |
| How to Play said Left and Right walk | Open How to Play | Walk is A/D. Left and Right lean | `aad1b3f` |
| Results Restart sat below the panel on a short screen | Finish a round at 1280×633 or 844×390 | Results keep the action row on screen and scroll the score list | `aad1b3f` |
| Frame-rate overlay covered How to Play Back and the stage card | Turn the overlay on at 844×390 | Menus put the overlay at the bottom. Play keeps it below the stage card | `aad1b3f` |

## Checked with no further defect

- Corrupted and missing storage still boots to the title.
- Difficulty, music volume, SFX volume, mute, and the frame-rate flag survive a reload.
- `?seed=7` and `?seed=11` stay stable. Daily seed on 2026-12-30 is `20261230`.
- Results Restart keeps the launched seed.
- Q hops, W shields, E dashes, R spends Encore once, and a mouse click on the neighbouring rope hops.
- Touch Right walks and Hop down changes rope at 844×390.
- Arrow keys lean and do not walk.
- Pause freezes the countdown. Portrait pauses and asks to rotate. A hidden tab pauses.
- Skip to results ends a round after the player is safe and rivals are still crossing.
- Six pause-restarts keep the same seed and still pause once.
- How to Play overflow is 0 at 1280×633, 844×390, and 390×844.
- Hint stays above the ability bar at 1280×633. The frame-rate overlay stays below the stage card.
- xUnit covers all 5 stages on Easy, Normal, and Hard, plus rival finish, timeout, elimination, Encore once, spawn stagger, and the stage 3 objective.

## Still open

None confirmed. Headless WebGL on this machine runs near 1 fps, so full real-time rounds were covered by the simulation tests and the test-only fast-forward rather than by waiting out the clock.
