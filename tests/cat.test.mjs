import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { house, inHouse }, { STEP }, { LEAN, WALK, TROT }] } = await modules(['sim/World', 'sim/House', 'sim/Groups', 'sim/Cat'])
after(() => server.close())
const run = (world, seconds, each = () => {}) => { for (let i = 0; i < seconds / STEP; i++) { world.step(); if (each(i) === false) return } }

test('walks, trots and turns', async () => {
  const world = await World.create(), { cat } = world
  cat.place(-0.45, 0, 2.9, Math.PI)
  cat.want = { x: 0, z: -0.6 }; run(world, 1.5)
  assert.ok(Math.abs(cat.speed - WALK) < 0.02, `walks at ${cat.speed}`)
  cat.want = { x: 0, z: -1 }; run(world, 0.8)
  assert.ok(Math.abs(cat.speed - TROT) < 0.1, `trots at ${cat.speed}`)
  cat.want = { x: 0, z: 1 }; run(world, 1)
  assert.ok(Math.cos(cat.heading) > 0.95, 'has turned round')
})

test('stops at walls and never enters them', async () => {
  const world = await World.create(), { cat } = world
  for (let i = 0; i < 16; i++) {
    cat.place(-0.45, 0, 1.4, 0)
    const h = i * Math.PI / 8
    cat.want = { x: Math.sin(h), z: Math.cos(h) }
    run(world, 2.5, () => assert.ok(cat.x > -4.5 && cat.x < 4.5 && cat.z < 3.5 && cat.y > -0.01 && cat.y < 3, `at ${cat.x}, ${cat.y}, ${cat.z}`))
  }
})

test('walks up the stairs, and down again', async () => {
  const world = await World.create(), { cat } = world, up = house.floors[1]
  cat.place(0.52, 0, 2.95, Math.PI)
  cat.want = { x: 0, z: -1 }
  run(world, 5, () => cat.z > -0.6)
  assert.ok(Math.abs(cat.y - up) < 0.01, `got to ${cat.y}`)
  cat.want = { x: 0, z: 1 }
  run(world, 6, () => cat.z < 2.9)
  assert.ok(cat.y < 0.01, `came back to ${cat.y}`)
})

test('jumps on the stairs without going through them', async () => {
  const world = await World.create(), { cat } = world, { bottom, tread, steps, x: [x0, x1] } = house.stairs, slope = (z) => (bottom + tread - z) / tread * house.floors[1] / steps
  for (const step of [1, 3, 6, 9, 11]) for (let turn = 0; turn < 8; turn++) {
    const from = `from step ${step}, facing ${turn}`, z = bottom - step * tread
    cat.want = { x: 0, z: 0 }; cat.place(0.52, slope(z), z, turn * Math.PI / 4); run(world, 0.2)
    const { y, landing } = cat
    cat.jump()
    run(world, 1.8, () => { if (cat.x > x0 && cat.x < x1 && cat.z < bottom && cat.z > bottom - tread * (steps - 1)) assert.ok(cat.y > slope(cat.z) - 0.05, `went under, ${from}: ${cat.x}, ${cat.y}, ${cat.z}`) })
    if (landing) assert.ok(Math.hypot(cat.x - landing.x, cat.z - landing.z) < 0.15, `missed, ${from}`)
    if (turn === 4) assert.ok(cat.y > y + 0.2, `went from ${y} to ${cat.y}, ${from}`)
  }
})

test('stops at an edge and peers over it', async () => {
  const world = await World.create(), { cat } = world
  cat.place(1.5, 0.92, -3.15, 0)
  cat.want = { x: 0, z: 1 }
  let peered = 0
  run(world, 3, () => { assert.ok(cat.y > 0.9, 'fell off the counter'); if (cat.peering) peered += STEP; return peered < LEAN * 0.8 })
  assert.ok(peered, 'never peered')
  cat.want = { x: 0, z: 0 }; run(world, 2)
  assert.ok(cat.y > 0.9 && cat.mode === 'walk', 'went over without being pushed')
})

test('jumps down when you keep walking off the edge', async () => {
  const world = await World.create(), { cat } = world
  for (const id of ['counter_north', 'dining_table', 'kitchen_chair', 'sofa', 'coffee_table', 'living_seat', 'bed', 'trunk', 'desk', 'bath']) {
    const f = house.furniture.find((p) => p.id === id), floor = house.floors[house.rooms.find((r) => r.id === f.room).floor]
    const tops = house.models[f.model].solids.map(([x, y, z, , h]) => inHouse(id, x, y + h, z)).sort((a, b) => b.y - a.y), top = tops.find((p) => cat.standable(p.x, p.y, p.z) && p.y > floor + 0.3)
    assert.ok(top, `nowhere to stand on the ${id}`)
    const ways = [0, 1, 2, 3].filter((i) => {
      const h = i * Math.PI / 2
      cat.want = { x: 0, z: 0 }; cat.place(top.x, top.y, top.z, h); run(world, 0.1)
      cat.want = { x: Math.sin(h), z: Math.cos(h) }
      run(world, 7, () => cat.y > floor + 0.1 || cat.busy) // By way of a chair, perhaps.
      return cat.y < floor + 0.1
    })
    assert.ok(ways.length, `stuck on the ${id}`)
  }
})

test('jumps where it said it would', async () => {
  const world = await World.create(), { cat } = world
  cat.place(0.75, 0, -1.8, Math.PI)
  run(world, 0.2)
  const { landing } = cat
  assert.ok(landing && Math.abs(landing.y - 0.45) < 0.01, `found ${JSON.stringify(landing)}`)
  cat.jump(); run(world, 1.6)
  assert.ok(Math.hypot(cat.x - landing.x, cat.z - landing.z) < 0.08 && Math.abs(cat.y - 0.45) < 0.01, `landed at ${cat.x}, ${cat.y}, ${cat.z}`)
  const kinds = world.take().map((e) => e.type)
  assert.ok(kinds.includes('jump') && kinds.includes('land'))
})

test('paws a glass off the counter', async () => {
  const world = await World.create(), { cat } = world, glass = world.things.find((t) => t.name === 'glass' && t.home.at.x > 4)
  cat.place(glass.home.at.x + 0.28, 0.92, glass.home.at.z, -Math.PI / 2)
  run(world, 0.2)
  assert.equal(cat.does, 'nudge'); assert.equal(cat.target.id, glass.id)
  let taps = 0
  for (; taps < 10 && !glass.gone; taps++) { cat.paw(); run(world, 1.8) }
  assert.ok(glass.gone, `still there after ${taps} taps, at ${JSON.stringify(glass.body.translation())}`)
})

test('meowing at the empty bowl fills it, and eating empties it', async () => {
  const world = await World.create(), { cat } = world, { bowl } = world
  assert.equal(world.food, 0)
  cat.place(-2.75, 0.012, 1); cat.meow(); run(world, 2)
  assert.equal(world.food, 0, 'too far away')
  cat.place(bowl.x, 0, bowl.z - 0.35, 0); run(world, 0.2)
  assert.notEqual(cat.does, 'eat')
  cat.meow(); run(world, 1.4)
  assert.ok(world.food > 0.99); assert.equal(cat.does, 'eat')
  cat.paw(); run(world, 9)
  assert.ok(world.food < 0.01, `${world.food} left`); assert.equal(cat.mode, 'walk')
  assert.ok(world.take().filter((e) => e.type === 'bite').length >= 6)
})

test('curls up, tidies the house in its sleep, and wakes with a stretch', async () => {
  const world = await World.create(), { cat } = world
  const mess = [3, 8, 20, 31].map((i) => world.things[i])
  for (const [i, t] of mess.entries()) t.body.setTranslation({ x: 1.8 + i * 0.3, y: 1.4, z: -1.6 }, true)
  run(world, 3)
  assert.ok(mess.every((t) => world.astray(t)))
  const [x, y, z] = house.rests[0].at
  cat.place(x, y, z, 0); run(world, 0.2)
  assert.equal(cat.does, 'curl')
  cat.paw(); run(world, 3); assert.equal(cat.mode, 'sleep')
  run(world, 12)
  assert.deepEqual(world.things.filter((t) => world.astray(t)).map((t) => t.name), []); assert.equal(world.shards.length, 0)
  cat.paw(); cat.meow(); run(world, 0.5); assert.equal(cat.mode, 'sleep', 'only walking, jumping or a touch wakes it'); assert.equal(cat.meowing, 0)
  cat.want = { x: 0, z: 1 }; run(world, 0.1); assert.equal(cat.mode, 'wake')
  cat.want = { x: 0, z: 0 }; run(world, 3); assert.equal(cat.mode, 'walk')
  cat.place(x, y, z, 0); run(world, 0.2); cat.paw(); run(world, 3); assert.equal(cat.mode, 'sleep')
  cat.jump(); assert.equal(cat.mode, 'wake')
})
