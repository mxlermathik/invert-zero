import { heading, type Course } from '../world/ProceduralCourseGenerator'
import type { EndlessClimb } from '../world/EndlessClimb'
import type { Platform } from './PlatformBehaviors'
import type { PlayerController } from './PlayerController'

export class CheckpointSystem {
  index = 0
  routeIndex = 0
  private safeHeight = 0
  active: Platform
  next: Platform
  climb: EndlessClimb | null = null
  get sector() { return this.climb?.current?.sector ?? this.active.sector }
  get target() {
    if (this.climb?.current) return this.climb.target(this.routeIndex)
    return this.course.platforms[Math.min(this.routeIndex + 1, this.next.id)]
  }

  constructor(private readonly course: Course) {
    this.active = course.checkpoints[0]
    this.next = course.checkpoints[1] ?? course.finish
  }

  reset(player: PlayerController, climb: EndlessClimb | null = null) {
    this.climb = climb
    this.index = 0
    this.active = this.course.checkpoints[0]
    this.next = this.course.checkpoints[1] ?? this.course.finish
    this.spawn(player)
  }

  spawn(player: PlayerController) {
    this.routeIndex = this.active.id
    player.spawn(this.active, heading(this.active, this.target))
    this.safeHeight = player.position.y
  }

  touch(p: Platform, player: PlayerController): 'checkpoint' | 'finish' | null {
    if (p.gravity !== player.gravity.direction) return null
    if (p.id < this.active.id || p.id > this.next.id) return null
    this.safeHeight = player.position.y
    this.routeIndex = p.id
    if (p !== this.next) return null
    if (p === this.course.finish && !this.climb) return 'finish'
    this.index++
    this.active = p
    this.climb?.checkpoint(p)
    this.next = this.climb?.current?.route.find(q => q.kind === 'checkpoint' && q.id > p.id)
      ?? this.course.checkpoints[this.index + 1] ?? this.course.finish
    return 'checkpoint'
  }

  fellOut(player: PlayerController) {
    const pos = player.position
    const radius = Math.hypot(pos.x, pos.z)
    return pos.y < Math.max(this.active.face - 15, this.safeHeight - 15) ||
      pos.y > this.safeHeight + 20 || radius < 17 || radius > 56
  }
}
