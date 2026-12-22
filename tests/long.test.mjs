import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { STEP }] } = await modules(['sim/World', 'sim/Groups'])
after(() => server.close())
function mulberry32(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Presses everything at random, and returns where it all ended up. */
async function play(seed, seconds) {
  const world = await World.create(), { cat } = world, random = mulberry32(seed), seen = new Set()
  let heading = 0
  for (let i = 0; i < seconds / STEP; i++) {
    if (i % 40 === 0) { heading += (random() - 0.5) * 2.4; const push = random() < 0.2 ? 0 : 0.4 + random() * 0.6; cat.want = { x: Math.sin(heading) * push, z: Math.cos(heading) * push } }
    if (i % 25 === 0) { const r = random(); if (r < 0.3) cat.jump(); else if (r < 0.7) cat.paw(); else if (r < 0.73) cat.meow() }
    world.step()
    if (i % 60) continue
    seen.add(`${Math.round(cat.x)},${Math.round(cat.y)},${Math.round(cat.z)}`)
    assert.ok([cat.x, cat.y, cat.z, cat.heading, cat.speed].every(Number.isFinite), `cat at ${cat.x}, ${cat.y}, ${cat.z} after ${i * STEP} s`)
    assert.ok(cat.x > -4.75 && cat.x < 4.75 && cat.z > -3.75 && cat.z < 3.75 && cat.y > -0.05 && cat.y < 5.2, `cat outside at ${cat.x}, ${cat.y}, ${cat.z} after ${i * STEP} s`)
    for (const o of [...world.things.filter((t) => !t.gone), ...world.shards]) {
      const p = o.body.translation()
      assert.ok(p.x > -4.8 && p.x < 4.8 && p.z > -3.8 && p.z < 3.8 && p.y > -0.25 && p.y < 5.4, `${o.name ?? 'a piece'} outside at ${p.x}, ${p.y}, ${p.z} after ${i * STEP} s`)
    }
  }
  return { places: seen.size, end: [cat.x, cat.y, cat.z, ...world.things.map((t) => t.body.translation().x)], moved: world.things.filter((t) => world.astray(t)).length }
}
for (const seed of [1, 2, 3, 4, 5]) test(`two minutes of random play, ${seed}`, async () => { const r = await play(seed, 120); assert.ok(r.places > 8, `only got to ${r.places} places`) })
test('the same play always gives the same result', async () => assert.deepEqual(await play(9, 20), await play(9, 20)))
