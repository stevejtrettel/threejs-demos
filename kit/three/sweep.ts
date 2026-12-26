import * as T from 'three-study/webgpu'
import type { Problem } from 'kit/math'
import { drawing } from './mesh.ts'
import { defaults, paint, recolor } from './paint.ts'
import type { TubeOptions } from './tube.ts'

// Sweep a circular cross-section along an ordered, regular space curve.
// The centerline and transport frames are reusable scratch, private to this mesh.
export function sweep<S>(
  curve: S,
  options: TubeOptions,
  parameterAt: (source: S, i: number, n: number) => number,
  /** Returns what went wrong if the curve has no value there, which leaves a gap. */
  centerAt: (source: S, i: number, t: number, out: T.Vector3) => Problem | undefined,
) {
  const { segments = 128, sides = 16, closed = false, radius = 0.025 } = options
  if (options.material && options.color !== undefined)
    throw new TypeError('Set color on the custom material')
  if (
    !Number.isSafeInteger(segments) ||
    segments < (closed ? 3 : 1) ||
    !Number.isSafeInteger(sides) ||
    sides < 3
  ) {
    throw new RangeError('Invalid tube resolution')
  }
  const vectors = () => Array.from({ length: segments + 1 }, () => new T.Vector3())
  const centers = vectors(),
    tangents = vectors(),
    axes = vectors()
  const widths = new Float64Array(segments + 1)
  const bend = new T.Vector3()
  const turn = new T.Quaternion()
  const cross = new T.Vector3()
  const geometry = new T.BufferGeometry()
  const n = (segments + 1) * (sides + 1)
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const normal = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(n * 2), 2)
  const angle = Array.from({ length: sides + 1 }, (_, j) => {
    const a = (2 * Math.PI * (j % sides)) / sides
    return { c: Math.cos(a), s: Math.sin(a) }
  })
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      uv.setXY(k, i / segments, j / sides)
    }
  }
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', uv)
  // Drawing fewer triangles leaves a gap, so the buffer never changes size.
  const index = new T.BufferAttribute(new Uint32Array(6 * segments * sides), 1)
  geometry.setIndex(index)

  // A ring is present where the curve has a value.
  const present = new Uint8Array(segments + 1)
  const connected = new Uint8Array(segments + 1)
  const issues = new Map<number, Problem>()

  /** Join each ring to the next, if both are present. */
  function join() {
    if (present.every((p, i) => p === connected[i])) return
    connected.set(present)
    let used = 0
    for (let i = 0; i < segments; i++) {
      if (!present[i] || !present[i + 1]) continue
      for (let j = 0; j < sides; j++) {
        const k = i * (sides + 1) + j
        const l = k + sides + 1
        for (const corner of [k, k + 1, l, l, k + 1, l + 1]) index.array[used++] = corner
      }
    }
    // The rest collapse to a point, which is neither drawn nor picked.
    index.array.fill(0, used)
    index.needsUpdate = true
  }

  let disposed = false
  function place(source: S) {
    if (disposed) throw new Error('Cannot update a disposed tube')
    issues.clear()
    for (let i = 0; i <= segments; i++) {
      const parameter = parameterAt(source, i, segments)
      const width = typeof radius === 'number' ? radius : radius(parameter)
      if (!Number.isFinite(width) || width <= 0)
        throw new RangeError('Expected a positive finite tube radius')
      widths[i] = width
      const problem = centerAt(source, i, parameter, centers[i]!)
      present[i] = problem ? 0 : 1
      if (problem) {
        issues.set(i, problem)
        continue
      }
      const { x, y, z } = centers[i]!
      const extent = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) + width
      if (!Number.isFinite(Math.fround(extent))) {
        throw new RangeError('Tube coordinates exceed float32 range')
      }
    }
    // A loop with a gap is a path.
    const loop = closed && !issues.size
    if (loop) {
      const first = centers[0]!,
        last = centers[segments]!
      if (first.distanceTo(last) > 1e-8 * Math.max(1, first.length(), last.length())) {
        throw new RangeError('Closed tube needs coincident endpoints')
      }
      last.copy(first)
      if (Math.abs(widths[0]! - widths[segments]!) > 1e-8 * widths[0]!) {
        throw new RangeError('Closed tube needs matching endpoint radii')
      }
      widths[segments] = widths[0]!
    }
    // Parallel transport avoids the undefined Frenet normal on a straight line.
    const before = (i: number) => (i > 0 ? (present[i - 1] ? i - 1 : i) : loop ? segments - 1 : 0)
    const after = (i: number) => (i < segments ? (present[i + 1] ? i + 1 : i) : loop ? 1 : segments)
    for (let i = 0; i <= segments; i++) {
      if (!present[i]) continue
      const prev = before(i)
      const next = after(i)
      if (prev === next) {
        // A point with a gap on either side has no direction, and joins nothing.
        tangents[i]!.set(0, 0, 1)
        axes[i]!.set(1, 0, 0)
        continue
      }
      const t = tangents[i]!.subVectors(centers[next]!, centers[prev]!)
      if (!t.lengthSq() || (i && present[i - 1] && centers[i]!.equals(centers[i - 1]!))) {
        throw new RangeError('Tube needs a regular path with distinct consecutive samples')
      }
      t.normalize()
      if (i === 0 || !present[i - 1]) {
        const ref = Math.abs(t.z) < 0.9 ? cross.set(0, 0, 1) : cross.set(0, 1, 0)
        axes[i]!.crossVectors(t, ref).normalize()
      } else {
        turn.setFromUnitVectors(tangents[i - 1]!, t)
        axes[i]!.copy(axes[i - 1]!).applyQuaternion(turn)
      }
    }
    const twist = loop
      ? Math.atan2(
          cross.crossVectors(axes[segments]!, axes[0]!).dot(tangents[0]!),
          axes[segments]!.dot(axes[0]!),
        )
      : 0
    const somewhere = centers[present.indexOf(1)]
    for (let i = 0; i <= segments; i++) {
      // Keep the ring of a gap inside the bounds. No triangle uses it.
      if (!present[i]) {
        const { x, y, z } = somewhere ?? centers[0]!.set(0, 0, 0)
        for (let j = 0; j <= sides; j++) position.setXYZ(i * (sides + 1) + j, x, y, z)
        continue
      }
      const p = centers[i]!,
        t = tangents[i]!,
        axis = axes[i]!
      if (loop) axis.applyAxisAngle(t, (twist * i) / segments)
      cross.crossVectors(t, axis)
      const r = widths[i]!
      const prev = before(i)
      const next = after(i)
      const dr = widths[next]! - widths[prev]!
      const ds = dr ? centers[next]!.distanceTo(centers[prev]!) : 0
      if (dr) bend.subVectors(tangents[next]!, tangents[prev]!)
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j
        const { c, s } = angle[j]!
        const x = c * axis.x + s * cross.x,
          y = c * axis.y + s * cross.y,
          z = c * axis.z + s * cross.z
        // Remove the component along the tapered offset curve's tangent.
        if (dr) {
          const along = ds - r * (bend.x * x + bend.y * y + bend.z * z)
          const length = Math.hypot(along, dr)
          normal.setXYZ(
            k,
            (along * x - dr * t.x) / length,
            (along * y - dr * t.y) / length,
            (along * z - dr * t.z) / length,
          )
        } else normal.setXYZ(k, x, y, z)
        position.setXYZ(k, p.x + r * x, p.y + r * y, p.z + r * z)
      }
    }
    join()
    position.needsUpdate = normal.needsUpdate = true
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
