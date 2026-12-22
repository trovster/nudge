import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { STEP }] } = await modules(['sim/World', 'sim/Groups'])
after(() => server.close())
const UP = 2.75, STUDY = [1, -3.6, 4.8, 3.5, UP - 0.1, 9], BEDROOM = [-4.8, -1.5, -1, 3.5, UP - 0.1, 9], BATHROOM = [-4.8, -3.6, -1, -1.5, UP - 0.1, 9]
const run = (world, seconds) => { for (let i = 0; i < seconds / STEP; i++) world.step() }
const CABINET = [3.9, UP + 1.15, -3.29], BOOKCASE = [2.8, UP + 1.9, -3.33], NEAR = [4.37, UP + 2.1, -2.4], FAR = [4.37, UP + 2.1, -0.95]

test('the box on the bench is a step to the tallboy and wardrobe', async () => {
  const { reached } = explore(await World.create(), { x: -2, y: UP, z: 1.5 }, { within: BEDROOM, until: [[-2.65, UP + 1.34, 3.26], [-1.95, UP + 1.95, 3.2], [-2.9, UP + 0.52, 0]] })
  assert.ok(reached(-2.65, UP + 1.34, 3.26)); assert.ok(reached(-1.95, UP + 1.95, 3.2)); assert.ok(reached(-2.9, UP + 0.52, 0))
})
test('pushing the box off blocks the way', async () => {
  const world = await World.create(), { cat } = world, box = world.things.find((t) => t.name === 'box' && t.home.at.x < 0)
  cat.place(-3.62, UP, 2.72, 0); run(world, 0.2)
  // From the floor it can only push the box back. From the end of the bench it goes over.
  cat.place(-3.98, UP + 0.45, 3.29, Math.PI / 2)
  let taps = 0
  for (; taps < 16 && box.body.translation().y > UP + 0.3; taps++) { world.tap(box, Math.PI / 2, box.body.worldCom()); run(world, 1.6) }
  assert.ok(box.body.translation().y < UP + 0.3, 'the box is on the floor')
  const { reached } = explore(world, { x: -2, y: UP, z: 1.5 }, { within: BEDROOM })
  assert.ok(!reached(-2.65, UP + 1.34, 3.26)); assert.ok(!reached(-1.95, UP + 1.95, 3.2))
})
