import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url))
const kinds = JSON.parse(read('src/sim/things.json'))
const shards = JSON.parse(read('src/sim/shards.json'))
const bytes = read('public/assets/models/things.glb')
const length = bytes.readUInt32LE(12)
const gltf = JSON.parse(bytes.subarray(20, 20 + length))

// Keep the compressed geometry and its real node transforms. Node has no image decoder.
async function load() {
  const { images, textures, samplers, ...model } = structuredClone(gltf)
  model.materials = model.materials.map(({ name }) => ({ name }))
  const json = Buffer.from(JSON.stringify(model))
  const padding = Buffer.alloc((4 - json.length % 4) % 4, 32)
  const glb = Buffer.concat([bytes.subarray(0, 20), json, padding, bytes.subarray(20 + length)])
  glb.writeUInt32LE(glb.length, 8)
  glb.writeUInt32LE(json.length + padding.length, 12)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
  scene.updateMatrixWorld(true)
  return scene
}

const scene = await load()
const bounds = (node) => new Box3().setFromObject(node, true)
const size = (box) => box.getSize(new Vector3()).toArray()
const center = (box) => box.getCenter(new Vector3()).toArray()
const shardName = (kind, i) => kind + '_shard_' + String(i).padStart(2, '0')
function near(actual, expected, tolerance = 0.003) {
  assert.equal(actual.length, expected.length)
  actual.forEach((x, i) => assert.ok(Math.abs(x - expected[i]) <= tolerance,
    `axis ${i} measured ${x}, expected ${expected[i]} ± ${tolerance} m`))
}

function measure(node, limit) {
  let triangles = 0
  const materials = new Set()
  node.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    assert.equal(g.attributes.uv?.count, g.attributes.position.count)
    assert.equal(g.attributes.normal?.count, g.attributes.position.count)
    triangles += (g.index ?? g.attributes.position).count / 3
    materials.add(o.material.name)
  })
  assert.ok(triangles > 0 && triangles <= limit, `${node.name} has ${triangles} triangles`)
  assert.ok(materials.size <= 3, [...materials].join(', '))
  return materials
}

// A broken wall must close around the cut. Weld only by position here, since
// UV seams and sharp normals give the same corner several vertex indices.
function checkClosed(piece) {
  const edges = new Map()
  piece.traverse((o) => {
    if (!o.isMesh) return
    const { index, attributes: { position } } = o.geometry
    const keys = Array.from({ length: position.count }, (_, i) =>
      [position.getX(i), position.getY(i), position.getZ(i)].join(','))
    for (let i = 0; i < index.count; i += 3) {
      const tri = [0, 1, 2].map((j) => keys[index.getX(i + j)])
      for (let j = 0; j < 3; ++j) {
        const edge = [tri[j], tri[(j + 1) % 3]].sort().join('/')
        edges.set(edge, (edges.get(edge) ?? 0) + 1)
      }
    }
  })
  for (const count of edges.values()) assert.equal(count, 2, piece.name + ' has an open or non-manifold edge')
}

test('compressed still life fits the budget and contains exactly the requested roots', () => {
  assert.ok(bytes.length <= 4_000_000, `${bytes.length} bytes`)
  assert.ok([2, 3].includes(gltf.images.length))
  assert.ok(!gltf.cameras && !gltf.animations && !gltf.extensions?.KHR_lights_punctual)
  const names = Object.entries(kinds).flatMap(([k, { shards = 0 }]) =>
    ['thing_' + k, ...Array.from({ length: shards }, (_, i) => shardName(k, i))])
  assert.deepEqual(scene.children.map((o) => o.name).sort(), names.sort())
  assert.deepEqual(Object.keys(shards).sort(), Object.keys(kinds).filter((k) => kinds[k].shards).sort())
})

const special = {
  glass: ['glass_'], water_glass: ['glass_', 'liquid_water'], mug: ['liquid_tea'],
  cereal_bowl: ['liquid_milk'], snow_globe: ['glass_'], perfume: ['glass_'],
  bottle: ['glass_'], candle: ['glass_'], lamp: ['shade'], book: ['cover'], book_tall: ['cover'],
}
for (const [kind, def] of Object.entries(kinds)) {
  test(kind + ' fits its collider and render budget', () => {
    const node = scene.getObjectByName('thing_' + kind)
    assert.ok(node)
    near(node.position.toArray(), [0, 0, 0], 1e-6)
    const materials = measure(node, ['vase', 'plant', 'cactus'].includes(kind) ? 3000 : 1500)
    for (const role of special[kind] ?? [])
      assert.ok([...materials].some((m) => role.endsWith('_') ? m.startsWith(role) : m === role), role)

    const [w, h, d] = def.size
    const all = bounds(node)
    const cylinderExtra = { mug: 0.03, teapot: 0.05 }[kind]
    const body = def.over || cylinderExtra ? bounds(node.getObjectByName(kind + '_body')) : all
    near(size(body), def.size)
    near(center(body), [0, def.shape === 'ball' ? 0 : h / 2, 0])
    const foot = def.shape === 'ball' ? -h / 2 : 0
    near([all.min.y, all.max.y], [foot, foot + h + (def.over ?? 0)])
    if (cylinderExtra) {
      assert.ok(all.max.x > w / 2 + .01 && all.max.x <= w / 2 + cylinderExtra)
      assert.ok(all.min.x >= -w / 2 - (kind === 'teapot' ? cylinderExtra : 0) - 1e-5)
      near([all.min.z, all.max.z], [-d / 2, d / 2])
    }
    if (kind === 'box') near([all.max.y], [.34], 0.0001)
    if (kind === 'lamp') {
      const shade = new Box3()
      node.traverse((o) => { if (o.material?.name === 'shade') shade.expandByObject(o, true) })
      near(size(shade), [.22, .16, .22])
      near([shade.min.y], [.24])
    }
  })

  if (def.shards) test(kind + ' fragments are centred and match the physics table', () => {
    assert.equal(shards[kind].length, def.shards)
    shards[kind].forEach((entry, i) => {
      const piece = scene.getObjectByName(shardName(kind, i))
      assert.ok(piece)
      measure(piece, 60)
      checkClosed(piece)
      const box = bounds(piece)
      near([...center(box), ...size(box)], entry, 0.00001)
      near(piece.position.toArray(), entry.slice(0, 3), 0.00001)
      assert.ok(size(box).every((x) => x > 0))
    })
  })
}
