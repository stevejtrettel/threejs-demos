import { Mesh, type BufferGeometry, type Material } from 'three-study/webgpu'

// The drawing owns its buffers, including any geometry that replaces the first. A caller-supplied material may be shared by many drawings.
export function drawing(geometry: BufferGeometry, material: Material, ownsMaterial: boolean) {
  const mesh = new Mesh(geometry, material)
  const release = mesh.dispose.bind(mesh)
  let disposed = false
  mesh.dispose = () => {
    if (disposed) return
    disposed = true
    mesh.geometry.dispose()
    if (ownsMaterial) material.dispose()
    release()
  }
  return mesh
}
