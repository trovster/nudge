/**
 * Everywhere the cat can get to from a spot, using nothing but its own walking and jumping rules, on a grid.
 * `within` keeps it to a box, [west, north, east, south, bottom, top], to save time, and it stops
 * as soon as it has reached every point in `until`, or `enough` places. `reached(x, y, z)` tells whether it could stand within 20 cm of a point.
 */
export function explore(world, from, { grid = 0.2, headings = 8, within = [-5, -4, 5, 4, -1, 9], until = undefined, enough = Infinity } = {}) {
  const { cat } = world, seen = new Map(), queue = [], came = new Map()
  const key = (x, y, z) => `${Math.round(x / grid)},${Math.round(z / grid)},${Math.round(y / 0.06)}`
  const left = until && [...until], near = (p, [x, y, z]) => Math.abs(p.y - y) < 0.06 && Math.hypot(p.x - x, p.z - z) < 0.2
  const add = (p, by, how) => {
    if (p.x < within[0] || p.z < within[1] || p.x > within[2] || p.z > within[3] || p.y < within[4] || p.y > within[5]) return
    const k = key(p.x, p.y, p.z)
    if (seen.has(k)) return
    seen.set(k, p); came.set(k, { by, how })
    if (how === 'jump') queue.unshift(p); else queue.push(p) // New heights first.
    if (left) for (let i = left.length; i--;) if (near(p, left[i])) left.splice(i, 1)
  }
  add(from, null, 'start')
  while (queue.length && seen.size < enough && !(left && !left.length)) {
    const p = queue.shift(), k = key(p.x, p.y, p.z)
    for (let i = 0; i < 8; i++) {
      const h = i * Math.PI / 4, far = grid * (i % 2 ? Math.SQRT2 : 1)
      // Walk in short strides, as the game does.
      let y = p.y, ok = true
      for (let d = 0.05; ok && d <= far + 0.001; d += 0.05) {
        const g = cat.ground(p.x + Math.sin(h) * d, p.z + Math.cos(h) * d, y)
        if (g) y = g.y; else ok = false
      }
      const x = p.x + Math.sin(h) * far, z = p.z + Math.cos(h) * far
      if (ok && cat.standable(x, y, z)) add({ x, y, z }, k, 'walk')
    }
    for (let i = 0; i < headings; i++) {
      cat.place(p.x, p.y, p.z, i * Math.PI * 2 / headings)
      const l = cat.findLanding()
      if (l) add({ x: l.x, y: l.y, z: l.z }, k, 'jump')
    }
  }
  const all = [...seen.values()]
  const find = (...at) => all.find((p) => near(p, at))
  return {
    all, reached: (x, y, z) => !!find(x, y, z),
    /** The jumps on the way to a point, for working out how the cat got there. */
    route(x, y, z) {
      const out = []
      for (let p = find(x, y, z); p;) { const c = came.get(key(p.x, p.y, p.z)); if (c.how === 'jump') out.unshift([p.x, p.y, p.z].map((v) => +v.toFixed(2))); p = c.by && seen.get(c.by) }
      return out
    },
  }
}
