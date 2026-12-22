import { MeshoptSimplifier } from 'meshoptimizer'
import { AnimationMixer, BufferAttribute, Group, MathUtils, Mesh, Quaternion, SkinnedMesh, Vector3 } from 'three'
import type { AnimationAction, Object3D } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { TIMES, TROT, WALK, turnTo } from '../sim/Cat.ts'
import type { Surface } from '../sim/Happening.ts'
import { RISER, house } from '../sim/House.ts'
import type { Thing, World } from '../sim/World.ts'
import { Fur } from './Fur.ts'
import { materialName, meshes } from './Models.ts'

const { clamp, damp, lerp, smoothstep, degToRad } = MathUtils
const Y = new Vector3(0, 1, 0)
/** How far one turn of each gait carries the cat, in metres. */
const STRIDES = { walk: 0.8 * WALK, trot: 0.44 * TROT }
/** When each paw comes down in a walk, as a part of the cycle: hind left, front left, hind right, front right. */
const FALLS = [0, 0.25, 0.5, 0.75]
const BODY = ['pelvis', 'spine_2', 'spine_3', 'chest', 'neck_2', 'head']
const LEGS = [['front_l_2', 'front_l_3', 'front_l_4'], ['front_r_2', 'front_r_3', 'front_r_4'], ['hind_l_1', 'hind_l_2', 'hind_l_4'], ['hind_r_1', 'hind_r_2', 'hind_r_4']] as const

/** Where the cat is in this frame, between two steps of the world. */
export interface Stance { x: number; y: number; z: number; heading: number }

/** The top of the stair under a spot, if there is one. */
function stairAt(x: number, z: number) {
  const { x: [x0, x1], bottom, tread, steps } = house.stairs, i = Math.floor((bottom - z) / tread)
  return x > x0 && x < x1 && i >= 0 && i < steps ? (i + 1) * RISER : undefined
}

/** A shadow this small and soft needs far fewer triangles than the coat has. */
function plainShadow(coat: SkinnedMesh) {
  const { geometry } = coat, full = geometry.index!, { position } = geometry.attributes as { position: BufferAttribute }
  const at = Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3))
  const [few] = MeshoptSimplifier.simplify(new Uint32Array(full.array), at, 3, 4000 * 3, 0.03)
  const plain = new BufferAttribute(few, 1)
  coat.onBeforeShadow = () => { geometry.index = plain }
  coat.onAfterShadow = () => { geometry.index = full }
}

/** The cat you see: it blends the clips to match what the simulated cat is doing, then adds the small live things on top. */
export class CatModel {
  readonly root = new Group()
  readonly at: Stance
  readonly fur?: Fur
  onStep?: (surface: Surface, weight: number) => void
  /** On the title screen it just sits there. */
  posing = false
  private world: World
  private model: Object3D
  private bones = new Map<string, Object3D>()
  /** How the clips alone left each bone. */
  private plain = new Map<Object3D, Quaternion>()
  private faces: Mesh[] = []
  private mixer: AnimationMixer
  private actions = new Map<string, AnimationAction>()
  private from: Stance
  private to: Stance
  private phase = 0
  private slope = { to: 0, now: 0 }
  private look = { yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0, weight: 0 }
  private glance: { at: Vector3; until: number } | undefined
  /** The last thing it pushed, and how much longer it will watch it. */
  watched: Thing | undefined
  private watching = 0
  private swing = { at: 0, speed: 0 }
  /** Contented, with half-closed eyes, and fast asleep: 0-1. */
  private soft = 0
  private shut = 0
  private blink = { in: 2, now: 0 }
  private flick = { in: 3, now: 0, side: 'l' }
  private rear = 0
  private time = 0
  private paws = LEGS.map(() => new Vector3())
  /** Where its hind paws pushed off from. */
  private pushed = [new Vector3(), new Vector3()]

  constructor(world: World, gltf: GLTF, layers: number) {
    this.world = world
    const { x, y, z, heading } = world.cat
    this.from = { x, y, z, heading }; this.to = { ...this.from }; this.at = { ...this.from }
    this.model = gltf.scene
    this.root.add(this.model)
    this.root.rotation.order = 'YXZ'
    let coat: SkinnedMesh | undefined
    for (const mesh of meshes(this.model)) {
      mesh.frustumCulled = false; mesh.receiveShadow = true
      mesh.castShadow = /coat|paw/.test(materialName(mesh))
      if (mesh.morphTargetDictionary) this.faces.push(mesh)
      if (mesh instanceof SkinnedMesh && materialName(mesh) === 'coat') coat = mesh
    }
    this.model.traverse((o) => { if ('isBone' in o) { this.bones.set(o.name, o); this.plain.set(o, o.quaternion.clone()) } })
    this.mixer = new AnimationMixer(this.model)
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip).play()
      action.paused = true; action.weight = clip.name === 'sit' ? 1 : 0
      this.actions.set(clip.name, action)
    }
    if (coat) { this.fur = new Fur(coat, layers); plainShadow(coat) }
  }

  /** Call after every step of the world. */
  step() {
    const { cat } = this.world, { x, y, z, heading } = cat
    this.from = this.to; this.to = { x, y, z, heading }
    // Lie along whatever it's standing on: the stairs, mostly.
    const fx = Math.sin(heading) * 0.13, fz = Math.cos(heading) * 0.13
    const front = cat.mode === 'walk' || cat.mode === 'paw' || cat.mode === 'recover' ? cat.ground(x + fx, z + fz, y, 0.2, 0.2) : undefined, back = front && cat.ground(x - fx, z - fz, y, 0.2, 0.2)
    this.slope.to = front && back ? Math.atan2(front.y - back.y, 0.26) : 0
    // Watch what it has just pushed, all the way down.
    if (cat.mode === 'paw' && cat.target) { this.watched = cat.target; this.watching = 1.6 }
    else if (this.falling) this.watching = Math.max(this.watching, 0.9)
    if (this.watching <= 0) this.watched = undefined
  }

  /** What it pushed is on its way down. */
  get falling() { return !!this.watched && !this.watched.gone && this.watched.body.linvel().y < -0.4 }

  update(k: number, dt: number, eye: Vector3) {
    const { at, from, to } = this
    this.time += dt
    at.x = lerp(from.x, to.x, k); at.y = lerp(from.y, to.y, k); at.z = lerp(from.z, to.z, k); at.heading = from.heading + turnTo(from.heading, to.heading) * k
    this.slope.now = damp(this.slope.now, this.slope.to, 9, dt)
    this.root.position.set(at.x, at.y - Math.abs(Math.sin(this.slope.now)) * 0.11, at.z)
    this.root.rotation.set(-this.slope.now, at.heading, 0)
    this.pose(k, dt)
    this.root.updateMatrixWorld(true)
    this.reach(dt)
    this.spring(k)
    this.stairs()
    this.live(dt, eye)
    this.face(dt)
    this.fur?.update(dt)
  }

  /** Is this spot inside its body? */
  holds(at: Vector3) { return BODY.some((name) => this.bones.get(name)!.getWorldPosition(v1).distanceTo(at) < 0.13) }

  // The clips

  /** Chooses the clips for what the cat is doing, and where in each of them it is. */
  private pose(k: number, dt: number) {
    const { cat } = this.world, want = new Map<string, number>(), t = cat.t + (k - 1) / 60
    let rate = 14
    /** Shows a clip at a moment, given as a part of its length. */
    const show = (name: string, part: number, weight = 1) => {
      const action = this.actions.get(name)!, long = action.getClip().duration
      action.time = clamp(part, 0, 0.9999) * long
      want.set(name, weight)
    }
    const loop = (name: string, weight = 1, speed = 1) => show(name, this.time * speed / this.actions.get(name)!.getClip().duration % 1, weight)
    switch (cat.mode) {
      case 'walk': {
        const pace = Math.max(cat.speed, Math.min(0.3, Math.abs(cat.turning) * 0.09))
        if (cat.peering) { loop('peer'); rate = 8 }
        else if (cat.meowing > 0 && pace < 0.1) show('meow', 1 - cat.meowing)
        else if (pace < 0.03) { const sits = this.posing || cat.still > 6; loop(sits ? 'sit' : 'idle'); rate = this.actions.get('sit')!.weight > 0.02 ? 5 : 10 }
        else {
          const move = smoothstep(pace, 0, 0.28), trot = smoothstep(pace, 0.65, 1.25), before = this.phase
          this.phase = (this.phase + pace * dt / (lerp(STRIDES.walk, STRIDES.trot, trot) * Math.max(0.35, move))) % 1
          loop('idle', 1 - move)
          show('walk', this.phase, move * (1 - trot)); show('trot', this.phase, move * trot)
          for (const f of FALLS) if ((before <= f && this.phase > f) || (before > this.phase && (f > before || f < this.phase))) this.onStep?.(cat.surface, move * (0.5 + trot * 0.5))
        }
        break
      }
      case 'ready': show(cat.leap.down ? 'drop_ready' : 'jump_ready', t / TIMES.ready); rate = 22; break
      case 'air': show(cat.leap.down ? 'drop' : 'jump_up', t / cat.leap.time); rate = 26; break
      case 'fall': show('drop', 0.6 + t); rate = 12; break
      case 'recover': show(cat.leap.heavy ? 'land_heavy' : 'land_light', t / (cat.leap.heavy ? TIMES.heavy : TIMES.light)); rate = 30; break
      case 'paw': show(`paw_${cat.side}`, t < TIMES.tap ? t / TIMES.tap / 3 : 1 / 3 + (t - TIMES.tap) / (TIMES.paw - TIMES.tap) * 2 / 3); rate = 24; break
      case 'eat': loop('eat'); rate = 7; break
      case 'curl': show('curl', t / TIMES.curl); rate = 9; break
      case 'sleep': show('sleep', t / 5 % 1); rate = 9; break
      case 'wake': show('wake', t / TIMES.wake); rate = 12; break
    }
    const ease = 1 - Math.exp(-rate * dt)
    let all = 0
    for (const [name, action] of this.actions) {
      action.weight += ((want.get(name) ?? 0) - action.weight) * ease
      if (action.weight < 0.002) action.weight = 0
      all += action.weight
    }
    for (const action of this.actions.values()) action.weight /= all || 1
    // The mixer only writes what has changed since the last frame. Take off what was added to the clips then, or it piles up.
    for (const [bone, turn] of this.plain) bone.quaternion.copy(turn)
    this.mixer.update(0)
    for (const [bone, turn] of this.plain) turn.copy(bone.quaternion)
  }

  // Bones

  /** Turns a bone about an axis of the world, on top of what the clips did. */
  private turn(bone: Object3D, turn: Quaternion) {
    const parent = bone.parent!.getWorldQuaternion(q1)
    bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
    bone.updateMatrixWorld(true)
  }
  /** Bends a leg so that its paw is at `goal`, keeping the paw's own angle. */
  private leg([upper, lower, paw]: readonly [string, string, string], goal: Vector3) {
    const a = this.bones.get(upper)!, b = this.bones.get(lower)!, c = this.bones.get(paw)!
    const pa = a.getWorldPosition(v1), pb = b.getWorldPosition(v2), pc = c.getWorldPosition(v3), flat = c.getWorldQuaternion(q3)
    const ab = pa.distanceTo(pb), bc = pb.distanceTo(pc), far = clamp(pa.distanceTo(goal), Math.abs(ab - bc) + 0.004, (ab + bc) * 0.995)
    const ba = v4.subVectors(pa, pb).normalize(), way = v5.subVectors(pc, pb).normalize()
    const now = Math.acos(clamp(ba.dot(way), -1, 1)), then = Math.acos(clamp((ab * ab + bc * bc - far * far) / (2 * ab * bc), -1, 1)), axis = v6.crossVectors(ba, way)
    if (axis.lengthSq() < 1e-8) return
    this.turn(b, q2.setFromAxisAngle(axis.normalize(), then - now))
    this.turn(a, q2.setFromUnitVectors(c.getWorldPosition(v3).sub(pa).normalize(), v4.subVectors(goal, pa).normalize()))
    this.turn(c, q2.copy(flat).multiply(c.getWorldQuaternion(q4).invert()))
  }
  private pawAt(i: number, out: Vector3) { return this.bones.get(LEGS[i]![2])!.getWorldPosition(out) }

  /** The tapping paw goes to the thing, and the cat rears up on its hind legs for one that's high. */
  private reach(dt: number) {
    const { cat } = this.world, tapping = cat.mode === 'paw' && cat.touch, t = cat.t
    const out = tapping ? smoothstep(t, 0, TIMES.tap * 0.9) * (1 - smoothstep(t, TIMES.tap + 0.05, TIMES.paw)) : 0
    const high = tapping ? clamp((cat.touch!.y - this.at.y - 0.2) / 0.3, 0, 1) : 0
    this.rear = damp(this.rear, tapping && t < TIMES.paw - 0.1 ? high : 0, 16, dt)
    if (this.rear > 0.01) {
      const hind = [2, 3].map((i) => this.pawAt(i, this.paws[i]!)), pelvis = this.bones.get('pelvis')!
      this.turn(pelvis, q2.setFromAxisAngle(v1.set(Math.cos(this.at.heading), 0, -Math.sin(this.at.heading)), -degToRad(58) * this.rear))
      this.leg(LEGS[2]!, hind[0]!); this.leg(LEGS[3]!, hind[1]!)
    }
    if (out > 0.01) { const i = cat.side === 'l' ? 0 : 1, goal = this.pawAt(i, v7); goal.lerp(v8.copy(cat.touch!), out * 0.9); this.leg(LEGS[i]!, goal) }
  }
  /**
   * Jumps up front first. It rears up on its hind legs, they push off from where they stood and trail behind it, and then it levels
   * out to land. The steeper the jump, the more upright it goes.
   */
  private spring(k: number) {
    const { cat } = this.world, { leap: { from, to, rise, time, down }, mode } = cat, air = mode === 'air'
    if (down || (!air && mode !== 'ready')) return
    const t = cat.t + (k - 1) / 60, part = air ? clamp(t / time, 0, 1) : 0
    const steep = Math.atan2(rise, Math.hypot(to.x - from.x, to.z - from.z) / time)
    const up = air ? lerp(0.65, 1, smoothstep(part, 0, 0.12)) * (1 - smoothstep(part, 0.35, 0.85)) : 0.65 * smoothstep(t, TIMES.ready * 0.35, TIMES.ready)
    if (!air) for (const i of [0, 1]) this.pawAt(i + 2, this.pushed[i]!)
    const across = new Vector3(Math.cos(this.at.heading), 0, -Math.sin(this.at.heading)), tip = steep * 0.5 * up
    this.turn(this.bones.get('pelvis')!, q2.setFromAxisAngle(across, -tip))
    // It keeps its eyes on where it's going, not on the ceiling.
    for (const name of ['neck_2', 'head']) this.turn(this.bones.get(name)!, q2.setFromAxisAngle(across, tip * 0.45))
    const push = 1 - smoothstep(part, 0.2, 0.5)
    if (push) for (const i of [0, 1]) {
      const leg = LEGS[i + 2]!, [hip, knee, paw] = leg.map((name) => this.bones.get(name)!.getWorldPosition(new Vector3())) as [Vector3, Vector3, Vector3]
      const far = v7.subVectors(this.pushed[i]!, hip).clampLength(0, hip.distanceTo(knee) + knee.distanceTo(paw)).add(hip)
      this.leg(leg, paw.lerp(far, push))
    }
  }
  /** The simulated cat walks up a ramp. Its paws find the real steps. */
  private stairs() {
    if (Math.abs(this.slope.now) < 0.15) return
    const rise = Math.tan(this.slope.now), { at } = this
    for (let i = 0; i < 4; i++) {
      const paw = this.pawAt(i, this.paws[i]!), top = stairAt(paw.x, paw.z)
      if (top === undefined) continue
      const along = (paw.x - at.x) * Math.sin(at.heading) + (paw.z - at.z) * Math.cos(at.heading), lifted = Math.max(0, paw.y - this.root.position.y - along * rise)
      paw.y = top + lifted + 0.012
      this.leg(LEGS[i]!, paw)
    }
  }

  // Life

  /** What it's looking at: a thing it could push, one it has just pushed, or whatever takes its fancy. */
  private interest(dt: number, eye: Vector3): Vector3 | undefined {
    const { cat, things } = this.world
    this.watching -= dt
    if (this.watched) return v7.copy(this.watched.body.worldCom())
    if (cat.target) return v7.copy(cat.target.body.worldCom())
    if (cat.speed > 0.1) { this.glance = undefined; return }
    if (!this.glance || this.time > this.glance.until) {
      const near = things.filter((t) => !t.gone && Math.hypot(t.home.at.x - cat.x, t.home.at.z - cat.z) < 2.2 && Math.abs(t.home.at.y - cat.y) < 1.8), pick = near[Math.floor(Math.random() * near.length * 1.6)]
      this.glance = { at: pick ? new Vector3().copy(pick.body.worldCom()) : eye.clone(), until: this.time + 1.5 + Math.random() * 3 }
    }
    return v7.copy(this.glance.at)
  }
  private live(dt: number, eye: Vector3) {
    const { cat } = this.world, { look, swing } = this, get = (name: string) => this.bones.get(name)!
    const across = v8.set(Math.cos(this.at.heading), 0, -Math.sin(this.at.heading)).clone()

    // Head, then eyes for whatever the head doesn't cover.
    const free = cat.mode === 'walk' || cat.mode === 'recover' ? (cat.peering ? 0.35 : cat.meowing > 0 ? 0.3 : 1) : cat.mode === 'paw' ? 0.6 : 0, target = free ? this.interest(dt, eye) : undefined
    let yaw = clamp(cat.turning * 0.16, -0.5, 0.5), pitch = 0
    if (target) {
      const d = target.sub(get('head').getWorldPosition(v1)), far = Math.hypot(d.x, d.z)
      yaw = clamp(turnTo(this.at.heading, Math.atan2(d.x, d.z)), -1.25, 1.25); pitch = clamp(Math.atan2(-d.y, far), -0.6, 0.75)
      if (far < 0.05) yaw = pitch = 0
    }
    look.weight = damp(look.weight, free, 8, dt)
    look.yaw = damp(look.yaw, yaw, 6, dt); look.pitch = damp(look.pitch, pitch, 6, dt)
    look.eyeYaw = damp(look.eyeYaw, clamp(yaw - look.yaw, -0.3, 0.3), 20, dt); look.eyePitch = damp(look.eyePitch, clamp(pitch - look.pitch, -0.2, 0.2), 20, dt)
    for (const [name, share] of [['neck_1', 0.25], ['neck_2', 0.3], ['head', 0.45]] as const) {
      this.turn(get(name), q2.setFromAxisAngle(Y, look.yaw * share * look.weight * 0.85))
      this.turn(get(name), q2.setFromAxisAngle(v1.copy(across).applyAxisAngle(Y, look.yaw * look.weight), look.pitch * share * look.weight * 0.8))
    }
    for (const name of ['eye_l', 'eye_r']) this.turn(get(name), q2.setFromAxisAngle(Y, look.eyeYaw).multiply(q3.setFromAxisAngle(across, look.eyePitch)))
    // A meow on the move only needs the mouth.
    if (cat.meowing > 0 && this.actions.get('meow')!.weight < 0.5) this.turn(get('jaw'), q2.setFromAxisAngle(across, Math.sin(Math.PI * (1 - cat.meowing)) * 0.42))

    // One ear flicks now and then.
    const { flick } = this
    if ((flick.in -= dt) < 0) { flick.in = 1.5 + Math.random() * (cat.mode === 'sleep' ? 9 : 5); flick.now = 1; flick.side = Math.random() < 0.5 ? 'l' : 'r' }
    flick.now = Math.max(0, flick.now - dt / 0.3)
    if (flick.now) this.turn(get(`ear_${flick.side}_1`), q2.setFromAxisAngle(Y, Math.sin(flick.now * 12) * 0.28 * flick.now))

    // The tail trails behind when it turns, and swings past when it stops.
    if (cat.mode === 'sleep' || cat.mode === 'curl') swing.at = damp(swing.at, 0, 6, dt)
    else {
      const steps = Math.max(1, Math.round(dt * 120))
      for (let i = 0; i < steps; i++) { swing.speed += ((clamp(-cat.turning * 0.09, -0.3, 0.3) - swing.at) * 60 - swing.speed * 7) * dt / steps; swing.at += swing.speed * dt / steps }
    }
    const sway = cat.mode === 'walk' && !this.posing ? Math.sin(this.time * 1.7) * 0.03 : 0, perky = this.actions.get('walk')!.weight * 0.13 + this.actions.get('trot')!.weight * 0.05
    for (let i = 1; i < 8; i++) this.turn(get(`tail_${i}`), q2.setFromAxisAngle(Y, swing.at * 0.32 + sway * (i > 3 ? 1.6 : 0.4)).multiply(q3.setFromAxisAngle(across, i < 6 ? perky : -perky)))
  }
  private face(dt: number) {
    const { cat } = this.world, { blink } = this, asleep = cat.mode === 'sleep' || (cat.mode === 'curl' && cat.t > 1.9) || (cat.mode === 'wake' && cat.t < 0.4)
    if ((blink.in -= dt) < 0) { blink.in = 1.5 + Math.random() * 5; blink.now = 1 }
    blink.now = Math.max(0, blink.now - dt / 0.2)
    this.soft = damp(this.soft, asleep ? 1 : cat.mode === 'eat' ? 0.55 : cat.mode === 'wake' ? 0.7 : cat.still > 9 ? 0.45 : 0, 2.5, dt)
    this.shut = damp(this.shut, asleep ? 1 : 0, 6, dt)
    const lids = Math.max(this.shut, Math.sin(blink.now * Math.PI)), soft = this.soft * (1 - lids)
    for (const { morphTargetDictionary: names, morphTargetInfluences: amounts } of this.faces) for (const [name, amount] of [['blink', lids], ['soft', soft]] as const) if (names![name] !== undefined) amounts![names![name]!] = amount
  }

  dispose() { this.fur?.dispose(); this.mixer.stopAllAction() }
}
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3(), v7 = new Vector3(), v8 = new Vector3()
const q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), q4 = new Quaternion()
