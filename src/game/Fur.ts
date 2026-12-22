import { InstancedBufferGeometry, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector2, Vector3 } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import { MeshoptSimplifier } from 'meshoptimizer'

const LONG = 0.03 // metres of fur where _length is 1
const TRIANGLES = 4000 // in each layer
const GAP = 0.0007 // metres between strands
const LOCK = 6 // strands across a lock
const STIFF = 480, DAMP = 15, GIVE = 14 // how the strands swing

/** Leaves out the bare skin, then merges what's left into fewer triangles over the same vertices. Also how many strands fit along the UVs. */
function thin(coat: SkinnedMesh) {
  const { index, attributes: { position, uv, _length } } = coat.geometry
  for (const bone of coat.skeleton.bones) bone.updateWorldMatrix(true, false)
  coat.updateWorldMatrix(true, false)
  const at = new Float32Array(position.count * 3), extra = new Float32Array(position.count * 3), p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    coat.getVertexPosition(i, p).toArray(at, i * 3)
    extra.set([uv.getX(i), uv.getY(i), _length.getX(i)], i * 3)
  }
  const furry: number[] = [], a = new Vector3(), b = new Vector3(), c = new Vector3(), s = new Vector2(), t = new Vector2(), u = new Vector2()
  let skin = 0, map = 0
  for (let i = 0; i < index!.count; i += 3) {
    const [x, y, z] = [index!.getX(i), index!.getX(i + 1), index!.getX(i + 2)]
    if (Math.max(_length.getX(x), _length.getX(y), _length.getX(z)) < 0.01) continue
    furry.push(x, y, z)
    a.fromArray(at, x * 3), b.fromArray(at, y * 3).sub(a), c.fromArray(at, z * 3).sub(a)
    s.fromBufferAttribute(uv as never, x), t.fromBufferAttribute(uv as never, y).sub(s), u.fromBufferAttribute(uv as never, z).sub(s)
    skin += b.cross(c).length(), map += Math.abs(t.cross(u))
  }
  const [few] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(furry), at, 3, extra, 3, [2, 2, 0.5], null, TRIANGLES * 3, 0.05)
  return { few, cells: Math.sqrt(skin / map) / GAP }
}

const pars = /* glsl */ `
#define LOWEST 0.1
uniform float layers, cells;
varying float vLong;
varying vec3 vAlong;
flat varying float vHigh;`

const vertex = /* glsl */ `
vec3 up = normalize(objectNormal), comb = mat3(skinMatrix) * _comb;
float lie = min(length(_comb), 0.95);
comb = lie > 0.01 ? normalize(comb - up * dot(comb, up)) * lie : vec3(0);
vHigh = mix(LOWEST, 1.0, (float(gl_InstanceID) + 0.5) / layers); // from the skin outwards, so each blends over the last
vLong = _length * ${LONG};
vec3 sway = (bend + cross(turn, transformed)) * min(1.0, _length * 2.0);
vec3 root = up * sqrt(1.0 - lie * lie) + comb * 0.6, tip = comb * 0.4 + sway;
transformed += normalize(root + tip * vHigh) * vHigh * vLong;
vAlong = normalMatrix * normalize(root + tip * vHigh * 2.0);
#include <displacementmap_vertex>`

const strands = /* glsl */ `
#define GAP ${GAP}
#define LOCK ${LOCK.toFixed(1)}
vec4 random(vec2 p) {
  vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
vec3 along;
float glint;
void sheen(const in IncidentLight light, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight lit) {
  RE_Direct_Physical(light, at, n, eye, cc, m, lit);
  float th = dot(along, normalize(light.direction + eye));
  lit.directSpecular += light.color * saturate(dot(n, light.direction) + 0.2) * glint * pow(1.0 - th * th, 24.0);
}
#undef RE_Direct
#define RE_Direct sheen`

const fragment = /* glsl */ `
if (vLong < 0.0003) discard;
vec3 ahead = normalize(-vViewPosition), side = normalize(cross(ahead, vec3(0, 1, 0))), over = cross(side, ahead);
mat2x3 view = mat2x3(side, over);
vec2 px = dFdx(-vViewPosition) * view, py = dFdy(-vViewPosition) * view, ux = dFdx(vMapUv) * cells, uy = dFdy(vMapUv) * cells;
mat2 flatten = mat2(px, py) * mat2(uy.y, -ux.y, -uy.x, ux.x) / (ux.x * uy.y - ux.y * uy.x); // from strand cells to metres across the view
along = normalize(vAlong);
vec2 lean = along * view, grid = vMapUv * cells;
float pixel = length(px), reach = 0.5 * (1.0 - LOWEST) * vLong / layers;

// Locks: neighbouring strands draw together towards their tips, and share a length and a tone.
vec2 lock = grid / LOCK;
lock += 0.4 * sin(lock.yx * 2.3 + 1.7 * sin(lock * 1.1));
vec2 stray = fract(lock) - 0.5;
vec4 kin = random(floor(lock) + 71.0);
float bunch = smoothstep(0.004, 0.012, vLong), most = 1.0 - bunch * (dot(stray, stray) * 0.7 + 0.25 * kin.x);
if ((vHigh - most) * vLong > reach) discard; // above the whole lock
grid += (stray + 0.6 * (kin.yz - 0.5)) * LOCK * 0.5 * bunch * vHigh;

// Strands thinner than a pixel fade into how much they'd cover on average.
float blur = smoothstep(0.5, 1.1, pixel / GAP), high = vHigh, cover = 0.0, tone = 0.5;
vec2 root = grid, off = vec2(0);
if (blur < 1.0) {
  vec2 corner = floor(grid - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 cell = corner + vec2(i & 1, i >> 1);
    vec4 r = random(cell);
    float tall = (0.6 + 0.4 * r.z) * most, left = (tall - vHigh) * vLong;
    if (left < -reach) continue;
    vec2 spot = cell + 0.15 + 0.7 * r.xy, d = flatten * (grid - spot);
    float t = clamp(dot(d, lean) / max(dot(lean, lean), 1e-4), -reach, min(reach, left)), h = vHigh + t / vLong;
    float thick = GAP * 0.5 * (0.7 + 0.5 * r.w) * sqrt(max(0.0, 1.0 - h / tall)), drawn = max(thick, pixel * 0.5);
    d -= lean * t;
    float a = saturate((drawn - length(d)) / pixel + 0.5) * thick / drawn;
    if (a > cover) { cover = a; root = spot; off = d / drawn; high = h; tone = r.w; }
  }
}
if (blur > 0.0) {
  float some = saturate((most - vHigh) / (0.4 * most)), thick = GAP * 0.5 * sqrt(max(0.0, 1.0 - vHigh / most));
  cover = mix(cover, 1.0 - exp(-some * thick * (4.0 * reach * length(lean) + 3.1 * thick) / abs(determinant(flatten))), blur);
  root = mix(root, grid, blur); off *= 1.0 - blur; high = mix(high, vHigh, blur); tone = mix(tone, 0.5, blur);
}
cover *= smoothstep(0.0, 1.8 / sqrt(layers) * vHigh, dot(normalize(vNormal), -ahead)); // soft where a layer turns out of sight, and more so when they're far apart
if (cover < 0.04) discard;
// Coloured from its root, but without the lock's pull, which can reach past the edge of the coat's pieces in the picture. Blurred
// to about two strands: any finer, and strands that land on a single painted white hair turn into pale specks.
float finest = max(1.8, max(length(ux), length(uy))) / cells;
vec4 coat = textureLod(map, vMapUv + (root - grid) / cells, log2(finest * float(textureSize(map, 0).x)));
float speckle = (0.75 + 0.5 * tone) * mix(1.0, 0.75 + 0.5 * kin.w, bunch);
diffuseColor.rgb *= coat.rgb * mix(1.0, mix(0.5, 1.15, high) * speckle, smoothstep(0.0, 0.006, vLong));
diffuseColor.a = cover;
glint = 0.05 * high;`

const round = /* glsl */ `
normal = normalize(normal + 0.6 * (view * off));`

/** The cat's fur: the skin drawn again in thin layers, each showing the slice of every strand that passes through it. */
export class Fur {
  private mesh: SkinnedMesh
  private geometry = new InstancedBufferGeometry()
  private material: MeshStandardMaterial
  private uniforms = { layers: { value: 1 }, cells: { value: 1 }, bend: { value: new Vector3() }, turn: { value: new Vector3() } }
  // Where the coat was, how fast it was going, and how far the strands trail it: once for moving, once for turning.
  private was = new Vector3()
  private faced = new Quaternion()
  private speed = [new Vector3(), new Vector3()]
  private trail = [new Vector3(), new Vector3()]
  private swing = [new Vector3(), new Vector3()]

  /** Adds the strands to the skin, sharing its skeleton and morph influences. */
  constructor(coat: SkinnedMesh, layers: number) {
    const skin = coat.material as MeshStandardMaterial
    Object.assign(this.geometry.attributes, coat.geometry.attributes)
    Object.assign(this.geometry.morphAttributes, coat.geometry.morphAttributes)
    this.geometry.morphTargetsRelative = coat.geometry.morphTargetsRelative
    this.material = new MeshStandardMaterial({ map: skin.map, roughness: 0.75, transparent: true })
    this.material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, this.uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute float _length;\nattribute vec3 _comb;\nuniform vec3 bend, turn;${pars}`).replace('#include <displacementmap_vertex>', vertex)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${pars}`)
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>${strands}`)
        .replace('#include <map_fragment>', fragment).replace('#include <normal_fragment_maps>', round)
    }
    const mesh = (this.mesh = new SkinnedMesh(this.geometry, this.material))
    mesh.name = 'fur'
    mesh.morphTargetInfluences = coat.morphTargetInfluences
    mesh.morphTargetDictionary = coat.morphTargetDictionary
    mesh.bind(coat.skeleton, coat.bindMatrix)
    mesh.receiveShadow = true
    mesh.frustumCulled = mesh.visible = false
    mesh.renderOrder = 1 // after everything solid, which hides much of it
    coat.add(mesh)
    skin.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => { // the skin is in the strands' shade
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float _length;\nvarying float vShade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = _length;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(1.0, 0.5, smoothstep(0.0, 0.3, vShade));')
    }
    skin.needsUpdate = true
    this.layers = layers
    MeshoptSimplifier.ready.then(() => {
      const { few, cells } = thin(coat)
      this.geometry.setIndex([...few])
      this.uniforms.cells.value = cells
      mesh.visible = true
    })
  }

  /** How many layers to draw, for slower devices. */
  set layers(n: number) { this.geometry.instanceCount = this.uniforms.layers.value = n }

  /** `dt` seconds. The strands swing a little behind the cat's movement. */
  update(dt: number) {
    const { matrixWorld } = this.mesh, { bend, turn } = this.uniforms
    const at = new Vector3(), facing = new Quaternion(), step = Math.min(dt, 0.05)
    matrixWorld.decompose(at, facing, new Vector3())
    if (step > 0) {
      const spin = facing.clone().multiply(this.faced.invert())
      const moves = [at.clone().sub(this.was), new Vector3(spin.x, spin.y, spin.z).multiplyScalar(spin.w < 0 ? -2 : 2)]
      moves.forEach((move, i) => {
        const v = move.divideScalar(dt), trail = this.trail[i], swing = this.swing[i]
        swing.add(this.speed[i]).sub(v).addScaledVector(trail, -STIFF * step).multiplyScalar(Math.exp(-DAMP * step)).clampLength(0, 3) // it may have been put somewhere else
        trail.addScaledVector(swing, step).clampLength(0, 0.04)
        this.speed[i].copy(v)
      })
    }
    this.was.copy(at)
    this.faced.copy(facing)
    facing.invert()
    bend.value.copy(this.trail[0]).multiplyScalar(GIVE).setY(this.trail[0].y * GIVE - 0.12).applyQuaternion(facing)
    turn.value.copy(this.trail[1]).multiplyScalar(GIVE).applyQuaternion(facing)
  }

  dispose() {
    this.mesh.removeFromParent()
    for (const name in this.geometry.attributes) this.geometry.deleteAttribute(name) // the skin still uses them
    this.geometry.dispose()
    this.material.dispose()
  }
}
