import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ World, STEP, TABLE, BALL }] } = await modules(['sim/World'])
after(() => server.close())

/** Runs the world and returns every position of the ball. */
async function roll(seconds) {
  const world = await World.create(), path = []
  for (let i = 0; i < seconds / STEP; i++) { world.step(); path.push({ ...world.ball.translation() }) }
  world.dispose()
  return path
}

test('the ball rolls along the table, off the edge and onto the floor', async () => {
  const path = await roll(4), edge = path.findIndex((p) => p.x > TABLE.width / 2)
  assert.ok(edge > 0, 'reaches the edge')
  for (const p of path.slice(0, edge)) assert.ok(Math.abs(p.y - TABLE.height - BALL) < 0.005, `on the table, not at ${p.y}`)
  assert.ok(Math.min(...path.map((p) => p.y)) > BALL - 0.01, 'never sinks into the floor')
  assert.ok(path.at(-1).y < 0.3, 'ends up near the floor')
})

test('the same start always gives the same result', async () => assert.deepEqual(await roll(4), await roll(4)))
