import { BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Points, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, Vector4 } from 'three'
import type { Collider, RigidBody } from '@dimforge/rapier3d-deterministic-compat'
import { turnTo } from '../sim/Cat.ts'
import { FURNITURE, STEPS, THING, WALL } from '../sim/Groups.ts'
import type { Happening, Point } from '../sim/Happening.ts'
import { rotate, upright } from '../sim/World.ts'
import type { Thing, World } from '../sim/World.ts'
import { seeThrough } from './HouseView.ts'

const GROUND = WALL | FURNITURE | STEPS, GRAVITY = 9.81
const { random, sin, cos, PI, min, max, hypot, abs } = Math
const between = (a: number, b: number) => a + random() * (b - a)
const clamp01 = (v: number) => min(1, max(0, v))
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

// Flat marks: the blob of shade under everything, and the paw print

/** How many can show at once, and how many numbers each one takes. */
const MARKS = 200, MARK = 16
/** How much of the floor one thing can touch: a blob for each surface it's over. */
const EACH = 4
/** How far from the cat things have a blob. */
const NEAR = 3

/** What one thing shades, kept until it moves. */
interface Shade { x: number; y: number; z: number; marks: Float32Array; count: number; known: boolean }
const shade = (): Shade => ({ x: 0, y: 0, z: 0, marks: new Float32Array(EACH * MARK), count: 0, known: false })

class Marks {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private data = new Float32Array(MARKS * MARK)
  private buffer = new InstancedInterleavedBuffer(this.data, MARK)
  private count = 0

  constructor() {
    const shape = new InstancedBufferGeometry(), flat = new PlaneGeometry(2, 2).rotateX(-PI / 2)
    shape.setIndex(flat.index).setAttribute('position', flat.getAttribute('position'))
    this.buffer.setUsage(DynamicDrawUsage)
    for (const [i, name] of ['place', 'form', 'rest', 'look'].entries()) shape.setAttribute(name, new InterleavedBufferAttribute(this.buffer, 4, i * 4))
    const material = new ShaderMaterial({
      transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: /* glsl */`
        attribute vec4 place; // x, y, z, heading
        attribute vec4 form;  // half its width and length, how round it is, how blurred
        attribute vec4 rest;  // the surface it's on: middle, half its size
        attribute vec4 look;  // which way that faces, strength, paw or blob
        varying vec2 vAt, vRest;
        varying vec3 vViewPosition;
        flat varying vec4 vForm, vLook;
        flat varying vec2 vHalf;
        vec2 turn(vec2 p, float a) { return vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); }
        void main() {
          vForm = form; vLook = look;
          vAt = position.xz * (form.xy + form.w);
          vec2 at = place.xz + turn(vAt, place.w);
          vRest = turn(at - rest.xy, -look.x); vHalf = rest.zw;
          vec4 seen = viewMatrix * vec4(at.x, place.y + 0.0015, at.y, 1.0);
          vViewPosition = -seen.xyz;
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        varying vec2 vAt, vRest;
        varying vec3 vViewPosition;
        flat varying vec4 vForm, vLook;
        flat varying vec2 vHalf;
        float oval(vec2 p, vec2 at, vec2 size, float lean) {
          p -= at; p = vec2(p.x * cos(lean) + p.y * sin(lean), p.y * cos(lean) - p.x * sin(lean));
          return (length(p / size) - 1.0) * min(size.x, size.y);
        }
        float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
        void main() {
          #include <clipping_planes_fragment>
          vec2 past = abs(vRest) - vHalf;
          float on = smoothstep(0.001, -0.001, max(past.x, past.y)) * vLook.y;
          if (vLook.z < 0.5) {
            vec2 q = abs(vAt) - vForm.xy + vForm.z;
            float far = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vForm.z, dark = smoothstep(vForm.w, -vForm.w, far);
            gl_FragColor = vec4(vec3(0.055, 0.03, 0.015) * dark * on, dark * on);
          } else {
            // Four toes and a three-lobed pad, in half widths.
            vec2 p = vec2(abs(vAt.x), vAt.y) / vForm.x;
            float pad = join(join(oval(p, vec2(0.0, -0.3), vec2(0.36, 0.34), 0.0), oval(p, vec2(0.27, -0.5), vec2(0.24, 0.22), 0.0), 0.2), oval(p, vec2(0.0, -0.48), vec2(0.24, 0.2), 0.0), 0.1);
            float far = min(pad, min(oval(p, vec2(0.25, 0.52), vec2(0.17, 0.25), 0.08), oval(p, vec2(0.68, 0.1), vec2(0.155, 0.23), 0.35)));
            float print = smoothstep(0.05, -0.05, far), halo = exp(-max(far, 0.0) * 5.5) * 0.42;
            vec3 gold = mix(vec3(0.95, 0.74, 0.4), vec3(1.0, 0.92, 0.74), smoothstep(0.0, -0.16, far));
            float a = max(print * 0.92, halo);
            gl_FragColor = vec4(mix(vec3(0.25, 0.14, 0.05), gold, print) * a, a) * on * smoothstep(1.0, 0.8, max(length(vAt) / (vForm.x + vForm.w), 0.0));
          }
        }`,
    })
    material.onBeforeCompile = seeThrough
    this.mesh = new Mesh(shape, material)
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -3; this.mesh.name = 'marks'
  }

  clear() { this.count = 0 }
  add(marks: Float32Array, count: number, strength: number) {
    count = min(count, MARKS - this.count)
    if (count <= 0 || strength <= 0) return
    this.data.set(count === EACH ? marks : marks.subarray(0, count * MARK), this.count * MARK)
    for (let i = 0; i < count; i++) this.data[(this.count + i) * MARK + 13]! *= strength
    this.count += count
  }
  show() {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.count * MARK); this.buffer.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

// Specks: dust, glints and the shimmer of things tidying themselves

const SPECKS = 320, SPECK = 16

class Specks {
  readonly mesh: Points<BufferGeometry, ShaderMaterial>
  private data = new Float32Array(SPECKS * SPECK)
  private buffer = new InterleavedBuffer(this.data, SPECK)
  private next = 0
  private last = -1
  private time: { value: number }

  constructor(time: { value: number }) {
    this.time = time
    const shape = new BufferGeometry(), view = { value: new Vector4() }
    for (const [name, size, at] of [['position', 3, 0], ['born', 1, 3], ['speed', 4, 4], ['tint', 4, 8], ['form', 4, 12]] as const) shape.setAttribute(name, new InterleavedBufferAttribute(this.buffer, size, at))
    this.mesh = new Points(shape, new ShaderMaterial({
      uniforms: { uTime: time, uView: view }, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        attribute float born;
        attribute vec4 speed; // metres a second, and how long it lasts
        attribute vec4 tint;  // colour, and how solid it is: 0 only adds light
        attribute vec4 form;  // size at first and at last, fall, strength
        uniform float uTime;
        uniform vec4 uView;
        varying vec4 vTint;
        varying float vSharp;
        void main() {
          float t = uTime - born, k = t / speed.w;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vTint = tint; vSharp = form.y < form.x ? 1.0 : 0.0;
          if (k < 0.0 || k >= 1.0 || speed.w <= 0.0) return;
          vec3 at = position.xyz + speed.xyz * (1.0 - exp(-2.5 * t)) / 2.5;
          at.y -= form.z * t * t * 0.5;
          at.xz += vec2(sin(t * 3.0 + born * 90.0 + position.x * 400.0), cos(t * 2.6 + position.z * 400.0)) * 0.006 * k;
          vec4 seen = viewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = max(1.5, mix(form.x, form.y, k) * projectionMatrix[1][1] * uView.w * 0.5 / -seen.z);
          vTint.rgb *= form.w * smoothstep(0.0, 0.12, k) * pow(1.0 - k, 1.5); vTint.a *= form.w * smoothstep(0.0, 0.12, k) * pow(1.0 - k, 1.5);
        }`,
      fragmentShader: /* glsl */`
        varying vec4 vTint;
        varying float vSharp;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
          float far = length(p), soft = pow(max(0.0, 1.0 - far), 1.5);
          // Glints have a bright middle and four short points.
          float star = exp(-far * far * 22.0) + 0.55 * max(0.0, 1.0 - far) * exp(-min(p.x, p.y) * 16.0);
          gl_FragColor = vTint * mix(soft, star, vSharp);
        }`,
    }))
    this.mesh.onBeforeRender = (renderer) => { renderer.getCurrentViewport(view.value) }
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.name = 'specks'
  }

  /** `solid` is 0 for light and 1 for dust. Specks that shrink are sharp, and ones that grow are soft. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, lasts: number, colour: Color, solid: number, from: number, to: number, fall: number, strength: number, wait = 0) {
    const i = this.next
    this.next = (i + 1) % SPECKS
    this.data.set([x, y, z, this.time.value + wait, vx, vy, vz, lasts, colour.r, colour.g, colour.b, solid, from, to, fall, strength], i * SPECK)
    this.buffer.addUpdateRange(i * SPECK, SPECK); this.buffer.needsUpdate = true
    this.last = max(this.last, this.time.value + wait + lasts)
  }
  show() { this.mesh.visible = this.time.value < this.last }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

// Bits: crumbs, hoops and kibble

/** One small thing that flies on an arc, bounces once and stays. */
interface Bit { from: Vector3; to: Vector3; rise: number; time: number; hop: number; turn: Quaternion; end: Quaternion; size: Vector3 }

/** The arc from one point to another that leaves upwards at `rise` metres a second. */
function throwBit(from: Vector3, to: Vector3, rise: number, turn: Quaternion, end: Quaternion, size: Vector3): Bit {
  const time = (rise + Math.sqrt(max(0, rise * rise + 2 * GRAVITY * max(0, from.y - to.y)))) / GRAVITY
  return { from, to, rise, time, hop: (GRAVITY * time - rise) * between(0.14, 0.3), turn, end, size }
}
/** The longest that any bit takes to settle. */
const FLIGHT = 1.4

class Bits {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>
  private used: boolean[]
  private each: number
  private matrix = new Matrix4()
  private at = new Vector3()
  private turn = new Quaternion()
  private size = new Vector3()

  constructor(shape: BufferGeometry, groups: number, each: number, roughness: number) {
    const material = new MeshStandardMaterial({ roughness, vertexColors: true })
    material.onBeforeCompile = seeThrough
    this.mesh = new InstancedMesh(shape, material, groups * each)
    this.each = each
    this.used = Array(groups).fill(false)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.setColorAt(0, new Color())
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.count()
  }
  /** Only the groups in use are drawn. */
  private count() { this.mesh.count = (this.used.lastIndexOf(true) + 1) * this.each; this.mesh.visible = this.mesh.count > 0 }
  /** Room for a group of bits: the place of the first, or -1. */
  take() {
    const i = this.used.indexOf(false)
    if (i < 0) return -1
    this.used[i] = true; this.count()
    for (let k = 0; k < this.each; k++) this.hide(i * this.each + k)
    return i * this.each
  }
  give(first: number) { this.used[first / this.each] = false; this.count() }
  colour(i: number, colour: Color) { const c = this.mesh.instanceColor!; colour.toArray(c.array, i * 3); c.needsUpdate = true }
  hide(i: number) { this.mesh.setMatrixAt(i, this.matrix.makeScale(0, 0, 0)); this.changed(i) }
  private changed(i: number) { const m = this.mesh.instanceMatrix; m.addUpdateRange(i * 16, 16); m.needsUpdate = true }
  /** Where a bit is, this long after it was thrown. */
  pose(i: number, b: Bit, t: number, scale: number) {
    const { at } = this, after = t - b.time, last = 2 * b.hop / GRAVITY
    at.lerpVectors(b.from, b.to, after < 0 ? t / b.time * 0.85 : 0.85 + 0.15 * min(1, after / (last || 1)))
    at.y = after < 0 ? b.from.y + b.rise * t - GRAVITY * t * t / 2 : b.to.y + max(0, b.hop * after - GRAVITY * after * after / 2)
    this.turn.slerpQuaternions(b.turn, b.end, min(1, t / (b.time + last)))
    this.mesh.setMatrixAt(i, this.matrix.compose(at, this.turn, this.size.copy(b.size).multiplyScalar(scale)))
    this.changed(i)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose() }
}

/** Darkens the underside, so that small things sit on what they're on. */
function grounded(shape: BufferGeometry, from: number, to: number) {
  const p = shape.getAttribute('position'), colour = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) colour.fill(0.32 + 0.68 * clamp01((p.getY(i) - from) / (to - from)), i * 3, i * 3 + 3)
  return shape.setAttribute('color', new InterleavedBufferAttribute(new InterleavedBuffer(colour, 3), 3, 0))
}
const lump = () => {
  const shape = new SphereGeometry(1, 7, 5), p = shape.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * sin(x * 5 + z * 3) * cos(z * 4 - y * 2); p.setXYZ(i, x * k, y * k, z * k) }
  shape.computeVertexNormals()
  return grounded(shape, -1, 0.2)
}

// Puddles, and the stain that soil leaves

/** The most spills at once. One more, and the oldest fades. */
const SPILLS = 24, SLOTS = SPILLS + 3
/** Points round a puddle and round a drop, and drops in each spill. */
const ROUND = 44, DROP = 10, DROPS = 9
const CORNERS = ROUND + 1 + DROPS * (DROP + 1), CORNER = 10
const LOOKS = { water: 0, tea: 1, milk: 2, snow: 3, soil: 4 }

class Puddles {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>
  private data = new Float32Array(SLOTS * CORNERS * CORNER)
  private buffer = new InterleavedBuffer(this.data, CORNER)

  constructor(time: { value: number }) {
    const shape = new BufferGeometry(), index: number[] = []
    for (const [name, size, at] of [['position', 3, 0], ['spread', 3, 3], ['when', 2, 6], ['what', 2, 8]] as const) shape.setAttribute(name, new InterleavedBufferAttribute(this.buffer, size, at))
    for (let s = 0; s < SLOTS; s++) for (let d = 0, first = s * CORNERS; d <= DROPS; d++) {
      const n = d ? DROP : ROUND
      for (let i = 0; i < n; i++) index.push(first, first + 1 + i, first + 1 + (i + 1) % n)
      first += n + 1
    }
    const material = new MeshStandardMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    material.onBeforeCompile = (shader) => {
      seeThrough(shader)
      shader.uniforms.uTime = time
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 spread; // how far this corner goes, and how far in from the edge it is
          attribute vec2 when;   // it was spilt, and it goes
          attribute vec2 what;   // look (a half more if it soaked in), and a number of its own
          uniform float uTime;
          varying vec3 vFrom;    // from the middle, and in from the edge, in metres
          varying vec3 vWorld;
          flat varying vec4 vWhat;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          float age = uTime - when.x, grown = 1.0 - pow(1.0 - clamp(age / 1.1, 0.0, 1.0), 3.0);
          grown = age < 0.0 ? 0.0 : mix(0.35, 1.0, grown);
          vFrom = vec3(spread.xy, spread.z) * grown;
          vWhat = vec4(what, clamp(age / 0.12, 0.0, 1.0) * clamp((when.y - uTime) / 0.5, 0.0, 1.0), age);
          vec3 transformed = position + vec3(spread.x, 0.0, spread.y) * grown;
          vWorld = transformed;`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vFrom, vWorld;
          flat varying vec4 vWhat;
          float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float cloud(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }`)
        .replace('#include <color_fragment>', `
          float look = floor(vWhat.x + 0.01), soaked = step(0.25, fract(vWhat.x)), in_ = vFrom.z, cover = smoothstep(0.0, 0.0016, in_), rim = exp(-in_ / 0.0045), shine = 1.0;
          vec2 speck = vWorld.xz + vWhat.y * 7.0;
          vec3 tint = vec3(0.03, 0.022, 0.015);
          float body = 0.2 + 0.4 * rim;
          if (look == 1.0) { tint = vec3(0.13, 0.045, 0.01); body = 0.58 + 0.27 * rim; }
          if (look == 2.0) { tint = vec3(0.8, 0.77, 0.69); body = 0.94 - 0.25 * rim; shine = 0.7; }
          if (look == 3.0) { tint = vec3(0.6, 0.66, 0.72); body = 0.16 + 0.22 * rim; }
          if (look == 4.0) {
            // Fine dust, thick in the middle, with crumbs too small to model.
            float thick = smoothstep(0.0, 0.05, in_ + (cloud(speck * 90.0) - 0.5) * 0.045), fine = smoothstep(0.62, 0.72, cloud(speck * 520.0) + thick * 0.22 - 0.12);
            tint = vec3(0.075, 0.042, 0.022) * (0.55 + 0.9 * cloud(speck * 300.0)); body = max(thick * (0.35 + 0.4 * cloud(speck * 60.0)), fine * smoothstep(0.0, 0.03, in_)); shine = 0.0; cover = 1.0;
          }
          if (soaked > 0.5 && look != 4.0) { cover = smoothstep(0.0, 0.022, in_ + (cloud(speck * 260.0) - 0.5) * 0.012); body = look == 2.0 ? 0.5 : 0.34 + body * 0.3; shine = look == 2.0 ? 0.1 : 0.0; }
          diffuseColor = vec4(tint, body * cover * vWhat.z);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = look == 2.0 ? 0.16 : look == 4.0 || soaked > 0.5 ? 1.0 : 0.05;')
        .replace('#include <normal_fragment_maps>', `
          // The edge of a puddle is round, and catches the light.
          vec2 outward = vFrom.xy / max(length(vFrom.xy), 1e-4), ripple = (vec2(cloud(speck * 24.0), cloud(speck * 24.0 + 9.0)) - 0.5) * 0.03;
          vec2 slope = shine > 0.05 ? outward * exp(-in_ / 0.003) * 0.85 + ripple : vec2(0.0);
          normal = normalize((viewMatrix * vec4(slope.x, 1.0, slope.y, 0.0)).xyz);`)
        .replace('#include <opaque_fragment>', `
          float alpha = diffuseColor.a;
          vec3 wet = totalSpecular * 1.7;
          if (look == 3.0) {
            // Glitter: each speck flashes from its own direction.
            vec2 cell = floor(speck * 420.0), inside = fract(speck * 420.0) - 0.5;
            float own = hash(cell), flash = pow(abs(sin(own * 60.0 + dot(normalize(cameraPosition - vWorld), vec3(41.0, 23.0, 37.0)) * (0.4 + own))), 14.0);
            float on = step(0.72, hash(cell + 17.0)) * smoothstep(0.5, 0.25, length(inside)) * cover;
            wet += on * mix(vec3(1.0, 0.86, 0.6), vec3(0.8, 0.92, 1.0), own) * (0.12 + 1.6 * flash);
            alpha = max(alpha, on * 0.35 * vWhat.z);
          }
          gl_FragColor = vec4(totalDiffuse * alpha + wet * cover * shine * vWhat.z, alpha);`)
        .replace('#include <premultiplied_alpha_fragment>', '')
    }
    this.mesh = new Mesh(shape.setIndex(index), material)
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = -2; this.mesh.visible = false; this.mesh.name = 'puddles'
  }

  /** One pool of a spill: number 0 is the puddle and the rest are drops. `far` is how far it reaches each way. */
  pour(slot: number, number: number, x: number, y: number, z: number, far: (i: number) => number, look: number, born: number) {
    const n = number ? DROP : ROUND, first = slot * CORNERS + (number ? ROUND + 1 + (number - 1) * (DROP + 1) : 0), own = random()
    let sum = 0
    for (let i = 0; i < n; i++) {
      const r = far(i), a = i / n * 2 * PI
      sum += r / n
      this.data.set([x, y, z, sin(a) * r, cos(a) * r, 0, born, Infinity, look, own], (first + 1 + i) * CORNER)
    }
    this.data.set([x, y, z, 0, 0, sum, born, Infinity, look, own], first * CORNER)
  }
  empty(slot: number) { this.data.fill(0, slot * CORNERS * CORNER, (slot + 1) * CORNERS * CORNER); this.changed(slot) }
  /** Lets it go, over half a second. */
  fade(slot: number, gone: number) {
    for (let i = slot * CORNERS; i < (slot + 1) * CORNERS; i++) this.data[i * CORNER + 7] = gone
    this.changed(slot)
  }
  changed(slot: number) { this.buffer.addUpdateRange(slot * CORNERS * CORNER, CORNERS * CORNER); this.buffer.needsUpdate = true }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Everything one spill left behind. */
interface Spilt { thing: number; slot: number; born: number; gone: number; bits?: Bits; first: number; list: Bit[] }

const SOIL = ['#3a2417', '#4b3020', '#2c1b11', '#5b3d28'].map((c) => new Color(c)), HOOP = ['#d9983f', '#e2ab55', '#c98431'].map((c) => new Color(c)), BROWN = ['#8a5329', '#7a4622', '#9b6233'].map((c) => new Color(c))
const DUST = { pot: new Color(0.72, 0.5, 0.38), china: new Color(0.86, 0.82, 0.75) }, WARM = new Color(1, 0.8, 0.45), GLINT = new Color(1, 0.95, 0.85)
const pick = (from: Color[]) => from[Math.floor(random() * from.length)]!
const spin = () => new Quaternion().random()

/** What's left behind: spills, crumbs and kibble, puffs of dust, the paw print where a jump will land, and the shade under everything. */
export class Effects {
  readonly root = new Group()
  private world: World
  private time = { value: 0 }
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private marks = new Marks()
  private specks = new Specks(this.time)
  private puddles = new Puddles(this.time)
  private crumbs: Bits
  private hoops: Bits
  private spilt: Spilt[] = []
  private kibble: { first: number; list: Bit[]; fell: number[]; shown: number; until: number }
  private shades: Shade[]
  private cat = shade()
  private feet = { x: 0, y: 0, z: 0, set: false }
  /** The paw print: where it is, and how much of it shows. */
  private paw = { x: 0, y: 0, z: 0, heading: 0, shown: 0, mark: new Float32Array(MARK) }

  constructor(world: World) {
    this.world = world
    const count = (spill: string) => world.things.filter((t) => t.kind.spills === spill).length
    this.crumbs = new Bits(lump(), count('soil') + 4, 40, 0.95) // three for the kibble, and one that's fading
    this.hoops = new Bits(grounded(new TorusGeometry(1, 0.42, 5, 10).rotateX(PI / 2), -0.42, 0.25), count('cereal') + 1, 34, 0.8)
    this.shades = world.things.map(shade)
    this.kibble = this.fillBowl()
    this.root.add(this.marks.mesh, this.puddles.mesh, this.crumbs.mesh, this.hoops.mesh, this.specks.mesh)
  }

  hear(event: Happening) {
    if (event.type === 'spill') this.spill(event.at, this.world.things[event.thing]!, event.spill, event.size)
    else if (event.type === 'break') this.puff(event.at, event.material, event.mass)
    else if (event.type === 'tidy') {
      this.shimmer(event.at)
      const spilt = this.spilt.find((s) => s.thing === event.thing && s.gone === Infinity)
      if (spilt) this.fade(spilt)
    }
  }

  // Spills

  private spill(at: Point, thing: Thing, kind: 'water' | 'tea' | 'soil' | 'cereal' | 'snow', size: number) {
    const live = this.spilt.filter((s) => s.gone === Infinity), same = live.find((s) => s.thing === thing.id)
    if (same) this.fade(same)
    else if (live.length >= SPILLS) this.fade(live[0]!)
    let slot = 0
    while (this.spilt.some((s) => s.slot === slot)) slot++
    if (slot >= SLOTS) { slot = this.spilt[0]!.slot; this.clear(this.spilt[0]!) }

    const { world } = this, born = this.time.value, spilt: Spilt = { thing: thing.id, slot, born, gone: Infinity, first: -1, list: [] }
    this.spilt.push(spilt)
    this.puddles.empty(slot)
    const under = world.below(at.x, at.y + 0.02, at.z, 0.05, GROUND)
    if (under && thing.name !== 'cereal_box') {
      const surface = world.surfaceOf(under.collider), soaked = surface === 'rug' || surface === 'cushion' ? 0.5 : 0, look = LOOKS[kind === 'cereal' ? 'milk' : kind] + soaked
      const reach = size * (kind === 'snow' ? 0.85 : kind === 'cereal' ? 1.15 : 1.3), drips = this.pool(slot, at, reach, look, born)
      // A few drops round it, and any that ran over the edge.
      let n = 1
      if (kind !== 'soil') {
        for (const [a, far] of drips) {
          const x = at.x + sin(a) * (far + 0.025), z = at.z + cos(a) * (far + 0.025), floor = world.below(x, at.y - 0.01, z, 3, GROUND)
          // It ended at a wall, not at a drop.
          if (!floor || at.y - 0.01 - floor.y < 0.05) continue
          for (let i = 0; i < 2 && n < 6; i++) if (this.drop(slot, n, x + between(-0.03, 0.03), floor.y, z + between(-0.03, 0.03), between(0.008, 0.02), look, born + 0.35 + Math.sqrt((at.y - floor.y) / 5) + i * between(0.15, 0.4))) n++
        }
        for (let i = 0; i < 7 && n <= DROPS; i++) { const a = random() * 2 * PI, far = reach * between(1.15, 1.7); if (this.drop(slot, n, at.x + sin(a) * far, at.y, at.z + cos(a) * far, between(0.004, 0.011), look, born + 0.05)) n++ }
      }
    }
    this.puddles.changed(slot)
    this.puddles.mesh.visible = true
    if (kind === 'soil') this.scatter(spilt, this.crumbs, at, thing, size)
    if (kind === 'cereal') this.scatter(spilt, this.hoops, at, thing, size)
  }

  /** Is this part of the same flat surface? */
  private level(x: number, y: number, z: number) { const g = this.world.below(x, y + 0.02, z, 0.03, GROUND); return !!g && abs(g.y - y) < 0.005 }
  /** The main puddle: an uneven outline that stops at walls and edges. Says where it was cut short. */
  private pool(slot: number, at: Point, reach: number, look: number, born: number) {
    const phase = [random() * 6.3, random() * 6.3, random() * 6.3], cut: [number, number][] = [], far: number[] = []
    for (let i = 0; i < ROUND; i++) {
      const a = i / ROUND * 2 * PI, want = reach * (0.82 + 0.17 * sin(a * 2 + phase[0]!) + 0.1 * sin(a * 3 + phase[1]!) + 0.06 * sin(a * 5 + phase[2]!)), on = (r: number) => this.level(at.x + sin(a) * r, at.y, at.z + cos(a) * r)
      let r = 0
      while (r < want && on(min(want, r + 0.015))) r = min(want, r + 0.015)
      if (r < want) {
        for (let step = 0.0075; step > 0.001; step /= 2) if (on(r + step)) r += step
        r = max(0.002, r - 0.001)
        if (i % 9 === 0) cut.push([a, r])
      }
      far.push(r)
    }
    this.puddles.pour(slot, 0, at.x, at.y, at.z, (i) => far[i]!, look, born)
    return cut
  }
  private drop(slot: number, n: number, x: number, y: number, z: number, r: number, look: number, born: number) {
    if (![[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => this.level(x + a!, y, z + b!))) return false
    const long = between(0, 6.3)
    this.puddles.pour(slot, n, x, y, z, (i) => r * (0.88 + 0.14 * sin(i / DROP * 4 * PI + long)), look, born)
    return true
  }

  /** Throws crumbs or hoops out from the middle of the thing. */
  private scatter(spilt: Spilt, bits: Bits, at: Point, thing: Thing, size: number) {
    spilt.first = bits.take()
    if (spilt.first < 0) return
    spilt.bits = bits
    const { world } = this, hoops = bits === this.hoops, middle = thing.body.worldCom(), up = rotate(thing.body.rotation(), { x: 0, y: 1, z: 0 }), y = max(middle.y, at.y + 0.03)
    for (let i = 0; i < (hoops ? 34 : 40); i++) {
      // Most of it stays close. A box pours out of its top.
      const a = random() * 2 * PI, far = size * (hoops ? between(0.3, 2.6) : 0.15 + 2.6 * random() ** 2), lean = hoops ? thing.kind.size[1] * between(0.4, 1.3) : 0
      const to = { x: middle.x + sin(a) * far + up.x * lean, y, z: middle.z + cos(a) * far + up.z * lean }, free = max(0, world.clear({ x: middle.x, y, z: middle.z }, to, 0.012))
      const from = new Vector3(middle.x + sin(a) * 0.015, y, middle.z + cos(a) * 0.015), land = new Vector3(middle.x + (to.x - middle.x) * free, at.y, middle.z + (to.z - middle.z) * free)
      const under = world.below(land.x, y, land.z, 3, GROUND)
      // Something solid was in the way: it drops where it started.
      if (!under || under.y > y - 0.004) land.set(middle.x + sin(a) * 0.03 * random(), at.y, middle.z + cos(a) * 0.03 * random())
      else land.y = under.y
      const r = hoops ? between(0.0042, 0.0054) : 0.0016 + 0.0062 * random() ** 2.2, end = hoops ? new Quaternion().setFromEuler(new Euler(between(-0.12, 0.12), random() * 6.3, between(-0.12, 0.12))) : spin()
      land.y += r * (hoops ? 0.42 : 0.6)
      bits.colour(spilt.first + i, pick(hoops ? HOOP : SOIL))
      spilt.list.push(throwBit(from, land, between(0.4, 1.5), spin(), end, new Vector3(r, hoops ? r : r * between(0.6, 0.9), r * (hoops ? 1 : between(0.75, 1.1)))))
    }
  }

  private fade(s: Spilt) { s.gone = this.time.value + 0.5; this.puddles.fade(s.slot, s.gone) }
  private clear(s: Spilt) {
    this.puddles.empty(s.slot)
    s.bits?.give(s.first)
    this.spilt.splice(this.spilt.indexOf(s), 1)
    this.puddles.mesh.visible = this.spilt.length > 0
  }

  // Puffs and shimmers

  private puff({ x, y, z }: Point, material: string, mass: number) {
    if (material === 'glass') {
      for (let i = 0; i < 9; i++) { const a = random() * 6.3, v = between(0.15, 0.7); this.specks.add(x, y, z, sin(a) * v, between(0.3, 1.1), cos(a) * v, between(0.3, 0.7), GLINT, 0, between(0.014, 0.03), 0.004, 3, between(0.5, 1), random() * 0.12) }
      return
    }
    const colour = material === 'pot' ? DUST.pot : DUST.china, big = min(1.3, 0.7 + mass * 0.3)
    for (let i = 0; i < 12; i++) { const a = random() * 6.3, v = between(0.08, 0.42) * big; this.specks.add(x + sin(a) * 0.02, y + random() * 0.03, z + cos(a) * 0.02, sin(a) * v, between(0.05, 0.3), cos(a) * v, between(0.5, 1.1), colour, 1, 0.03 * big, between(0.09, 0.15) * big, 0, between(0.12, 0.24)) }
  }
  private shimmer({ x, y, z }: Point) {
    for (let i = 0; i < 11; i++) { const a = random() * 6.3, far = between(0.01, 0.075); this.specks.add(x + sin(a) * far, y + random() * 0.1, z + cos(a) * far, sin(a) * 0.03, between(0.06, 0.2), cos(a) * 0.03, between(0.9, 1.7), WARM, 0, between(0.007, 0.018), 0.003, -0.05, between(0.35, 0.8), random() * 0.35) }
  }

  // Kibble

  /** Where each bit will lie in the bowl, from the bottom up. */
  private fillBowl() {
    const { x, y, z } = this.world.bowl, first = this.crumbs.take(), list: Bit[] = []
    this.crumbs.take(); this.crumbs.take() // It needs three groups, side by side.
    // The bowl is 4 cm deep and widens from 4.9 cm at the bottom to 6.5 cm at the rim.
    const layers = [[0.0245, 0.041, 21], [0.032, 0.046, 24], [0.039, 0.05, 26], [0.046, 0.047, 18], [0.0525, 0.026, 7]] as const
    for (const [high, wide, n] of layers) for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + high * 900, far = Math.sqrt((i + 0.4) / n) * wide, r = between(0.0068, 0.0082), to = new Vector3(x + sin(a) * far, y - 0.05 + high + between(-0.001, 0.001), z + cos(a) * far)
      const flat = new Quaternion().setFromEuler(new Euler(between(-0.5, 0.5), random() * 6.3, between(-0.5, 0.5)))
      this.crumbs.colour(first + list.length, pick(BROWN))
      list.push(throwBit(new Vector3(x + between(-0.02, 0.02), y + between(0.16, 0.26), z + between(-0.02, 0.02)), to, 0, spin(), flat, new Vector3(r, r * 0.6, r)))
    }
    return { first, list, fell: list.map(() => -1), shown: 0, until: 0 }
  }
  private eatKibble() {
    const k = this.kibble, now = this.time.value, want = Math.round(clamp01(this.world.food) * k.list.length)
    if (want === k.shown && now > k.until) return
    for (; k.shown < want; k.shown++) { k.fell[k.shown] = now + random() * 0.05; k.until = now + 0.8 }
    for (; k.shown > want; k.shown--) this.crumbs.hide(k.first + k.shown - 1)
    for (let i = 0; i < k.shown; i++) { const t = now - k.fell[i]!; if (t < 0) this.crumbs.hide(k.first + i); else if (t < 1) this.crumbs.pose(k.first + i, k.list[i]!, t, 1) }
  }

  // The shade under things

  /**
   * Finds what is under an oval or a box, and writes a blob for each surface: cut off at its edges, so that nothing hangs in the air, and
   * so that the stairs get one for every step. `gap` is how far a blob may be below `foot`.
   */
  private shadeUnder(s: Shade, x: number, foot: number, z: number, w: number, l: number, round: number, heading: number, blur: number, gap: number, rise: number, except?: RigidBody) {
    const { world } = this, fx = sin(heading) * l * 0.9, fz = cos(heading) * l * 0.9, sx = cos(heading) * w * 0.9, sz = -sin(heading) * w * 0.9
    s.count = 0; s.known = true
    let a = -1, b = -1, c = -1
    for (let i = 0; i < 5 && s.count < EACH; i++) {
      const k = i === 0 ? 0 : i % 2 ? 1 : -1, px = x + (i < 3 ? fx : sx) * k, pz = z + (i < 3 ? fz : sz) * k, from = foot + rise + 0.02
      const hit = world.below(px, from, pz, gap + rise + 0.02, GROUND | THING, except)
      if (!hit || hit.y > from - 0.001) continue
      const { handle } = hit.collider
      if (handle === a || handle === b || handle === c) continue
      const on = world.thingOf(hit.collider)
      // Small things beside it aren't what it's standing on.
      if (on && (hit.y > foot + 0.03 || on.gone)) continue
      if (s.count === 0) a = handle; else if (s.count === 1) b = handle; else c = handle
      const high = max(0, foot - hit.y), m = s.marks, o = s.count++ * MARK
      m[o] = x; m[o + 1] = hit.y; m[o + 2] = z; m[o + 3] = heading
      m[o + 4] = w; m[o + 5] = l; m[o + 6] = round; m[o + 7] = blur + high * 0.09
      this.edges(m, o + 8, hit.collider, on)
      m[o + 13] = high; m[o + 14] = 0
    }
  }
  /** The top of what a blob lies on: its middle, half its size and which way it faces. */
  private edges(m: Float32Array, o: number, collider: Collider, on: Thing | undefined) {
    const at = collider.translation(), half = collider.halfExtents(), q = collider.rotation(), flat = upright(q) > 0.95
    const r = half ? max(half.x, half.y, half.z) : on ? max(...on.kind.size) / 2 : 99
    m[o] = at.x; m[o + 1] = at.z
    m[o + 2] = half && flat ? half.x : r; m[o + 3] = half && flat ? half.z : r
    m[o + 4] = half && flat ? 2 * Math.atan2(q.y, q.w) : 0
  }

  private shadeCat(dt: number) {
    const { cat } = this.world, { feet } = this, s = this.cat, k = !feet.set || hypot(cat.x - feet.x, cat.y - feet.y, cat.z - feet.z) > 0.5 ? 1 : ease(90, dt)
    // The world moves in steps, and the picture between them.
    feet.x += (cat.x - feet.x) * k; feet.y += (cat.y - feet.y) * k; feet.z += (cat.z - feet.z) * k; feet.set = true
    // Curled up, it's nearly round.
    const curled = cat.mode === 'sleep' ? 1 : cat.mode === 'curl' ? clamp01(cat.t / 2) : cat.mode === 'wake' ? clamp01(1 - cat.t) : 0, air = cat.mode === 'air' || cat.mode === 'fall'
    this.shadeUnder(s, feet.x, feet.y, feet.z, 0.05 + curled * 0.06, 0.16 - curled * 0.03, 0.05 + curled * 0.06, cat.heading, 0.055, air ? 3 : 0.24, air ? 0 : 0.215)
    for (let i = 0; i < s.count; i++) { const o = i * MARK + 13; s.marks[o] = 0.62 / (1 + (air ? s.marks[o]! : 0) * 1.6) }
    this.marks.add(s.marks, s.count, 1)
  }

  private shadeThings() {
    const { world } = this, { cat } = world
    for (const [i, t] of world.things.entries()) {
      if (t.gone) continue
      const s = this.shades[i]!, still = t.body.isSleeping()
      if (!still || !s.known) { const p = t.body.translation(); s.x = p.x; s.y = p.y; s.z = p.z }
      const far = hypot(s.x - cat.x, s.y - cat.y, s.z - cat.z)
      if (far > NEAR) { if (!still) s.known = false; continue }
      if (!still || !s.known) this.shadeThing(s, t)
      this.marks.add(s.marks, s.count, min(1, (NEAR - far) / 0.6))
    }
  }
  /** The oval that a thing covers, whichever way up it is. */
  private shadeThing(s: Shade, t: Thing) {
    const { shape, size } = t.kind, q = t.body.rotation(), ball = shape === 'ball', w = shape === 'lamp' ? 0.07 : size[0] / 2, h = size[1] / 2, d = shape === 'lamp' ? 0.07 : size[2] / 2
    // Each half axis of its box, as it lies.
    const ax = (1 - 2 * (q.y * q.y + q.z * q.z)) * w, ay = 2 * (q.x * q.y + q.z * q.w) * w, az = 2 * (q.x * q.z - q.y * q.w) * w
    const ux = 2 * (q.x * q.y - q.z * q.w) * h, uy = (1 - 2 * (q.x * q.x + q.z * q.z)) * h, uz = 2 * (q.y * q.z + q.x * q.w) * h
    const bx = 2 * (q.x * q.z + q.y * q.w) * d, by = 2 * (q.y * q.z - q.x * q.w) * d, bz = (1 - 2 * (q.x * q.x + q.y * q.y)) * d
    const xx = ax * ax + ux * ux + bx * bx, zz = az * az + uz * uz + bz * bz, xz = ax * az + ux * uz + bx * bz
    // The long way across, and how far it reaches both ways.
    const mean = (xx + zz) / 2, off = Math.sqrt(((xx - zz) / 2) ** 2 + xz * xz), long = ball ? w : Math.sqrt(mean + off), short = ball ? w : Math.sqrt(max(1e-6, mean - off)), heading = off < 1e-7 ? 0 : Math.atan2(2 * xz, zz - xx) / 2
    const up = ball ? 0 : 1, low = ball ? w : shape === 'box' ? abs(ay) + abs(uy) + abs(by) : abs(uy) + w * Math.sqrt(max(0, 1 - (uy / h) ** 2))
    const blur = min(0.026, 0.01 + short * 0.3)
    this.shadeUnder(s, s.x + ux * up, s.y + uy * up - low, s.z + uz * up, max(0.004, short * (ball ? 0.55 : 1) - blur * 0.2), max(0.004, long * (ball ? 0.55 : 1) - blur * 0.2), shape === 'box' ? 0.006 : short * (ball ? 0.55 : 0.98), heading, blur, 0.4, 0, t.body)
    for (let i = 0; i < s.count; i++) { const o = i * MARK + 13; s.marks[o] = 0.6 * (1 - min(1, s.marks[o]! / 0.4)) ** 2 }
  }

  // Where a jump will land

  private showLanding(dt: number) {
    const { landing } = this.world.cat, p = this.paw
    if (landing && p.shown < 0.02) { p.x = landing.x; p.y = landing.y; p.z = landing.z; p.heading = landing.heading }
    // A little way along the same surface it slides. Anywhere else, it fades out here and in there.
    const near = !!landing && abs(landing.y - p.y) < 0.01 && hypot(landing.x - p.x, landing.z - p.z) < 0.3
    if (near) {
      const k = ease(9, dt)
      p.x += (landing.x - p.x) * k; p.y = landing.y; p.z += (landing.z - p.z) * k; p.heading += turnTo(p.heading, landing.heading) * k
    }
    p.shown = clamp01(p.shown + (near ? dt / 0.22 : -dt / 0.12))
    if (p.shown <= 0) return
    const breath = this.calm.matches ? 0 : sin(this.time.value * 2.4), s = p.shown * p.shown * (3 - 2 * p.shown)
    p.mark.set([p.x, p.y + 0.001, p.z, p.heading, 0.045 * (1 + 0.035 * breath), 0.045 * (1 + 0.035 * breath), 0, 0.02, p.x, p.z, 9, 9, 0, s * (0.86 + 0.1 * breath), 1, 0])
    this.marks.add(p.mark, 1, 1)
  }

  update(dt: number) {
    this.time.value += dt
    const now = this.time.value
    for (let i = this.spilt.length - 1; i >= 0; i--) {
      const s = this.spilt[i]!, t = now - s.born
      if (now >= s.gone) { this.clear(s); continue }
      if (s.bits && (t < FLIGHT + dt || s.gone < Infinity)) { const size = s.gone < Infinity ? (s.gone - now) * 2 : 1; for (const [k, b] of s.list.entries()) s.bits.pose(s.first + k, b, t, size) }
    }
    this.eatKibble()
    this.marks.clear()
    this.shadeCat(dt); this.shadeThings(); this.showLanding(dt)
    this.marks.show()
    this.specks.show()
  }

  dispose() { for (const part of [this.marks, this.specks, this.puddles, this.crumbs, this.hoops]) part.dispose() }
}
