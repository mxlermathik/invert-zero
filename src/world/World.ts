import { Group, MathUtils, PerspectiveCamera, WebGLRenderer } from 'three'
import { Environment } from './Environment'
import { DayCycle } from './atmosphere/DayCycle'
import { SceneHost } from './SceneHost'
import { spillMaterial } from './Geometry'
import { addSectorBeacons } from './SectorBeacons'
import type { SceneId } from './Scenes'
import { Materials } from './Textures'
import { CourseView } from './CourseView'
import { Particles } from './Particles'
import { GhostView } from './GhostView'
import { BreachView } from './BreachView'
import { MotionFeedback } from './MotionFeedback'
import { PHYSICS } from '../gameplay/PlayerController'
import type { Run } from '../gameplay/Run'
import type { BreachRun } from '../gameplay/breach/BreachRun'
import type { Settings } from '../core/Settings'
import type { GhostPlayback } from '../gameplay/Ghost'
import type { GameEvent } from '../core/EventBus'
import type { GameState } from '../core/StateMachine'

export class World {
  readonly camera = new PerspectiveCamera(55, 1, 0.045, 660)
  private renderer: WebGLRenderer
  private scenes: SceneHost
  private readonly cycle: DayCycle
  private materials = new Materials()
  private beacons: Group
  private unsubscribe: () => void
  private dirty = true
  private course: CourseView
  private particles: Particles
  private ghost: GhostView
  private combat?: BreachView
  private time = 0
  private menuTime = 0
  private bobTime = 0
  private bob = 0
  readonly motion = new MotionFeedback()
  private width = 0
  private height = 0
  private quality = 1
  private slow = 0
  private fast = 0

  private get run() { return this.breach.active ? this.breach.track : this.standard }

  constructor(canvas: HTMLCanvasElement, private standard: Run, private settings: Readonly<Settings>,
    private breach: BreachRun) {
    const run = standard
    this.renderer = new WebGLRenderer({
      canvas, alpha: false, antialias: true, powerPreference: 'high-performance', stencil: false,
    })
    this.renderer.setClearColor(0x0b1120)
    const common = new Group()
    const materials = this.materials
    this.cycle = new DayCycle(run.course.finish.face - run.course.platforms[0].face)
    this.course = new CourseView(common, materials, run.course, this.cycle)
    this.particles = new Particles(common, materials, this.cycle)
    this.ghost = new GhostView(common)
    this.beacons = addSectorBeacons(common, run.course, materials)
    this.scenes = new SceneHost(common, (id, scene) =>
      new Environment(scene, run.course, materials, id, this.cycle), () => [...Object.values(materials), spillMaterial])
    try {
      this.switchTo(settings.scene)
      this.resize()
    } catch (error) {
      this.scenes.dispose()
      this.renderer.dispose()
      throw error
    }
    window.addEventListener('resize', this.resize)
    const stop = run.bus.on(this.feedback)
    const stopBreach = breach.track.bus.on(this.feedback)
    this.unsubscribe = () => { stop(); stopBreach() }
  }

  switchTo(id: SceneId) {
    if (!this.scenes.switchTo(id)) return
    this.materials.scene(id)
    this.course.scene(id)
    if (this.breach.active) this.combat?.scene(id)
    this.renderer.renderLists.dispose()
    this.dirty = true
  }

  dispose() {
    this.unsubscribe()
    window.removeEventListener('resize', this.resize)
    // Include a detached loadout in SceneHost's single, deduplicated disposal pass.
    if (this.combat && !this.combat.root.parent) this.scenes.common.add(this.combat.root)
    this.scenes.dispose()
    this.renderer.dispose()
  }

  private resize = () => {
    this.dirty = true
    this.width = Math.max(1, innerWidth)
    this.height = Math.max(1, innerHeight)
    this.camera.aspect = this.width / this.height
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65, 1920 / this.width) * this.quality)
    this.renderer.setSize(this.width, this.height, false)
    this.camera.updateProjectionMatrix()
  }

  private adapt(dt: number) {
    if (dt > 0.035) this.slow++
    else this.slow = Math.max(0, this.slow - 1)
    this.fast = dt < 0.019 ? this.fast + 1 : 0
    if (this.slow > 42 && this.quality > 0.73) {
      this.quality -= 0.14
      this.slow = 0
      this.resize()
    } else if (this.fast > 350 && this.quality < 1) {
      this.quality = Math.min(1, this.quality + 0.14)
      this.fast = 0
      this.resize()
    }
  }

  resetCamera() {
    // Run boundaries already reset the camera. Keep inactive models out of Three's matrix traversal.
    if (this.breach.active) {
      this.combat ??= new BreachView(this.materials)
      if (!this.combat.root.parent) {
        this.combat.scene(this.scenes.id ?? this.settings.scene)
        this.scenes.common.add(this.combat.root)
      }
    } else this.combat?.root.removeFromParent()
    this.course.invalidateMarker()
    this.motion.reset()
    this.bob = this.bobTime = 0
    this.camera.clearViewOffset()
    this.firstPerson(1, 0)
    this.camera.updateProjectionMatrix()
    this.particles.reset()
  }

  private feedback = (e: GameEvent) => {
    this.particles.emit(e)
    if (e.type === 'reset') this.resetCamera()
    this.motion.cue(e, this.settings, this.run.player.position)
  }

  private orbit(dt: number) {
    this.menuTime += dt
    const a = -0.88 + this.menuTime * 0.036
    const camera = this.camera
    const y = 120 + 3.3 * Math.sin(this.menuTime * 0.154)
    const aspect = camera.aspect
    const distance = aspect < 1.1 ? 91 : 78
    camera.fov = aspect < 1.1 ? 65 : 55
    camera.position.set(distance * Math.cos(a), y, -distance * Math.sin(a))
    camera.lookAt(0, 114 + 2.7 * Math.sin(this.menuTime * 0.154), 0)
    camera.setViewOffset(this.width, this.height, -this.width * (aspect < 0.92 ? 0.13 : 0.19), 0, this.width, this.height)
    return a
  }

  private firstPerson(alpha: number, dt: number) {
    const p = this.run.player
    const settings = this.settings
    const speed = p.speed
    const camera = this.camera
    const up = p.gravity.up
    const moving = settings.headBob && p.grounded && !p.dashing
    this.bobTime += dt * speed * 1.04
    this.bob = MathUtils.damp(this.bob, moving ? Math.min(speed / PHYSICS.runSpeed, 1) : 0, 15, dt)
    this.motion.advance(dt, speed, settings)
    camera.position.lerpVectors(p.previous, p.position, alpha)
    camera.position.y += PHYSICS.eyeOffset * Math.cos(p.gravity.roll) +
      (Math.sin(this.bobTime * 2) * this.bob * 0.034 - this.motion.dip) * up
    const shake = this.motion.shake
    const bank = MathUtils.clamp((p.velocity.x * Math.cos(p.yaw) + p.velocity.z * Math.sin(p.yaw)) / 10.5, -1, 1)
    camera.rotation.set(p.pitch + shake, -p.yaw + shake * 0.68,
      p.gravity.roll - bank * 0.022 + Math.sin(this.bobTime) * this.bob * 0.005 + shake * 0.5, 'YXZ')
    camera.fov = settings.fov + this.motion.fov
    if (this.breach.active) camera.fov = MathUtils.lerp(camera.fov, settings.fov - 9, this.breach.focus.intensity)
  }

  draw(state: GameState, dt: number, alpha: number, opponent: GhostPlayback | null, photo?: PerspectiveCamera) {
    const menu = state === 'MENU'
    const paused = state === 'PAUSED'
    if (paused) {
      if (!photo && !this.dirty && this.cycle.mode === this.settings.cycleMode) return
      dt = 0
    } else this.adapt(dt)
    // Paint the original view once after the free camera detaches.
    this.dirty = !!photo
    if (this.breach.active && this.breach.hitStop) dt = 0
    const worldDt = this.breach.active ? dt * this.breach.focus.timeScale : dt
    this.time += worldDt
    const orbit = menu ? this.orbit(dt) : null
    if (!menu && !paused) {
      const previousFov = this.camera.fov
      this.firstPerson(this.breach.active ? this.breach.focus.interpolate(alpha) : alpha, dt)
      if (previousFov !== this.camera.fov) this.camera.updateProjectionMatrix()
    }
    const camera = photo ?? this.camera
    this.beacons.visible = !menu
    this.cycle.update(this.settings, this.run.timer.time, this.run.altitude, this.time, orbit, camera.aspect)
    this.scenes.environment.update(camera, this.time, orbit)
    this.course.update(this.time, this.run, menu)
    this.particles.update(worldDt)
    this.ghost.update(!menu && !this.run.climb ? opponent : null,
      this.run.timer.time, camera.position)
    if (this.breach.active) this.combat?.draw(this.breach, camera, !!photo)
    this.renderer.render(this.scenes.scene, camera)
  }
}
