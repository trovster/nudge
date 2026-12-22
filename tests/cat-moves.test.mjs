import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { AnimationClip, Bone, Group, QuaternionKeyframeTrack, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ World }, { CatModel }] } = await modules(['sim/World', 'game/CatModel'])
after(() => server.close())

/** Bare bones, standing on the origin and facing +Z, with clips that never move. */
function skeleton() {
  const scene = new Group(), at = { pelvis: [0, 0.2, -0.15], neck_1: [0, 0.24, 0.12], neck_2: [0, 0.27, 0.15], head: [0, 0.3, 0.18], jaw: [0, 0.28, 0.2] }, under = { neck_1: 'pelvis', neck_2: 'neck_1', head: 'neck_2', jaw: 'head' }
  for (const [s, x] of [['l', 0.04], ['r', -0.04]]) {
    at[`eye_${s}`] = [x, 0.31, 0.22]; under[`eye_${s}`] = 'head'
    at[`ear_${s}_1`] = [x, 0.35, 0.17]; under[`ear_${s}_1`] = 'head'
    for (const [i, y, z] of [[2, 0.18, 0.13], [3, 0.1, 0.11], [4, 0.012, 0.15]]) { at[`front_${s}_${i}`] = [x, y, z]; under[`front_${s}_${i}`] = i > 2 ? `front_${s}_${i - 1}` : 'pelvis' }
    for (const [i, y, z] of [[1, 0.18, -0.15], [2, 0.1, -0.1], [4, 0.012, -0.17]]) { at[`hind_${s}_${i}`] = [x, y, z]; under[`hind_${s}_${i}`] = { 1: 'pelvis', 2: `hind_${s}_1`, 4: `hind_${s}_2` }[i] }
  }
  for (let i = 1; i < 9; i++) { at[`tail_${i}`] = [0, 0.2, -0.17 - i * 0.03]; under[`tail_${i}`] = i > 1 ? `tail_${i - 1}` : 'pelvis' }
  const bones = Object.fromEntries(Object.keys(at).map((name) => [name, Object.assign(new Bone(), { name })]))
  for (const [name, bone] of Object.entries(bones)) { const from = at[under[name]] ?? [0, 0, 0]; bone.position.set(...at[name].map((v, i) => v - from[i])); (bones[under[name]] ?? scene).add(bone) }
  const names = ['idle', 'sit', 'walk', 'trot', 'jump_ready', 'jump_up', 'land_light', 'drop_ready', 'drop', 'land_heavy', 'paw_l', 'paw_r', 'eat', 'meow', 'peer', 'curl', 'sleep', 'wake']
  return { scene, bones, animations: names.map((n) => new AnimationClip(n, 1, Object.keys(bones).map((b) => new QuaternionKeyframeTrack(`${b}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])))) }
}
const where = (bone) => bone.getWorldPosition(new Vector3())

test('the head never winds round, even while a clip holds still', async () => {
  const world = await World.create(), { cat } = world, gltf = skeleton()
  cat.place(-0.45, 0, 1.8, 0)
  const model = new CatModel(world, gltf, 0), eye = new Vector3(0.6, 0.4, 2.6)
  model.glance = { at: eye, until: Infinity }
  for (let i = 0; i < 400; i++) {
    if (i % 90 === 30) cat.meow()
    world.step(); model.step(); model.update(1, 1 / 60, eye)
    const way = gltf.bones.head.getWorldDirection(new Vector3()), yaw = Math.atan2(way.x, way.z)
    assert.ok(Math.abs(yaw) < 1.3, `the head is at ${yaw.toFixed(2)} after ${i} frames`)
  }
})

test('takes off front first, and its hind paws stay down until it is up', async () => {
  const world = await World.create(), { cat } = world, gltf = skeleton()
  cat.place(0.75, 0, -1.8, Math.PI)
  const model = new CatModel(world, gltf, 0), eye = new Vector3(2, 0.5, -2), { front_l_4: front, hind_l_4: hind, pelvis, neck_1: chest } = gltf.bones
  const frame = () => { world.step(); model.step(); model.update(1, 1 / 60, eye) }
  for (let i = 0; i < 20; i++) frame()
  const down = where(hind)
  cat.jump()
  while (cat.mode === 'ready') { frame(); if (cat.mode === 'ready') assert.ok(where(hind).distanceTo(down) < 0.01, 'a hind paw slid') }
  assert.ok(where(front).y > 0.06, `the front paws are only ${where(front).y.toFixed(3)} up as it leaves the ground`)
  let steepest = 0
  while (cat.mode === 'air') { frame(); const a = where(pelvis), b = where(chest); steepest = Math.max(steepest, Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))) }
  assert.ok(steepest > 0.6, `only tips up ${steepest.toFixed(2)}`)
  assert.ok(Math.abs(cat.y - 0.45) < 0.01, `landed at ${cat.y}`)
})
