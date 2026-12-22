import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ World, upright }, { kinds }, { STEP }] } = await modules(['sim/World', 'sim/Things', 'sim/Groups'])
after(() => server.close())

const TABLE = { edge: 3.275, top: 0.75, z: 1.4 } // the dining table's east side, over a rug
const COUNTER = { edge: -2.9, top: 0.92, x: 0.9 } // the kitchen counter's front, over tiles
const run = (world, seconds, each = () => {}) => { for (let i = 0; i < seconds / STEP; i++) { world.step(); if (each(i) === false) return } }
/** Clears the table, then stands one thing on it, 8 cm from the edge. */
function lay(world, name) {
  for (const t of world.things) if (Math.abs(t.home.at.y - TABLE.top) < 0.1 && t.home.at.x > 2 && t.home.at.z > 0) { t.body.setEnabled(false); t.gone = true }
  const t = world.things.find((t) => t.name === name && !t.gone) ?? world.things.find((t) => t.name === name), half = t.kind.size[0] / 2
  t.gone = false; t.body.setEnabled(true)
  t.body.setTranslation({ x: TABLE.edge - half - 0.08, y: TABLE.top + (t.kind.shape === 'ball' ? half : 0) + 0.001, z: TABLE.z }, true)
  t.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
  run(world, 0.7)
  return t
}

for (const name of Object.keys(kinds)) test(`${name}: slides as far as it should, teeters, then falls`, async () => {
  const world = await World.create(), t = lay(world, name), rolls = t.kind.shape === 'ball', from = t.body.translation().x, tips = []
  let taps = 0, down = false, slid
  while (!down && taps < 10) {
    world.tap(t, Math.PI / 2, t.body.worldCom()); taps++
    let rocked = 0
    run(world, 3.4, () => {
      if (t.teeter > rocked) rocked = t.teeter
      if (t.gone || t.body.translation().y < TABLE.top - 0.15) { down = true; return false }
    })
    slid ??= t.body.translation().x - from
    if (rocked) tips.push(rocked)
  }
  assert.ok(down, `still on the table after ${taps} taps`)
  assert.ok(taps <= 8, `${taps} taps`)
  if (rolls) return
  if (name !== 'mouse') assert.ok(Math.abs(slid - t.kind.slide) < 0.006, `the first tap moved it ${(slid * 100).toFixed(1)} cm, not ${t.kind.slide * 100}`)
  assert.ok(tips.length, 'never teetered')
  assert.ok(tips.every((s) => s > 0.4 && s < 1.5), `teetered for ${tips.map((s) => s.toFixed(2))} s`)
})

test('a glass breaks on tiles and survives a rug', async () => {
  const world = await World.create(), t = world.things.find((t) => t.name === 'glass')
  t.body.setTranslation({ x: COUNTER.x + 0.6, y: COUNTER.top, z: -2.6 }, true)
  run(world, 1.5)
  assert.ok(t.gone && world.shards.length >= 10, 'broke on tiles')
  assert.deepEqual(world.take().filter((e) => e.type === 'break').map((e) => e.thing), [t.id])
  const rug = world.things.find((o) => o.name === 'glass' && !o.gone)
  rug.body.setTranslation({ x: 3.6, y: 0.9, z: 1.42 }, true)
  run(world, 1.5)
  assert.ok(!rug.gone, 'survived the rug')
})

test('a toppled cereal box spills, once', async () => {
  const world = await World.create(), t = world.things.find((t) => t.name === 'cereal_box')
  t.body.applyTorqueImpulse({ x: 0.02, y: 0, z: 0 }, true)
  run(world, 3)
  assert.ok(upright(t.body.rotation()) < 0.5)
  assert.equal(world.take().filter((e) => e.type === 'spill' && e.spill === 'cereal').length, 1)
})

test('the ball from the landing bounces all the way down the stairs', async () => {
  const world = await World.create(), ball = world.things.find((t) => t.name === 'ball' && t.home.at.y > 2.7 && Math.abs(t.home.at.x - 0.5) < 0.01)
  world.tap(ball, 0, ball.body.translation())
  run(world, 12)
  assert.ok(ball.body.translation().y < 0.2, `ended at ${ball.body.translation().y}`)
})
