import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { turnTo } from '../sim/Cat.ts'
import { FURNITURE, PANE, THING, WALL } from '../sim/Groups.ts'
import type { Point } from '../sim/Happening.ts'
import type { World } from '../sim/World.ts'
import type { Stance } from './CatModel.ts'

const { clamp, smoothstep } = MathUtils
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
/** How far the drag of a finger or mouse turns the view, in radians a pixel. */
const DRAG = 0.0052
/** Seconds after you last looked round before the camera drifts back behind the cat. */
const PATIENCE = 1.6

export type Shot = 'title' | 'play' | 'nap'

/** Follows behind the cat at its own height, easing round after it, and comes closer when a wall is in the way. */
export class ChaseCamera {
  readonly camera = new PerspectiveCamera(50, 1, 0.04, 40)
  /** Which way it looks, in radians about +Y: 0 looks along +Z. */
  yaw = 0
  private pitch = 0
  private near = 1
  private looked = PATIENCE
  private y = 0
  private lift = 0
  private started = false
  private drift = 0
  private aim = new Vector3()
  /** Where the last thing over the edge was, how long to keep watching it, and how far the view leans towards it. */
  private fell = new Vector3()
  private watch = 0
  private drop = 0
  private rise = 0
  private world: World

  constructor(world: World) { this.world = world }

  resize(width: number, height: number) { this.camera.aspect = width / height }
  /** Starts again behind the cat. */
  reset() { this.started = false }

  /** Which side to see its face from, with no furniture in front. */
  private portrait(cat: Stance) {
    const open = (turn: number) => this.world.clear({ x: cat.x, y: cat.y + 0.3, z: cat.z }, { x: cat.x - Math.sin(cat.heading + turn) * 1.5, y: cat.y + 0.4, z: cat.z - Math.cos(cat.heading + turn) * 1.5 }, 0.12, WALL | PANE | FURNITURE | THING)
    return [2.5, -2.5, 2.8, -2.8, 2.1, -2.1, 1.7, -1.7].reduce((best, turn) => open(turn) > open(best) + 0.05 ? turn : best)
  }

  update(cat: Stance, dt: number, look: { x: number; y: number }, shot: Shot, calm: boolean, fell?: Point) {
    const sim = this.world.cat, { camera } = this, first = !this.started, narrow = smoothstep(1.2 - camera.aspect, 0, 0.7)
    if (first) { this.started = true; this.yaw = cat.heading + (shot === 'title' ? this.portrait(cat) : 0); this.y = cat.y; this.near = 1; this.pitch = 0; this.drift = 0 }

    if (look.x || look.y) { this.looked = 0; this.yaw -= look.x * DRAG; this.pitch = clamp(this.pitch + look.y * DRAG * 0.7, -0.35, 0.8) }
    else this.looked += dt
    if (shot === 'play') {
      this.drift = 0
      // Turn after the cat rather than with it. Walking towards the camera doesn't spin it round.
      const off = turnTo(this.yaw, cat.heading), moving = clamp(sim.speed / 0.8, 0, 1), away = smoothstep(Math.PI - Math.abs(off), 0.25, 1.1)
      if (this.looked > PATIENCE || moving > 0.3) this.yaw += clamp(off, -1.2, 1.2) * ease(1.7 * moving * away * smoothstep(this.looked, 0.2, PATIENCE), dt)
      if (this.looked > PATIENCE && moving > 0.3) this.pitch -= this.pitch * ease(0.8, dt)
    } else {
      this.drift += dt
      // Hold still where you've turned it to, for a while.
      if (!calm && this.looked > PATIENCE) this.yaw += dt * (shot === 'nap' ? 0.05 : 0.035) * Math.min(1, this.drift / 3)
    }

    // Lean over when the cat does, and look down a little further from high up.
    // When something has gone over the edge, that's what you want to see.
    if (fell && fell.y < cat.y - 0.12) { this.fell.set(fell.x, fell.y, fell.z); this.watch = 1.1 }
    this.watch -= dt
    const over = shot === 'play' && (this.watch > 0 || sim.peering || sim.leap.down && (sim.mode === 'ready' || sim.mode === 'air')) ? 1 : 0
    this.lift += (over - this.lift) * ease(this.watch > 0 ? 5 : 2.5, dt)
    this.drop += ((shot === 'play' && this.watch > 0 ? 0.55 : 0) - this.drop) * ease(4, dt)
    this.y += (cat.y - this.y) * (first ? 1 : ease(6, dt))
    const down = clamp(0.2 + this.pitch + this.lift * 0.28 + (shot === 'nap' ? 0.18 : 0), -0.16, 1.15)
    const far = (shot === 'nap' ? 1.15 + Math.min(1, this.drift / 14) * 0.5 : shot === 'title' ? 1.25 : 1.15) + narrow * 0.42 + this.lift * 0.12
    const tx = cat.x, ty = this.y + 0.2, tz = cat.z, flat = Math.cos(down) * far
    const x = tx - Math.sin(this.yaw) * flat, y = Math.max(ty + Math.sin(down) * far, this.y + 0.07), z = tz - Math.cos(this.yaw) * flat

    // Come in at once when there's a wall, and back out slowly.
    let free = Math.max(0.05, this.world.clear({ x: tx, y: ty, z: tz }, { x, y, z }, 0.1) - 0.02)
    // Furniture on the way dissolves, but the camera can't be inside it.
    while (free > 0.2 && this.world.inside({ x: tx + (x - tx) * free, y: ty + (y - ty) * free, z: tz + (z - tz) * free }, 0.07)) free -= 0.06
    this.near = free < this.near || first ? free : this.near + (free - this.near) * ease(2.2, dt)
    camera.position.set(tx + (x - tx) * this.near, ty + (y - ty) * this.near, tz + (z - tz) * this.near)
    // Squeezed against a wall, rise and look down on the cat instead of at its back.
    const tight = 1 - smoothstep(this.near, 0.3, 0.75), { x: px, y: py, z: pz } = camera.position
    let room = 0.5 * this.world.clear({ x: px, y: py, z: pz }, { x: px, y: py + 0.5, z: pz }, 0.07)
    while (room > 0 && this.world.inside({ x: px, y: py + room, z: pz }, 0.07)) room -= 0.06
    this.rise += (Math.min(tight * 0.5, Math.max(0, room)) - this.rise) * (first ? 1 : ease(5, dt))
    camera.position.y += this.rise
    const ahead = shot === 'play' ? 0.25 : 0
    camera.lookAt(this.aim.set(tx + Math.sin(this.yaw) * ahead, ty + 0.02 - this.lift * 0.12 + (shot === 'title' ? 0.02 : 0), tz + Math.cos(this.yaw) * ahead).lerp(this.fell, this.drop))
    camera.fov = 50 + narrow * 14 + tight * 12
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
