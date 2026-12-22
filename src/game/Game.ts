import { ACESFilmicToneMapping, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three'
import type { Texture } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { turnTo } from '../sim/Cat.ts'
import { STEP } from '../sim/Groups.ts'
import type { Point } from '../sim/Happening.ts'
import { floorOf, house, inHouse, rad, roomAt } from '../sim/House.ts'
import { World } from '../sim/World.ts'
import { Air } from './Air.ts'
import { CatModel } from './CatModel.ts'
import { ChaseCamera } from './ChaseCamera.ts'
import { Effects } from './Effects.ts'
import { HouseView, cut } from './HouseView.ts'
import { Input } from './Input.ts'
import { Light } from './Light.ts'
import { load } from './Models.ts'
import { Sound, readMuted, saveMuted } from './Sound.ts'
import { ThingsView } from './ThingsView.ts'

type State = 'title' | 'playing' | 'asleep' | 'paused'
/** Seconds before the corner buttons fade while you play, and before the cat takes itself off to bed. */
const QUIET = 3, DOZE = 30
/** Metres from the middle of the curled-up cat that count as touching it. */
const CURLED = 0.2
/** Megabytes to download before the first picture, for the loading bar. */
const WEIGHT = { cat: 3, house: 14, things: 3.3, light: 0.35 }

export class Game {
  readonly renderer: WebGLRenderer
  readonly world: World
  state: State = 'title'
  private scene = new Scene()
  private chase: ChaseCamera
  private house: HouseView
  private things: ThingsView
  private cat: CatModel
  private effects: Effects
  private air = new Air()
  private light: Light
  private input: Input
  private sound?: Sound
  private root: HTMLElement
  private hints: Hints
  private muted = readMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private windows: Point[] = []
  private room = ''
  private accumulator = 0
  private last = 0
  private quiet = 0
  private drawn: () => void
  private ratio: number
  private layers: number
  private slow = { time: 0, frames: 0 }
  private stats?: HTMLElement
  private lock?: WakeLockSentinel
  private controller = new AbortController()

  /** Loads everything, then starts. `progress` is told how much has arrived, 0-1. */
  static async create(root: HTMLElement, progress: (part: number) => void, drawn: () => void) {
    const got: Record<string, number> = {}, total = WEIGHT.cat + WEIGHT.house + WEIGHT.things + WEIGHT.light * house.rooms.length
    const tell = (name: string, amount: number) => { got[name] = amount; progress(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / total)) }
    const file = (name: 'cat' | 'house' | 'things') => load(name, (bytes) => tell(name, Math.min(WEIGHT[name], bytes / 1e6))).then((gltf) => { tell(name, WEIGHT[name]); return gltf })
    let lit = 0
    const [world, cat, home, things, light] = await Promise.all([World.create(), file('cat'), file('house'), file('things'), HouseView.light(() => tell('light', ++lit * WEIGHT.light))])
    return new Game(root, world, new URLSearchParams(location.search), { cat, home, things, light }, drawn)
  }

  private constructor(root: HTMLElement, world: World, query: URLSearchParams, files: { cat: GLTF; home: GLTF; things: GLTF; light: Map<string, Texture> }, drawn: () => void) {
    this.root = root; this.world = world; this.drawn = drawn
    const canvas = root.querySelector('canvas')!, coarse = matchMedia('(pointer: coarse)').matches
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.5
    this.renderer.shadowMap.enabled = true
    this.ratio = Math.min(devicePixelRatio, coarse ? 1.75 : 2)
    this.layers = coarse ? 10 : 16
    this.start(query)

    this.chase = new ChaseCamera(world)
    this.house = new HouseView(files.home, files.light, query.has('boxes'))
    this.things = new ThingsView(world, files.things)
    this.cat = new CatModel(world, files.cat, this.layers)
    this.effects = new Effects(world)
    this.light = new Light(coarse ? 2048 : 4096)
    this.scene.add(this.house.root, this.things.root, this.cat.root, this.effects.root, this.air.root, this.light.sun, this.light.sun.target, this.light.kept)
    this.scene.environmentIntensity = 1.9 // The rooms' pictures hold less light than the baked walls do.
    this.expose()
    for (const w of house.walls) for (const o of w.openings) if (o.kind === 'window') this.windows.push(w.axis === 'x' ? { x: o.at, y: house.floors[w.floor]! + 1, z: w.at } : { x: w.at, y: house.floors[w.floor]! + 1, z: o.at })

    this.input = new Input(root, { jump: () => this.act('jump'), paw: () => this.act('paw'), meow: () => this.act('meow'), pause: () => this.pause(), mute: () => this.mute(), tap: (x, y) => this.touch(x, y) })
    this.hints = new Hints(root.querySelector('#hint')!, world, () => root.classList.contains('touch'))
    this.cat.onStep = (surface, weight) => this.sound?.step(surface, weight)
    this.cat.posing = true

    const { signal } = this.controller
    for (const id of ['start', 'resume']) root.querySelector(`#${id}`)!.addEventListener('click', () => this.play(), { signal })
    for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) addEventListener(type, () => { this.quiet = 0 }, { signal, passive: true })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.state === 'playing') this.pause(); this.sound?.setActive(false) } else { this.sound?.setActive(this.state === 'playing' || this.state === 'asleep'); this.stayAwake() }
    }, { signal })
    // A phone can take the graphics away while you're elsewhere. three.js puts back what was loaded, but not what was drawn here.
    canvas.addEventListener('webglcontextrestored', () => { this.expose(); this.draw(0) }, { signal })
    if (query.has('stats')) { this.stats = document.createElement('output'); this.stats.className = 'stats'; root.append(this.stats) }
    this.showMuted()

    const sizer = new ResizeObserver(() => { this.resize(); if (this.state === 'paused') this.draw(0) })
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    this.resize()
    this.last = performance.now()
    this.renderer.setAnimationLoop((now) => this.frame(now))
  }

  /** `?room=kitchen` and `?at=fridge` start somewhere else. */
  private start(query: URLSearchParams) {
    const { cat } = this.world, room = house.rooms.find((r) => r.id === query.get('room')), piece = house.furniture.find((f) => f.id === query.get('at'))
    if (piece) {
      const model = house.models[piece.model]!, tops = [...model.solids].sort((a, b) => b[1]! + b[4]! - a[1]! - a[4]!)
      for (const [x, y, z, , h] of tops as [number, number, number, number, number][]) {
        const p = inHouse(piece.id, x, y + h, z)
        if (cat.standable(p.x, p.y, p.z)) return cat.place(p.x, p.y, p.z, rad(piece.turn))
      }
    }
    const [x0, z0, x1, z1] = (room ?? house.rooms.find((r) => r.id === piece?.room))?.rects.at(-1) ?? []
    if (x0 === undefined) return
    const at = piece?.at ?? [(x0 + x1!) / 2, 0, (z0! + z1!) / 2], y = floorOf(room?.id ?? piece!.room)
    for (let far = 0; far < 3; far += 0.15) for (let a = 0; a < 6.2; a += 0.5) {
      const x = at[0]! + Math.sin(a) * far, z = at[2]! + Math.cos(a) * far
      if (x > x0 && x < x1! && z > z0! && z < z1! && Math.abs((cat.ground(x, z, y)?.y ?? 9) - y) < 0.05 && cat.standable(x, y, z)) return cat.place(x, y, z, piece ? Math.atan2(at[0]! - x, at[2]! - z) : Math.PI)
    }
  }

  private show(state: State) { this.state = state; this.root.dataset.state = state }
  private play() {
    if (this.state === 'playing' || this.state === 'asleep') return
    if (this.state === 'title') { this.chase.reset(); this.cat.posing = false }
    this.show(this.world.cat.mode === 'sleep' ? 'asleep' : 'playing')
    this.quiet = 0
    this.input.clear()
    ;(document.activeElement as HTMLElement | null)?.blur()
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* Sound is optional. */ }
    this.stayAwake()
  }
  private pause() {
    if (this.state === 'title') return
    if (this.state === 'paused') return this.play()
    this.show('paused')
    this.input.clear()
    this.sound?.setActive(false)
    void this.lock?.release()
    this.root.querySelector<HTMLElement>('#resume')!.focus({ preventScroll: true })
  }
  private act(action: 'jump' | 'paw' | 'meow') { if (this.state === 'playing' || this.state === 'asleep') this.world.cat[action]() }
  /** Touching the sleeping cat wakes it. Touching anywhere else doesn't. */
  private touch(x: number, y: number) {
    if (this.state !== 'asleep') return
    const { at } = this.cat
    if (this.ray(x, y).distanceToPoint(new Vector3(at.x, at.y + 0.08, at.z)) < CURLED) this.world.cat.rouse()
  }
  /** The line into the scene through a point on the screen. */
  private ray(x: number, y: number) {
    const { left, top, width, height } = this.renderer.domElement.getBoundingClientRect(), caster = new Raycaster()
    caster.setFromCamera(new Vector2((x - left) / width * 2 - 1, 1 - (y - top) / height * 2), this.chase.camera)
    return caster.ray
  }
  /** Which way is forward: towards the mouse, or straight ahead if you aren't using one. */
  private forward() {
    const { mouse } = this.input, { at } = this.cat
    if (!mouse) return this.chase.yaw
    // Where it points to on the floor the cat is on. Above the horizon, that's far away.
    const { origin, direction } = this.ray(mouse.x, mouse.y), far = direction.y < 0 ? Math.min(50, (at.y - origin.y) / direction.y) : 50
    const x = origin.x + direction.x * far - at.x, z = origin.z + direction.z * far - at.z
    return Math.hypot(x, z) < CURLED ? this.world.cat.heading : Math.atan2(x, z)
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.showMuted() }
  private showMuted() { this.root.querySelector('#mute')!.setAttribute('aria-pressed', String(this.muted)) }
  /** Without this an iPad dims while the cat sleeps. */
  private stayAwake() {
    if ((this.state !== 'playing' && this.state !== 'asleep') || (this.lock && !this.lock.released)) return
    navigator.wakeLock?.request('screen').then((lock) => { this.lock = lock }, () => {})
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    if (!width || !height) return
    this.renderer.setPixelRatio(Math.min(this.ratio, 2560 / Math.max(width, height)))
    this.renderer.setSize(width, height, false)
    this.chase.resize(width, height)
  }
  /** If the device can't keep up, draw fewer layers of fur, then fewer pixels. */
  private pace(ms: number) {
    const s = this.slow
    if (ms > 250) { s.time = s.frames = 0; return }
    s.time += ms; s.frames++
    if (s.time < 3000) return
    if (s.time / s.frames > 21) {
      if (this.layers > 6 && this.cat.fur) { this.layers = Math.max(6, this.layers - 4); this.cat.fur.layers = this.layers }
      else if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.resize() }
    }
    s.time = s.frames = 0
  }

  private frame(now: number) {
    const ms = now - this.last, dt = Math.min(0.1, ms / 1000)
    this.last = now
    if (this.state === 'paused') return
    if (this.state !== 'title') this.pace(ms)
    const { cat } = this.world, { move } = this.input, yaw = move.y > 0 ? this.forward() : this.chase.yaw, live = this.state === 'playing' || this.state === 'asleep'
    cat.want = live ? { x: Math.sin(yaw) * move.y - Math.cos(yaw) * move.x, z: Math.cos(yaw) * move.y + Math.sin(yaw) * move.x } : { x: 0, z: 0 }
    this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.world.step(); this.things.step(); this.cat.step()
      this.accumulator -= STEP
    }
    if (live) {
      const asleep = cat.mode === 'sleep' || (cat.mode === 'curl' && cat.t > 1.5)
      if (asleep !== (this.state === 'asleep')) this.show(asleep ? 'asleep' : 'playing')
      this.quiet += dt
      if (this.quiet > DOZE && cat.still > DOZE) { cat.doze(); this.quiet = QUIET }
      this.root.classList.toggle('quiet', this.quiet >= QUIET)
      this.root.querySelector<HTMLElement>('#paw')!.dataset.does = cat.does
      this.root.querySelector<HTMLElement>('#jump')!.toggleAttribute('data-ready', !!cat.landing)
    }
    this.listen()
    if (live) this.hints.update(dt)
    this.draw(dt)
    if (this.stats) {
      const { triangles, calls } = this.renderer.info.render, { x, y, z } = cat
      this.stats.textContent = `${(1000 / ms).toFixed(0)} fps  ${this.renderer.domElement.width}×${this.renderer.domElement.height}  ${(triangles / 1000).toFixed(0)}k triangles  ${calls} calls  ${this.layers} layers\n${this.room} ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}  ${cat.mode} ${cat.does}`
    }
  }

  /** Passes on what has just happened, and how near it was. */
  private listen() {
    const { cat, things } = this.world, near = (p: Point) => Math.max(0, 1 - Math.hypot(p.x - cat.x, (p.y - cat.y) * 1.5, p.z - cat.z) / 7)
    const pan = (p: Point) => { const off = turnTo(this.chase.yaw, Math.atan2(p.x - cat.x, p.z - cat.z)); return -Math.sin(off) * Math.min(1, Math.hypot(p.x - cat.x, p.z - cat.z)) * 0.8 }
    for (const event of this.world.take()) {
      this.effects.hear(event)
      if (!cat.dozing) this.hints.hear(event.type) // It hasn't shown you anything new by doing it itself.
      const at = 'at' in event ? event.at : cat
      this.sound?.hear(event.type === 'spill' ? { ...event, size: event.size * 9 } : event, near(at), pan(at))
    }
    if (!this.sound) return
    let roll = 0
    for (const t of things) {
      if (t.gone || !t.kind.rolls || t.body.isSleeping()) continue
      const v = t.body.linvel(), w = t.body.angvel()
      if (Math.hypot(w.x, w.z) > 1.5 && Math.abs(v.y) < 0.5) roll = Math.max(roll, Math.min(1, Math.hypot(v.x, v.z) / 1.4) * near(t.body.translation()))
    }
    const purr = cat.mode === 'sleep' ? 1 : cat.mode === 'curl' ? cat.t / 2.4 : cat.mode === 'eat' ? 0.35 : 0
    this.sound.update({ purr, roll, outside: Math.max(0.15, ...this.windows.map((w) => 1 - Math.hypot(w.x - cat.x, w.y - cat.y, w.z - cat.z) / 3.5)) })
  }

  private draw(dt: number) {
    const k = this.accumulator / STEP, { cat, chase, scene } = this, { camera } = chase
    cat.update(k, dt, camera.position)
    chase.update(cat.at, dt, this.input.takeLook(), this.state === 'title' ? 'title' : this.state === 'asleep' ? 'nap' : 'play', this.calm.matches, cat.watched?.body.worldCom())
    const { x, y, z } = camera.position, here = roomAt(x, y, z), room = roomAt(cat.at.x, cat.at.y + 0.2, cat.at.z)
    this.house.look(here, room)
    if (room !== this.room) { this.room = room; scene.environment = this.light.in(room) }
    cut.uCat.value.set(cat.at.x, cat.at.y + 0.17, cat.at.z).applyMatrix4(camera.matrixWorldInverse)
    this.things.update(k, dt, (id) => this.house.rooms.get(id)!.group.visible)
    if (this.things.stale) this.keep()
    this.effects.update(dt); this.air.update(dt, camera)
    this.renderer.render(scene, camera)
    if (this.drawn) { this.drawn(); this.drawn = undefined! }
  }

  /** Draws the kept shadows and the light of each room. */
  private expose() {
    this.keep()
    this.light.capture(this.renderer, this.scene, this.house, [this.things.root, this.cat.root, this.effects.root, this.air.root])
    this.room = ''
    // Get every material ready now, even what isn't showing yet, so that the first spill doesn't make it stutter.
    this.scene.environment = this.light.in('hall')
    this.renderer.compile(this.scene, this.chase.camera)
  }
  private keep() { this.house.casting(() => this.things.casting(() => this.light.keep(this.renderer, this.scene, [this.house.root, this.things.root]))) }

  dispose() {
    this.controller.abort(); this.renderer.setAnimationLoop(null)
    this.input.dispose(); this.sound?.dispose(); this.cat.dispose(); this.effects.dispose(); this.air.dispose(); void this.lock?.release(); this.stats?.remove()
    this.world.dispose(); this.renderer.dispose()
  }
}

/** One short line of help at a time, only when it's useful, and never again once you've done it. */
class Hints {
  private done = new Set<string>()
  private showing = ''
  private time = 0
  private walked = 0
  private box: HTMLElement
  private world: World
  private touch: () => boolean

  constructor(box: HTMLElement, world: World, touch: () => boolean) { this.box = box; this.world = world; this.touch = touch }

  hear(type: string) {
    const learnt = ({ tap: 'nudge', jump: 'jump', fill: 'meow', bite: 'eat', sleep: 'curl' } as Record<string, string>)[type]
    if (learnt) this.done.add(learnt)
    if (type === 'meow') this.done.add('voice')
    // The list of keys goes once you've used them all. It's still on the pause screen.
    if (['nudge', 'jump', 'voice'].every((k) => this.done.has(k))) this.box.parentElement!.classList.add('learnt')
  }
  private *useful(): Generator<[string, string, string]> {
    const { cat, food, bowl } = this.world
    yield ['walk', 'Drag on the left to walk', 'Hold W to walk towards the mouse. A, S and D work too']
    if (Math.hypot(bowl.x - cat.x, bowl.z - cat.z) < 1.2 && Math.abs(bowl.y - cat.y) < 0.3 && food < 0.1) yield ['meow', 'An empty bowl. Try a meow', 'An empty bowl. Try a meow, with Q']
    if (cat.does === 'nudge') yield ['nudge', 'Press the paw to give it a nudge', 'E gives it a nudge']
    if (cat.does === 'eat') yield ['eat', 'Press the paw to eat', 'E to eat']
    if (cat.does === 'curl') yield ['curl', 'Curl up here, and the house tidies itself', 'E to curl up. The house tidies itself while you sleep']
    if (cat.landing) yield ['jump', 'Jump lands on the paw mark', 'Space jumps to the paw mark']
  }
  update(dt: number) {
    this.walked += this.world.cat.speed * dt
    if (this.walked > 0.8) this.done.add('walk')
    this.time += dt
    if (this.showing) {
      // Long enough to read, then out of the way, even if you'd rather not.
      if (this.time > 9) this.done.add(this.showing)
      if (!this.done.has(this.showing) || this.time < 1.2) return
      this.showing = ''; this.time = 0
      delete this.box.dataset.show
      return
    }
    if (this.time < 1.5 || this.world.cat.busy) return
    for (const [id, touch, keys] of this.useful()) if (!this.done.has(id)) {
      this.showing = id; this.time = 0
      this.box.textContent = this.touch() ? touch : keys
      this.box.dataset.show = ''
      return
    }
  }
}
