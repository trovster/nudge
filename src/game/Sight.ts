import { Box3, Vector3, Vector4 } from 'three'
import type { Matrix4 } from 'three'
import { house, roomAt } from '../sim/House.ts'

/** Part of the screen, which runs from -1 to 1 both ways: left, bottom, right, top. */
export type Part = [number, number, number, number]
const ALL: Part = [-1, -1, 1, 1], corner = new Vector4()
const SLAB = 0.25

/** The ways through from room to room: the doorways, and the hole that the stairs go up through, as high as their handrail. */
const ways: { rooms: string[]; box: Box3 }[] = house.walls.flatMap(({ floor, axis, at, thick, openings }) => openings.filter((o) => o.kind === 'door' || o.kind === 'arch').map((o) => {
  const y = house.floors[floor]!, place = (along: number, up: number, across: number) => axis === 'x' ? new Vector3(along, up, across) : new Vector3(across, up, along)
  const rooms = [-0.3, 0.3].map((d) => { const p = place(o.at, y + 1, at + d); return roomAt(p.x, p.y, p.z) })
  return { rooms, box: new Box3(place(o.at - o.width / 2, y + o.sill, at - thick / 2), place(o.at + o.width / 2, y + o.head, at + thick / 2)) }
}))
{ const [x0, z0, x1, z1] = house.well, y = house.floors[1]!; ways.push({ rooms: ['hall', 'landing'], box: new Box3(new Vector3(x0, y - SLAB, z0), new Vector3(x1, y + house.stairs.rail + 0.1, z1)) }) }

/** The part of the screen a box covers. That's nothing if it's behind you, and all of it if it's beside you. */
function cover({ min, max }: Box3, view: Matrix4): Part | undefined {
  const out: Part = [Infinity, Infinity, -Infinity, -Infinity]
  let behind = 0
  for (let i = 0; i < 8; i++) {
    const { x, y, w } = corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, 1).applyMatrix4(view)
    if (w < 0.01) { behind++; continue }
    out[0] = Math.min(out[0], x / w); out[1] = Math.min(out[1], y / w); out[2] = Math.max(out[2], x / w); out[3] = Math.max(out[3], y / w)
  }
  return behind === 8 ? undefined : behind ? ALL : out
}
function overlap(a: Part, b: Part): Part | undefined {
  const l = Math.max(a[0], b[0]), d = Math.max(a[1], b[1]), r = Math.min(a[2], b[2]), u = Math.min(a[3], b[3])
  return r > l && u > d ? [l, d, r, u] : undefined
}

/** Which rooms you can see from a point, and through which part of the screen. `view` is the camera's projection times its inverse. */
export function sight({ x, y, z }: { x: number; y: number; z: number }, view: Matrix4): Map<string, Part> {
  const seen = new Map<string, Part>()
  const enter = (room: string, part: Part, past: object[]) => {
    const old = seen.get(room)
    seen.set(room, old ? [Math.min(old[0], part[0]), Math.min(old[1], part[1]), Math.max(old[2], part[2]), Math.max(old[3], part[3])] : part)
    for (const way of ways) {
      if (past.includes(way) || !way.rooms.includes(room)) continue
      const at = cover(way.box, view), through = at && overlap(at, part)
      if (through) enter(way.rooms.find((r) => r !== room)!, through, [...past, way])
    }
  }
  // Up to the ceiling is still downstairs, though a cat that high on the stairs counts as up.
  enter(roomAt(x, y < house.floors[1]! - SLAB ? Math.min(y, 1) : y, z), ALL, [])
  return seen
}
/** Whether any of a box shows in that part of the screen. */
export function shows(box: Box3, view: Matrix4, part: Part) {
  const at = cover(box, view)
  return !!at && !!overlap(at, part)
}
