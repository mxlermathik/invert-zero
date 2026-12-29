import type { Platform } from '../gameplay/PlatformBehaviors'
import { EndlessGenerator, type EndlessChunk } from './EndlessGenerator'
import { SECTORS, type Course } from './ProceduralCourseGenerator'

/** One preview ahead and at most two complete sectors behind the current one.
 * The authored course stays available for restarts, outside the rolling window. */
export class EndlessClimb {
  readonly chunks: EndlessChunk[] = []
  current?: EndlessChunk
  private generator: EndlessGenerator
  platforms: Course['platforms']
  rings: Course['rings']

  constructor(private course: Course, readonly seed: number) {
    this.generator = new EndlessGenerator(seed)
    this.platforms = course.platforms
    this.rings = course.rings
  }

  checkpoint(p: Platform) {
    if (p === this.course.checkpoints.at(-1)) {
      // Preview only. All collisions through the original gate stay identical.
      this.chunks.push(this.generator.next(this.course.finish))
      return
    }
    if (p !== (this.current?.exit ?? this.course.finish)) return
    this.current = this.chunks.at(-1)!
    this.chunks.push(this.generator.next(this.current.exit))
    if (this.chunks.length > 4) this.chunks.shift()
    const base = this.current.sector < SECTORS.length + 2
    this.platforms = base ? [...this.course.platforms] : []
    this.rings = base ? [...this.course.rings] : []
    for (const chunk of this.chunks) {
      this.platforms.push(...chunk.route, ...chunk.bypass.slice(1, -1))
      this.rings.push(...chunk.rings)
    }
  }

  target(id: number) {
    const { route, bypass } = this.current!
    const index = bypass.findIndex(p => p.id === id)
    if (index > 0 && index < bypass.length - 1) return bypass[index + 1]
    return route.find(p => p.id > id)!
  }
}
