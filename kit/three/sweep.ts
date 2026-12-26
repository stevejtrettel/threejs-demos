import * as T from 'three-study/webgpu'
import type { Problem } from 'kit/math'
import { after, before, centerline, closeUp, transportFrame } from './centerline.ts'
import { drawing } from './mesh.ts'
import { defaults, paint, recolor } from './paint.ts'
import type { TubeOptions } from './tube.ts'

/** Sweep a circle along a regular space curve. The source S of the curve can be
 * anything, such as a function or a list of points. */
export function sweep<S>(
  curve: S,
  options: TubeOptions,
  parameterAt: (source: S, i: number, segments: number) => number,
  /** Puts sample i, at parameter t, into `out`. Where the curve has no value it
   * returns what went wrong, and the tube has a gap. */
  centerAt: (source: S, i: number, t: number, out: T.Vector3) => Problem | undefined,
) {
  const { segments = 128, sides = 16, closed = false, radius = 0.025 } = options
  if (options.material && options.color !== undefined)
    throw new TypeError('Set color on the custom material')
  const validSegments = Number.isSafeInteger(segments) && segments >= (closed ? 3 : 1)
  if (!validSegments || !Number.isSafeInteger(sides) || sides < 3)
    throw new RangeError('Invalid tube resolution')

  const line = centerline(segments)
  const { centers, tangents, axes, widths, present } = line
  const rings = ringGeometry(segments, sides)
  const { geometry, position, normal } = rings
  const issues = new Map<number, Problem>()
  let disposed = false

  function measure(source: S, i: number) {
    const t = parameterAt(source, i, segments)
    const width = typeof radius === 'number' ? radius : radius(t)
    if (!Number.isFinite(width) || width <= 0)
      throw new RangeError('Expected a positive finite tube radius')
    widths[i] = width
    const problem = centerAt(source, i, t, centers[i]!)
    present[i] = problem ? 0 : 1
    if (problem) {
      issues.set(i, problem)
      return
    }
    const { x, y, z } = centers[i]!
    const extent = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) + width
    if (!Number.isFinite(Math.fround(extent)))
      throw new RangeError('Tube coordinates exceed float32 range')
  }

  // With tangent T and unit normals n, the tube c(s) + r(s)n has the normal
  // (|c′| − r⟨T′, n⟩) n − r′T. The derivatives here are differences between the
  // two neighbors of a sample. If r is constant this is just n.
  const binormal = new T.Vector3()
  const bend = new T.Vector3()
  function setRing(i: number) {
    const center = centers[i]!
    const tangent = tangents[i]!
    const axis = axes[i]!
    binormal.crossVectors(tangent, axis)
    const r = widths[i]!
    const previous = before(line, i)
    const next = after(line, i)
    const dr = widths[next]! - widths[previous]!
    const ds = dr ? centers[next]!.distanceTo(centers[previous]!) : 0
    if (dr) bend.subVectors(tangents[next]!, tangents[previous]!)
    for (let j = 0; j <= sides; j++) {
      const k = rings.vertex(i, j)
      const { cos, sin } = rings.angles[j]!
      const x = cos * axis.x + sin * binormal.x
      const y = cos * axis.y + sin * binormal.y
      const z = cos * axis.z + sin * binormal.z
      position.setXYZ(k, center.x + r * x, center.y + r * y, center.z + r * z)
      if (!dr) {
        normal.setXYZ(k, x, y, z)
        continue
      }
      const along = ds - r * (bend.x * x + bend.y * y + bend.z * z)
      const length = Math.hypot(along, dr)
      normal.setXYZ(
        k,
        (along * x - dr * tangent.x) / length,
        (along * y - dr * tangent.y) / length,
        (along * z - dr * tangent.z) / length,
      )
    }
  }

  /** No triangle uses the ring in a gap, but the bounds of the mesh include it. */
  function hideRing(i: number) {
    const { x, y, z } = centers[present.indexOf(1)] ?? centers[0]!.set(0, 0, 0)
    for (let j = 0; j <= sides; j++) position.setXYZ(rings.vertex(i, j), x, y, z)
  }

  function place(source: S) {
    if (disposed) throw new Error('Cannot update a disposed tube')
    issues.clear()
    for (let i = 0; i <= segments; i++) measure(source, i)
    line.loop = closed && !issues.size // a loop with a gap is a path
    if (line.loop) closeUp(line)
    transportFrame(line)
    for (let i = 0; i <= segments; i++) {
      if (present[i]) setRing(i)
      else hideRing(i)
    }
    rings.join(present)
    position.needsUpdate = true
    normal.needsUpdate = true
    geometry.computeBoundingSphere()
    if (geometry.boundingBox) geometry.computeBoundingBox()
  }

  place(curve)
  const material = options.material ?? paint(options.color ?? defaults.line)
  const mesh = drawing(geometry, material, !options.material)
  mesh.addEventListener('dispose', () => {
    disposed = true
  })
  function update(source: S, changes: { color?: T.ColorRepresentation } = {}) {
    place(source)
    recolor(mesh, changes.color)
  }
  return Object.assign(mesh, {
    update,
    /** The samples where the curve has no value, by number. */
    issues: issues as ReadonlyMap<number, Problem>,
  })
}

/** Buffers for a row of rings, and the triangles between each ring and the next.
 * The first point of a ring appears again at its end, for the texture. */
function ringGeometry(segments: number, sides: number) {
  const size = (segments + 1) * (sides + 1)
  const position = new T.BufferAttribute(new Float32Array(3 * size), 3)
  const normal = new T.BufferAttribute(new Float32Array(3 * size), 3)
  const uv = new T.BufferAttribute(new Float32Array(2 * size), 2)
  const index = new T.BufferAttribute(new Uint32Array(6 * segments * sides), 1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(index)

  const vertex = (i: number, j: number) => i * (sides + 1) + j
  for (let i = 0; i <= segments; i++)
    for (let j = 0; j <= sides; j++) uv.setXY(vertex(i, j), i / segments, j / sides)

  const angles = Array.from({ length: sides + 1 }, (_, j) => {
    const angle = (2 * Math.PI * (j % sides)) / sides
    return { cos: Math.cos(angle), sin: Math.sin(angle) }
  })

  const joined = new Uint8Array(segments + 1)
  /** Join each ring to the next, if both are present. The buffer keeps its size:
   * in a gap there are fewer triangles, and the rest collapse to a point, which is
   * neither drawn nor picked. */
  function join(present: Uint8Array) {
    if (present.every((p, i) => p === joined[i])) return
    joined.set(present)
    let used = 0
    for (let i = 0; i < segments; i++) {
      if (!present[i] || !present[i + 1]) continue
      for (let j = 0; j < sides; j++) {
        const k = vertex(i, j)
        const l = vertex(i + 1, j)
        for (const corner of [k, k + 1, l, l, k + 1, l + 1]) index.array[used++] = corner
      }
    }
    index.array.fill(0, used)
    index.needsUpdate = true
  }

  return { geometry, position, normal, angles, vertex, join }
}
