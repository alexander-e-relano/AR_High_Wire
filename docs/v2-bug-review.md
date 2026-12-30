# High Wire v2 bug review

Running list for the v2 polish and the full-game review. Updated as bugs are confirmed and fixed.

## Fixed before the Stage A checkpoint

| Bug | Repro | Fix | Commit |
| --- | --- | --- | --- |
| Stage 3 objective passed when rivals collected the remaining coins | Stage 3, player collects some coins, rivals collect the rest, player finishes | Objective requires the player to collect every stage coin | pending Stage A |
| Quality toggle recreated audio and rebound the hop listener | Toggle High/Low repeatedly | Create audio once and bind the canvas once | pending Stage A |
| Pause Restart dropped touch and FPS settings | Pause, Restart, with touch or FPS on | Restart with the current settings | pending Stage A |
| Held keys survived pause or blur and kept walking | Hold D, pause or blur, resume | Clear held input on pause and stop | pending Stage A |
| Daily or seeded restart picked a new seed | Start `?seed=` or daily, pause, Restart | Replay the launched seed and daily flag | pending Stage A |
| Portrait rotate overlay covered menus | Open How to Play in portrait | Show the rotate overlay only during a round | pending Stage A |
| Corrupt progress storage could throw | Set `highwire-progress` to invalid JSON | Validate parsed storage and fall back | pending Stage A |
| Hash changes did not change the screen | Open How to Play, set hash to `#/settings` | `hashchange` calls `OnHashScreen` | pending Stage A |
| FPS overlay showed 0 below 1 fps | Enable the overlay in a slow renderer | Use raw frame time and one decimal below 10 fps | pending Stage A |
| Countdown camera sat above the tent roof | Start a round and watch the countdown | Keep the start camera outside the open front of the tent | pending Stage A |
| Walkers shared one start silhouette | Start any round | Distinct home lanes, a short spawn stagger, and a start camera that frames all four ropes | pending Stage A |
| Missing volume keys were read as 0 | Clear `highwire-volume` and reload | Treat a missing key as the default volume | pending Stage A |
| `highwire-best` of `null` crashed boot | Set `highwire-best` to `null` and reload | Reject non-object best records | pending Stage A |
| Negative saved stars crashed the stage list | Save `stars: { "1": -3 }` and open Stages | Clamp saved stars to 0–3 | pending Stage A |
| Saved difficulty was ignored on boot | Save Hard, reload, start from a seed link | Restore difficulty from progress during boot | pending Stage A |
| Daily finish rewrote stage 5 stars and best | Finish the daily challenge | Daily awards only the daily achievement | pending Stage A |
| Double-clicking a stage restarted the countdown | Double-click an unlocked stage | Ignore a second start while a round is already running | pending Stage A |
| Rivals stopped short of the finish | Empty span, or any round where a rival reaches about x=0.98 | Rivals keep walking until x reaches 1 | pending Stage A |

## Still under review

Stage B continues the screen, control, scoring, resize, and leak checks. New confirmed bugs will be added here with the fix commit.
