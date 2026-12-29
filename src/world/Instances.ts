import {
  Color, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three'

const UP = new Vector3(0, 1, 0)

/** Accumulate transforms before allocating the exact instance count on the GPU. */
export class Instances {
  private matrices: Matrix4[] = []
  private colors: number[] = []

  constructor(private shape: BufferGeometry, private material: Material) {}

  at(x: number, y: number, z: number, sx: number, sy: number, sz: number, tint: number, yaw = 0) {
    const m = new Matrix4().makeRotationY(yaw).scale(new Vector3(sx, sy, sz)).setPosition(x, y, z)
    this.matrices.push(m)
    this.colors.push(tint)
  }

  between(a: Vector3, b: Vector3, width: number, tint: number, depth = width) {
    const direction = b.clone().sub(a)
    const rotation = new Quaternion().setFromUnitVectors(UP, direction.clone().normalize())
    this.matrices.push(new Matrix4().compose(a.clone().lerp(b, 0.5), rotation, new Vector3(width, direction.length(), depth)))
    this.colors.push(tint)
  }

  attach(parent: Object3D) {
    if (!this.matrices.length) return
    const mesh = new InstancedMesh(this.shape, this.material, this.matrices.length)
    const color = new Color()
    this.matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, color.setHex(this.colors[i]))
    })
    mesh.computeBoundingSphere()
    parent.add(mesh)
    return mesh
  }
}
