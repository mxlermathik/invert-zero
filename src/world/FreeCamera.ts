import { MathUtils, Vector3, type PerspectiveCamera } from 'three'

/** A disposable view of the paused scene. Never writes to the gameplay camera. */
export class FreeCamera {
  readonly camera: PerspectiveCamera
  readonly keys = new Set<string>()
  private readonly travel = new Vector3()
  get speed() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 36 : 10 }

  constructor(private source: PerspectiveCamera) {
    this.camera = source.clone()
  }

  reset() {
    this.keys.clear()
    this.camera.copy(this.source)
  }

  level() { this.camera.rotation.z = 0 }

  look(dx: number, dy: number) {
    const r = this.camera.rotation
    // Keep dragging screen-relative even when entering mid-flip.
    const c = Math.cos(r.z), s = Math.sin(r.z)
    r.y -= dx * c + dy * s
    r.x = MathUtils.clamp(r.x + dx * s - dy * c, -1.565, 1.565)
  }

  zoom(steps: number) {
    this.camera.fov = MathUtils.clamp(this.camera.fov + steps, 25, 122)
  }

  advance(dt: number) {
    const camera = this.camera
    camera.aspect = this.source.aspect
    const key = (code: string) => Number(this.keys.has(code))
    const yaw = key('ArrowRight') - key('ArrowLeft'), pitch = key('ArrowDown') - key('ArrowUp')
    if (yaw || pitch) this.look(yaw * dt * 1.6, pitch * dt * 1.6)
    const step = dt * this.speed
    this.travel.set(key('KeyD') - key('KeyA'), 0, key('KeyS') - key('KeyW'))
    this.travel.applyQuaternion(camera.quaternion)
    this.travel.y += key('KeyE') - key('KeyQ')
    camera.position.addScaledVector(this.travel.clampLength(0, 1), step)
    camera.updateProjectionMatrix()
    return camera
  }
}
