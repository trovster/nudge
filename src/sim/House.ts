import table from './house.json'
import type { Surface } from './Happening.ts'

type Triple = [number, number, number]
interface Opening { kind: string; at: number; width: number; sill: number; head: number }
interface Table {
  ceiling: number; floors: number[]; bounds: number[]; sun: Triple
  start: { at: Triple; turn: number }
  rooms: { id: string; floor: number; rects: number[][]; surface: Surface; sees: string[] }[]
  walls: { floor: number; axis: 'x' | 'z'; at: number; from: number; to: number; thick: number; openings: Opening[] }[]
  stairs: { x: [number, number]; bottom: number; tread: number; steps: number; rail: number }
  well: [number, number, number, number]
  models: Record<string, { size: Triple; solids: number[][]; surface: Surface | 'none'; over?: number }>
  furniture: { id: string; model: string; room: string; at: Triple; turn: number }[]
  things: { kind: string; at: Triple; turn?: number }[]
  rests: { at: Triple; turn: number; sun?: boolean }[]
}
export const house = table as unknown as Table

/**
 * wall: stops the camera too. ramp: what the cat walks up, laid over the steps that things bounce down.
 * glass: a window pane.
 */
export type Part = 'wall' | 'floor' | 'furniture' | 'step' | 'ramp' | 'glass'
/** A box, by its middle and full size, turned about its middle. */
export interface Solid { part: Part; id: string; x: number; y: number; z: number; w: number; h: number; d: number; turn: number; surface: Surface }

export const RISER = house.floors[1]! / house.stairs.steps
export const rad = (degrees: number) => degrees * Math.PI / 180

/** From corner to corner, in the house's axes. */
function box(part: Part, id: string, surface: Surface, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Solid {
  return { part, id, surface, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, d: z1 - z0, turn: 0 }
}

/** Every solid shape in the house, except the ramp, which isn't a box. Tests can leave furniture out. */
export function solids(without: string[] = []): Solid[] {
  const out: Solid[] = [], high = house.floors[1]!, roof = high + house.ceiling
  const [wx0, wz0, wx1, wz1] = house.well, { stairs } = house

  for (const room of house.rooms) for (const [x0, z0, x1, z1] of room.rects as [number, number, number, number][]) {
    const y = house.floors[room.floor]!, under = room.floor ? 0.25 : 0.3
    // The stairwell cuts the landing's floor into four.
    const parts = room.id === 'landing' ? [[x0, z0, x1, wz0], [x0, wz1, x1, z1], [x0, wz0, wx0, wz1], [wx1, wz0, x1, wz1]] : [[x0, z0, x1, z1]]
    for (const [a, b, c, d] of parts as [number, number, number, number][]) out.push(box('floor', room.id, room.surface, a, y - under, b, c, y, d))
  }
  const [bx0, bz0, bx1, bz1] = house.bounds as [number, number, number, number]
  out.push(box('wall', 'roof', 'wood', bx0 - 0.3, roof, bz0 - 0.3, bx1 + 0.3, roof + 0.2, bz1 + 0.3))

  for (const [i, wall] of house.walls.entries()) {
    const y = house.floors[wall.floor]!, top = wall.floor ? roof : high, a = wall.at - wall.thick / 2, b = wall.at + wall.thick / 2
    const add = (from: number, to: number, y0: number, y1: number, part: Part = 'wall', near = a, far = b) => {
      if (to - from < 0.001 || y1 - y0 < 0.001) return
      out.push(wall.axis === 'x' ? box(part, `wall_${i}`, 'wood', from, y0, near, to, y1, far) : box(part, `wall_${i}`, 'wood', near, y0, from, far, y1, to))
    }
    let from = wall.from
    for (const o of [...wall.openings].sort((p, q) => p.at - q.at)) {
      const l = o.at - o.width / 2, r = o.at + o.width / 2
      add(from, l, y, top)
      add(l, r, y, y + o.sill)
      add(l, r, y + o.head, top)
      // The pane sits in the outer part of the wall, which leaves a sill to sit on. It's thick on the outside, so nothing is squeezed through.
      if (o.kind === 'window' || o.kind === 'front') add(l, r, y + o.sill, y + o.head, 'glass', wall.at > 0 ? b - 0.06 : a - 0.3, wall.at > 0 ? b + 0.3 : a + 0.06)
      from = r
    }
    add(from, wall.to, y, top)
  }

  const [sx0, sx1] = stairs.x, treads = stairs.steps - 1
  for (let i = 0; i < treads; i++) {
    const z1 = stairs.bottom - i * stairs.tread, z0 = z1 - stairs.tread, y = (i + 1) * RISER
    out.push(box('step', 'stairs', 'wood', sx0, 0, z0, sx1, y, z1))
    out.push(box('wall', 'banister', 'wood', sx0 - 0.04, 0, z0, sx0, y + stairs.rail, z1)) // and the panelling below
  }
  out.push(box('wall', 'cupboard', 'wood', sx0 - 0.04, 0, -0.45, sx1, high - 0.25, wz0))
  out.push(box('furniture', 'landing_banister', 'wood', wx0 - 0.02, high, wz0, wx0 + 0.02, high + stairs.rail, wz1))
  out.push(box('furniture', 'landing_banister', 'wood', wx0, high, wz1 - 0.02, wx1, high + stairs.rail, wz1 + 0.02))

  for (const f of house.furniture) {
    if (without.includes(f.id)) continue
    const model = house.models[f.model]!, base = floorOf(f.room) + f.at[1], cos = Math.cos(rad(f.turn)), sin = Math.sin(rad(f.turn))
    for (const [x, y, z, w, h, d] of model.solids as [number, number, number, number, number, number][])
      out.push({ part: 'furniture', id: f.id, surface: model.surface as Surface, x: f.at[0] + x * cos + z * sin, y: base + y + h / 2, z: f.at[2] - x * sin + z * cos, w, h, d, turn: f.turn })
  }
  return out
}

/** The slope the cat climbs, along the front edges of the steps: a wedge as eight corners. */
export function ramp(): number[] {
  const { x: [x0, x1], bottom, tread, steps } = house.stairs, y = house.floors[1]!, from = bottom + tread, to = bottom - (steps - 1) * tread
  return [x0, x1].flatMap((x) => [x, 0, from, x, -0.1, from, x, y, to, x, y - 0.3, to])
}

export function floorOf(room: string) { return house.floors[house.rooms.find((r) => r.id === room)!.floor]! }
/** Which room a point is in. On the stairs it's the hall until you can see over the landing. */
export function roomAt(x: number, y: number, z: number): string {
  const floor = y > house.floors[1]! - 0.35 ? 1 : 0
  let near = 'hall', least = Infinity
  for (const room of house.rooms) if (room.floor === floor) for (const [x0, z0, x1, z1] of room.rects as [number, number, number, number][]) {
    const away = Math.max(x0 - x, x - x1, z0 - z, z - z1)
    if (away < least) { least = away; near = room.id }
  }
  return near
}
/** Where a point in a piece of furniture's own space is in the house. */
export function inHouse(id: string, x: number, y: number, z: number) {
  const f = house.furniture.find((p) => p.id === id)!, cos = Math.cos(rad(f.turn)), sin = Math.sin(rad(f.turn))
  return { x: f.at[0] + x * cos + z * sin, y: floorOf(f.room) + f.at[1] + y, z: f.at[2] - x * sin + z * cos }
}
