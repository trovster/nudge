import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }] } = await modules(['sim/World'])
after(() => server.close())

test('chair, counter, fridge, good shelf', async () => {
  const spots = { chair: [0.75, 0.45, -2.4], counter: [0.6, 0.92, -3.1], fridge: [-0.6, 1.7, -3.1], 'good shelf': [0, 2.1, -3.37] }
  const { reached } = explore(await World.create(), { x: 1.5, y: 0, z: -1.2 }, { within: [-1, -3.6, 4.7, 3.5, -1, 2.5], until: Object.values(spots) })
  for (const [name, at] of Object.entries(spots)) assert.ok(reached(...at), name)
})
