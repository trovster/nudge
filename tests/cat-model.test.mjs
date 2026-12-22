import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const bytes = readFileSync(new URL('../public/assets/models/cat.glb', import.meta.url))
const end = 20 + bytes.readUInt32LE(12)
const json = JSON.parse(bytes.subarray(20, end))
const bin = bytes.subarray(end)

// Keep names and binary views intact but skip image decoding, as in dogs.test.mjs.
async function load() {
  const { images, textures, samplers, ...bare } = structuredClone(json)
  bare.materials = bare.materials.map(({ name }) => ({ name }))
  for (const k of ['extensionsUsed', 'extensionsRequired'])
    bare[k] = bare[k]?.filter(e => !e.includes('texture'))
  const text = Buffer.from(JSON.stringify(bare))
  const padded = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)])
  const head = Buffer.from(bytes.subarray(0, 20))
  head.writeUInt32LE(20 + padded.length + bin.length, 8)
  head.writeUInt32LE(padded.length, 12)
  const data = Buffer.concat([head, padded, bin])
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
}

const { scene, animations } = await load()
const meshes = []
scene.traverse(o => { if (o.isMesh) meshes.push(o) })
const byMaterial = name => meshes.filter(o => o.material.name === name)
const [coat] = byMaterial('coat')
const bones = new Map(coat.skeleton.bones.map(b => [b.name, b]))
const at = key => bones.get(key).getWorldPosition(new Vector3())
const legs = ['hind_l', 'front_l', 'hind_r', 'front_r']
const parents = { root: null }
function chain(parent, ...names) {
  for (const name of names) {
    parents[name] = parent
    parent = name
  }
}
const numbered = (name, n) => Array.from({ length: n }, (_, i) => name + '_' + (i + 1))
chain('root', 'pelvis', ...numbered('spine', 3), 'chest', 'neck_1', 'neck_2', 'head', 'jaw', 'tongue')
chain('pelvis', ...numbered('tail', 8))
for (const side of ['l', 'r']) {
  chain('head', 'eye_' + side)
  chain('head', ...numbered('ear_' + side, 2))
}
for (const leg of legs) chain(leg.startsWith('hind') ? 'pelvis' : 'chest', ...numbered(leg, 4))

const durations = {
  idle: 4, sit: 4, walk: 0.8, trot: 0.44, jump_ready: 0.35, jump_up: 0.5, land_light: 0.4,
  drop_ready: 0.35, drop: 0.4, land_heavy: 0.6, paw_l: 0.6, paw_r: 0.6, eat: 1.6,
  meow: 1, peer: 3, curl: 2.4, sleep: 5, wake: 3,
}
const loops = ['idle', 'sit', 'walk', 'trot', 'eat', 'peer', 'sleep']
const tracks = new Map(animations.map(c => [c.name, c.tracks.map(track => {
  const [name, prop] = track.name.split('.')
  return { name, prop, sample: track.createInterpolant() }
})]))
// Sample the actual decoded tracks including the last frame, without mixer wrap.
function pose(name, time = 0) {
  for (const { name: key, prop, sample } of tracks.get(name))
    bones.get(key)[prop].fromArray(sample.evaluate(time))
  scene.updateMatrixWorld(true)
}
function near(actual, expected, eps, why) {
  assert(Math.abs(actual - expected) <= eps, `${why} got ${actual}, expected ${expected} ± ${eps}`)
}
function point(mesh, i) {
  return mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)
}

test('Rodger has one skeleton, the bind pose and all 41 named joints', () => {
  for (const skin of json.skins) assert.deepEqual(skin.joints, json.skins[0].joints)
  assert.equal(json.skins[0].joints.length, 41)
  assert.deepEqual([...bones.keys()].sort(), Object.keys(parents).sort())
  for (const [name, parent] of Object.entries(parents)) {
    const bone = bones.get(name)
    assert(bone.isBone)
    assert.equal(bone.parent.isBone ? bone.parent.name : null, parent, name)
  }
  scene.updateMatrixWorld(true)
  assert(at('head').z > at('pelvis').z && at('eye_l').x > at('eye_r').x)
  near(at('root').length(), 0, 1e-5, 'origin')
  const nose = byMaterial('nose')[0]
  const tip = Math.max(...Array.from({ length: nose.geometry.attributes.position.count }, (_, i) => point(nose, i).z))
  const floor = [1, 1, 1, 1]
  let shoulder = 0, rump = Infinity
  for (let i = 0; i < coat.geometry.attributes.position.count; i++) {
    const { x, y, z } = point(coat, i)
    if (z > 0.06 && z < 0.13) shoulder = Math.max(shoulder, y)
    const joint = coat.skeleton.bones[coat.geometry.attributes.skinIndex.getX(i)]
    if (!joint.name.startsWith('tail_')) rump = Math.min(rump, z)
    const j = (x > 0 ? 0 : 2) + (z > 0 ? 1 : 0)
    floor[j] = Math.min(floor[j], y)
  }
  for (const y of floor) near(y, 0, 0.002, 'sole')
  near(shoulder, 0.25, 0.012, 'shoulder')
  near(tip - rump, 0.46, 0.018, 'nose to rump')
  const tail = numbered('tail', 8).map(at)
  near(tail.slice(1).reduce((sum, v, i) => sum + v.distanceTo(tail[i]), 0) * 8 / 7, 0.28, 0.01, 'tail')
})

test('texel density stays within 30% of the median on the standing cat', () => {
  pose('idle')
  const { index, attributes: { uv } } = coat.geometry
  const vertices = Array.from({ length: uv.count }, (_, i) => point(coat, i))
  const density = []
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(j => index.getX(i + j))
    const uvArea = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a))
      - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)))
    const area = vertices[b].clone().sub(vertices[a]).cross(vertices[c].clone().sub(vertices[a])).length()
    density.push(Math.sqrt(uvArea / area))
  }
  density.sort((a, b) => a - b)
  const median = density[Math.floor(density.length / 2)]
  assert(density[0] >= median * 0.7 && density.at(-1) <= median * 1.3)
})

test('mobile budget, six materials, 2K WebP textures and ordered face shapes', () => {
  const triangles = meshes.reduce((sum, o) => sum + o.geometry.index.count / 3, 0)
  assert(triangles >= 25000 && triangles <= 40000, String(triangles))
  assert(bytes.length <= 5_000_000, String(bytes.length))
  assert.deepEqual(json.materials.map(m => m.name).sort(), ['coat', 'eye', 'mouth', 'nose', 'paw', 'whisker'])
  assert.equal(byMaterial('coat').length, 1)
  assert.equal(byMaterial('eye').length, 2)
  assert.deepEqual(coat.morphTargetDictionary, { blink: 0, soft: 1 })
  const mat = json.materials.find(m => m.name === 'coat')
  const pbr = mat.pbrMetallicRoughness
  for (const texture of [pbr.baseColorTexture, mat.normalTexture, pbr.metallicRoughnessTexture]) {
    const img = json.images[json.textures[texture.index].extensions.EXT_texture_webp.source]
    assert.equal(img.mimeType, 'image/webp')
    const offset = 8 + (json.bufferViews[img.bufferView].byteOffset ?? 0)
    const tag = bin.toString('ascii', offset + 12, offset + 16)
    const dims = tag === 'VP8X'
      ? [24, 27].map(k => bin.readUIntLE(offset + k, 3) + 1)
      : [26, 28].map(k => bin.readUInt16LE(offset + k) & 16383)
    assert.deepEqual(dims, [2048, 2048])
  }
})

test('normalised skinning, rigid eye globes and tangent groom in GLB space', () => {
  for (const mesh of meshes) {
    const { skinWeight: w, skinIndex: j } = mesh.geometry.attributes
    assert.equal(w.itemSize, 4)
    const ids = new Set()
    for (let i = 0; i < w.count; i++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        const value = w.getComponent(i, k)
        assert(value >= 0 && value <= 1)
        sum += value
        if (value > 0) ids.add(mesh.skeleton.bones[j.getComponent(i, k)].name)
      }
      near(sum, 1, 0.005, 'skin weight sum')
    }
    if (mesh.material.name === 'eye') {
      assert.equal(ids.size, 1)
      assert.match([...ids][0], /^eye_[lr]$/)
    }
  }
  const { _length: len, _comb: comb, position, normal, uv, uv1 } = coat.geometry.attributes
  assert.equal(len.itemSize, 1)
  assert.equal(comb.itemSize, 3)
  assert.equal(uv.count, position.count)
  assert.equal(uv1, undefined)
  let shortest = 1, longest = 0
  for (let i = 0; i < position.count; i++) {
    const l = len.getX(i), v = new Vector3().fromBufferAttribute(comb, i)
    assert(l >= 0 && l <= 1 && v.length() <= 1)
    near(v.dot(new Vector3().fromBufferAttribute(normal, i)), 0, 0.01, 'tangential comb')
    const bone = coat.skeleton.bones[coat.geometry.attributes.skinIndex.getX(i)].name
    if (bone.startsWith('tail_')) {
      near(l * 30, 22.5, 2.5, 'tail fur')
      near(v.length(), 0.5, 0.05, 'tail lay')
    }
    if (bone.startsWith('ear_')) near(l * 30, 4, 0.5, 'ear fur')
    if (/^(front|hind)_[lr]_4$/.test(bone)) near(l * 30, 2.5, 1, 'paw fur')
    shortest = Math.min(shortest, l)
    longest = Math.max(longest, l)
  }
  near(shortest, 0, 0.001, 'bare lips')
  near(longest * 30, 22.5, 2.5, 'long guard hairs')
})


test('18 timed clips key the same bones, leaving root and facial shapes alone', () => {
  assert.deepEqual(animations.map(c => c.name).sort(), Object.keys(durations).sort())
  const reference = animations[0].tracks.map(t => t.name).sort()
  for (const clip of animations) {
    near(clip.duration, durations[clip.name], 1e-6, clip.name)
    assert.deepEqual(clip.tracks.map(t => t.name).sort(), reference)
    for (const track of clip.tracks) {
      const [key, property] = track.name.split('.')
      assert(bones.has(key) && key !== 'root' && ['position', 'quaternion', 'scale'].includes(property))
      assert(track.values.every(Number.isFinite))
      assert.equal(track.times[0], 0)
      near(track.times.at(-1), clip.duration, 1e-6, track.name)
    }
  }
})

test('loops close and actions blend at the specified poses', () => {
  function match(from, to, targetTime = 0) {
    pose(from, durations[from])
    const expected = [...bones.values()].map(b => b.matrixWorld.clone())
    pose(to, targetTime)
    let i = 0
    for (const [name, b] of bones) {
      const elements = expected[i++].elements
      b.matrixWorld.elements.forEach((v, k) => near(v, elements[k], 0.00015, `${from} → ${to}, ${name}`))
    }
  }
  for (const name of loops) match(name, name)
  for (const path of [
    ['idle', 'jump_ready', 'jump_up', 'land_light', 'idle'],
    ['idle', 'drop_ready', 'drop', 'land_heavy', 'idle'],
    ['idle', 'curl', 'sleep', 'wake', 'idle'],
    ...['paw_l', 'paw_r', 'meow'].map(n => ['idle', n, 'idle']),
  ]) for (let i = 1; i < path.length; i++) match(path[i - 1], path[i])
})

test('both taps peak at 0.2 s and sleep fits within 25 cm', () => {
  for (const side of ['l', 'r']) {
    const paw = 'front_' + side + '_4'
    pose('idle')
    const origin = at(paw)
    pose('paw_' + side, 0.2)
    const delta = at(paw).sub(origin)
    near(delta.z, 0.12, 0.005, paw)
    near(delta.y, 0.08, 0.005, paw)
  }
  for (const t of [0, 1.25, 3.25, 3.75]) {
    pose('sleep', t)
    let radius = 0, low = 1
    for (const mesh of meshes) for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const { x, y, z } = point(mesh, i)
      radius = Math.max(radius, Math.hypot(x, z))
      if (mesh === coat) low = Math.min(low, y)
    }
    assert(radius <= 0.25, `sleep radius ${radius}`)
    near(low, 0, 0.008, 'sleep ground')
  }
})

// Follow the vertices of the actual pads, including any residual skinning error.
for (const [name, speed, duty, offsets] of [
  ['walk', 0.55, 0.65, [0, 0.25, 0.5, 0.75]],
  ['trot', 1.5, 0.414, [0, 0.5, 0.5, 0]],
]) test(`${name} stance duration, paw contacts, footfall order and ground speed`, () => {
  const [pads] = byMaterial('paw')
  const duration = durations[name]
  const feet = legs.map(leg => {
    const vertices = []
    const attr = pads.geometry.attributes.skinIndex
    for (let i = 0; i < attr.count; i++)
      if (pads.skeleton.bones[attr.getX(i)].name === leg + '_4') vertices.push(i)
    assert(vertices.length > 0)
    return vertices
  })
  const samples = 200
  const paths = feet.map(() => [])
  for (let i = 0; i < samples; i++) {
    pose(name, duration * i / samples)
    feet.forEach((indices, j) => {
      const center = new Vector3()
      let low = Infinity
      for (const k of indices) {
        const v = point(pads, k)
        center.add(v)
        low = Math.min(low, v.y)
      }
      center.divideScalar(indices.length)
      center.y = low
      paths[j].push(center)
      assert(low >= -0.008, `${name} ${legs[j]} sinks at ${i} to ${low}`)
    })
  }
  const landings = []
  paths.forEach((path, j) => {
    const start = offsets[j] * samples
    const origin = path[start]
    const contacts = path.map(p => p.y < 0.002)
    const touchdown = contacts.findIndex((v, i) => v && !contacts[(i + samples - 1) % samples])
    assert(touchdown >= 0, legs[j])
    const phase = ((touchdown / samples + 0.1) % 1) - 0.1
    near(phase, offsets[j], 0.05, legs[j])
    near(contacts.filter(Boolean).length / samples, duty, 0.07, legs[j])
    landings.push([phase, legs[j]])
    for (let i = 0; i <= duty * samples; i++) {
      const p = path[(start + i) % samples]
      near(p.y, 0, 0.008, `${legs[j]} height ${i}`)
      near(p.x, origin.x, 0.001, `${legs[j]} lateral slide ${i}`)
      near(p.z, origin.z - speed * duration * i / samples, 0.001, `${legs[j]} stride ${i}`)
    }
  })
  if (name === 'walk') {
    assert.deepEqual(landings.sort((a, b) => a[0] - b[0]).map(l => l[1]), legs)
    for (const j of [0, 2]) {
      const hind = paths[j][samples * offsets[j]], front = paths[j + 1][samples * offsets[j + 1]]
      near(front.z - hind.z, speed * duration * 0.75, 0.002, 'direct register')
      near(front.x, hind.x, 0.002, 'same paw print')
    }
  }
})


// Exact half-plane tests in integer UV space. A shared edge is allowed.
test('the coat atlas has unique, consistently oriented UVs', () => {
  const { index, attributes: { uv } } = coat.geometry
  const grid = new Map()
  function separates(a, b) {
    return a.some(([x, y], j) => {
      const [u, v] = a[(j + 1) % 3]
      return b.every(([s, t]) => (u - x) * (t - y) >= (v - y) * (s - x))
    })
  }
  for (let i = 0; i < index.count; i += 3) {
    const tri = [0, 1, 2].map(j => {
      const k = index.getX(i + j)
      return [Math.round(uv.getX(k) * 65535), Math.round(uv.getY(k) * 65535)]
    })
    const [[x, y], [u, v], [s, t]] = tri
    assert((u - x) * (t - y) < (v - y) * (s - x), `folded UV triangle ${i / 3}`)
    for (let a = Math.min(x, u, s) >> 9; a <= Math.max(x, u, s) >> 9; a++) {
      for (let b = Math.min(y, v, t) >> 9; b <= Math.max(y, v, t) >> 9; b++) {
        const cell = a * 128 + b
        if (!grid.has(cell)) grid.set(cell, [])
        const list = grid.get(cell)
        for (const other of list)
          assert(separates(tri, other) || separates(other, tri), `overlap at UV triangle ${i / 3}`)
        list.push(tri)
      }
    }
  }
})
