import * as T from 'three-study/webgpu'
import { fwidth, min, smoothstep, varying, vec3, vertexIndex } from 'three-study/tsl'
import type { kernels, Vector } from 'kit/math/discrete'
import { centered, checkNames, facePoint, float32, vertexNormals } from '../common/buffers.ts'

type Named = Readonly<Record<string, Vector>>

export interface Values {
  /** One value per vertex, or several in a row. */
  vertex?: Named
  /** One value per triangle corner, or several in a row. These may jump
   * across an edge. */
  corner?: Named
}

/** How strongly to ink the edges, from 0 to 1, for a line of the given width
 * in pixels. Mix it into the material of a mesh drawing. */
export function edgeInk(width = 1): T.Node<'float'> {
  // Corners are drawn in order, so the index alone gives the weights.
  const corner = vertexIndex.mod(3)
  const weights = varying(vec3(corner.equal(0).select(1, 0), corner.equal(1).select(1, 0), corner.equal(2).select(1, 0)))
  const pixels = weights.div(fwidth(weights).max(1e-6))
  const nearest = min(pixels.x, pixels.y, pixels.z)
  return smoothstep(width / 2 - 0.5, width / 2 + 0.5, nearest).oneMinus()
}

/** A surface with smooth normals and named values. Every triangle has its own
 * three corners. The material belongs to the author. */
export function meshDrawing(mesh: kernels.Mesh, { material, ...values }: { material: T.Material } & Values) {
  const drawing = new T.Mesh(new T.BufferGeometry(), material)
  let faces = mesh.faces

  /** Draw another surface. Call this after moving vertices or editing edges. */
  function show({ x, faces: next }: kernels.Mesh, values: Values = {}) {
    const { center, positions } = centered(x)
    const normals = vertexNormals(positions, next)
    faces = next.slice()
    drawing.geometry.dispose()
    drawing.geometry = new T.BufferGeometry()
    drawing.geometry.setAttribute('position', new T.BufferAttribute(atCorners(positions, 3), 3))
    drawing.geometry.setAttribute('normal', new T.BufferAttribute(atCorners(normals, 3), 3))
    drawing.geometry.computeBoundingSphere()
    drawing.position.copy(center)
    recolor(values)
  }

  /** Change the named values and keep the surface. */
  function recolor({ vertex = {}, corner = {} }: Values) {
    checkNames([...Object.keys(vertex), ...Object.keys(corner)])
    const vertices = faces.reduce((max, i) => Math.max(max, i), 0) + 1
    for (const [name, data] of Object.entries(vertex)) {
      const size = valuesEach(name, data, vertices)
      write(name, atCorners(float32(data), size), size)
    }
    for (const [name, data] of Object.entries(corner)) {
      write(name, float32(data), valuesEach(name, data, faces.length))
    }
  }

  function atCorners(values: Float32Array, size: number) {
    const result = new Float32Array(size * faces.length)
    for (let k = 0; k < faces.length; k++) {
      for (let j = 0; j < size; j++) result[size * k + j] = values[size * faces[k]! + j]!
    }
    return result
  }

  function write(name: string, values: Float32Array, size: number) {
    const old = drawing.geometry.getAttribute(name) as T.BufferAttribute | undefined
    if (old && old.array.length === values.length) {
      old.array.set(values)
      old.needsUpdate = true
    } else {
      drawing.geometry.setAttribute(name, new T.BufferAttribute(values, size))
    }
  }

  show(mesh, values)
  return Object.assign(drawing, {
    show,
    recolor,
    /** The triangle and barycentric weights under a raycaster hit. */
    readHit: (hit: T.Intersection) => facePoint(drawing, hit),
    dispose: () => drawing.geometry.dispose(),
  })
}

function valuesEach(name: string, data: Vector, count: number) {
  const size = data.length / count
  if (!Number.isInteger(size) || size < 1 || size > 4)
    throw new RangeError('Expected 1 to 4 values each in ' + name)
  return size
}
