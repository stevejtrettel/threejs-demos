import * as T from 'three-study/webgpu'
import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import { drawing } from './mesh.ts'
import { defaults, paint, recolor } from './paint.ts'

export { edgeInk } from './edge-ink.ts'

export interface MeshValues {
  /** A field on the mesh, or an array with 1 to 4 numbers per vertex. */
  vertex?: Readonly<Record<string, MeshField | Float64Array>>
  /** An array with 1 to 4 numbers for each corner of each triangle, in the
   * order of the face list. These may jump across an edge. */
  corner?: Readonly<Record<string, Float64Array>>
  /** An array with 1 to 4 numbers per triangle, constant on each. */
  triangle?: Readonly<Record<string, Float64Array>>
}

export interface MeshDrawingOptions extends MeshValues {
  /** Yours to share and to dispose. Read a value in it with `attribute(name)`. */
  material?: T.Material
  color?: T.ColorRepresentation
}

/** Draw a triangle mesh with smooth normals and named values.
 *
 * Every triangle has its own three corners, so that values can jump between
 * triangles and `edgeInk` can find the edges. This takes about twice the
 * memory of shared vertices. Positions are measured from the middle of the
 * mesh before rounding to 32 bits, and the drawing is placed there. */
export function meshDrawing(
  mesh: TriangleMesh,
  { material, color, ...values }: MeshDrawingOptions = {},
) {
  if (material && color !== undefined) throw new TypeError('Set color on the custom material')
  const { object, update, readHit } = drawMesh(mesh, values, {
    material: material ?? paint(color ?? defaults.surface, { bothSides: true }),
    ownsMaterial: !material,
    normals: true,
  })
  return Object.assign(object, {
    readHit,
    /** Draw another mesh, or new values on the same one. On the same mesh, values
     * you do not name stay as they are. If this throws, the drawing stays as it was. */
    update(next: TriangleMesh, changes: Omit<MeshDrawingOptions, 'material'> = {}) {
      const { color, ...values } = changes
      update(next, values)
      recolor(object, color)
    },
  })
}

interface Surface {
  material: T.Material
  ownsMaterial: boolean
  /** Off for an unlit material, which would never read them. */
  normals: boolean
}

/** The parts of a mesh drawing, for a drawing with its own material. */
export function drawMesh(
  mesh: TriangleMesh,
  values: MeshValues,
  { material, ownsMaterial, normals }: Surface,
) {
  const { geometry, center } = meshGeometry(mesh, values, normals)
  const object = drawing(geometry, material, ownsMaterial)
  object.position.copy(center)
  let current = mesh

  /** Draw another mesh, or new values on the same one. On the same mesh,
   * values you do not name stay as they are. If this throws, the drawing stays
   * as it was. */
  function update(next: TriangleMesh, values: MeshValues = {}) {
    if (next === current) {
      const attributes = valueAttributes(next, values)
      // A renderer keeps the old buffer if a value changes size in place.
      if (!fits(object.geometry, attributes)) replaceGeometry(object.geometry.clone())
      for (const [name, attribute] of attributes) replace(object.geometry, name, attribute)
      return
    }
    const { geometry, center } = meshGeometry(next, values, normals)
    replaceGeometry(geometry)
    object.position.copy(center)
    current = next
  }

  function replaceGeometry(geometry: T.BufferGeometry) {
    object.geometry.dispose()
    object.geometry = geometry
  }

  /** The point of the mesh under a hit from a Raycaster. Read it before the
   * next `update`. */
  function readHit(hit: T.Intersection) {
    if (hit.object !== object || hit.faceIndex == null || !hit.barycoord)
      throw new TypeError('Expected a hit on this drawing')
    const [a, b, c] = hit.barycoord.toArray().map(w => Math.max(0, w)) as [number, number, number]
    const sum = a + b + c
    return current.point(hit.faceIndex, [a / sum, b / sum, c / sum])
  }
  return { object, update, readHit }
}

function meshGeometry(mesh: TriangleMesh, values: MeshValues, normals: boolean) {
  const { x, faces } = mesh.geometry()
  const center = new T.Box3().setFromArray(x).getCenter(new T.Vector3())
  const origin = center.toArray()
  const positions = float32(x.map((v, i) => v - origin[i % 3]!))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', atCorners(positions, faces, 3))
  if (normals) geometry.setAttribute('normal', atCorners(vertexNormals(positions, faces), faces, 3))
  for (const [name, attribute] of valueAttributes(mesh, values))
    geometry.setAttribute(name, attribute)
  geometry.computeBoundingSphere()
  return { geometry, center }
}

/** Check every value before the caller changes anything. */
function valueAttributes(
  mesh: TriangleMesh,
  { vertex = {}, corner = {}, triangle = {} }: MeshValues,
) {
  const { faces } = mesh.geometry()
  const attributes = new Map<string, T.BufferAttribute>()
  function add(name: string, attribute: T.BufferAttribute) {
    if (name === 'position' || name === 'normal')
      throw new RangeError(name + ' already belongs to the surface')
    if (attributes.has(name)) throw new RangeError('Two values are named ' + name)
    attributes.set(name, attribute)
  }
  for (const [name, u] of Object.entries(vertex)) {
    if ('mesh' in u && u.mesh !== mesh)
      throw new TypeError('The field ' + name + ' is on another mesh')
    const data = 'mesh' in u ? u.coefficients() : u
    add(name, atCorners(float32(data), faces, sizeOf(name, data, mesh.vertices)))
  }
  for (const [name, data] of Object.entries(corner)) {
    add(name, new T.BufferAttribute(float32(data), sizeOf(name, data, faces.length)))
  }
  const owners = faces.map((_, k) => Math.floor(k / 3))
  for (const [name, data] of Object.entries(triangle)) {
    add(name, atCorners(float32(data), owners, sizeOf(name, data, mesh.triangles)))
  }
  return attributes
}

function sizeOf(name: string, data: Float64Array, count: number) {
  const size = data.length / count
  if (!Number.isInteger(size) || size < 1 || size > 4)
    throw new RangeError('Expected 1 to 4 numbers each in ' + name)
  return size
}

/** Whether the geometry already has every one of these values, at the same size. */
function fits(geometry: T.BufferGeometry, attributes: Map<string, T.BufferAttribute>) {
  return [...attributes].every(
    ([name, { itemSize }]) => geometry.getAttribute(name)?.itemSize === itemSize,
  )
}

/** Keep the buffer on the GPU when the new values fit it. */
function replace(geometry: T.BufferGeometry, name: string, next: T.BufferAttribute) {
  const old = geometry.getAttribute(name) as T.BufferAttribute | undefined
  if (old?.itemSize === next.itemSize) old.copyArray(next.array).needsUpdate = true
  else geometry.setAttribute(name, next)
}

/** Give corner k the values numbered owners[k]. */
function atCorners(values: Float32Array, owners: Uint32Array, size: number) {
  const result = new Float32Array(size * owners.length)
  for (let k = 0; k < owners.length; k++) {
    for (let j = 0; j < size; j++) result[size * k + j] = values[size * owners[k]! + j]!
  }
  return new T.BufferAttribute(result, size)
}

/** Normals averaged over the triangles at each vertex, weighted by area. */
function vertexNormals(positions: Float32Array, faces: Uint32Array) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setIndex(new T.BufferAttribute(faces, 1))
  geometry.computeVertexNormals()
  return geometry.getAttribute('normal').array as Float32Array
}

/** The GPU stores 32-bit floats. Refuse values that no longer fit. */
function float32(values: Float64Array) {
  const result = Float32Array.from(values)
  if (!result.every(Number.isFinite))
    throw new RangeError('Values exceed the Float32 display range')
  return result
}
