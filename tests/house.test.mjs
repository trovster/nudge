import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { explore } from './explore.mjs'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { house, solids, roomAt }, { kinds, shards }, { STEP }] } = await modules(['sim/World', 'sim/House', 'sim/Things', 'sim/Groups'])
after(() => server.close())
const run = (world, seconds, each = () => {}) => { for (let i = 0; i < seconds / STEP; i++) { world.step(); each(i) } }

test('everything in the table exists', () => {
  for (const f of house.furniture) assert.ok(house.models[f.model], f.model)
  for (const t of house.things) assert.ok(kinds[t.kind], t.kind)
  for (const [name, k] of Object.entries(kinds)) if (k.breaks) assert.equal(shards[name]?.length, k.shards, `${name}'s pieces`)
})

test('no furniture overlaps other furniture or the walls', () => {
  const all = solids(), inside = (s, x, y, z) => {
    const a = -s.turn * Math.PI / 180, dx = x - s.x, dz = z - s.z, lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a), slack = 0.012
    return Math.abs(lx) < s.w / 2 - slack && Math.abs(y - s.y) < s.h / 2 - slack && Math.abs(lz) < s.d / 2 - slack
  }
  const bad = new Set()
  for (const a of all) if (a.part === 'furniture') for (const b of all) {
    if (a.id === b.id || a === b) continue
    const c = Math.cos(a.turn * Math.PI / 180), s = Math.sin(a.turn * Math.PI / 180)
    for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) for (let k = -4; k <= 4; k++) {
      const x = i / 4 * (a.w / 2 - 0.002), y = j / 2 * (a.h / 2 - 0.002), z = k / 4 * (a.d / 2 - 0.002)
      if (inside(b, a.x + x * c + z * s, a.y + y, a.z - x * s + z * c)) bad.add(`${a.id} in ${b.id}`)
    }
  }
  assert.deepEqual([...bad], [])
})

test('nothing moves when the game starts', async () => {
  const world = await World.create()
  for (const [i, t] of house.things.entries()) {
    const { at } = world.things[i].home
    assert.ok(Math.hypot(at.x - t.at[0], at.z - t.at[2]) < 0.006, `${t.kind} ${i} slid while settling`)
    assert.ok(at.y - t.at[1] > -0.004, `${t.kind} ${i} sank or fell while settling`)
  }
  run(world, 5)
  assert.deepEqual(world.things.filter((t) => world.astray(t)).map((t) => `${t.id} ${t.name}`), [])
  assert.deepEqual(world.take(), [])
})

test('the cat can walk to every room', async () => {
  const world = await World.create(), { at: [x, y, z] } = house.start
  const { all } = explore(world, { x, y: world.cat.ground(x, z, y).y, z }, { headings: 0 }), rooms = {}
  for (const p of all) { const r = roomAt(p.x, p.y, p.z); rooms[r] = (rooms[r] ?? 0) + 1 }
  for (const r of house.rooms) assert.ok(rooms[r.id] > 20, `${r.id}: ${rooms[r.id] ?? 0} places`)
})

test('every place to sleep is somewhere the cat fits', async () => {
  const world = await World.create()
  for (const r of house.rests) {
    const g = world.cat.ground(r.at[0], r.at[2], r.at[1], 0.05, 0.1)
    assert.ok(g && Math.abs(g.y - r.at[1]) < 0.03, `${r.at}: the surface is at ${g?.y}`)
    assert.ok(world.cat.standable(r.at[0], g.y, r.at[2]), `${r.at} is blocked`)
  }
})
