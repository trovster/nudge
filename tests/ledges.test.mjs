import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { house, inHouse }] } = await modules(['sim/World', 'sim/House'])
after(() => server.close())

test('never jumps down into a corner that it can\'t get out of', async () => {
  const world = await World.create(), { cat } = world, spots = new Map()
  for (let i = 0; i < 30; i++) world.step()
  for (const { id, model, room } of house.furniture) {
    const floor = house.floors[house.rooms.find((r) => r.id === room).floor]
    for (const [x, y, z, w, h, d] of house.models[model].solids) for (const [a, b] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) {
      const p = inHouse(id, x + a * w, y + h, z + b * d)
      if (p.y < floor + 0.3 || !cat.standable(p.x, p.y, p.z)) continue
      for (let i = 0; i < 8; i++) {
        cat.place(p.x, p.y, p.z, i * Math.PI / 4)
        const l = cat.findLanding(cat.heading, true)
        if (l) spots.set(`${Math.round(l.x * 5)},${Math.round(l.y * 5)},${Math.round(l.z * 5)}`, { ...l, id })
      }
    }
  }
  assert.ok(spots.size > 300, `only tried ${spots.size} landings`)
  // A gap behind a chair has two or three places to stand, and anywhere with a way out soon has more than ten.
  const stuck = [...spots.values()].filter((l) => explore(world, l, { enough: 10 }).all.length < 10)
  assert.deepEqual(stuck.map(({ id, x, y, z }) => `${id}: ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`), [])
})
