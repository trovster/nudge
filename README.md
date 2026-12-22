# Nudge

A cosy physics sandbox: you're a tabby cat with a whole house to wander, and plenty to push off the shelves.

So far there is only a placeholder: a ball rolling off a table.

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`, and open the Network address to play on a phone or iPad. `npm test` replays the physics without graphics. `npm run build` type-checks and builds `dist/`, including `sw.js`, which stores the game so that it plays offline.

- `src/sim/`: the rules and physics ([Rapier](https://rapier.rs)), on a fixed 60 Hz step. It doesn't use three.js.
- `src/game/`: everything you see, drawn with [three.js](https://threejs.org).

The workflow in `.github/workflows/pages.yml` tests, builds and deploys to GitHub Pages on every push to `main`. Set the repository's Pages source to **GitHub Actions**.
