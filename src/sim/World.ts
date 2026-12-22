import RAPIER from '@dimforge/rapier3d-deterministic-compat'

export const STEP = 1 / 60
/** Placeholder until src/sim/house.json: a table and a tennis ball, in metres. */
export const TABLE = { width: 1.2, depth: 0.7, height: 0.75, top: 0.04 }
export const BALL = 0.033

/** The solid world. No three.js, and a fixed step, so tests can replay it exactly. */
export class World {
  readonly physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  readonly ball: RAPIER.RigidBody

  /** Rapier has to unpack its WebAssembly before anything else. */
  static async create() {
    await RAPIER.init()
    return new World()
  }

  private constructor() {
    this.physics.timestep = STEP
    const { width, depth, height, top } = TABLE
    this.physics.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.05, 5).setTranslation(0, -0.05, 0))
    this.physics.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, top / 2, depth / 2).setTranslation(0, height - top / 2, 0))
    this.ball = this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(0.6))
    this.physics.createCollider(RAPIER.ColliderDesc.ball(BALL).setMass(0.058).setRestitution(0.7).setFriction(0.6), this.ball)
    this.reset()
  }

  /** Puts the ball back on the table, rolling gently towards the edge. */
  reset() {
    this.ball.setTranslation({ x: -0.3, y: TABLE.height + BALL, z: 0 }, true)
    this.ball.setLinvel({ x: 0.7, y: 0, z: 0 }, true)
    this.ball.setAngvel({ x: 0, y: 0, z: -0.7 / BALL }, true)
  }

  step() {
    this.physics.step()
  }

  dispose() {
    this.physics.free()
  }
}
