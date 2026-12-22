import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { STEP }] } = await modules(['sim/World', 'sim/Groups'])
after(() => server.close())
const UP = 2.75, STUDY = [1, -3.6, 4.8, 3.5, UP - 0.1, 9], BEDROOM = [-4.8, -1.5, -1, 3.5, UP - 0.1, 9], BATHROOM = [-4.8, -3.6, -1, -1.5, UP - 0.1, 9]
const run = (world, seconds) => { for (let i = 0; i < seconds / STEP; i++) world.step() }
const CABINET = [3.9, UP + 1.15, -3.29], BOOKCASE = [2.8, UP + 1.9, -3.33], NEAR = [4.37, UP + 2.1, -2.4], FAR = [4.37, UP + 2.1, -0.95]

test('trunk, cabinet, bookcase, long shelf, and the jar is in the way', async () => {
  const world = await World.create(), { reached } = explore(world, { x: 2, y: UP, z: 1 }, { within: STUDY })
  for (const [name, at] of Object.entries({ CABINET, BOOKCASE, NEAR })) assert.ok(reached(...at), name)
  assert.ok(!reached(...FAR), 'the jar blocks the far end')
})
test('pushing the jar off opens the rest of the shelf', async () => {
  const world = await World.create(), { cat } = world, jar = world.things.find((t) => t.name === 'urn' && t.home.at.x > 4)
  cat.place(4.37, UP + 2.1, jar.home.at.z - 0.36, 0); run(world, 0.2)
  assert.equal(cat.target.id, jar.id)
  let taps = 0
  for (; taps < 14 && jar.body.translation().y > UP + 1.5 && !jar.gone; taps++) { cat.want = { x: 0, z: 0.3 }; run(world, 0.5); cat.want = { x: 0, z: 0 }; cat.paw(); run(world, 1.8) }
  assert.ok(jar.gone || jar.body.translation().y < UP + 1.5, `still up there after ${taps} taps`)
  const { reached } = explore(world, { x: 4.37, y: UP + 2.1, z: -2.4 }, { within: [4.2, -3.6, 4.6, 3.5, UP + 2, 9] })
  assert.ok(reached(...FAR))
})
