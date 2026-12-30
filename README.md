# High Wire

High Wire is an original browser game. Four walkers cross parallel tightropes above a pit, dodge telegraphed blades, collect coins, and try to reach the far platform before a 60-second clock runs out.

Fan-made, inspired by a carnival tightrope minigame. Not affiliated with Valve.

Live build: https://alexander-e-relano.github.io/AR_High_Wire/

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move left / right | A / D or Left / Right | Left, Right |
| Walk | A / D | Left, Right |
| Lean | Hold Left / Right arrow | Lean L, Lean R |
| Hop to the rope above | Q or Up, or click that rope | Hop up |
| Hop to the rope below | S or Space, or click that rope | Hop down |
| Shield | W or Shift, or the Shield card | Shield |
| Dash | E, or the Dash card | Dash |
| Encore | R, or the Encore card | Encore |
| Pause | Esc | — |

Hold the lean dial and drag left or right to lean with the mouse.

The round also pauses when the window loses focus. On a phone held in portrait, rotate to landscape.

Add `?seed=123` to the URL to replay the same dagger and coin pattern.

## Rules

- Four ropes, a start platform on the left, and a finish platform on the right.
- You and three rivals each start on a rope. Rivals play at cautious, average, and reckless skill.
- Launchers on the finish side wind up and light a rope about one second before a blade flies toward the start. Patterns grow from single throws to bursts and several ropes at once.
- Pendulums mark a point on a rope, then strike. Gusts push walkers back. Frayed stretches slow anyone standing on them.
- Coins sit or drift on the ropes. Each coin is worth 40. Haste runes raise walk speed. Ward runes grant a short shield. Runes do not add gold.
- Hop moves you to a neighbouring rope. Shield grants 2 seconds of protection, deflects a blade, and then cools down for 12 seconds. Dash bursts forward and cools down for 6 seconds. Encore can be used once per round.
- Walkers who share a rope and overlap shove apart. The walker farther from the finish is staggered unless shielded.
- A hit drops you into the pit, costs one of three tries, and returns you to the start. Zero tries eliminates you for the round.
- Walkers who finish stand safely on the right platform until the round ends.
- Score: 200 per remaining try, 40 per coin, and 200 for first place. A first-place tie splits the 200.
- Personal best score and best finish time are stored in the browser.
- A 3-2-1-GO countdown opens each round. Sound can be muted in Settings.

## Architecture

- `HighWire.Core` — pure C# rules. A seeded 60 Hz simulation owns walkers, daggers, telegraphs, coins, collisions, abilities, rival decisions, and scoring. No Blazor dependency.
- `HighWire.App` — Blazor WebAssembly screens (title, how to play, settings, HUD, results). A Three.js scene renders each simulation snapshot. Three.js 0.170.0 is vendored under `wwwroot/js/vendor`. Procedural WebAudio starts after the first click.
- `HighWire.Core.Tests` — xUnit coverage for hits, shield timing and deflects, jump bounds, coins, dash, encore, bumps, pendulums, gusts, frays, runes, launchers, the timer, elimination, scoring ties, seed determinism, rival bounds, and the events the renderer consumes.
- `docs/transformation-plan.md` — the review and plan written before this revision.

Settings include quality (High/Low), mute, SFX volume, music volume, and an optional frame-rate overlay. Phones start on Low. Music and effects are original procedural WebAudio and start after the first click.

## Run and test

Requires the .NET 10 SDK.

```bash
dotnet test HighWire.slnx
dotnet run --project src/HighWire.App
```

Publish a Release build:

```bash
dotnet publish src/HighWire.App/HighWire.App.csproj -c Release -o publish
```

The site files are in `publish/wwwroot`. GitHub Pages is deployed by `.github/workflows/pages.yml` after the tests pass. The published `index.html` uses `<base href="/AR_High_Wire/" />`.

## Note

Fan-made, inspired by a carnival tightrope minigame. Not affiliated with Valve.

Heading type is Bungee and UI type is Nunito, both under the SIL Open Font License. License files sit beside the fonts in `wwwroot/fonts`.
