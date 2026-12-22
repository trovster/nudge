import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { STEP }] } = await modules(['sim/World', 'sim/Groups'])
after(() => server.close())
const UP = 2.75, STUDY = [1, -3.6, 4.8, 3.5, UP - 0.1, 9], BEDROOM = [-4.8, -1.5, -1, 3.5, UP - 0.1, 9], BATHROOM = [-4.8, -3.6, -1, -1.5, UP - 0.1, 9]
const run = (world, seconds) => { for (let i = 0; i < seconds / STEP; i++) world.step() }
const CABINET = [3.9, UP + 1.15, -3.29], BOOKCASE = [2.8, UP + 1.9, -3.33], NEAR = [4.37, UP + 2.1, -2.4], FAR = [4.37, UP + 2.1, -0.95]

test('without the trunk there is no way up', async () => {
  const { reached } = explore(await World.create(['trunk']), { x: 2, y: UP, z: 1 }, { within: STUDY })
  for (const at of [CABINET, BOOKCASE, NEAR]) assert.ok(!reached(...at))
})
