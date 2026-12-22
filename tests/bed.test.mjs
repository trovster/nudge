import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { house, inHouse }, { STEP }] } = await modules(['sim/World', 'sim/House', 'sim/Groups'])
after(() => server.close())
/** Leaves the cat alone somewhere until it wants to sleep. */
async function tired(x, y, z) {
  const world = await World.create(), { cat } = world
  cat.place(x, y, z, 1)
  for (let i = 0; i < 0.5 / STEP; i++) world.step()
  cat.doze()
  return world
}
const until = (world, done, seconds = 45) => { for (let i = 0; i < seconds / STEP && !done(world.cat); i++) world.step(); return done(world.cat) }
const here = ({ x, y, z }) => house.rests.findIndex((r) => Math.hypot(r.at[0] - x, r.at[2] - z) < 0.1 && Math.abs(r.at[1] - y) < 0.05)
const on = (id, x, y, z) => { const p = inHouse(id, x, y, z); return [p.x, p.y, p.z] }

// Through doors, down from the counter, out of the bath.
const places = { 'the start': house.start.at, hall: [-0.7, 0, 2.8], 'the far end of the kitchen': [3.8, 0, 0.55], 'the counter': on('counter_north', 0, 0.92, 0), 'the bath': [-3.6, 2.89, -3.12], landing: [0.05, 2.75, -1.7], study: [3.8, 2.75, -0.2] }
for (const [name, at] of Object.entries(places)) test(`left alone, it goes to bed by itself from ${name}`, async () => {
  const world = await tired(...at), { cat } = world, moved = () => world.things.filter((t) => t.home.at.y % house.floors[1] > 0.2 && world.astray(t)).length
  assert.ok(until(world, (c) => c.mode === 'sleep'), `${cat.mode} at ${cat.x.toFixed(2)}, ${cat.y.toFixed(2)}, ${cat.z.toFixed(2)}`)
  assert.ok(here(cat) >= 0, `asleep at ${cat.x.toFixed(2)}, ${cat.y.toFixed(2)}, ${cat.z.toFixed(2)}, which isn't a bed`)
  assert.equal(moved(), 0, 'it knocked something off on the way')
})

test('it picks the bed with the shortest way to it, not the one through the wall', async () => {
  // By the kitchen door the sofa is nearest, but behind the wall. By the sideboard it's the sunny patch, past the dining chairs.
  for (const [x, z, bed] of [[0, -0.8, [-1.42, 0.42, -3.1]], [1.5, 0.5, [3.4, 0, 2.7]]]) {
    const world = await tired(x, 0, z)
    assert.ok(until(world, (c) => c.mode === 'sleep'))
    assert.deepEqual(house.rests[here(world.cat)]?.at, bed)
  }
})

test('whatever you ask for stops it going to bed', async () => {
  const asks = { walk: (c) => { c.want = { x: 1, z: 0 } }, jump: (c) => c.jump(), paw: (c) => c.paw(), meow: (c) => c.meow() }
  for (const [name, ask] of Object.entries(asks)) {
    const world = await tired(3.8, 0, 0.55), { cat } = world
    assert.ok(until(world, (c) => c.speed > 0.3), 'it never set off')
    ask(cat); world.step()
    assert.equal(cat.dozing, false, name)
    cat.want = { x: 0, z: 0 }
    assert.ok(!until(world, (c) => c.mode === 'curl', 6), `${name}: it went anyway`)
  }
})

test('with no way to a bed, it sleeps where it is', async () => {
  const world = await World.create(), { cat } = world
  cat.place(...house.start.at); world.step()
  cat.standable = () => false; cat.findLanding = () => undefined
  cat.doze()
  assert.ok(until(world, (c) => c.mode === 'sleep', 10))
})
