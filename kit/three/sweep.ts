import * as T from 'three-study/webgpu'
import { drawing } from './mesh.ts'
import type { TubeOptions } from './tube.ts'

// Sweep a circular cross-section along an ordered, regular space curve.
// The centerline and transport frames are reusable scratch, private to this mesh.
export function sweep<S>(
  curve: S,
  options: TubeOptions,
  parameterAt: (source: S, i: number, n: number) => number,
  centerAt: (source: S, i: number, t: number, out: T.Vector3) => void,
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
  const indices: number[] = []
  const angle = Array.from({ length: sides + 1 }, (_, j) => {
    const a = (2 * Math.PI * (j % sides)) / sides
    return { c: Math.cos(a), s: Math.sin(a) }
  })
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      uv.setXY(k, i / segments, j / sides)
      if (i === segments || j === sides) continue
      const l = k + sides + 1
      indices.push(k, k + 1, l, l, k + 1, l + 1)
    }
  }
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(indices)

  let disposed = false
  function update(source: S) {
    if (disposed) throw new Error('Cannot update a disposed tube')
    for (let i = 0; i <= segments; i++) {
      const parameter = parameterAt(source, i, segments)
      const width = typeof radius === 'number' ? radius : radius(parameter)
      if (!Number.isFinite(width) || width <= 0)
        throw new RangeError('Expected a positive finite tube radius')
      widths[i] = width
      centerAt(source, i, parameter, centers[i]!)
      const { x, y, z } = centers[i]!
      const extent = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) + width
      if (!Number.isFinite(Math.fround(extent))) {
        throw new RangeError('Tube coordinates exceed float32 range')
      }
    }
    if (closed) {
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
    for (let i = 0; i <= segments; i++) {
      const prev = i > 0 ? i - 1 : closed ? segments - 1 : 0
      const next = i < segments ? i + 1 : closed ? 1 : segments
      const t = tangents[i]!.subVectors(centers[next]!, centers[prev]!)
      if (!t.lengthSq() || (i && centers[i]!.equals(centers[i - 1]!))) {
        throw new RangeError('Tube needs a regular path with distinct consecutive samples')
      }
      t.normalize()
      if (i === 0) {
        const ref = Math.abs(t.z) < 0.9 ? cross.set(0, 0, 1) : cross.set(0, 1, 0)
        axes[i]!.crossVectors(t, ref).normalize()
      } else {
        turn.setFromUnitVectors(tangents[i - 1]!, t)
        axes[i]!.copy(axes[i - 1]!).applyQuaternion(turn)
      }
    }
    const twist = closed
      ? Math.atan2(
          cross.crossVectors(axes[segments]!, axes[0]!).dot(tangents[0]!),
          axes[segments]!.dot(axes[0]!),
        )
      : 0
    for (let i = 0; i <= segments; i++) {
      const p = centers[i]!,
        t = tangents[i]!,
        axis = axes[i]!
      if (closed) axis.applyAxisAngle(t, (twist * i) / segments)
      cross.crossVectors(t, axis)
      const r = widths[i]!
      const prev = i > 0 ? i - 1 : closed ? segments - 1 : 0
      const next = i < segments ? i + 1 : closed ? 1 : segments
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
    position.needsUpdate = normal.needsUpdate = true
    geometry.computeBoundingSphere()
    if (geometry.boundingBox) geometry.computeBoundingBox()
  }
  update(curve)
  const material =
    options.material ??
    new T.MeshPhysicalNodeMaterial({
      color: options.color ?? 0xff5017,
      roughness: 0.28,
      clearcoat: 0.4,
    })
  const mesh = drawing(geometry, material, !options.material)
  mesh.addEventListener('dispose', () => {
    disposed = true
  })
  return Object.assign(mesh, { update })
}
