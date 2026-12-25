import * as T from 'three-study/webgpu'

/** The GPU stores 32-bit floats. Refuse values that no longer fit. */
export function float32(values: ArrayLike<number>) {
  const result = Float32Array.from(values)
  if (!result.every(Number.isFinite)) throw new RangeError('Values exceed the Float32 display range')
  return result
}

/** Measure positions from the center of the surface, in doubles. A drawing
 * placed at that center keeps its detail even far from the origin. */
export function centered(x: Float64Array) {
  const center = new T.Box3().setFromArray(x).getCenter(new T.Vector3())
  const origin = center.toArray()
  return { center, positions: float32(x.map((v, i) => v - origin[i % 3]!)) }
}

/** Normals averaged over the triangles at each vertex, weighted by area. */
export function vertexNormals(positions: Float32Array, faces: Uint32Array) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setIndex(new T.BufferAttribute(faces, 1))
  geometry.computeVertexNormals()
  return geometry.getAttribute('normal').array as Float32Array
}

export function checkNames(names: string[]) {
  for (const name of names) {
    if (name === 'position' || name === 'normal') throw new RangeError(name + ' already belongs to the surface')
  }
}

type Weights = readonly [number, number, number]

/** Read a raycaster hit as a triangle and barycentric weights. */
export function facePoint(mesh: T.Mesh, hit: T.Intersection) {
  if (hit.object !== mesh || hit.faceIndex == null || !hit.barycoord)
    throw new TypeError('Expected a hit on this surface')
  const [a, b, c] = hit.barycoord.toArray().map(w => Math.max(0, w)) as [number, number, number]
  const sum = a + b + c
  const weights: Weights = [a / sum, b / sum, c / sum]
  return { face: hit.faceIndex, weights }
}
