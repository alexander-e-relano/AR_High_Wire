# High Wire visual overhaul

Written after a visual audit of the live build at `e970f6b`, and before any presentation change in this revision. Gameplay rules, balance, stages, scoring, and controls stay as they are.

## Visual audit

The current scene is readable enough to play, but it still looks like a prototype.

- The palette is almost entirely brown, black, and dim red. The carnival reads as a night pit, not a sideshow.
- Walkers are small block figures. Only Sable carries a pole. Feet do not clearly sit on the rope, and the rope does not deflect under a walker.
- Lean is a small body tilt plus a HUD needle and a small arc. The pole, arms, and rope do not sell the balance.
- Launchers, blades, coins, and runes are simple props. Interactive objects and set dressing share the same dull materials.
- The background has a wheel, tents, and a carousel, but no big-top canopy, no marquee, and no midway depth.
- Lighting is one warm key and a cool fill. There is no toon shading, rim, or color grade.
- The UI is a dark panel with a serif face. It does not match a carnival arcade.
- Audio is a low drone plus short cues. There is no calliope and no crowd bed.
- The camera follows well enough, but the round opens with a short drop-in rather than a stage flyover.

The reference clip is useful only for atmosphere: a lit crossing, a dark pit under bright ropes, and a theatrical finish. High Wire keeps its own name, walkers, and props.

## Art direction

Night carnival, saturated and theatrical. Striped tent cloth, painted wood, brass, and colored bulbs. Gameplay objects are brighter and more outlined than the set.

Hierarchy:

1. Ropes, walkers, blades, telegraphs, pickups, and the balance pole.
2. Platforms, launchers, bunting, marquee, and crowd.
3. Midway tents, wheel, carousel, booths, and distant lights.

Decor stays outside the rope lanes. No decorative object uses the glow language of a pickup or a telegraph.

Characters share one proportion set. The player is the ringmaster-acrobat in cream and red, with a hat and a long pole. Wren is a clown with a ruff. Holt is a strongman with a sash. Sable is an acrobat in violet. Every walker carries a pole, because the pole is part of the balance read.

## Plan

1. Rebuild the stage: striped canopy, painted platforms, bunting, chasing bulbs, a HIGH WIRE marquee, stands, and a deeper midway.
2. Rebuild walkers, poles, rope deflection, and carnival props.
3. Switch gameplay materials to toon shading with a rim, keep shadows on High, and add a cheap vignette. A full bloom pass stays off unless it can be done without a second Three.js bundle.
4. Add idle, wobble, save, and finish poses, plus confetti and short camera moments that do not move the ropes out of frame.
5. Theme the UI with vendored OFL fonts, ticket panels, and bulb borders.
6. Add a procedural calliope and crowd bed after the first click, still respecting mute and volume.
7. Measure frame time, draw calls, and triangles on High and Low during play.

## Constraints

- Presentation stays in the app. Core changes only if a visual needs a new event. Existing events already cover save, wobble, combo, finish, hit, and coin.
- Particles stay capped. Crowds and bulbs use instancing. Low quality drops shadows, extra lights, and the heavier ambience count.
- Fonts are vendored under the SIL Open Font License. No copied reference assets.
- Pages size stays small. Procedural geometry is preferred over a large asset pack.
