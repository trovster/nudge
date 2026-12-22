import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { modules } from './harness.mjs'

const { server, result: [{ shows, sight }] } = await modules(['game/Sight'])
after(() => server.close())

function look(from, to) {
  const camera = new PerspectiveCamera(60, 1.6, 0.05, 60)
  camera.position.set(...from); camera.lookAt(...to); camera.updateMatrixWorld()
  const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), seen = sight(camera.position, view)
  return { rooms: [...seen.keys()].sort(), at: (room, x, y, z) => seen.has(room) && shows(new Box3().setFromCenterAndSize(new Vector3(x, y, z), new Vector3(0.1, 0.1, 0.1)), view, seen.get(room)) }
}

test('a room shows through its doorway, but not through the wall', () => {
  const { at } = look([-4, 1, -2], [0, 1, -2]) // from the living room, straight at the arch to the kitchen
  assert.ok(at('kitchen', 2, 1, -2), 'through the arch')
  assert.ok(!at('kitchen', 0, 1, -3.3), 'behind the wall beside it')
})
test('with your back to every doorway you see only the room you are in', () => {
  assert.deepEqual(look([-2, 1, 0.5], [-4.5, 1, 0.5]).rooms, ['living'])
})
test('upstairs shows up the stairwell, and from on top of a bookcase you are still downstairs', () => {
  assert.ok(look([0.5, 0.6, 2.9], [0.5, 2.6, 0.6]).rooms.includes('landing'))
  assert.ok(look([-3.2, 2.45, -3], [-2, 1, 0]).rooms.includes('living'))
})
test('the stair rail shows above the landing floor', () => {
  assert.ok(look([-3.77, 4.33, 2.49], [-1, 3.6, 1.2]).at('hall', 0.1, 3, 0.4))
})
test('standing in a doorway you see both rooms whole', () => {
  const { at } = look([-1, 1, -2], [-1, 1, 0])
  assert.ok(at('living', -2, 1, 0.5) && at('kitchen', -0.2, 1, -1))
})
