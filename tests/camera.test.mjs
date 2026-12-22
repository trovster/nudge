import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ ChaseCamera }, { World }] } = await modules(['game/ChaseCamera', 'sim/World'])
after(() => server.close())

test('wherever the cat stands, the camera stays on its side of the wall', async () => {
  const world = await World.create(), { cat } = world
  let looks = 0
  for (const [w, h] of [[960, 600], [393, 852]]) {
    const chase = new ChaseCamera(world)
    chase.resize(w, h)
    for (let x = -4.3; x < 4.4; x += 0.2) for (let z = -3.35; z < 3.4; z += 0.2) for (const floor of [0, 2.75]) for (let y = floor; y < floor + 2.3; y += 0.05) {
      if (!cat.standable(x, y, z) || cat.standable(x, y - 0.05, z)) continue
      for (let heading = 0; heading < 6.2; heading += Math.PI / 4) {
        chase.reset(); chase.update({ x, y, z, heading }, 1 / 60, { x: 0, y: 0 }, 'play', false)
        looks++
        assert.ok(world.clear({ x, y: y + 0.2, z }, chase.camera.position, 0.02) > 0.98, `cat at ${[x, y, z].map((n) => n.toFixed(2))} facing ${heading.toFixed(2)}`)
      }
    }
  }
  assert.ok(looks > 5000)
})
