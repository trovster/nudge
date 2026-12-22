import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { STEP }] } = await modules(['sim/World', 'sim/Groups'])
after(() => server.close())
const UP = 2.75, STUDY = [1, -3.6, 4.8, 3.5, UP - 0.1, 9], BEDROOM = [-4.8, -1.5, -1, 3.5, UP - 0.1, 9], BATHROOM = [-4.8, -3.6, -1, -1.5, UP - 0.1, 9]
const run = (world, seconds) => { for (let i = 0; i < seconds / STEP; i++) world.step() }
const CABINET = [3.9, UP + 1.15, -3.29], BOOKCASE = [2.8, UP + 1.9, -3.33], NEAR = [4.37, UP + 2.1, -2.4], FAR = [4.37, UP + 2.1, -0.95]

test('into the bath and out again', async () => {
  const world = await World.create()
  assert.ok(explore(world, { x: -1.8, y: UP, z: -2.5 }, { within: BATHROOM, until: [[-3.6, UP + 0.14, -3.1]] }).reached(-3.6, UP + 0.14, -3.1))
  assert.ok(explore(world, { x: -3.6, y: UP + 0.14, z: -3.1 }, { within: BATHROOM, until: [[-1.8, UP, -2.5]] }).reached(-1.8, UP, -2.5))
})
