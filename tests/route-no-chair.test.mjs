import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }] } = await modules(['sim/World'])
after(() => server.close())

test('without the chair, the counter is just too high', async () => {
  const { reached } = explore(await World.create(['kitchen_chair']), { x: 1.5, y: 0, z: -1.2 }, { within: [-1, -3.6, 4.7, 3.5, -1, 2.5] })
  for (const [name, at] of Object.entries({ counter: [0.6, 0.92, -3.1], 'east counter': [4.2, 0.92, -2], fridge: [-0.6, 1.7, -3.1], 'good shelf': [0, 2.1, -3.37] })) assert.ok(!reached(...at), name)
})
