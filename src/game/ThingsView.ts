import { BatchedMesh, BufferAttribute, Color, Group, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Vector4 } from 'three'
import type { BufferGeometry } from 'three'
import type { RigidBody } from '@dimforge/rapier3d-deterministic-compat'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { roomAt } from '../sim/House.ts'
import { shards as pieces } from '../sim/Things.ts'
import { upright } from '../sim/World.ts'
import type { World } from '../sim/World.ts'
import { seeThrough } from './HouseView.ts'
import { materialName, merge, meshes, shape } from './Models.ts'

/** How solid each kind of glass and liquid looks. Everything else is opaque. */
const CLEAR: Record<string, number> = { glass_clear: 0.24, glass_snow: 0.2, glass_rose: 0.62, glass_honey: 0.55, glass_green: 0.86, liquid_water: 0.5 }
const COVERS = ['#8c3b2e', '#2f5d62', '#c8963e', '#3f4f3a', '#6b3f56', '#d8c7a4', '#34495e', '#a65f3d', '#76805a', '#40302b'].map((c) => new Color(c))
/** A lit lampshade is brighter than white. */
const LIT = new Vector4(2.6, 2.1, 1.35, 1), UNLIT = new Vector4(0.8, 0.78, 0.74, 1)

/** Something that moves: where it was a step ago and where it is now, and the instances that draw it. */
/** Whether anything small shows at a point in a room. */
type Seen = (room: string, at: Vector3) => boolean
interface Mover { body: RigidBody; from: Vector3; to: Vector3; turnFrom: Quaternion; turnTo: Quaternion; parts: Part[]; still: boolean; shown: boolean; room: string; /** Its shadow is in the picture that's kept. */ kept: boolean }
interface Part { batch: BatchedMesh; id: number; name: string }

/** Every object and every broken piece, in two draw calls: one for solid things, and one for glass. */
export class ThingsView {
  readonly root = new Group()
  /** Something has come to rest or left its place, so the kept shadows are out of date. */
  stale = true
  private world: World
  private shapes = new Map<string, { batch: BatchedMesh; geometry: number; name: string }[]>()
  private things: Mover[] = []
  private shards = new Map<RigidBody, Mover>()
  private flicker = new Map<number, number>()
  private matrix = new Matrix4()
  private at = new Vector3()
  private turn = new Quaternion()

  constructor(world: World, gltf: GLTF) {
    this.world = world
    const found: { key: string; name: string; geometry: BufferGeometry; clear: boolean }[] = [], maps = { map: null as MeshStandardMaterial['map'], roughnessMap: null as MeshStandardMaterial['map'] }
    gltf.scene.updateMatrixWorld(true)
    for (const node of gltf.scene.children) {
      // A piece's shape sits round its own middle, as its body does.
      const piece = /^(.+)_shard_(\d+)$/.exec(node.name), middle = piece && pieces[piece[1]!]?.[Number(piece[2])], groups = new Map<string, BufferGeometry[]>()
      for (const mesh of meshes(node)) {
        const name = materialName(mesh), g = shape(mesh, ['position', 'normal', 'uv']), from = mesh.material as MeshStandardMaterial
        maps.map ??= from.map; maps.roughnessMap ??= from.roughnessMap
        const { r, g: green, b } = from.color, alpha = CLEAR[name] ?? 1, count = g.getAttribute('position').count
        g.setAttribute('color', new BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => [r, green, b, alpha][i % 4]!), 4))
        if (middle) g.translate(-middle[0], -middle[1], -middle[2])
        // The parts that change colour are drawn on their own.
        const key = name === 'cover' || name === 'shade' ? name : CLEAR[name] ? 'glass' : 'solid'
        groups.set(key, [...groups.get(key) ?? [], g])
      }
      for (const [name, list] of groups) found.push({ key: piece ? node.name : node.name.replace('thing_', ''), name, geometry: merge(list), clear: name === 'glass' })
    }
    const make = (clear: boolean, instances: number) => {
      const mine = found.filter((f) => f.clear === clear), sum = (n: (g: BufferGeometry) => number) => mine.reduce((all, f) => all + n(f.geometry), 0)
      const material = new MeshStandardMaterial({ ...maps, vertexColors: true, metalness: 0, roughness: clear ? 0.25 : 1, transparent: clear, depthWrite: !clear })
      material.onBeforeCompile = seeThrough
      const batch = new BatchedMesh(instances, sum((g) => g.getAttribute('position').count), sum((g) => g.index!.count), material)
      batch.castShadow = !clear; batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = clear; batch.renderOrder = clear ? 1 : 0
      // The kept shadows hold everything at rest, so each frame only draws the shadows of the rest.
      if (!clear) batch.onBeforeShadow = (...a) => { this.only((m) => !m.kept); BatchedMesh.prototype.onBeforeShadow.apply(batch, a); this.only((m) => m.shown) }
      batch.name = clear ? 'glass things' : 'things'
      for (const f of mine) this.shapes.set(f.key, [...this.shapes.get(f.key) ?? [], { batch, geometry: batch.addGeometry(f.geometry), name: f.name }])
      this.root.add(batch)
      return batch
    }
    make(false, 1600); make(true, 600)
    for (const t of world.things) this.things.push(this.mover(t.name, t.body, t.id))
  }

  private mover(key: string, body: RigidBody, seed: number): Mover {
    const parts = (this.shapes.get(key) ?? []).map(({ batch, geometry, name }) => {
      const id = batch.addInstance(geometry)
      batch.setColorAt(id, name === 'shade' ? LIT : name === 'cover' ? COVERS[(seed * 7 + 3) % COVERS.length]! : WHITE)
      return { batch, id, name }
    })
    const p = body.translation(), q = body.rotation(), at = new Vector3(p.x, p.y, p.z), turn = new Quaternion(q.x, q.y, q.z, q.w)
    return { body, from: at.clone(), to: at, turnFrom: turn.clone(), turnTo: turn, parts, still: false, shown: true, room: '', kept: false }
  }

  private only(which: (m: Mover) => boolean) {
    for (const [i, m] of this.things.entries()) for (const p of m.parts) p.batch.setVisibleAt(p.id, !this.world.things[i]!.gone && which(m))
    for (const m of this.shards.values()) for (const p of m.parts) p.batch.setVisibleAt(p.id, which(m))
  }
  /** Shows only what's at rest, wherever it is, while `draw` runs. */
  casting(draw: () => void) {
    for (const [i, m] of this.things.entries()) m.kept = m.still && !this.world.things[i]!.gone
    for (const m of this.shards.values()) m.kept = m.still
    this.stale = false
    this.only((m) => m.kept); this.root.children[1]!.visible = false
    draw()
    this.only((m) => m.shown); this.root.children[1]!.visible = true
  }

  /** Call after every step of the world, to know where everything was and is. */
  step() {
    for (const s of this.world.shards) if (!this.shards.has(s.body)) this.shards.set(s.body, this.mover(`${this.world.things[s.thing]!.name}_shard_${String(s.index).padStart(2, '0')}`, s.body, s.index))
    const live = new Set(this.world.shards.map((s) => s.body))
    for (const [body, m] of this.shards) if (!live.has(body)) { this.stale ||= m.kept; for (const p of m.parts) p.batch.deleteInstance(p.id); this.shards.delete(body) }
    for (const m of this.things) this.follow(m)
    for (const m of this.shards.values()) this.follow(m)
  }
  private follow(m: Mover) {
    m.from.copy(m.to); m.turnFrom.copy(m.turnTo)
    if (m.body.isSleeping() && m.still) return
    const p = m.body.translation(), q = m.body.rotation()
    m.to.set(p.x, p.y, p.z); m.turnTo.set(q.x, q.y, q.z, q.w)
    // Put back where it belongs, not thrown there.
    if (m.from.distanceToSquared(m.to) > 0.25) { m.from.copy(m.to); m.turnFrom.copy(m.turnTo) }
    m.still = false
  }

  /** `k` is how far the picture is between the last two steps, 0-1. */
  update(k: number, dt: number, seen: Seen) {
    for (const [i, m] of this.things.entries()) {
      const t = this.world.things[i]!
      this.draw(m, k, !t.gone, seen)
      if (m.kept ? !m.still || t.gone : m.still && !t.gone) this.stale = true
      if (t.gone) m.kept = false
      const shade = m.parts.find((p) => p.name === 'shade')
      if (!shade || t.gone) continue
      // A lamp flickers out when it falls over, and comes back on once it's put right.
      const fallen = upright(t.body.rotation()) < 0.6, out = Math.max(0, Math.min(1, (this.flicker.get(i) ?? 0) + (fallen ? dt / 0.7 : -dt * 4)))
      if (out === this.flicker.get(i)) continue
      this.flicker.set(i, out)
      shade.batch.setColorAt(shade.id, out > 0.98 || (out > 0.05 && Math.sin(out * 47) > 0.1) ? UNLIT : LIT)
    }
    for (const m of this.shards.values()) { this.draw(m, k, true, seen); if (m.kept !== m.still) this.stale = true }
  }
  private draw(m: Mover, k: number, there: boolean, seen: Seen) {
    if (!m.still) {
      this.at.lerpVectors(m.from, m.to, k); this.turn.slerpQuaternions(m.turnFrom, m.turnTo, k)
      this.matrix.makeRotationFromQuaternion(this.turn).setPosition(this.at)
      for (const p of m.parts) p.batch.setMatrixAt(p.id, this.matrix)
      m.room = roomAt(m.to.x, m.to.y, m.to.z)
      m.still = m.body.isSleeping() && m.from.equals(m.to)
    }
    const shown = there && seen(m.room, m.to)
    if (shown === m.shown) return
    m.shown = shown
    for (const p of m.parts) p.batch.setVisibleAt(p.id, shown)
  }
}
const WHITE = new Color(1, 1, 1)
