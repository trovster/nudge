import RAPIER from '@dimforge/rapier3d-deterministic-compat'
import type { Collider, RigidBody } from '@dimforge/rapier3d-deterministic-compat'
import { Cat } from './Cat.ts'
import { CAT, FURNITURE, PANE, RAMP, SHARD, STEP, STEPS, THING, WALL, group, only } from './Groups.ts'
import type { Happening, Point, Surface } from './Happening.ts'
import { house, inHouse, rad, ramp, solids } from './House.ts'
import { kinds, shards as pieces } from './Things.ts'
import type { Kind } from './Things.ts'

const GRAVITY = 9.81, GRIP = 0.5

export interface Thing {
  id: number
  name: string
  kind: Kind
  body: RigidBody
  collider: Collider
  home: { at: Point; turn: Turn }
  /** Broken, or put away while the house tidies itself. */
  gone: boolean
  spilt: boolean
  /** Which way it was last tapped, and how long ago. */
  push: { x: number; z: number }
  tapped: number
  /** Seconds it has been rocking on an edge, or -1. */
  teeter: number
  /** It has rocked and settled back: the next tap sends it over. */
  rocked: boolean
  before: Point
}
export interface Shard { thing: number; index: number; body: RigidBody; collider: Collider; before: Point }

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const DOWN = { x: 0, y: -1, z: 0 }, STRAIGHT = { x: 0, y: 0, z: 0, w: 1 }
const about = (turn: number) => ({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) })
/** How upright something is: 1 standing, 0 on its side. */
export function upright(q: Turn) { return 1 - 2 * (q.x * q.x + q.z * q.z) }
export function rotate(q: Turn, p: Point): Point {
  const tx = 2 * (q.y * p.z - q.z * p.y), ty = 2 * (q.z * p.x - q.x * p.z), tz = 2 * (q.x * p.y - q.y * p.x)
  return { x: p.x + q.w * tx + q.y * tz - q.z * ty, y: p.y + q.w * ty + q.z * tx - q.x * tz, z: p.z + q.w * tz + q.x * ty - q.y * tx }
}

type Turn = { x: number; y: number; z: number; w: number }
const times = (a: Turn, b: Turn) => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
})

/** The solid house and everything loose in it. No three.js, and a fixed step, so tests can replay it exactly. */
export class World {
  readonly physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
  readonly things: Thing[] = []
  shards: Shard[] = []
  readonly cat: Cat
  readonly bowl = inHouse('bowls', -0.12, 0.05, 0)
  /** Kibble in the bowl, 0-1, and how much is still rattling in. */
  food = 0
  pouring = 0
  time = 0
  private happened: Happening[] = []
  private surfaces = new Map<number, Surface>()
  private byBodyHandle = new Map<number, Thing>()
  private random = mulberry32(7)
  private tidying: { away: Thing[]; back: Thing[]; next: number } | undefined

  /** Rapier has to unpack its WebAssembly before anything else. */
  static async create(without: string[] = []) {
    await RAPIER.init()
    return new World(without)
  }

  private constructor(without: string[]) {
    this.physics.timestep = STEP
    const loose = THING | SHARD
    for (const s of solids(without)) {
      const is = s.part === 'step' ? STEPS : s.part === 'glass' ? PANE : s.part === 'furniture' ? FURNITURE : WALL
      const collider = this.physics.createCollider(RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2).setTranslation(s.x, s.y, s.z).setRotation(about(rad(s.turn)))
        .setFriction(GRIP).setRestitution(s.surface === 'cushion' || s.surface === 'rug' ? 0.05 : 0.3).setCollisionGroups(group(is, loose)))
      this.surfaces.set(collider.handle, s.surface)
    }
    this.surfaces.set(this.physics.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(ramp()))!.setCollisionGroups(group(RAMP, 0))).handle, 'wood')

    for (const [id, t] of house.things.entries()) {
      const kind = kinds[t.kind]!, ball = kind.shape === 'ball', home = { at: { x: t.at[0], y: t.at[1] + (ball ? kind.size[1] / 2 : 0) + 0.0005, z: t.at[2] }, turn: about(rad(t.turn ?? 0)) }
      // Two books in one place make a pile.
      for (const o of this.things) if (!ball && Math.hypot(o.home.at.x - home.at.x, o.home.at.z - home.at.z) < 0.01 && Math.abs(o.home.at.y - home.at.y) < 0.2) home.at.y = Math.max(home.at.y, o.home.at.y + o.kind.size[1] + 0.0005)
      const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(home.at.x, home.at.y, home.at.z).setRotation(home.turn).setCcdEnabled(true).setAngularDamping(ball ? 0.9 : 0.4))
      const collider = this.shape(kind, body)
      const thing: Thing = { id, name: t.kind, kind, body, collider, home, gone: false, spilt: false, push: { x: 0, z: 0 }, tapped: Infinity, teeter: -1, rocked: false, before: { x: 0, y: 0, z: 0 } }
      this.things.push(thing)
    }
    // Let everything settle, and call that home. (Rapier can't put a new body to sleep: it falls through the shelf when it wakes.)
    for (let i = 0; i < 30; i++) this.physics.step()
    for (const { body, home } of this.things) { home.at = body.translation(); home.turn = body.rotation(); body.setLinvel({ x: 0, y: 0, z: 0 }, false); body.setAngvel({ x: 0, y: 0, z: 0 }, false) }
    this.cat = new Cat(this)
    this.physics.step()
  }

  private shape(kind: Kind, body: RigidBody) {
    const [w, h, d] = kind.size, add = (desc: InstanceType<typeof RAPIER.ColliderDesc>, mass: number) => {
      const c = this.physics.createCollider(desc.setMass(mass).setFriction(GRIP).setRestitution(kind.bounce ?? 0.15).setCollisionGroups(group(THING, WALL | FURNITURE | STEPS | PANE | THING | SHARD | CAT)), body)
      this.surfaces.set(c.handle, kind.sound === 'metal' ? 'metal' : kind.sound === 'glass' || kind.sound === 'china' || kind.sound === 'pot' ? 'china' : 'wood')
      return c
    }
    if (kind.shape === 'ball') return add(RAPIER.ColliderDesc.ball(w / 2), kind.mass)
    if (kind.shape === 'box') return add(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(0, h / 2, 0), kind.mass)
    if (kind.shape === 'cylinder') return add(RAPIER.ColliderDesc.cylinder(h / 2, w / 2).setTranslation(0, h / 2, 0), kind.mass)
    add(RAPIER.ColliderDesc.cylinder(h / 2 - 0.02, 0.018).setTranslation(0, h / 2, 0), kind.mass * 0.15)
    add(RAPIER.ColliderDesc.cylinder(0.08, w / 2).setTranslation(0, h - 0.08, 0), kind.mass * 0.1)
    return add(RAPIER.ColliderDesc.cylinder(0.015, 0.06).setTranslation(0, 0.015, 0), kind.mass * 0.75)
  }

  tell(event: Happening) { this.happened.push(event) }
  /** Everything that happened since you last asked. */
  take() { const all = this.happened; this.happened = []; return all }
  surfaceOf(collider: Collider): Surface { return this.surfaces.get(collider.handle) ?? 'wood' }
  thingOf(collider: Collider) { const body = collider.parent(); return body ? this.byBody(body.handle) : undefined }
  private byBody(handle: number) {
    if (!this.byBodyHandle.size) for (const t of this.things) this.byBodyHandle.set(t.body.handle, t)
    return this.byBodyHandle.get(handle)
  }

  /** The first solid top below a point, or nothing within `reach`. */
  below(x: number, y: number, z: number, reach: number, mask: number, except?: RigidBody) {
    const hit = this.physics.castRay(new RAPIER.Ray({ x, y, z }, DOWN), reach, true, undefined, only(mask), undefined, except)
    return hit ? { y: y - hit.timeOfImpact, collider: hit.collider } : undefined
  }
  /** How far you can go from one point towards another before a wall is in the way, 0-1. */
  clear(from: Point, to: Point, radius: number, mask = WALL | PANE) {
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
    const hit = this.physics.castShape(from, STRAIGHT, way, new RAPIER.Ball(radius), 0, 1, false, undefined, only(mask))
    return hit ? hit.time_of_impact : 1
  }

  /** Is this spot inside a piece of furniture? */
  inside(at: Point, radius: number) { return !!this.physics.intersectionWithShape(at, STRAIGHT, new RAPIER.Ball(radius), undefined, only(FURNITURE)) }

  /** Taps a thing a short, predictable way. `heading` is the cat's. */
  tap(t: Thing, heading: number, at: Point) {
    const { kind, body } = t, flat = upright(body.rotation()) > 0.9
    // Help the player: a tap turns a little towards the nearest edge.
    let best = 0, least = Infinity
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
      const far = this.edge(t, Math.sin(heading + turn), Math.cos(heading + turn)) + Math.abs(turn) * 0.12
      if (far < least - 0.001) { least = far; best = turn }
    }
    const x = Math.sin(heading + best), z = Math.cos(heading + best), rolling = kind.shape === 'ball' || (kind.rolls && !flat)
    const over = t.teeter >= 0
    if (over) this.settle(t)
    const speed = rolling ? 0.35 + kind.slide * 2 : Math.sqrt(2 * GRIP * GRAVITY * kind.slide) * (over ? 1.25 : 1)
    const v = body.linvel()
    body.setLinvel({ x: x * speed + v.x * 0.3, y: Math.max(0, v.y), z: z * speed + v.z * 0.3 }, true)
    if (rolling) body.setAngvel({ x: z * speed / (kind.size[0] / 2), y: 0, z: -x * speed / (kind.size[0] / 2) }, true)
    // It slides upright, however tall it is. Only an edge can tip it.
    else if (flat && !over) { body.setAngvel({ x: 0, y: (this.random() - 0.5) * 1.5, z: 0 }, true); body.setEnabledRotations(false, true, false, true) }
    else if (over) body.setAngvel({ x: z * 2.4, y: 0, z: -x * 2.4 }, true)
    t.push = { x, z }; t.tapped = 0
    this.tell({ type: 'tap', at, material: kind.sound, mass: kind.mass })
  }
  /** How far a thing would slide in a direction before its middle is over a drop. */
  private edge(t: Thing, x: number, z: number) {
    const p = t.body.worldCom()
    for (let far = 0.04; far < 0.6; far += 0.04) if (!this.held(t, p, x * far, z * far)) return far
    return 1
  }
  /** Is there something close under this point of the thing? */
  private held(t: Thing, p: Point, x: number, z: number) {
    return !!this.below(p.x + x, p.y, p.z + z, Math.max(...t.kind.size) * 0.62 + 0.03, WALL | FURNITURE | STEPS | THING, t.body)
  }
  private settle(t: Thing) {
    t.teeter = -1
    t.body.setGravityScale(1, true); t.body.setLinearDamping(0); t.body.setAngularDamping(t.kind.shape === 'ball' ? 0.9 : 0.4)
    t.body.setEnabledRotations(true, true, true, true)
    t.body.wakeUp()
  }

  /**
   * The teeter: once a thing's balance point reaches the edge, gravity eases off so that it rocks for about a second. It's the same
   * physics slowed down, so it works for everything. Then gravity decides.
   */
  private balance(t: Thing) {
    const { body, kind } = t
    if (t.teeter >= 0) {
      t.teeter += STEP
      body.wakeUp() // It moves so slowly that Rapier would put it to sleep, half tipped.
      if (t.teeter > 1.15 || upright(body.rotation()) < 0.9) {
        this.settle(t); t.tapped = 10
        t.rocked = upright(body.rotation()) > 0.99
      }
      return
    }
    if (t.tapped > 2) return
    t.tapped += STEP
    const p = body.worldCom(), v = body.linvel(), speed = Math.hypot(v.x, v.z), half = kind.size[0] / 2, { x, z } = t.push
    const slack = t.rocked ? -0.003 : Math.min(0.018, half * 0.4), supported = (far: number) => this.held(t, p, x * far, z * far)
    if (Math.abs(v.y) < 0.3 && upright(body.rotation()) > 0.95 && kind.shape !== 'ball' && !supported(slack) && supported(-half * 0.8)) {
      // How far the balance point is inside the edge, or past it, and how hard the thing is to tip about it.
      let inside = -half * 0.8, past = slack
      for (let i = 0; i < 6; i++) { const mid = (inside + past) / 2; if (supported(mid)) inside = mid; else past = mid }
      const high = Math.max(0.01, p.y - body.translation().y), heft = high * high + inside * inside + (kind.size[0] ** 2 + kind.size[1] ** 2) / 12
      let kick = 0.5, pull: number // radians a second, and metres a second squared
      if (inside > 0.001) pull = 2 * kick * heft / (inside * 1.05) // There and back in about a second.
      else {
        // Past the edge it can only go one way: slowly at first. Find the pull that tips it by half a radian in nine tenths of a second.
        kick = 0.12
        let low = 0.2, top = 12
        for (let i = 0; i < 12; i++) { const k = (low + top) / 2, tip = (-inside + 0.001) / high * (Math.cosh(k * 0.9) - 1) + kick / k * Math.sinh(k * 0.9); if (tip < 0.5) low = k; else top = k }
        pull = low * low * heft / high
      }
      t.teeter = 0
      body.setEnabledRotations(true, true, true, true)
      body.setGravityScale(Math.min(0.5, Math.max(0.01, pull / GRAVITY)), true); body.setLinearDamping(0.3); body.setAngularDamping(0)
      // Start with a real tip about the edge. Rapier keeps the contacts of a thing that turns less than about 2 degrees, so without
      // this one that has slid too far hangs from a point that is no longer over the table.
      const half2 = inside > 0.001 ? 0.01 : 0.024, tip = { x: z * Math.sin(half2), y: 0, z: -x * Math.sin(half2), w: Math.cos(half2) }, at = body.translation(), q = body.rotation()
      const pivot = { x: p.x + x * inside, y: at.y, z: p.z + z * inside }, o = rotate(tip, { x: at.x - pivot.x, y: 0, z: at.z - pivot.z })
      body.setTranslation({ x: pivot.x + o.x, y: pivot.y + o.y, z: pivot.z + o.z }, true)
      body.setRotation(times(tip, q), true)
      // Turning about the edge moves its middle too.
      body.setLinvel({ x: x * kick * high, y: kick * Math.max(0, inside), z: z * kick * high }, true)
      body.setAngvel({ x: z * kick, y: 0, z: -x * kick }, true)
    } else if (v.y < -0.3) this.settle(t) // Slid clean off.
    else if (speed < 0.02 && t.tapped > 0.1) { this.settle(t); t.rocked &&= !supported(0.02); t.tapped = 10 }
  }

  step() {
    this.time += STEP
    this.cat.step()
    if (this.pouring > 0) { this.pouring -= STEP; this.food = Math.min(1, this.food + STEP / 1.1) }
    this.physics.step()
    this.tidy()
    for (const t of this.things) {
      if (t.gone || (t.body.isSleeping() && t.teeter < 0)) continue
      this.balance(t)
      this.feel(t)
    }
    for (const s of this.shards) if (!s.body.isSleeping()) this.feelShard(s)
  }

  /** What a body is touching, softest first. */
  private touching(collider: Collider): Surface | undefined {
    let on: Surface | undefined
    this.physics.contactPairsWith(collider, (other) => {
      const s = this.surfaces.get(other.handle)
      if (s && (!on || s === 'rug' || s === 'cushion')) on = s
    })
    return on
  }
  /** A thing that stops suddenly has hit something. */
  private feel(t: Thing) {
    const { body, kind } = t, v = body.linvel(), b = t.before, at = body.worldCom()
    const jolt = Math.hypot(v.x - b.x, v.y - (b.y - GRAVITY * STEP * body.gravityScale()), v.z - b.z)
    t.before = { x: v.x, y: v.y, z: v.z }
    if (kind.spills && !t.spilt && !kind.breaks && upright(body.rotation()) < 0.5) this.spill(t, at)
    const [west, north, east, south] = house.bounds as [number, number, number, number]
    // Shouldn't happen, but nothing may be lost for good.
    if (at.y < -0.2 || at.x < west - 0.2 || at.x > east + 0.2 || at.z < north - 0.2 || at.z > south + 0.2) { this.restore(t); return }
    if (jolt < 0.4 || t.tapped < 0.05) return
    const surface = this.touching(t.collider)
    if (!surface) return
    const soft = surface === 'rug' || surface === 'cushion'
    this.tell({ type: 'hit', at, material: kind.sound, surface, speed: jolt, mass: kind.mass })
    if (kind.breaks && jolt > kind.breaks && !soft) this.shatter(t)
    else if (kind.spills && !t.spilt && jolt > 1.6 && upright(body.rotation()) < 0.7) this.spill(t, at)
  }
  private feelShard(s: Shard) {
    const v = s.body.linvel(), b = s.before, jolt = Math.hypot(v.x - b.x, v.y - b.y + GRAVITY * STEP, v.z - b.z)
    s.before = { x: v.x, y: v.y, z: v.z }
    if (jolt < 0.7) return
    const surface = this.touching(s.collider)
    if (surface) this.tell({ type: 'hit', at: s.body.translation(), material: this.things[s.thing]!.kind.sound, surface, speed: jolt, mass: 0.02 })
  }
  private spill(t: Thing, at: Point) {
    t.spilt = true
    const floor = this.below(at.x, at.y + 0.05, at.z, 3, WALL | FURNITURE | STEPS)
    this.tell({ type: 'spill', at: { x: at.x, y: floor?.y ?? at.y, z: at.z }, thing: t.id, spill: t.kind.spills!, size: Math.cbrt(t.kind.size[0] * t.kind.size[1] * t.kind.size[2]) })
  }
  shatter(t: Thing) {
    const { body } = t, p = body.translation(), q = body.rotation(), v = body.linvel(), boxes = pieces[t.name] ?? [], b = t.before
    this.tell({ type: 'break', at: body.worldCom(), thing: t.id, material: t.kind.sound, mass: t.kind.mass })
    if (t.kind.spills && !t.spilt) this.spill(t, body.worldCom())
    this.putAway(t)
    for (const [index, [x, y, z, w, h, d]] of boxes.entries()) {
      const o = rotate(q, { x, y, z }), out = Math.hypot(o.x, o.z) || 1, burst = 0.35 + this.random() * 0.8, spin = () => (this.random() - 0.5) * 16
      const piece = this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x + o.x, Math.max(p.y + o.y, p.y - 0.4) + 0.01, p.z + o.z).setRotation(q)
        .setLinvel(v.x * 0.4 + b.x * 0.15 + o.x / out * burst, 0.35 + this.random() * 0.9, v.z * 0.4 + b.z * 0.15 + o.z / out * burst).setAngvel({ x: spin(), y: spin(), z: spin() }).setAngularDamping(1.2).setLinearDamping(0.2))
      const half = (n: number) => Math.max(0.004, n * 0.45)
      const collider = this.physics.createCollider(RAPIER.ColliderDesc.cuboid(half(w), half(h), half(d)).setMass(t.kind.mass / boxes.length).setFriction(0.6).setRestitution(0.25)
        .setCollisionGroups(group(SHARD, WALL | FURNITURE | STEPS | PANE | THING | CAT)), piece)
      this.shards.push({ thing: t.id, index, body: piece, collider, before: { x: 0, y: 0, z: 0 } })
    }
  }

  private putAway(t: Thing) { this.settle(t); t.gone = true; t.body.setEnabled(false) }
  private restore(t: Thing) {
    for (const s of this.shards) if (s.thing === t.id) this.physics.removeRigidBody(s.body)
    this.shards = this.shards.filter((s) => s.thing !== t.id)
    const zero = { x: 0, y: 0, z: 0 }
    t.gone = t.spilt = t.rocked = false; t.tapped = Infinity
    t.body.setEnabled(true); this.settle(t)
    t.body.setTranslation(t.home.at, true); t.body.setRotation(t.home.turn, true); t.body.setLinvel(zero, true); t.body.setAngvel(zero, true)
    t.before = zero
  }
  /** Is a thing broken, or not where it belongs? */
  astray(t: Thing) {
    const p = t.body.translation(), q = t.body.rotation(), h = t.home
    return t.gone || Math.hypot(p.x - h.at.x, p.y - h.at.y, p.z - h.at.z) > 0.025 || Math.abs(q.x * h.turn.x + q.y * h.turn.y + q.z * h.turn.z + q.w * h.turn.w) < 0.995
  }
  /** While the cat sleeps, the house puts itself back: first everything astray goes away, one by one, then comes home. */
  private tidy() {
    const asleep = this.cat.mode === 'sleep' && this.cat.t > 2.5
    if (!this.tidying) {
      if (!asleep) return
      const away = this.things.filter((t) => this.astray(t))
      if (!away.length) return
      this.tidying = { away, back: [...away], next: 0 }
    }
    const job = this.tidying
    // Woken up half way: finish at once, so that nothing is ever missing.
    do {
      if (asleep && (job.next -= STEP) > 0) return
      job.next = 0.16
      const go = job.away.shift()
      if (go) {
        this.tell({ type: 'tidy', at: go.body.translation(), thing: go.id })
        for (const s of this.shards) if (s.thing === go.id) this.physics.removeRigidBody(s.body)
        this.shards = this.shards.filter((s) => s.thing !== go.id)
        this.putAway(go)
        continue
      }
      const back = job.back.shift()
      if (back) { this.restore(back); this.tell({ type: 'tidy', at: back.home.at, thing: back.id }) }
      else { this.tidying = undefined; return }
    } while (!asleep)
  }

  /** Kibble rattles into an empty bowl. */
  fill() {
    if (this.food > 0.15 || this.pouring > 0) return false
    this.pouring = 1.1
    this.tell({ type: 'fill', at: this.bowl })
    return true
  }

  dispose() { this.physics.free() }
}
