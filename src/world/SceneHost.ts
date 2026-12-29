import {
  BufferGeometry, Group, InstancedMesh, Material, Scene, ShaderMaterial, Texture,
  type Object3D, type PerspectiveCamera,
} from 'three'
import type { SceneId } from './Scenes'

type Resource = BufferGeometry | Material | Texture | InstancedMesh

export interface Backdrop {
  update(camera: PerspectiveCamera, time: number, orbit: number | null): void
}

function collect(root: Object3D, extras: unknown[] = []) {
  const resources = new Set<Resource>()
  function add(value: unknown) {
    if (value instanceof Texture || value instanceof BufferGeometry || value instanceof InstancedMesh) {
      resources.add(value)
    } else if (value instanceof Material && !resources.has(value)) {
      resources.add(value)
      for (const prop of Object.values(value)) if (prop instanceof Texture) add(prop)
      if (value instanceof ShaderMaterial) for (const u of Object.values(value.uniforms)) add(u.value)
    } else if (Array.isArray(value)) value.forEach(add)
  }
  root.traverse(node => {
    if (node instanceof InstancedMesh) add(node)
    if ('geometry' in node) add(node.geometry)
    if ('material' in node) add(node.material)
  })
  extras.forEach(add)
  return resources
}

/** The live course is reparented, never regenerated. Only the backdrop owns
 * short-lived GPU resources. Some of its meshes borrow the course's materials. */
export class SceneHost {
  private layer?: { id: SceneId, scene: Scene, environment: Backdrop }
  private closed = false

  constructor(
    readonly common: Group,
    private build: (id: SceneId, scene: Scene) => Backdrop,
    private shared: () => unknown[],
  ) {}

  get scene() { return this.layer!.scene }
  get environment() { return this.layer!.environment }
  get id() { return this.layer?.id }

  switchTo(id: SceneId) {
    if (this.closed || this.id === id) return false
    const scene = new Scene()
    let environment: Backdrop
    try {
      environment = this.build(id, scene)
    } catch (error) {
      this.release(scene)
      throw error
    }
    const previous = this.layer
    scene.add(this.common)
    this.layer = { id, scene, environment }
    if (previous) this.release(previous.scene)
    return true
  }

  private release(scene: Scene) {
    const keep = collect(this.common, this.shared())
    for (const item of collect(scene)) if (!keep.has(item)) item.dispose()
    scene.clear()
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    const root = this.layer?.scene ?? this.common
    for (const item of collect(root, this.shared())) item.dispose()
    this.common.clear()
    root.clear()
    this.layer = undefined
  }
}
