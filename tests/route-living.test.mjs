import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }] } = await modules(['sim/World'])
after(() => server.close())

test('pouf, mantelpiece, bookcase', async () => {
  const spots = { mantelpiece: [-2.4, 1.15, -3.3], bookcase: [-3.5, 1.95, -3.34], 'cat tree': [-4.24, 1.3, -1.78], 'window seat': [-4.27, 0.46, 1.4] }
  const { reached } = explore(await World.create(), { x: -2.75, y: 0.012, z: 1 }, { within: [-4.8, -3.6, -1, 3.5, -1, 2.5], until: Object.values(spots) })
  for (const [name, at] of Object.entries(spots)) assert.ok(reached(...at), name)
})
