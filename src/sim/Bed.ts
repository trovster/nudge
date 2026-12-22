import { ACROSS, EDGE, STRIDE, UP } from './Cat.ts'
import type { Cat, Landing } from './Cat.ts'
import type { Point } from './Happening.ts'
import { house } from './House.ts'

/** One part of the way: a walk to here, or a jump. */
export interface Leg extends Point { jump?: Landing }
interface Place extends Leg { /** Metres from the cat, and where it came from. */ far: number; by?: Place }

/** Metres between the places it tries, how many metres longer a jump feels than it is, and how near a bed counts as there. */
const GRID = 0.2, EFFORT = 0.5, THERE = 0.2
const flat = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)

/** Can the cat walk straight from one place to another? Gives where it ends up, at the height it gets there. */
function walk(cat: Cat, from: Point, to: Point): Point | undefined {
  const strides = Math.ceil(flat(from, to) / 0.05 - 0.01), at = { x: from.x, y: from.y, z: from.z }
  for (let i = 1; i <= strides; i++) {
    at.x = from.x + (to.x - from.x) * i / strides; at.z = from.z + (to.z - from.z) * i / strides
    const g = cat.ground(at.x, at.z, at.y)
    if (!g) return undefined
    at.y = g.y
    if (!cat.standable(at.x, at.y, at.z)) return undefined
  }
  return at
}

/**
 * The way to the nearest place to sleep, by how far the cat has to go and not by how near it looks. It only uses what the cat can really
 * do, so whatever you've left in the way counts. It pauses after each small piece of work, so that you can spread it over many steps.
 */
export function* wayToBed(cat: Cat): Generator<undefined, Leg[] | undefined> {
  // Places are whole steps from the cat, and jumps are quarters of a step, so keep both well clear of where a cell ends.
  const from = { x: cat.x, z: cat.z }, cell = (far: number) => Math.round(far / GRID + 0.1)
  const key = ({ x, y, z }: Point) => `${cell(x - from.x)},${Math.round(y / 0.06)},${cell(z - from.z)}`
  const open: Place[] = [{ x: cat.x, y: cat.y, z: cat.z, far: 0 }], shut: Place[] = [], seen = new Set<string>()
  const beds = house.rests.map(({ at: [x, y, z] }) => ({ x, y, z }))
  const leap = (p: Place, heading: number, down: boolean) => {
    const jump = cat.findLanding(heading, down, p)
    if (jump && !seen.has(key(jump))) open.push({ x: jump.x, y: jump.y, z: jump.z, jump, far: p.far + flat(p, jump) + EFFORT, by: p })
  }
  while (open.length || shut.length) {
    // Nowhere left to go, as at the bottom of the bath: try climbing out.
    if (!open.length) { for (const p of shut.splice(0)) for (let i = 0; i < 8; i++) { leap(p, i * Math.PI / 4, false); yield } continue }
    const p = open.splice(open.reduce((best, o, i) => o.far < open[best]!.far ? i : best, 0), 1)[0]!, k = key(p)
    if (seen.has(k)) continue
    seen.add(k); shut.push(p)
    const bed = beds.find((b) => flat(p, b) < THERE && Math.abs(p.y - b.y) < 0.1)
    if (bed) return yield* straighten(cat, p)
    for (let i = 0; i < 8; i++) {
      const h = i * Math.PI / 4, step = GRID * (i % 2 ? Math.SQRT2 : 1), to = walk(cat, p, { x: p.x + Math.sin(h) * step, y: p.y, z: p.z + Math.cos(h) * step })
      if (to && !seen.has(key(to))) open.push({ ...to, far: p.far + step, by: p })
    }
    yield
    // Up to a bed, or down from anything it's on.
    for (const b of beds) if (flat(p, b) < ACROSS && b.y > p.y + STRIDE && b.y < p.y + UP) { leap(p, Math.atan2(b.x - p.x, b.z - p.z), false); yield }
    if (p.y - house.floors[p.y > house.floors[1]! - 0.1 ? 1 : 0]! > EDGE) for (let i = 0; i < 8; i++) { leap(p, i * Math.PI / 4, true); yield }
  }
  return undefined
}

/** Cuts the corners off the way there, so that the cat doesn't walk in a zigzag. */
function* straighten(cat: Cat, end: Place): Generator<undefined, Leg[]> {
  const all: Place[] = []
  for (let p: Place | undefined = end; p; p = p.by) all.unshift(p)
  const way: Leg[] = []
  for (let i = 0; i < all.length - 1;) {
    let next = i + 1
    while (!all[next]!.jump && next + 1 < all.length && !all[next + 1]!.jump && walk(cat, all[i]!, all[next + 1]!)) { next++; yield }
    way.push(all[next]!); i = next
  }
  return way
}
