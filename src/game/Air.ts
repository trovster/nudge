import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, Points, ShaderMaterial, Vector3, Vector4 } from 'three'
import type { Camera } from 'three'
import { house, roomAt } from '../sim/House.ts'

const SUN = new Vector3(...house.sun).normalize()
/** Specks of dust in each beam. */
const MOTES = 90

/** A shaft of light: a box slanted along the sun, from a window to whatever stops it. */
interface Beam {
  /** Across and up the window, 0-1, and metres along the light, each as (x, y, z, 1) · this. */
  across: Vector4; up: Vector4; along: Vector4
  /** The room it's in: x0, z0, x1, z1. */
  room: Vector4
  /** Its floor, how many panes wide it is, and its width in metres. */
  floor: number; panes: number; wide: number
  /** Its sides: a point is inside when (x, y, z, 1) · side is negative for them all. */
  sides: Vector4[]
}

const over = (s: Vector4, p: Vector3) => s.x * p.x + s.y * p.y + s.z * p.z + s.w

function findBeams(): Beam[] {
  const out: Beam[] = []
  for (const wall of house.walls) {
    // Into the room, and how much of the sun goes that way. Only walls that face it let any in.
    const long = wall.axis === 'x', into = wall.at > 0 ? -1 : 1, through = (long ? SUN.z : SUN.x) * into
    if (through <= 0) continue
    const face = wall.at + into * wall.thick / 2, slide = long ? SUN.x : SUN.z
    for (const o of wall.openings) if (o.kind === 'window') {
      // What gets past the thickness of the wall.
      const base = house.floors[wall.floor]!, shift = slide / through * wall.thick, left = o.at - o.width / 2 + Math.max(0, shift), right = o.at + o.width / 2 + Math.min(0, shift)
      const low = base + o.sill, high = base + o.head + SUN.y / through * wall.thick
      const x = long ? o.at : face + into * 0.3, z = long ? face + into * 0.3 : o.at, id = roomAt(x, base + 1, z)
      const [x0, z0, x1, z1] = house.rooms.find((r) => r.id === id)!.rects.find(([a, b, c, d]) => x > a! && x < c! && z > b! && z < d!) as [number, number, number, number]
      const along = long ? new Vector4(0, 0, 1 / SUN.z, -face / SUN.z) : new Vector4(1 / SUN.x, 0, 0, -face / SUN.x)
      const across = new Vector4(long ? 1 : 0, 0, long ? 0 : 1, -left).addScaledVector(along, -slide).divideScalar(right - left)
      const up = new Vector4(0, 1, 0, -low).addScaledVector(along, -SUN.y).divideScalar(high - low)
      const flip = (v: Vector4) => v.clone().negate(), less = (v: Vector4) => new Vector4(v.x, v.y, v.z, v.w - 1)
      out.push({
        across, up, along, room: new Vector4(x0, z0, x1, z1), floor: base, panes: o.width > 1.25 ? 3 : 2, wide: right - left,
        sides: [flip(across), less(across), flip(up), less(up), flip(along), new Vector4(0, -1, 0, base), new Vector4(-1, 0, 0, x0), new Vector4(1, 0, 0, -x1), new Vector4(0, 0, -1, z0), new Vector4(0, 0, 1, -z1)]
          .map((s) => s.divideScalar(Math.hypot(s.x, s.y, s.z))),
      })
    }
  }
  return out
}

/** The corners of each side of the solid that these sides enclose, in order round it, seen from outside. */
function faces(sides: Vector4[]): Vector3[][] {
  const corners: Vector3[] = [], n = sides.map((s) => new Vector3(s.x, s.y, s.z))
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) for (let k = j + 1; k < n.length; k++) {
    const jk = n[j]!.clone().cross(n[k]!), turn = n[i]!.dot(jk)
    if (Math.abs(turn) < 1e-6) continue
    const p = jk.multiplyScalar(-sides[i]!.w).addScaledVector(n[k]!.clone().cross(n[i]!), -sides[j]!.w).addScaledVector(n[i]!.clone().cross(n[j]!), -sides[k]!.w).divideScalar(turn)
    if (sides.every((s) => over(s, p) < 1e-5) && !corners.some((c) => c.distanceToSquared(p) < 1e-8)) corners.push(p)
  }
  return sides.map((s, i) => {
    const on = corners.filter((c) => over(s, c) > -1e-4)
    if (on.length < 3) return []
    const middle = on.reduce((a, b) => a.add(b), new Vector3()).divideScalar(on.length), a = on[0]!.clone().sub(middle).normalize(), b = n[i]!.clone().cross(a), angle = (p: Vector3) => Math.atan2(p.clone().sub(middle).dot(b), p.clone().sub(middle).dot(a))
    return on.sort((p, q) => angle(p) - angle(q))
  })
}

/** How much light there is at a point in a beam: soft at the edges and where it meets a wall, streaked by the glazing bars, and weaker further in. */
const lit = (count: number) => /* glsl */`
  uniform vec4 uAcross[${count}], uUp[${count}], uAlong[${count}], uRoom[${count}];
  uniform vec4 uMore[${count}]; // floor, panes, width, 1 if you're in it
  float lit(vec3 p, int i) {
    vec4 q = vec4(p, 1.0);
    float u = dot(uAcross[i], q), v = dot(uUp[i], q), far = dot(uAlong[i], q), soft = 0.16 + 0.06 * far;
    vec2 edge = smoothstep(vec2(0.0), vec2(soft), vec2(u, v)) * smoothstep(vec2(0.0), vec2(soft), 1.0 - vec2(u, v));
    float pane = fract(u * uMore[i].y), bar = min(pane, 1.0 - pane) / uMore[i].y * uMore[i].z / (0.035 + 0.02 * far), rail = abs(v - 0.62) / (0.04 + 0.02 * far);
    float wall = min(min(p.x - uRoom[i].x, uRoom[i].z - p.x), min(p.z - uRoom[i].y, uRoom[i].w - p.z));
    return edge.x * edge.y * (1.0 - 0.55 * exp(-bar * bar)) * (1.0 - 0.45 * exp(-rail * rail)) * exp(-0.3 * far) * smoothstep(0.0, 0.35, max(wall, 0.35 - far));
  }`

/** The late sun in the rooms: faint shafts of light from the windows, and the dust that drifts in them. */
export class Air {
  readonly root = new Group()
  private beams = findBeams()
  private more: Vector4[]
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private time = { value: 0 }
  private view = { value: new Vector4() }
  private shafts: Mesh<BufferGeometry, ShaderMaterial>
  private dust: Points<BufferGeometry, ShaderMaterial>

  constructor() {
    const { beams } = this, at: number[] = [], beam: number[] = []
    this.more = beams.map((b) => new Vector4(b.floor, b.panes, b.wide, 0))
    const uniforms = { uAcross: { value: beams.map((b) => b.across) }, uUp: { value: beams.map((b) => b.up) }, uAlong: { value: beams.map((b) => b.along) }, uRoom: { value: beams.map((b) => b.room) }, uMore: { value: this.more }, uSun: { value: SUN }, uTime: this.time, uView: this.view }
    // Light is added to the finished picture, so none of this is tone mapped.
    const common = { uniforms, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }

    const points: number[] = [], drift: number[] = [], owner: number[] = [], box = new Vector3(), low = new Vector3(), high = new Vector3()
    for (const [i, b] of beams.entries()) {
      low.setScalar(Infinity); high.setScalar(-Infinity)
      for (const face of faces(b.sides)) for (let k = 1; k + 1 < face.length; k++) for (const p of [face[0]!, face[k]!, face[k + 1]!]) { at.push(p.x, p.y, p.z); beam.push(i); low.min(p); high.max(p) }
      for (let made = 0; made < MOTES;) {
        box.set(Math.random(), Math.random(), Math.random()).multiply(high.clone().sub(low)).add(low)
        if (b.sides.some((s) => over(s, box) > -0.02)) continue
        points.push(box.x, box.y, box.z); drift.push(Math.random() * 6.283, Math.random() * 6.283, 0.35 + Math.random() * 0.9, Math.random()); owner.push(i); made++
      }
    }

    const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('beam', new Float32BufferAttribute(beam, 1))
    this.shafts = new Mesh(shape, new ShaderMaterial({
      ...common, side: DoubleSide,
      vertexShader: /* glsl */`
        attribute float beam;
        uniform vec4 uMore[${beams.length}];
        varying vec3 vAt;
        flat varying int vBeam;
        void main() {
          vAt = position; vBeam = int(beam + 0.5);
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          // From inside, the light is in front of everything.
          if (uMore[vBeam].w > 0.5) gl_Position.z = -0.999 * gl_Position.w;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vAt;
        flat varying int vBeam;
        uniform vec3 uSun;
        ${lit(beams.length)}
        float leave(float from, float way, float low, float high) { return ((way > 0.0 ? high : low) - from) / (abs(way) < 1e-5 ? (way < 0.0 ? -1e-5 : 1e-5) : way); }
        void main() {
          // From outside the near side is drawn, and from inside the far one. Add up the light from where this line of sight goes in to where it comes out.
          bool inside = uMore[vBeam].w > 0.5;
          if (gl_FrontFacing == inside) discard;
          vec3 way = normalize(vAt - cameraPosition), from = inside ? cameraPosition : vAt;
          vec4 q = vec4(from, 1.0), room = uRoom[vBeam];
          float far = min(leave(dot(uAcross[vBeam], q), dot(uAcross[vBeam].xyz, way), 0.0, 1.0), leave(dot(uUp[vBeam], q), dot(uUp[vBeam].xyz, way), 0.0, 1.0));
          far = min(far, min(leave(from.x, way.x, room.x, room.z), leave(from.z, way.z, room.y, room.w)));
          far = clamp(min(far, leave(from.y, way.y, uMore[vBeam].x, 99.0)), 0.0, 6.0);
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0;
          for (int i = 0; i < 6; i++) sum += lit(from + way * far * (float(i) + grain) / 6.0, vBeam);
          // Dust glows most when you look towards the light. Looking straight along a beam mustn't fill the screen.
          float facing = dot(way, uSun), glow = (1.0 - exp(-0.55 * sum / 6.0 * far)) * (0.8 - 0.4 * facing) * (1.0 - 0.6 * pow(abs(facing), 6.0));
          gl_FragColor = vec4(vec3(1.0, 0.8, 0.53) * glow * 0.85 + (grain - 0.5) / 255.0, 1.0);
        }`,
    }))
    this.shafts.renderOrder = 3

    const specks = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)).setAttribute('drift', new Float32BufferAttribute(drift, 4)).setAttribute('beam', new Float32BufferAttribute(owner, 1))
    this.dust = new Points(specks, new ShaderMaterial({
      ...common,
      vertexShader: /* glsl */`
        attribute vec4 drift; // two phases, speed, size
        attribute float beam;
        uniform float uTime;
        uniform vec4 uView;
        varying float vGlow;
        ${lit(beams.length)}
        void main() {
          float t = uTime * drift.z * 0.11;
          vec3 at = position + vec3(sin(t + drift.x) + 0.4 * sin(t * 2.3 + drift.y), 0.7 * sin(t * 0.8 + drift.y), cos(t * 0.9 + drift.x) + 0.4 * cos(t * 1.9 + drift.y)) * 0.16;
          vec4 seen = viewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * seen;
          float wide = (0.002 + 0.0034 * drift.w * drift.w) * projectionMatrix[1][1] * uView.w * 0.5 / -seen.z;
          // A speck smaller than a pixel or two gets fainter instead.
          gl_PointSize = max(wide, 2.0) * 1.8;
          vGlow = lit(at, int(beam + 0.5)) * min(1.0, wide * wide / 4.0) * smoothstep(0.12, 0.4, -seen.z) * smoothstep(5.0, 2.5, -seen.z)
            * (0.55 + 0.45 * sin(uTime * (0.6 + drift.z) + drift.x * 7.0));
        }`,
      fragmentShader: /* glsl */`
        varying float vGlow;
        void main() {
          float away = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * vGlow * 1.7 * pow(max(0.0, 1.0 - away), 1.6), 1.0);
        }`,
    }))
    this.dust.renderOrder = 4
    this.dust.onBeforeRender = (renderer) => { renderer.getCurrentViewport(this.view.value) }
    this.root.add(this.shafts, this.dust)
  }

  update(dt: number, camera: Camera) {
    if (!this.calm.matches) this.time.value += dt
    for (const [i, b] of this.beams.entries()) this.more[i]!.w = b.sides.every((side) => over(side, camera.position) < 0) ? 1 : 0
  }

  dispose() { for (const o of [this.shafts, this.dust]) { o.geometry.dispose(); o.material.dispose() } }
}
