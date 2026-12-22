import { Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import type { Material, Object3D, PerspectiveCamera, Texture, WebGLProgramParametersWithUniforms } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { house, rad, solids } from '../sim/House.ts'
import type { Solid } from '../sim/House.ts'
import { shows, sight } from './Sight.ts'
import type { Part } from './Sight.ts'
import { MODELS, materialName, merge, meshes, shape } from './Models.ts'

/** The baked light is stored halved, and three.js divides light by pi. */
const BAKED = 2 * Math.PI
/** Metres. Smaller blocks are more draw calls and fewer triangles. */
const BLOCK = 2.4
/** Bigger than any of the things. */
const SMALL = new Vector3(1, 1, 1)
const COLOURS: Record<string, string> = { wall: '#e9dcc4', floor: '#c08d58', furniture: '#a9906f', step: '#b98a56', rug: '#a3472e', cushion: '#c79a35', tile: '#d9d0be', stone: '#8d8a83', china: '#ece7db', metal: '#9fb3ac' }

/** Where the cat is on the screen. Anything solid in front of it dissolves there. */
export const cut = { uCat: { value: new Vector3() }, uHole: { value: 0.24 } }

/** Opens a soft, dithered hole in whatever stands between the camera and the cat. */
export function seeThrough(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, cut)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform vec3 uCat;
      uniform float uHole;`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        // uCat is in the camera's space, and so is vViewPosition, turned round.
        vec3 at = -vViewPosition;
        float far = length(uCat), along = dot(at, uCat) / far;
        float away = length(at - uCat * along / far) / max(uHole * along / far, 0.001);
        float open = smoothstep(1.0, 0.55, away) * smoothstep(far - 0.16, far - 0.34, along) + smoothstep(0.2, 0.08, length(at));
        // Interleaved gradient noise: an even pattern, with no texture to look up.
        if (open > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < open * 1.02) discard;
      }`)
}

function boxes(list: Solid[]) {
  return merge(list.map((s) => {
    const box = new BoxGeometry(s.w, s.h, s.d).applyMatrix4(new Matrix4().makeRotationY(rad(s.turn)).setPosition(s.x, s.y, s.z))
    const colour = new Color(COLOURS[s.surface] && s.part === 'furniture' ? COLOURS[s.surface] : COLOURS[s.part] ?? COLOURS.wall), count = box.getAttribute('position').count
    box.setAttribute('color', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => colour.toArray()[i % 3]!), 3))
    return box
  }))
}

/** One room, with its own baked light. */
interface Room { id: string; group: Group; sees: Set<string>; materials: MeshStandardMaterial[]; middle: Vector3 }

/** The house you see. Each room is merged down to a few meshes for each material, and rooms you can't see aren't drawn. */
export class HouseView {
  readonly root = new Group()
  readonly rooms = new Map<string, Room>()
  private bare: boolean
  /** Seen only by the sun: it keeps the light out of everywhere but the windows. */
  private walls: Mesh
  private view = new Matrix4()
  private parts = new Map<string, Part>()
  private small = new Box3()

  /** `bare` shows the solid shapes instead of the models. */
  constructor(gltf: GLTF, light: Map<string, Texture>, bare: boolean) {
    this.bare = bare
    const all = solids(), known = new Set<string>()
    gltf.scene.updateMatrixWorld(true)
    for (const { id, floor, rects, sees } of house.rooms) {
      const group = new Group(), [x0, z0, x1, z1] = rects.at(-1) as [number, number, number, number], materials: MeshStandardMaterial[] = []
      const node = gltf.scene.getObjectByName(`room_${id}`), blocks = new Map<string, { name: string; shapes: BufferGeometry[] }>(), finished = new Map<string, Material>()
      if (node && !bare) for (const mesh of meshes(node)) {
        for (let o = mesh.parent; o && o !== node; o = o.parent) known.add(o.name)
        known.add(mesh.name)
        const name = materialName(mesh), piece = shape(mesh, ['position', 'normal', 'uv', 'uv1'])
        // In blocks, so that what's behind the camera can be skipped.
        piece.computeBoundingSphere()
        const { center } = piece.boundingSphere!, block = `${name} ${Math.floor(center.x / BLOCK)} ${Math.floor(center.z / BLOCK)}`, entry = blocks.get(block) ?? { name, shapes: [] }
        if (!finished.has(name)) finished.set(name, this.finish(name, mesh.material as Material, light.get(id), materials))
        entry.shapes.push(piece)
        blocks.set(block, entry)
      }
      for (const { name, shapes } of blocks.values()) {
        const mesh = new Mesh(merge(shapes), finished.get(name)!)
        mesh.name = `${id} ${name}`
        mesh.receiveShadow = name !== 'outside'
        if (name === 'glass') mesh.renderOrder = 2
        group.add(mesh)
      }
      group.name = id
      this.root.add(group)
      this.rooms.set(id, { id, group, sees: new Set([id, ...sees]), materials, middle: new Vector3((x0 + x1) / 2, house.floors[floor]! + 1.1, (z0 + z1) / 2) })
    }
    // Furniture that hasn't been modelled yet shows as plain boxes.
    const plain = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    plain.onBeforeCompile = seeThrough
    for (const { id, group } of this.rooms.values()) {
      const missing = new Set(house.furniture.filter((f) => f.room === id && !known.has(f.id)).map((f) => f.id)), list = all.filter((s) => missing.has(s.id))
      if (list.length) { const mesh = new Mesh(boxes(list), plain); mesh.receiveShadow = true; group.add(mesh) }
    }
    for (const { group } of this.rooms.values()) for (const mesh of group.children as Mesh[]) mesh.geometry.computeBoundingBox()
    // Plain boxes have no baked light, so they get a flat one.
    if (bare) { const mesh = new Mesh(boxes(all.filter((s) => s.part !== 'furniture' && s.part !== 'glass')), plain); mesh.receiveShadow = true; this.root.add(mesh, new HemisphereLight('#fff4e0', '#b08a62', 2.2)) }
    this.walls = new Mesh(boxes(all.filter((s) => s.part === 'wall' || s.part === 'floor')), new MeshBasicMaterial())
    this.walls.visible = false
    this.root.add(this.walls)
  }

  static async light(progress: () => void) {
    const loader = new TextureLoader()
    return new Map(await Promise.all(house.rooms.map(async ({ id }) => {
      const map = await loader.loadAsync(`${MODELS}light_${id}.webp`)
      map.flipY = false; map.channel = 1; map.colorSpace = SRGBColorSpace; map.anisotropy = 4
      progress()
      return [id, map] as const
    })))
  }

  private finish(name: string, from: Material, light: Texture | undefined, room: MeshStandardMaterial[]) {
    if (name === 'outside') return new MeshBasicMaterial({ map: (from as MeshBasicMaterial).map, color: '#fff3dd' })
    const m = (from as MeshStandardMaterial).clone()
    room.push(m)
    for (const map of [m.map, m.normalMap, m.roughnessMap]) if (map) map.anisotropy = 8
    if (name === 'glass') Object.assign(m, { transparent: true, opacity: 0.12, depthWrite: false, roughness: 0.05, metalness: 0, map: null, normalMap: null, roughnessMap: null, metalnessMap: null })
    if (light) { m.lightMap = light; m.lightMapIntensity = BAKED }
    m.customProgramCacheKey = () => String(/floor|^rug|^wall/.test(name))
    m.onBeforeCompile = (shader) => {
      if (!/floor|^rug|^wall/.test(name)) seeThrough(shader)
      // The baked light already holds the room's soft light, so the environment only adds reflections, dimmer where the room is dark.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#ifdef USE_LIGHTMAP\n  iblIrradiance *= 0.0;\n  radiance *= smoothstep(0.0, 0.5, dot(lightMapTexel.rgb, vec3(0.333)));\n#endif')
    }
    return m
  }

  /** Shows everything that casts a shadow, while `draw` runs. */
  casting(draw: () => void) {
    const all: Object3D[] = [...this.rooms.values()].flatMap(({ group }) => [group, ...group.children]), before = all.map((o) => o.visible)
    for (const o of all) o.visible = !/ (glass|outside)$/.test(o.name)
    this.walls.visible = true
    draw()
    this.walls.visible = false
    for (const [i, o] of all.entries()) o.visible = before[i]!
  }
  /** Shows only the rooms you could see from anywhere in this one. */
  look(from: string) {
    for (const { id, group } of this.rooms.values()) {
      group.visible = this.bare || this.rooms.get(from)!.sees.has(id)
      for (const mesh of group.children) mesh.visible = true
    }
  }
  /** Shows only what the camera could see: its own room, and as much of the others as shows through the doorways. */
  see(camera: PerspectiveCamera) {
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.parts = sight(camera.position, this.view)
    for (const { id, group } of this.rooms.values()) {
      const part = this.parts.get(id)
      group.visible = this.bare || !!part
      if (part && !this.bare) for (const mesh of group.children as Mesh[]) mesh.visible = shows(mesh.geometry.boundingBox!, this.view, part)
    }
  }
  /** Whether something small at a point in a room could show. */
  readonly seen = (room: string, at: Vector3) => {
    const part = this.parts.get(room)
    return this.bare || (!!part && shows(this.small.setFromCenterAndSize(at, SMALL), this.view, part))
  }
}
