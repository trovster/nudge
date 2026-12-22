import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import type { BufferAttribute as Attribute, InterleavedBufferAttribute, Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const MODELS = `${import.meta.env.BASE_URL}assets/models/`
export const load = (name: string, progress?: (bytes: number) => void) => loader.loadAsync(`${MODELS}${name}.glb`, (e) => progress?.(e.loaded))

/** Compressed files store small whole numbers. Plain floats can be moved and merged. */
function plain(from: Attribute | InterleavedBufferAttribute, size = from.itemSize) {
  const out = new Float32Array(from.count * size)
  for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = from.getComponent(i, c)
  return new BufferAttribute(out, size)
}
/** A mesh's shape where it stands in the file, with only the attributes asked for. */
export function shape(mesh: Mesh, names: string[]) {
  const out = new BufferGeometry(), { geometry } = mesh
  for (const name of names) {
    const a = geometry.getAttribute(name)
    out.setAttribute(name, a ? plain(a) : new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
  }
  out.setIndex(geometry.index ? new BufferAttribute(Uint32Array.from(geometry.index.array), 1) : [...Array(geometry.getAttribute('position').count).keys()])
  return out.applyMatrix4(mesh.matrixWorld)
}
export function merge(shapes: BufferGeometry[]) {
  const all = shapes.length === 1 ? shapes[0]! : mergeGeometries(shapes)
  if (!all) throw new Error('These shapes don\'t match')
  return all
}
export function meshes(root: Object3D) {
  const all: Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverse((o) => { if (o instanceof Mesh) all.push(o) })
  return all
}
export const materialName = (mesh: Mesh) => (Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material).name
