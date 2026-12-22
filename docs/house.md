# The house files

The house is one table, `src/sim/house.json`. The game reads it to make the solid walls, furniture and objects, and the Blender scripts in `scripts/house/` read it to build what you see. The two must agree: the look is modelled **around** the solids, never the other way round. The objects' sizes are in `src/sim/things.json`.

## Space

- Metres, real size. In the table and the GLBs: **Y up, +X east, +Z south**. In Blender that is Z up, so Blender `(x, y, z)` is GLB `(x, −z, y)`.
- Heights in `furniture` and `walls` are measured from their own floor: add `floors[room.floor]` (0 or 2.75). `things` use heights in the whole house. `rests` do too.
- A model stands on its origin (the middle of its base) and faces **+Z**. `turn` is in degrees about +Y, anticlockwise seen from above: at 90° the front faces +X.
- A solid is `[x, y, z, width, height, depth]`: x and z of its middle, y of its **bottom**, before turning.
- The visible model stays inside `size`, touches it on every side, and matches its solids to within 2 cm. Soft or fine extras (leaves up to `over`, tassels, a throw) may reach further, but anything a cat could stand on must be exactly at its solid's height.
- `surface` is what the top is made of: it sets the grip, softness and sound.

## `house.glb`

One GLB with one node per room, `room_<id>`, and inside it:

- `shell_<id>`: that room's floor, its side of the walls, skirting, architraves, window frames, sills, glass and ceiling. The hall also has the stairs, banister and front door. The upstairs slab is 0.25 m thick, and the stairwell (`well`) is cut through it.
- one node per piece of furniture, named by its `id`.

Meshes keep the room's own faces only: nothing between rooms is modelled twice, and faces nobody can ever see (backs against walls, undersides on the floor) are deleted.

- **UV 0** is for the materials, at real scale. **UV 1** (`TEXCOORD_1`) is unique across the whole room, for the baked light.
- **Materials** come from one shared library (`scripts/house/kit.py`), named for what they are: `oak`, `walnut`, `painted_cream`, `wool_mustard`, `tile_floor`, `brass`… About 35 in all. Tiled textures are 1024 px, WebP, with colour, normal and roughness (`compress.mjs` halves the last two, and shrinks plain colours to a few pixels, to save memory on phones). A room should use at most 20 of them, because each one is a draw call. Small one-off details (book spines, picture art, labels) share one 2048 px `atlas` material.
- The game merges everything in a room that shares a material, so pieces must not rely on their own node after loading.
- No lights, cameras or animations in the file.

## Baked light

`public/assets/models/light_<room>.webp`, 2048 px (1024 px for the bathroom and landing), painted on UV 1.

- It holds the light only, not the colours of the materials: sky through the windows, lamps, and light bounced from everywhere, **including** the bounced light of the sun. It leaves out the sun's **direct** light, because the game draws the live sun itself so that the cat and objects cast real shadows.
- The sun shines along `sun` in the table: a warm, low, late-afternoon sun from the south-west.
- Stored as sRGB, where 1.0 is an irradiance that shows a white wall at full white × 2 (so the file holds light ÷ 2). Denoised, no seams, at least 4 px of padding round each island.

## `things.glb`

One node per kind in `things.json`, named `thing_<kind>`, standing on the middle of its base, except that `ball` shapes are centred on the origin. Sizes match `size` exactly; `over` is how far leaves and flowers may reach above it.

- At most 1,500 triangles each (3,000 for plants and the vase), and at most three materials. Real glass and liquid use materials whose names start with `glass_` and `liquid_`; the game gives them their transparency.
- A lamp is two solids: the base, a cylinder 0.12 wide and 0.03 high, and the shade, 0.22 wide and 0.16 high at the top. Its shade material is called `shade`, so that the game can turn it on and off.
- **Broken pieces:** for each kind with `shards`, that many nodes `<kind>_shard_00`…, each with its origin at the piece's own middle and its translation set to where it sits in the whole object. Together they rebuild it. They are real curved, thick fragments with visible broken edges, not flat triangles. At most 60 triangles each.
- `src/sim/shards.json`, written by the same script: `{ "<kind>": [[x, y, z, width, height, depth], …] }`, the middle and size of each piece's box, in the object's own space. The physics uses it.
- Textures share two or three 2048 px atlases. The file is at most 4 MB after `node scripts/compress.mjs things`.

## The look

A lived-in British family house, late on a sunny autumn afternoon: warm, a little worn, full of small personal things. Realistic materials with a soft, painterly touch, so that it sits with the cat. Nothing sterile, nothing cartoonish.

- **Palette:** cream and warm white walls, honey oak floors, mustard wool (the sofa is the one in `concepts/rodger-1.jpeg`, on the blue rug with the white diamond pattern), olive, terracotta, dusty blue, brass. The study is deep green, the bedroom dusty pink and linen, the bathroom sea green with white tiles.
- Rounded, bevelled edges everywhere, catching the light. Seen from a cat's height, the undersides, legs, skirting and hems matter as much as the tops.
- No brands, no readable real titles or logos.

## Limits

Aim for 250,000 triangles and 150 draw calls in any view (`?stats` shows both). The game only draws what shows through the doorways and the stairwell from where the camera is (`src/game/Sight.ts`), so a room's cost is mostly its own. `house.glb` at most 16 MB, all the baked light together at most 4 MB.

## Rebuilding

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/house/build.py
blender -b --factory-startup --python-exit-code 1 -P scripts/house/things.py
node scripts/compress.mjs things
```

`build.py` compresses the house itself. A full bake takes about 25 minutes; after `--`, `--room kitchen` builds one room, `--no-bake` keeps the old light and `--draft` bakes quickly and roughly.

Working files go in `concepts/house/` and `concepts/things/`, which aren't committed.
