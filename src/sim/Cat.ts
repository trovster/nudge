import RAPIER from '@dimforge/rapier3d-deterministic-compat'
import type { Collider, RigidBody } from '@dimforge/rapier3d-deterministic-compat'
import { wayToBed } from './Bed.ts'
import type { Leg } from './Bed.ts'
import { CAT, FURNITURE, PANE, RAMP, SHARD, STEP, THING, WALL, group, only } from './Groups.ts'
import type { Point, Surface } from './Happening.ts'
import { house, rad } from './House.ts'
import type { Thing, World } from './World.ts'

/**
 * walk: on its feet, moving or not. ready, air, recover: the three parts of a jump. fall: something moved from under it.
 * curl, sleep, wake: a nap.
 */
export type Mode = 'walk' | 'ready' | 'air' | 'recover' | 'fall' | 'paw' | 'eat' | 'curl' | 'sleep' | 'wake'
export type Does = 'nudge' | 'eat' | 'curl' | 'none'
export interface Landing extends Point { heading: number; /** Extra height, to clear something on the way. */ lift: number }

/** The most it can jump up and across, and the lowest it will jump down. */
export const UP = 0.8, ACROSS = 1.2, DOWN = 2.3
/** A drop deeper than this stops the cat, and anything lower than STRIDE is just stepped over. */
export const EDGE = 0.3, STRIDE = 0.12
export const WALK = 0.55, TROT = 1.5
/** Seconds of pushing on at an edge before it jumps down. */
export const LEAN = 0.6
/** Half of its body length, the size of its body, and how high its middle is. */
const REACH = 0.14, GIRTH = 0.07, HEIGHT = 0.19
export const TIMES = { ready: 0.26, light: 0.32, heavy: 0.55, paw: 0.5, tap: 0.17, curl: 2.4, wake: 2.4 }
const FALL = 7.5 // Gravity for jumps, a little gentler than real so you can follow them.
const GROUND = WALL | FURNITURE | RAMP | THING, SOLID = WALL | FURNITURE | PANE | THING
const TURNS = [0, 0.2, -0.2, 0.45, -0.45], UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** The shortest way round from one heading to another. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

export class Cat {
  x: number; y: number; z: number
  /** Radians about +Y: 0 faces +Z. */
  heading: number
  speed = 0
  mode: Mode = 'walk'
  /** Seconds in this mode, and seconds since it last did anything at all. */
  t = 0
  still = 0
  /** Where you want to go, in the house's axes, length 0-1. */
  want = { x: 0, z: 0 }
  /** At an edge and leaning over it. */
  peering = false
  private leaning = 0
  /** How far it is turning, in radians a second. */
  turning = 0
  landing: Landing | undefined
  target: Thing | undefined
  does: Does = 'none'
  /** Which front paw is tapping, and where. */
  side: 'l' | 'r' = 'l'
  touch: Point | undefined
  /** This jump: how long it lasts, whether it ends below, and how it lands. */
  leap = { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, turn: 0, heading: 0, time: 1, rise: 0, down: false, heavy: false }
  /** Seconds left of a meow. It can meow while doing anything but sleeping. */
  meowing = 0
  private vy = 0
  private world: World
  private body: RigidBody
  private ticks = 0
  private ball = new RAPIER.Ball(GIRTH)
  private tapped = false
  /** Off to bed by itself: each step it says which way to go. */
  private bedtime: Generator<{ x: number; z: number }, void> | undefined
  private rest: Point | undefined

  constructor(world: World) {
    this.world = world
    const { at: [x, y, z], turn } = house.start
    this.x = x; this.y = y; this.z = z; this.heading = rad(turn)
    this.body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + HEIGHT, z))
    // A capsule along the body. It shoves small, loose things on the floor, and never the ones on a shelf: those stop it instead.
    world.physics.createCollider(RAPIER.ColliderDesc.capsule(REACH - 0.01, GIRTH - 0.008).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      .setFriction(0.3).setCollisionGroups(group(CAT, THING | SHARD)), this.body)
  }

  get surface(): Surface { const g = this.ground(this.x, this.z, this.y); return g ? this.world.surfaceOf(g.collider) : 'wood' }
  get busy() { return this.mode !== 'walk' }
  private set(mode: Mode) { this.mode = mode; this.t = 0 }

  /** Puts the cat somewhere, for tests and shortcuts. */
  place(x: number, y: number, z: number, heading = this.heading) { this.x = x; this.y = y; this.z = z; this.heading = heading; this.speed = 0; this.bedtime = undefined; this.set('walk') }

  // Where it can stand

  /** The ground at a spot: the highest top that it could step up to or down from. */
  ground(x: number, z: number, y: number, up = STRIDE, reach = EDGE) { return this.world.below(x, y + up + 0.005, z, reach + up + 0.01, GROUND) }
  private on(x: number, z: number, y: number) { return !!this.ground(x, z, y) }
  /** Loose things on a surface, and heavy ones anywhere, stop the cat. Light ones on the floor roll away. */
  private stops(collider: Collider) {
    const t = this.world.thingOf(collider)
    if (!t) return true
    if (t.gone || t.teeter >= 0) return false
    const y = t.body.translation().y, floor = y > house.floors[1]! - 0.1 ? house.floors[1]! : 0
    return t.kind.mass > 1.5 || y - floor > 0.2
  }
  /** Three balls along its back: does its body fit here? */
  private fits(x: number, y: number, z: number, heading: number) {
    const dx = Math.sin(heading), dz = Math.cos(heading)
    return [-REACH, 0, REACH].every((a) => !this.world.physics.intersectionWithShape({ x: x + dx * a, y: y + HEIGHT + 0.01, z: z + dz * a }, UPRIGHT, this.ball, undefined, only(SOLID), undefined, this.body, (c) => this.stops(c)))
  }
  /** Could it stand here, facing some way or other? */
  standable(x: number, y: number, z: number) { return [0, 1, 2, 3].some((i) => this.fits(x, y, z, i * Math.PI / 4)) }
  /** Pushes the body out of anything it has walked or turned into, which also slides it along walls. */
  private unstick() {
    for (let i = 0; i < 3; i++) {
      let moved = false
      for (const a of [REACH, 0, -REACH]) {
        const x = this.x + Math.sin(this.heading) * a, z = this.z + Math.cos(this.heading) * a, base = a ? this.ground(x, z, this.y, 0.25, 0.3)?.y ?? this.y : this.y
        const at = { x, y: base + HEIGHT, z }
        let px = 0, pz = 0
        this.world.physics.intersectionsWithShape(at, UPRIGHT, this.ball, (c) => {
          // Something light gives way, unless it's pinned against a wall.
          const light = !this.stops(c)
          const near = c.projectPoint(at, false)
          if (!near || (near.point.y < base + STRIDE && !near.isInside)) return true
          let nx = at.x - near.point.x, nz = at.z - near.point.z
          const flat = Math.hypot(nx, nz), away = Math.hypot(flat, at.y - near.point.y)
          if (flat < 1e-4) return true
          if (near.isInside) { nx = -nx; nz = -nz }
          const deep = near.isInside ? GIRTH + flat : (GIRTH - away) * (GIRTH / Math.max(flat, 0.02))
          const push = Math.min(light ? deep - 0.02 : deep, 0.05)
          if (push > 0) { px += nx / flat * push; pz += nz / flat * push }
          return true
        }, undefined, only(SOLID), undefined, this.body)
        const far = Math.hypot(px, pz)
        if (far > 1e-5) { const k = Math.min(1, 0.05 / far); this.x += px * k; this.z += pz * k; moved = true }
      }
      if (!moved) return
    }
  }

  /** The closest heading at which all four paws have something under them. */
  private settle(x: number, y: number, z: number, heading: number) {
    const long = (h: number) => this.on(x + Math.sin(h) * 0.15, z + Math.cos(h) * 0.15, y) && this.on(x - Math.sin(h) * 0.15, z - Math.cos(h) * 0.15, y) && this.fits(x, y, z, h)
    for (let turn = 0; turn <= 1.6; turn += 0.2) for (const s of turn ? [turn, -turn] : [0]) if (long(heading + s)) return heading + s
    return undefined
  }

  // Jumping

  /** Finds the best place to land in front of the cat, by testing the real surfaces there. `down` only looks below. */
  findLanding(heading = this.heading, down = false, from: Point = this): Landing | undefined {
    const { x, y, z } = from, options: (Landing & { score: number; stair: boolean })[] = []
    // Look down from as high as it can jump, or from the ceiling.
    const high = Math.min(y + UP + 0.02, house.floors[y > house.floors[1]! - 0.3 ? 1 : 0]! + house.ceiling - 0.01)
    for (const turn of TURNS) {
      const h = heading + turn, dx = Math.sin(h), dz = Math.cos(h)
      let gap = false
      for (let far = 0.2; far <= ACROSS + 0.01; far += 0.05) {
        const px = x + dx * far, pz = z + dz * far, tops: number[] = []
        let stair = -Infinity
        this.world.physics.intersectionsWithRay(new RAPIER.Ray({ x: px, y: high, z: pz }, { x: 0, y: -1, z: 0 }), UP + DOWN, true, (hit) => {
          if (hit.timeOfImpact > 1e-4 && this.solidTop(hit.collider)) tops.push(high - hit.timeOfImpact)
          if (hit.collider.collisionGroups() >>> 16 & RAMP) stair = Math.max(stair, high - hit.timeOfImpact)
          return true
        }, undefined, only(GROUND | PANE), undefined, this.body)
        // Something to jump over: a drop, or a rim too high to step across.
        if (!tops.some((t) => Math.abs(t - y) < EDGE) || tops.some((t) => t > y + STRIDE + 0.02)) gap = true
        for (const top of tops) {
          const rise = top - y
          if (top < stair - 1e-4) continue // Under the stairs.
          if (down ? rise > -EDGE : Math.abs(rise) < STRIDE + 0.02 && !gap) continue
          // Prefer what is straight ahead, near and high. Only go down if there's nothing else.
          const score = Math.abs(turn) * 0.9 + Math.abs(far - 0.5) * 0.7 - Math.max(0, rise) * 0.35 + (rise < -STRIDE ? 0.8 - rise * 0.1 : 0)
          options.push({ x: px, y: top, z: pz, heading: h, lift: 0, score, stair: top === stair })
        }
      }
    }
    options.sort((a, b) => a.score - b.score)
    let tries = 0
    for (const o of options) {
      if (!o.stair && !this.roomy(o)) continue
      if (++tries > 20) return undefined
      const facing = !o.stair ? this.settle(o.x, o.y, o.z, o.heading) : this.fits(o.x, o.y, o.z, o.heading) ? o.heading : undefined
      if (facing === undefined) continue
      const can = (lift: number) => Math.max(0, o.y - y) + lift <= UP + 0.01 && this.reachable(o, lift, from), least = [0, 0.22, 0.45].find(can)
      // A little higher than it needs, if there's room: up, then over. That mustn't get it anywhere new.
      if (least !== undefined) return { x: o.x, y: o.y, z: o.z, heading: facing, lift: !least && can(0.06) ? 0.06 : least }
    }
    return undefined
  }
  /** Things only make a step once they've come to rest the right way up. */
  private solidTop(collider: Collider) {
    const t = this.world.thingOf(collider)
    if (!t) return true
    const v = t.body.linvel()
    return !t.gone && t.teeter < 0 && Math.hypot(v.x, v.y, v.z) < 0.08
  }
  /** Is there a flat patch here, big enough for four paws together? */
  private roomy({ x, y, z }: Point) {
    return [[0.075, 0], [-0.075, 0], [0, 0.075], [0, -0.075]].every(([a, b]) => { const g = this.ground(x + a!, z + b!, y, 0.03, 0.03); return g && Math.abs(g.y - y) < 0.025 && this.solidTop(g.collider) })
  }
  private arc(to: Point, lift = 0, from: Point = this) {
    const { x, y, z } = from, high = Math.max(y, to.y) + (to.y < y - STRIDE ? 0.03 : 0.07) + Math.hypot(to.x - x, to.z - z) * 0.06 + lift
    const rise = Math.sqrt(2 * FALL * (high - y))
    return { rise, time: rise / FALL + Math.sqrt(2 * (high - to.y) / FALL) }
  }
  /** Is the way there clear? Tests the arc, not a straight line. */
  private reachable(to: Point, lift = 0, from: Point = this) {
    const { x, y, z } = from, { rise, time } = this.arc(to, lift, from)
    for (let i = 1; i < 10; i++) {
      const k = i / 10, t = k * time, at = { x: x + (to.x - x) * k, y: y + rise * t - FALL * t * t / 2 + 0.1, z: z + (to.z - z) * k }
      if (this.world.physics.intersectionWithShape(at, UPRIGHT, this.ball, undefined, only(SOLID | RAMP), undefined, this.body, (c) => this.stops(c))) return false
    }
    return true
  }

  jump() {
    this.bedtime = undefined
    if (this.rouse()) return
    if (this.mode !== 'walk' && this.mode !== 'recover' && this.mode !== 'eat') return
    this.launch(this.findLanding() ?? this.hop())
  }
  /** Nowhere to land: a jump straight up and a little forward, as high as there's room for. */
  private hop(): Landing {
    const { heading } = this
    for (const lift of [0.26, 0.12, 0]) for (const far of [0.3, 0.15, 0]) {
      const x = this.x + Math.sin(heading) * far, z = this.z + Math.cos(heading) * far, g = this.ground(x, z, this.y)
      if (g && this.fits(x, g.y, z, heading) && this.reachable({ x, y: g.y, z }, lift)) return { x, y: g.y, z, heading, lift }
    }
    return { x: this.x, y: this.y, z: this.z, heading, lift: 0 }
  }
  private launch(to: Landing) {
    const { heading, lift } = to, down = to.y < this.y - STRIDE, { rise, time } = this.arc(to, lift)
    this.leap = { from: { x: this.x, y: this.y, z: this.z }, to: { x: to.x, y: to.y, z: to.z }, turn: this.heading, heading, time, rise, down, heavy: to.y < this.y - 0.4 }
    this.speed = 0; this.leaning = 0; this.landing = undefined
    this.set('ready')
  }

  // Everything else it does

  /** Nudge, eat or curl up, whichever fits. */
  paw() {
    this.bedtime = undefined
    if (this.mode !== 'walk' && this.mode !== 'recover') return
    this.look()
    if (this.does === 'eat') { this.set('eat'); return }
    if (this.does === 'curl') { this.set('curl'); return }
    const { target } = this
    if (target) {
      const p = target.body.worldCom(), away = turnTo(this.heading, Math.atan2(p.x - this.x, p.z - this.z))
      this.side = away > 0.05 ? 'l' : away < -0.05 ? 'r' : this.side === 'l' ? 'r' : 'l'
      this.heading += clamp(away, -0.35, 0.35)
      this.touch = this.contact(target)
    } else this.touch = undefined
    this.tapped = false
    this.set('paw')
  }
  meow() {
    this.bedtime = undefined
    if (this.napping || this.meowing > 0) return
    this.meowing = 1
    this.world.tell({ type: 'meow' })
    const { bowl } = this.world
    if (Math.hypot(bowl.x - this.x, bowl.z - this.z) < 1.6 && Math.abs(bowl.y - this.y) < 0.5) this.world.fill()
  }
  private get napping() { return this.mode === 'sleep' || this.mode === 'wake' || (this.mode === 'curl' && this.t > 0.3) }
  /** Wakes it if it's asleep. Only walking, jumping and a touch do. Says whether it was napping. */
  rouse() {
    const { napping } = this
    if (this.mode === 'sleep') { this.set('wake'); this.world.tell({ type: 'wake' }) }
    return napping
  }
  /** Nobody has asked it for anything for a while: it finds the nearest place to sleep, and goes there. Whatever you ask next stops it. */
  doze() { if (this.mode === 'walk') this.bedtime ??= this.toBed() }
  get dozing() { return !!this.bedtime }
  private *toBed(): Generator<{ x: number; z: number }, void> {
    const stay = { x: 0, z: 0 }
    // If something is in the way after all, it thinks again from where it has got to.
    for (let tries = 0, there = false; tries < 4 && !there; tries++) {
      const search = wayToBed(this)
      let found = search.next()
      for (let i = 1; !found.done; i++) { if (i % 3 === 0) yield stay; found = search.next() }
      if (!found.value) break
      there = yield* this.follow(found.value)
      while (this.busy) yield stay
    }
    // With no way through, it sleeps where it is. That tidies the house, so the way is clear next time.
    this.rest = this.bedHere()
    this.set('curl')
  }
  /** Walks and jumps along a way it has worked out. Says whether it got there. */
  private *follow(way: Leg[]): Generator<{ x: number; z: number }, boolean> {
    const far = (to: Point) => Math.hypot(to.x - this.x, to.z - this.z), bearing = (to: Point) => Math.atan2(to.x - this.x, to.z - this.z)
    const towards = (to: Point, push: number) => ({ x: Math.sin(bearing(to)) * push, z: Math.cos(bearing(to)) * push })
    for (const to of way) {
      if (to.jump) {
        for (let left = 2; Math.abs(turnTo(this.heading, bearing(to))) > 0.3; left -= STEP) { if (left < 0) return false; yield towards(to, 0.06) }
        if (this.busy || !this.reachable(to.jump, to.jump.lift)) return false
        this.launch(to.jump)
        do yield { x: 0, z: 0 }; while (this.busy)
      } else for (let left = far(to) / WALK * 1.5 + 1; far(to) > 0.1; left -= STEP) { if (left < 0) return false; yield towards(to, 0.6) }
      if (Math.abs(this.y - to.y) > 0.15) return false
    }
    return true
  }
  /** The nearest point of a thing to the cat's chest. */
  private contact(t: Thing): Point {
    const from = { x: this.x + Math.sin(this.heading) * 0.12, y: this.y + 0.14, z: this.z + Math.cos(this.heading) * 0.12 }
    return t.collider.projectPoint(from, true)?.point ?? t.body.worldCom()
  }

  /** What the paw button would do now. */
  look() {
    const { world } = this, fx = Math.sin(this.heading), fz = Math.cos(this.heading)
    this.target = undefined
    let least = Infinity
    for (const t of world.things) {
      if (t.gone) continue
      const c = t.body.worldCom()
      if (Math.abs(c.x - this.x) > 0.75 || Math.abs(c.z - this.z) > 0.75 || Math.abs(c.y - this.y) > 0.8) continue
      const p = this.contact(t), dx = p.x - this.x, dz = p.z - this.z, ahead = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx), rise = p.y - this.y
      if (ahead < 0.02 || ahead > 0.44 || across > 0.06 + ahead * 0.75 || rise < -0.14 || rise > 0.52) continue
      const score = ahead + across * 0.8 + Math.max(0, rise - 0.2) * 0.5
      if (score < least && !this.walled(p)) { least = score; this.target = t }
    }
    const { bowl } = world, bx = bowl.x - this.x, bz = bowl.z - this.z, far = Math.hypot(bx, bz)
    this.rest = undefined
    if (world.food > 0.05 && Math.abs(bowl.y - this.y) < 0.2 && far < 0.5 && (bx * fx + bz * fz) / (far || 1) > 0.3) this.does = 'eat'
    else if (this.target) this.does = 'nudge'
    else {
      this.rest = this.bedHere()
      this.does = this.rest ? 'curl' : 'none'
    }
  }
  private bedHere() {
    let near = 0.36, bed: Point | undefined
    for (const { at: [x, y, z] } of house.rests) {
      const away = Math.hypot(x - this.x, z - this.z)
      if (away < near && Math.abs(y - this.y) < 0.1) { near = away; bed = { x, y, z } }
    }
    return bed
  }
  private walled(p: Point) {
    const from = { x: this.x, y: this.y + 0.2, z: this.z }, d = { x: p.x - from.x, y: p.y - from.y, z: p.z - from.z }
    return !!this.world.physics.castRay(new RAPIER.Ray(from, d), 0.96, false, undefined, only(WALL | FURNITURE | PANE))
  }

  step() {
    this.t += STEP; this.ticks++
    this.meowing = Math.max(0, this.meowing - STEP)
    if (Math.hypot(this.want.x, this.want.z) > 0.05) this.bedtime = undefined
    const next = this.bedtime?.next()
    if (next?.done) this.bedtime = undefined
    const want = next?.value ?? this.want, push = Math.min(1, Math.hypot(want.x, want.z)), before = this.heading
    this.still = push > 0.05 || this.busy || this.meowing > 0 ? 0 : this.still + STEP
    this.peering = false
    switch (this.mode) {
      case 'walk': this.walk(push, want); break
      case 'recover':
        // You can walk out of a landing once the weight is off it.
        if (this.t > (this.leap.heavy ? TIMES.heavy : TIMES.light) || (push > 0.3 && this.t > (this.leap.heavy ? 0.34 : 0.16))) this.set('walk')
        this.stand()
        break
      case 'ready': if (this.t >= TIMES.ready) { this.set('air'); this.world.tell({ type: 'jump' }) } break
      case 'air': this.fly(); break
      case 'fall': this.drop(); break
      case 'paw': this.strike(); this.stand(); break
      case 'eat': this.eat(push); this.stand(); break
      case 'curl': this.curlUp(); break
      case 'sleep': if (push > 0.3) this.rouse(); break
      case 'wake': if (this.t >= TIMES.wake || (push > 0.3 && this.t > 1.9)) this.set('walk'); break
    }
    if (this.mode === 'walk' && !this.bedtime) {
      if (this.ticks % 4 === 0) this.landing = this.findLanding()
      if (this.ticks % 4 === 2) this.look()
    } else { this.landing = undefined; if (this.mode !== 'paw') this.target = undefined; this.does = this.mode === 'eat' ? 'eat' : this.mode === 'sleep' || this.mode === 'curl' ? 'curl' : 'none' }
    this.turning += (turnTo(before, this.heading) / STEP - this.turning) * 0.2
    this.heading = Math.atan2(Math.sin(this.heading), Math.cos(this.heading))
    this.body.setNextKinematicTranslation({ x: this.x, y: this.y + HEIGHT, z: this.z })
    this.body.setNextKinematicRotation({ x: 0, y: Math.sin(this.heading / 2), z: 0, w: Math.cos(this.heading / 2) })
  }

  private walk(push: number, want: { x: number; z: number }) {
    let goal = 0
    if (push > 0.05) {
      let to = Math.atan2(want.x, want.z)
      const ahead = (h: number, far: number) => this.on(this.x + Math.sin(h) * far, this.z + Math.cos(h) * far, this.y)
      // On a shelf or a banister, follow it instead of stopping at its edge.
      if (!ahead(to, 0.2)) {
        const along = [0.25, -0.25, 0.5, -0.5, 0.75, -0.75].find((a) => ahead(to + a, 0.2) && ahead(to + a, 0.12))
        if (along !== undefined) to += along
      }
      const off = turnTo(this.heading, to), rate = 7 - 2.5 * this.speed / TROT
      this.heading += clamp(off * 0.25, -rate * STEP, rate * STEP)
      goal = (push < 0.6 ? push / 0.6 * WALK : WALK + (push - 0.6) / 0.4 * (TROT - WALK)) * clamp(Math.cos(off) * 1.3 - 0.3, 0, 1)
      const paws = 0.13 + this.speed * 0.07
      if (goal > 0 && (!ahead(this.heading, paws) || !ahead(this.heading, 0.1))) { goal = 0; this.speed = 0; this.peering = Math.abs(off) < 0.6 }
    }
    // Keep pushing, and it jumps down.
    this.leaning = this.peering ? this.leaning + STEP : Math.max(0, this.leaning - 2 * STEP)
    if (this.leaning > LEAN) {
      const to = this.findLanding(this.heading, true)
      if (to) return this.launch(to)
      this.leaning = 0
    }
    this.speed += clamp(goal - this.speed, -7 * STEP, 3.2 * STEP)
    if (Math.abs(this.speed) < 1e-4) this.speed = 0
    this.x += Math.sin(this.heading) * this.speed * STEP
    this.z += Math.cos(this.heading) * this.speed * STEP
    this.stand(push)
  }
  /** Keeps it out of the walls and on its feet. */
  private stand(push = 0) {
    this.unstick()
    const { x, y, z } = this, g = this.ground(x, z, y)
    if (!g) { this.vy = 0; this.leap = { ...this.leap, from: { x, y, z }, down: true, heavy: false }; this.set('fall'); return }
    this.y = g.y
    if (this.mode !== 'walk') return
    // Shuffle back if two of its paws are over an edge, or turn along a narrow shelf.
    const fx = Math.sin(this.heading) * 0.12, fz = Math.cos(this.heading) * 0.12, front = this.on(x + fx, z + fz, y), back = this.on(x - fx, z - fz, y)
    if (front !== back) { const s = (front ? 1 : -1) * 0.25 * STEP / 0.12; if (this.speed < 0.05 || front) { this.x += fx * s; this.z += fz * s } }
    else if (!front && push < 0.05) { const h = this.settle(x, y, z, this.heading); if (h !== undefined) this.heading += clamp(turnTo(this.heading, h), -2.5 * STEP, 2.5 * STEP) }
  }

  private fly() {
    const { from, to, time, rise, turn, heading, heavy } = this.leap, k = Math.min(1, this.t / time)
    this.x = from.x + (to.x - from.x) * k; this.z = from.z + (to.z - from.z) * k
    this.y = from.y + rise * this.t - FALL * this.t * this.t / 2
    this.heading = turn + turnTo(turn, heading) * Math.min(1, k * 1.4)
    if (k < 1) return
    this.y = to.y
    const g = this.ground(this.x, this.z, this.y, 0.06, 0.12)
    // It moved while the cat was in the air.
    if (!g) { this.vy = rise - FALL * time; this.set('fall'); return }
    this.y = g.y
    this.touchDown(heavy)
  }
  private drop() {
    this.vy -= FALL * STEP
    const y = this.y + this.vy * STEP, g = this.world.below(this.x, this.y + 0.1, this.z, this.y - y + 0.1, GROUND)
    this.y = g ? g.y : y
    this.unstick()
    if (this.y < -1) { const { at: [ax, ay, az] } = house.start; this.place(ax, ay, az) }
    if (g) { this.leap.heavy = this.leap.from.y - this.y > 0.4; this.touchDown(this.leap.heavy) }
  }
  private touchDown(heavy: boolean) {
    this.leap.heavy = heavy
    this.set('recover')
    this.world.tell({ type: 'land', surface: this.surface, heavy })
  }

  private strike() {
    if (!this.tapped && this.t >= TIMES.tap) {
      this.tapped = true
      const { target } = this
      if (target && !target.gone) { this.touch = this.contact(target); this.world.tap(target, this.heading, this.touch) }
    }
    // Tap again as soon as the paw is back, for a quick one-two.
    if (this.t >= TIMES.paw) this.set('walk')
  }
  private eat(push: number) {
    const { bowl } = this.world, dx = bowl.x - this.x, dz = bowl.z - this.z, far = Math.hypot(dx, dz)
    this.heading += clamp(turnTo(this.heading, Math.atan2(dx, dz)), -3 * STEP, 3 * STEP)
    const s = clamp(far - 0.27, -0.3 * STEP, 0.3 * STEP)
    this.x += dx / (far || 1) * s; this.z += dz / (far || 1) * s
    const { world } = this
    if (this.t > 0.5 && Math.floor((this.t - 0.5) / 0.8) !== Math.floor((this.t - STEP - 0.5) / 0.8)) { world.food = Math.max(0, world.food - 0.13); world.tell({ type: 'bite' }) }
    if (push > 0.3 || world.food <= 0.001) this.set('walk')
  }
  private curlUp() {
    const { rest } = this
    if (rest) {
      const k = Math.min(1, 3 * STEP)
      this.x += (rest.x - this.x) * k; this.z += (rest.z - this.z) * k
    }
    if (this.t >= TIMES.curl) { this.set('sleep'); this.world.tell({ type: 'sleep' }) }
  }
}
