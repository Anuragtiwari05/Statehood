import * as THREE from 'three'

/** Many copies of one shape in one draw. It makes more room for itself when needed. */
export class Copies {
  mesh: THREE.InstancedMesh
  private row: THREE.InstancedBufferAttribute | null = null
  count = 0

  constructor(
    private parent: THREE.Object3D,
    private geometry: THREE.BufferGeometry,
    private material: THREE.Material,
    private options: { shadow?: boolean; receive?: boolean; rows?: boolean; tint?: boolean } = {},
    room = 32,
  ) {
    this.mesh = this.make(room)
  }

  private make(room: number) {
    let geometry = this.geometry
    if (this.options.rows) {
      // Every instance knows its own row of the picture sheet.
      geometry = new THREE.BufferGeometry()
      geometry.setIndex(this.geometry.index)
      for (const [name, a] of Object.entries(this.geometry.attributes)) geometry.setAttribute(name, a)
      this.row = new THREE.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('row', this.row)
    }
    const mesh = new THREE.InstancedMesh(geometry, this.material, room)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (this.options.tint) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage)
    }
    mesh.frustumCulled = false
    mesh.castShadow = this.options.shadow ?? false
    mesh.receiveShadow = this.options.receive ?? false
    mesh.count = 0
    this.parent.add(mesh)
    return mesh
  }

  start() {
    this.count = 0
  }

  add(matrix: ArrayLike<number>, at: number, row = 0, color?: ArrayLike<number>) {
    if (this.count >= this.mesh.instanceMatrix.count) {
      const old = this.mesh
      const [rows, colors] = [this.row, old.instanceColor]
      this.mesh = this.make(old.instanceMatrix.count * 2)
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array)
      if (rows) this.row!.array.set(rows.array)
      if (colors) this.mesh.instanceColor!.array.set(colors.array)
      this.parent.remove(old)
      old.dispose()
      if (this.options.rows) old.geometry.dispose()
    }
    const to = this.mesh.instanceMatrix.array
    for (let k = 0; k < 16; k++) to[this.count * 16 + k] = matrix[at + k]
    if (this.row) this.row.array[this.count] = row
    if (color) this.mesh.instanceColor!.array.set([color[0], color[1], color[2]], this.count * 3)
    this.count++
  }

  finish() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    const upload = (a: THREE.InstancedBufferAttribute | null, size: number) => {
      if (!a) return
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.count * size)
      a.needsUpdate = true
    }
    upload(this.mesh.instanceMatrix, 16)
    upload(this.row, 1)
    upload(this.mesh.instanceColor, 3)
  }

  dispose() {
    this.parent.remove(this.mesh)
    this.mesh.dispose()
    if (this.options.rows) this.mesh.geometry.dispose()
  }
}
