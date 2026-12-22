# The cat file

One GLB, `public/assets/models/cat.glb`, built by the Blender 5.3 scripts in `scripts/cat/`. The game finds everything in it by name, so it must follow this specification exactly. `tests/cat-model.test.mjs` checks it.

## Space

- Metres, real size: 25 cm at the top of the shoulders, about 46 cm from nose to rump, a 28 cm tail.
- In the GLB: Y up, facing **+Z**, the cat's left is +X. In Blender that is Z up, facing **−Y**, left is +X.
- The origin is on the floor, midway between the four paws. All four paws touch the floor.
- Rest pose: a natural, neutral stand, looking straight ahead, mouth closed, tail held low and relaxed behind.

## Look

The coat is Rodger's (`concepts/rodger-*.jpeg`): a **grey-brown mackerel tabby with white**.

- Ticked grey-beige and warm brown, with narrow charcoal-black stripes down the sides, rings on the legs and tail, a dark line along the spine and the tabby "M" on the forehead.
- White chin, lower muzzle, bib and chest; white socks, higher on the front legs; warm buff on the belly and inner thighs.
- Pale green eyes with dark rims, a pink nose with a darker outline and a warm brown bridge, pale pink ears with white hair inside. The cat's right ear has a small nick in its outer edge.
- Long white whiskers and brow whiskers.

Realistic, healthy adult proportions: a rounded head with full cheeks, a short muzzle, large upright ears, an elegant neck, a supple back, a slight belly, muscular thighs, clear elbows and hocks, and compact round paws. Not a cartoon, not a figurine.

## Joints

One armature. Exactly these 41 deforming bones, with this parenting:

```text
root
└── pelvis
    ├── spine_1 → spine_2 → spine_3 → chest
    │                                 ├── neck_1 → neck_2 → head
    │                                 │                      ├── jaw → tongue
    │                                 │                      ├── eye_l, eye_r
    │                                 │                      ├── ear_l_1 → ear_l_2
    │                                 │                      └── ear_r_1 → ear_r_2
    │                                 ├── front_l_1 → front_l_2 → front_l_3 → front_l_4   (shoulder blade, upper arm, forearm, paw)
    │                                 └── front_r_1 → front_r_2 → front_r_3 → front_r_4
    ├── hind_l_1 → hind_l_2 → hind_l_3 → hind_l_4                                         (thigh, shin, hock to ball, toes)
    ├── hind_r_1 → hind_r_2 → hind_r_3 → hind_r_4
    └── tail_1 → … → tail_8
```

- Weights: at most four bones a vertex, normalised, blended smoothly over the shoulders, haunches and every joint.
- Bone roll doesn't matter: the game turns bones about the model's own axes, on top of the clips.
- `root` never moves in any clip.

## Meshes and materials

- 25,000–40,000 triangles in all.
- Materials, by name: `coat` (the whole skin, one mesh), `eye`, `nose`, `mouth` (dark inside, tongue, teeth), `paw` (pads and claws) and `whisker` (thin tapered strips or tubes, opaque).
- The eyes are separate, glossy spheres with a green iris and slit pupil, and follow `eye_l` and `eye_r` only. The mouth really opens: turning `jaw` down by 25° shows the tongue and small teeth.
- `coat` has base colour, normal and roughness textures, 2048 × 2048, WebP. The painted coat must already look like short fur up close, because phones draw fewer fur layers and the paws and nose have almost none.
- One UV set, no overlaps, no mirroring, and an even texel density (within about 30%) over the body, because the strands are drawn in UV space.
- Face shapes (morph targets) on `coat`, in this order: `blink` (lids fully closed over the eyes) and `soft` (sleepy and contented: half-closed eyes, raised cheeks and mouth corners).
- At most 5 MB after `node scripts/compress.mjs cat`.

## Fur map

The game draws the fur by repeating `coat` in thin layers. It reads two extra vertex attributes on that mesh:

| Attribute | Type | Meaning |
| --- | --- | --- |
| `_LENGTH` | float, 0–1 | Fur length: 1 is 30 mm |
| `_COMB` | vec3, length ≤ 1 | Which way the fur lies, along the skin, in the **GLB's** axes (Y up, +Z forward) in the rest pose. Length 0 stands straight up, 1 lies flat |

- Lengths: 0 on the nose, lips, eyelids, pads and claws; 2–3 mm on the muzzle and paws; 4 mm on the face and ear backs; 6–8 mm on the legs; 12 mm on the back and sides; 20–25 mm on the cheeks, chest, belly, back of the thighs and tail. Blend smoothly.
- Combed from the nose backwards over the head, down the neck, back along the body, down the legs, and towards the tail's tip. About 0.75 on most of the body and 0.5 on the cheeks, chest and tail.
- Model the skin at the root of the fur, a little slimmer than the finished silhouette.

## Clips

30 frames a second, in place: the game moves the cat. Every clip keys every bone that moves in any clip, so that blending never leaves one behind. Clips marked *loop* end on the pose they start with. All the others start or end exactly in the pose given.

| Clip | Length | What happens |
| --- | --- | --- |
| `idle` *loop* | 4 s | Standing. Breathing, a slow weight shift, the tail tip curling |
| `sit` *loop* | 4 s | Sitting upright, tail round the paws, looking about a little |
| `walk` *loop* | 0.8 s | A real cat's walk, at **0.55 m/s**: footfalls hind left, front left, hind right, front right, a quarter of the cycle apart, each paw on the floor for about 65% of it. Hind paws land where the front paws were. Shoulder blades rise and fall, the spine sways gently, the head stays level |
| `trot` *loop* | 0.44 s | At **1.5 m/s**: diagonal pairs together, light and springy |
| `jump_ready` | 0.35 s | From `idle`: sinks onto the haunches, looks up, a quick wiggle of the rear |
| `jump_up` | 0.5 s | From the end of `jump_ready`: hind legs drive to full stretch, body long, then the front paws reach forward and the hind legs tuck up underneath |
| `land_light` | 0.4 s | From the end of `jump_up`: front paws touch first, softly, the hind paws step in behind, up to `idle` |
| `drop_ready` | 0.35 s | From `idle`: front paws reach down over an edge, weight low on the haunches |
| `drop` | 0.4 s | From the end of `drop_ready`: falling, front legs stretched down, back arched, tail up |
| `land_heavy` | 0.6 s | From the end of `drop`: all four paws take the weight, the chest and belly sink almost to the floor, then up to `idle` |
| `paw_l`, `paw_r` | 0.6 s | From and to `idle`: that front paw lifts, reaches about 12 cm forward of its resting place at about 8 cm high, taps **at 0.2 s** and follows through; the head watches it |
| `eat` *loop* | 1.6 s | Crouched on the front legs, head down at a bowl in front, small chewing bites and licks |
| `meow` | 1 s | From and to `idle`: chin up, mouth opens wide, ears tip back a little |
| `peer` *loop* | 3 s | Front paws at an edge, neck stretched forward and down to look below, weight kept back, tail balancing |
| `curl` | 2.4 s | From `idle`: turns half round on the spot, folds down, and curls up on its side with the nose by the tail: ends exactly on the first frame of `sleep` |
| `sleep` *loop* | 5 s | Curled up tight like a croissant, eyes shut, slow deep breathing, the tail tip twitches once |
| `wake` | 3 s | From `sleep`: lifts the head, stands, then a long stretch with the front low, the rear high and the toes spread, and shakes back into `idle` |

- Planted paws don't slide or sink: while a paw is on the floor it moves backwards in the clip at exactly the speed given above, and stays within 8 mm of the floor.
- `blink` and `soft` are not keyed. The game drives them, except that you may assume it closes the eyes during `sleep`.
- In `sleep` the cat lies within 25 cm of the origin and touches the floor along its side. No leg may poke through the body in any clip.

## Rebuilding

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/cat/cat.py -- --quick
node scripts/compress.mjs cat
```

Keep `-t 2`. With more threads, Blender 5.3 lays the coat out badly on its texture and can put one piece on top of another; the script stops if that happens. It takes about half a minute. Run `npm run artwork` afterwards, because the social card shows the cat.
