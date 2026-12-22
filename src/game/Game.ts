import { BoxGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, WebGLRenderer } from 'three'
import { BALL, STEP, TABLE, type World } from '../sim/World.ts'

/** Placeholder scene: a ball rolls off a table, again and again. */
export class Game {
  readonly world: World
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(40, 1, 0.05, 50)
  private ball: Mesh
  private sizer = new ResizeObserver(() => this.resize())
  private last = performance.now()
  private accumulator = 0
  private time = 0
  /** Called once the first frame is on screen. */
  private onReady?: () => void

  constructor(canvas: HTMLCanvasElement, world: World, onReady: () => void) {
    this.world = world
    this.onReady = onReady
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.scene.background = new Color('#f0d9b8')

    const add = (mesh: Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z)
      mesh.castShadow = mesh.receiveShadow = true
      this.scene.add(mesh)
      return mesh
    }
    const wood = new MeshStandardMaterial({ color: '#a9713f', roughness: 0.7 }), { width, depth, height, top } = TABLE
    add(new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#e0c094', roughness: 1 })), 0, 0, 0)
    add(new Mesh(new BoxGeometry(width, top, depth), wood), 0, height - top / 2, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) add(new Mesh(new BoxGeometry(0.05, height - top, 0.05), wood), x * (width / 2 - 0.05), (height - top) / 2, z * (depth / 2 - 0.05))
    this.ball = add(new Mesh(new SphereGeometry(BALL, 32, 16), new MeshStandardMaterial({ color: '#d8562f', roughness: 0.6 })), 0, 0, 0)

    const sun = new DirectionalLight('#ffe2b0', 3)
    sun.position.set(-2, 3, 2)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 8 })
    this.scene.add(sun, new HemisphereLight('#fff4e0', '#b08a60', 1.6))

    this.sizer.observe(canvas)
    this.resize()
    this.renderer.setAnimationLoop((now) => this.frame(now))
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.position.set(0.9, 1.25, 1.9).multiplyScalar(Math.max(1, 1.25 / this.camera.aspect))
    this.camera.lookAt(0.2, 0.45, 0)
    this.camera.updateProjectionMatrix()
  }

  private frame(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    for (this.accumulator += dt; this.accumulator >= STEP; this.accumulator -= STEP) this.world.step()
    if ((this.time += dt) > 4) {
      this.time = 0
      this.world.reset()
    }
    this.ball.position.copy(this.world.ball.translation())
    this.ball.quaternion.copy(this.world.ball.rotation())
    this.renderer.render(this.scene, this.camera)
    this.onReady?.()
    this.onReady = undefined
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.sizer.disconnect()
    this.renderer.dispose()
    this.world.dispose()
  }
}
