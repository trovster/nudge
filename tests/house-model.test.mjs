import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Matrix4, Ray, Vector3 } from 'three'

const house = JSON.parse(readFileSync(new URL('../src/sim/house.json', import.meta.url)))
const file = name => new URL('../public/assets/models/' + name, import.meta.url)
const bytes = readFileSync(file('house.glb'))
await MeshoptDecoder.ready
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).readBinary(bytes)
const root = doc.getRoot()
const nodes = new Map(root.listNodes().map(n => [n.getName(), n]))
const tolerance = 0.02
const totals = {}
let lights = 0

function points(node, f, floor) {
  const transform = new Matrix4().makeRotationY(-f.turn * Math.PI / 180)
    .multiply(new Matrix4().makeTranslation(-f.at[0], -floor - f.at[1], -f.at[2]))
    .multiply(new Matrix4().fromArray(node.getWorldMatrix()))
  const vertices = []
  for (const p of node.getMesh().listPrimitives()) {
    const a = p.getAttribute('POSITION')
    for (let i = 0; i < a.getCount(); i++) {
      vertices.push(new Vector3().fromArray(a.getElement(i, [])).applyMatrix4(transform).toArray())
    }
  }
  return vertices
}

// Intersect actual triangles too. An uncut top can span the whole sink
// without a single vertex inside the hole.
function surface(node, vertices, x, z, from = 4) {
  const ray = new Ray(new Vector3(x, from, z), new Vector3(0, -1, 0))
  const hit = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3()
  let top = -Infinity, start = 0
  for (const primitive of node.getMesh().listPrimitives()) {
    const indices = primitive.getIndices().getArray()
    for (let i = 0; i < indices.length; i += 3) {
      a.fromArray(vertices[start + indices[i]])
      b.fromArray(vertices[start + indices[i + 1]])
      c.fromArray(vertices[start + indices[i + 2]])
      if (ray.intersectTriangle(a, b, c, false, hit)) top = Math.max(top, hit.y)
    }
    start += primitive.getAttribute('POSITION').getCount()
  }
  return top
}

function bounds(vertices, [x, y, z, w, h, d], label) {
  const lo = [x - w / 2, y, z - d / 2], hi = [x + w / 2, y + h, z + d / 2]
  const local = vertices.filter(p => p.every((v, i) => v >= lo[i] - tolerance && v <= hi[i] + tolerance))
  for (let i = 0; i < 3; i++) {
    for (const limit of [lo[i], hi[i]]) {
      assert(local.some(p => Math.abs(p[i] - limit) <= tolerance), label + ' missing ' + 'xyz'[i] + '=' + limit)
    }
  }
}

for (const room of house.rooms) {
  const id = room.id
  test(id + ' shell, UVs, materials and baked light', t => {
    const group = nodes.get('room_' + id)
    assert(group, id)
    const children = group.listChildren()
    assert(children.some(n => n.getName() === 'shell_' + id))
    const materials = new Set()
    let tris = 0
    for (const n of children) {
      for (const p of n.getMesh().listPrimitives()) {
        materials.add(p.getMaterial().getName())
        const uv = p.getAttribute('TEXCOORD_1')
        assert(p.getAttribute('TEXCOORD_0') && uv, n.getName())
        assert.equal(uv.getCount(), p.getAttribute('POSITION').getCount())
        assert(uv.getMinNormalized([]).every(v => v >= 0))
        assert(uv.getMaxNormalized([]).every(v => v <= 1))
        tris += p.getIndices().getCount() / 3
      }
    }
    totals[id] = { tris, calls: materials.size }
    t.diagnostic(tris + ' triangles, ' + materials.size + ' materials')
    assert(materials.size <= 20)
    if (id === 'kitchen') assert(tris <= 130000)
    const map = readFileSync(file('light_' + id + '.webp'))
    lights += map.length
    assert.equal(map.toString('ascii', 8, 16), 'WEBPVP8 ')
    const res = ['bathroom', 'landing', 'hall'].includes(id) ? 1024 : 2048
    assert.equal(map.readUInt16LE(26) & 0x3fff, res)
    assert.equal(map.readUInt16LE(28) & 0x3fff, res)
    assert(map.length > 2000)
  })

  for (const f of house.furniture.filter(f => f.room === id)) {
    const n = nodes.get(f.id)
    if (!n && id !== 'kitchen') continue
    test(f.id + ' in model space', () => {
      assert(n && nodes.get('room_' + id).listChildren().includes(n))
      const model = house.models[f.model]
      const [w, h, d] = model.size
      const verts = points(n, f, house.floors[room.floor])
      bounds(verts, [0, 0, 0, w, h, d], f.id)
      for (const solid of model.solids) bounds(verts, solid, f.id + ' solid ' + solid)
      for (const [x, y, z] of verts) {
        // The tap is fixed trim above the sink. Only the pot is solid.
        if (f.model === 'counter_north' && y > h && Math.abs(x - .075) < .2 && z >= -.3 && z < 0 && y < 1.2) continue
        if (f.model === 'floor_plant' && y > h && y <= h + 1.2) continue
        assert(Math.abs(x) <= w / 2 + tolerance && y >= -tolerance && y <= h + tolerance &&
          Math.abs(z) <= d / 2 + tolerance, f.id + ' outside size at ' + [x, y, z])
      }
      if (f.model === 'counter_north') {
        for (const x of [-.12, .075, .27]) {
          for (const z of [-.13, .08, .15]) assert(Math.abs(surface(n, verts, x, z, .94) - .74) < tolerance)
        }
        for (const x of [-2.2, -1.2, -.23, .38, 1.9]) assert(Math.abs(surface(n, verts, x, 0) - .92) < tolerance)
      }
      if (['chair', 'dining_table', 'shelf_good', 'counter_east'].includes(f.model)) {
        const solid = model.solids[0]
        assert(Math.abs(surface(n, verts, 0, 0) - solid[1] - solid[4]) < tolerance)
      }
      if (f.model === 'bowls') {
        assert(surface(n, verts, -.12, 0) < .03)
        assert(surface(n, verts, .13, 0) > .04)
      }
    })
  }
}

test('house and visible room budgets', t => {
  const triangles = Object.values(totals).reduce((sum, r) => sum + r.tris, 0)
  t.diagnostic(triangles + ' triangles, ' + bytes.length + ' bytes, ' + lights + ' bytes of light')
  assert(triangles <= 600000)
  assert(bytes.length <= 16 * 1024 ** 2)
  assert(lights <= 4 * 1024 ** 2)
  for (const room of house.rooms) {
    const view = [room.id, ...room.sees].map(id => totals[id])
    assert(view.reduce((n, r) => n + r.tris, 0) <= 250000, room.id)
    assert(view.reduce((n, r) => n + r.calls, 0) <= 150, room.id)
  }
})

test('stair noses and landing handrail follow the physics table', () => {
  const { steps, bottom, tread, x, rail } = house.stairs
  const hall = points(nodes.get('shell_hall'), { turn: 0, at: [0, 0, 0] }, 0)
  const landing = points(nodes.get('shell_landing'), { turn: 0, at: [0, 0, 0] }, house.floors[1])
  for (let i = 0; i < steps; i++) {
    const z = bottom - i * tread, y = (i + 1) * house.floors[1] / steps
    assert(hall.some(([a, b, c]) => a >= x[0] - .001 && a <= x[1] + .001 &&
      Math.abs(b - y) < .008 && Math.abs(c - z) < .017), 'stair ' + i)
  }
  const [left, north, right, south] = house.well
  for (const [x, z] of [[left, north], [left, south], [right, south]]) {
    assert(landing.some(([a, b, c]) => Math.abs(a - x) < .005 &&
      Math.abs(b - rail) < .005 && Math.abs(c - z) < .005))
  }
})

test('shared material library and unlit garden', () => {
  assert.equal(root.listCameras().length, 0)
  assert.equal(root.listAnimations().length, 0)
  for (const m of root.listMaterials()) {
    const name = m.getName()
    const texture = m.getBaseColorTexture()
    assert.equal(texture.getMimeType(), 'image/webp')
    if (name === 'outside') assert(m.getExtension('KHR_materials_unlit'))
    else {
      assert(m.getNormalTexture() && m.getMetallicRoughnessTexture(), name)
      for (const map of [texture, m.getNormalTexture(), m.getMetallicRoughnessTexture()]) {
        assert.equal(map.getMimeType(), 'image/webp')
        const most = name === 'atlas' ? 2048 : 1024, [width, height] = map.getSize()
        assert(width === height && width <= most, name)
      }
    }
  }
  // A phone keeps them all in memory at once, uncompressed.
  const memory = root.listTextures().reduce((all, t) => all + t.getSize()[0] * t.getSize()[1] * 4 * 4 / 3, 0)
  assert(memory < 200 * 1024 ** 2, `${Math.round(memory / 1024 ** 2)} MB of textures`)
})
