import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { FreeCamera } from './FreeCamera'

function paused(roll = 0) {
  const camera = new PerspectiveCamera(89.25, 16 / 9, 0.045, 660)
  camera.position.set(12.51, 123.35, -7.25)
  camera.rotation.set(-0.2, 1.65, roll, 'YXZ')
  camera.updateMatrixWorld()
  return camera
}

describe('Paused free camera', () => {
  it.each([0, Math.PI / 2, Math.PI])('leaves position, rotation and lens untouched at roll %f', roll => {
    const source = paused(roll), original = source.clone()
    const free = new FreeCamera(source), view = free.camera
    expect(view).not.toBe(source)
    expect(view.rotation.order).toBe('YXZ')
    expect(view.quaternion.toArray()).toEqual(source.quaternion.toArray())
    free.level()
    expect(view.rotation.z).toBe(0)
    expect(source.rotation.z).toBe(roll)
    free.reset()
    free.keys.add('KeyW')
    free.keys.add('KeyD')
    free.keys.add('ShiftLeft')
    free.look(-0.32, 0.51)
    free.zoom(-15)
    free.advance(0.25)
    expect(view.position.distanceTo(source.position)).toBeCloseTo(9)
    expect(view.quaternion.angleTo(source.quaternion)).toBeGreaterThan(0.2)
    expect(view.fov).toBe(74.25)
    for (const camera of [source, free.camera]) {
      free.reset()
      free.advance(1)
      expect(camera.position.toArray()).toEqual(original.position.toArray())
      expect(camera.quaternion.toArray()).toEqual(original.quaternion.toArray())
      expect(camera.projectionMatrix.elements).toEqual(original.projectionMatrix.elements)
      expect(camera.fov).toBe(original.fov)
    }
  })

  it('uses world vertical, supports keyboard look and tracks a resize independently of the lens', () => {
    const source = paused(Math.PI), free = new FreeCamera(source)
    free.keys.add('KeyE')
    free.keys.add('ArrowUp')
    free.zoom(-200)
    source.aspect = 1.1
    const view = free.advance(0.2)
    expect(view.aspect).toBe(1.1)
    expect(view.position.y - source.position.y).toBeCloseTo(2)
    expect(view.rotation.x).toBeLessThan(source.rotation.x)
    expect(view.fov).toBe(25)
    free.zoom(1000)
    expect(view.fov).toBe(122)
    expect(source.fov).toBe(89.25)
  })
})
