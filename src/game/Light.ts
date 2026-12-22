import { Box3, BufferAttribute, BufferGeometry, Color, DepthTexture, DirectionalLight, DoubleSide, Mesh, MeshBasicMaterial, PMREMGenerator, ShaderMaterial, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three'
import type { Object3D, Scene, Texture, WebGLRenderer } from 'three'
import { house } from '../sim/House.ts'
import type { HouseView } from './HouseView.ts'

/** The live sun, and the soft light of each room for whatever moves through it. The rest of the light is baked. */
export class Light {
  readonly sun = new DirectionalLight('#ffd199', 5.2)
  /**
   * The shadows of everything that stands still are drawn once and kept. Each frame starts from that picture, painted in by this one
   * triangle, and only what moves is drawn again.
   */
  readonly kept: Mesh
  private still: WebGLRenderTarget
  private depth = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })
  private rooms = new Map<string, Texture>()

  constructor(size: number) {
    const { sun } = this, [x, y, z] = house.sun, [west, north, east, south] = house.bounds as [number, number, number, number], top = house.floors[1]! + house.ceiling + 0.2
    const way = new Vector3(x, y, z).normalize(), middle = new Vector3((west + east) / 2, top / 2, (north + south) / 2)
    sun.target.position.copy(middle)
    sun.position.copy(middle).addScaledVector(way, -12)
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld()
    // The shadow holds the whole house, so it never swims as the cat walks. Fit it as tightly as it will go.
    const { camera } = sun.shadow
    camera.position.copy(sun.position); camera.lookAt(middle); camera.updateMatrixWorld()
    const fit = new Box3()
    for (const px of [west - 0.3, east + 0.3]) for (const py of [-0.1, top]) for (const pz of [north - 0.3, south + 0.3]) fit.expandByPoint(new Vector3(px, py, pz).applyMatrix4(camera.matrixWorldInverse))
    Object.assign(camera, { left: fit.min.x, right: fit.max.x, bottom: fit.min.y, top: fit.max.y, near: Math.max(0.1, -fit.max.z), far: -fit.min.z })
    camera.updateProjectionMatrix()
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(size)
    sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0004; sun.shadow.radius = 2.5

    this.still = new WebGLRenderTarget(size, size, { depthTexture: new DepthTexture(size, size, UnsignedIntType) })
    const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.kept = new Mesh(triangle, new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }))
    this.kept.castShadow = true; this.kept.frustumCulled = false
    this.kept.customDepthMaterial = new ShaderMaterial({
      uniforms: { uStill: { value: this.still.depthTexture } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform highp sampler2D uStill; void main() { gl_FragDepth = texelFetch(uStill, ivec2(gl_FragCoord.xy), 0).r; gl_FragColor = vec4(1.0); }',
    })
  }

  /** Draws the kept shadows again, after something has come to rest or left its place. */
  keep(renderer: WebGLRenderer, scene: Scene, casters: Object3D[]) {
    const hidden = scene.children.filter((o) => o.visible && !casters.includes(o)), background = scene.background, auto = renderer.shadowMap.autoUpdate
    for (const o of hidden) o.visible = false
    scene.overrideMaterial = this.depth; scene.background = null; renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(this.still); renderer.clear(); renderer.render(scene, this.sun.shadow.camera); renderer.setRenderTarget(null)
    scene.overrideMaterial = null; scene.background = background; renderer.shadowMap.autoUpdate = auto
    for (const o of hidden) o.visible = true
  }

  /** Takes a picture all round each room, once, and lights the cat and the objects with it. It also warms up every texture. */
  capture(renderer: WebGLRenderer, scene: Scene, view: HouseView, hide: Object3D[]) {
    const maker = new PMREMGenerator(renderer), before = hide.map((o) => o.visible), { toneMapping } = renderer
    for (const o of hide) o.visible = false
    scene.background = new Color('#8a7354')
    for (const room of view.rooms.values()) {
      view.look(room.id)
      this.rooms.set(room.id, maker.fromScene(scene, 0, 0.05, 30, { position: room.middle }).texture)
    }
    for (const [i, o] of hide.entries()) o.visible = before[i]!
    renderer.toneMapping = toneMapping
    for (const room of view.rooms.values()) for (const m of room.materials) { m.envMap = this.rooms.get(room.id)!; m.envMapIntensity = 0.8; m.needsUpdate = true }
    maker.dispose()
  }
  in(room: string) { return this.rooms.get(room)! }
}
