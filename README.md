![Nudge: a tabby cat with white socks, sitting and looking straight at you](public/assets/img/og-image.jpg)

# Nudge

A cosy physics sandbox: you're a tabby cat with a whole house to wander, and plenty to push off the shelves. There's no score, no list and no way to fail.

[![Play Nudge](play-the-game.svg)](https://nudge.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/nudge/)

Every object is solid. A tap slides it a little; at an edge it teeters for a second, and one more tap sends it over. Glasses shatter on the kitchen tiles and survive the rug. Balls roll down the stairs. A chair is the way up to the counter, and a jar pushed off a shelf can clear the landing you needed. When you've made enough mess, curl up somewhere soft: while the cat sleeps, the house tidies itself.

| | Touch | Keyboard and mouse |
| --- | --- | --- |
| Walk, then trot | Drag on the left half | WASD or arrows (Shift to stay at a walk) |
| Look around | Drag on the right half | Drag |
| Jump to the paw mark | Button | Space |
| Paw: nudge, eat or curl up | Button | E |
| Meow | Button | Q |
| Pause / mute | Buttons, top right | P or Escape / M |

An empty bowl fills if you meow at it. Keep walking at an edge and the cat jumps down. While it naps you can still look around: walk, jump or touch the cat to wake it. Leave it alone for half a minute and it takes itself off to the nearest bed.

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`, and open the Network address to play on a phone or iPad. `npm test` plays the physics without graphics: every object nudged off an edge, every route climbed, and ten minutes of random play. It also checks the models. `npm run build` type-checks and builds `dist/`, including `sw.js`, which stores the game so that it plays offline.

Add these to the URL to jump somewhere:

- `?room=kitchen` starts in a room: `living`, `kitchen`, `hall`, `landing`, `bedroom`, `study` or `bathroom`.
- `?at=fridge` starts on or beside a piece of furniture, by its `id` in `src/sim/house.json`.
- `?boxes` shows the solid shapes instead of the models.
- `?stats` shows the frame rate, triangles and draw calls.
- `?touch=1` shows the touch controls.

`window.game` is available in development.

## How it works

The house is one table, `src/sim/house.json`: rooms, walls, stairs, furniture, objects and places to nap. The game reads it to make everything solid, and the Blender scripts read it to build what you see, so the two can't drift apart.

- `src/sim/`: the rules and physics ([Rapier](https://rapier.rs)), on a fixed 60 Hz step. It doesn't use three.js, so tests can replay it exactly. `Cat.ts` finds landings by testing the real surfaces in front of the cat, not from a list, and `World.ts` makes things teeter by easing off their gravity: the same physics, slowed down.
- `src/game/`: everything you see and hear, drawn with [three.js](https://threejs.org). `HouseView.ts` and `ThingsView.ts` draw the house and everything loose in it, `CatModel.ts` blends the cat's clips and adds the small live movements, `Fur.ts` draws its coat as strands, and `Light.ts` has the sun. The rest of the light is baked.
- `scripts/`: Blender scripts that build the cat, the house and the objects, and bake the light. [docs/cat.md](docs/cat.md) and [docs/house.md](docs/house.md) say what each file must contain, and how to rebuild it.

If a device can't keep up, the game draws fewer layers of fur first, and then fewer pixels.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` tests, builds and deploys the game on every push to `main`. Set the repository's Pages source to **GitHub Actions**. It gets the public URL and base path from GitHub.

## Assets

The models are built and lit by the scripts, and the sound is synthesised, so there are no recordings or downloaded models. The logo, icons and social card are described in [docs/artwork.md](docs/artwork.md). The lettering is [Fraunces](https://github.com/undercasetype/Fraunces) (SIL Open Font License). The licences for the libraries and the font are in `public/assets/licenses/`.
