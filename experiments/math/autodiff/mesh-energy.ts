// The derivative of a sum of local energies is a sum of local pullbacks.
// Topology is fixed. All three coordinates of every vertex are active.
import { apply, formula, space, type Expr, type Kernel } from 'kit/math/functions'

const scalar = space('area', 1)
export function triangleArea() {
  return formula(space('three triangle vertices', 9), scalar, (...x) => {
    const u = [0, 1, 2].map((i) => x[3 + i]!.sub(x[i]!))
    const v = [0, 1, 2].map((i) => x[6 + i]!.sub(x[i]!))
    const minor = (i: number, j: number) => u[i]!.mul(v[j]!).sub(u[j]!.mul(v[i]!))
    const squared = minor(1, 2).square().add(minor(2, 0).square()).add(minor(0, 1).square())
    return [squared.sqrt().mul(0.5)]
  })
}

// Deliberately unroll the entire sum as a scaling control for small meshes.
export function wholeArea(size: number, faces: Uint32Array) {
  const area = triangleArea()
  return formula(space('all vertex coordinates', size), scalar, (...x) => {
    const point = (i: number): Expr[] => [x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!]
    let total = x[0]!.constant(0)
    for (let t = 0; t < faces.length; t += 3) {
      const a = point(faces[t]!),
        b = point(faces[t + 1]!),
        c = point(faces[t + 2]!)
      total = total.add(apply(area, ...a, ...b, ...c)[0]!)
    }
    return [total]
  })
}

// Validate static topology once. Callers retain ownership and must keep it fixed.
export function assembleArea(local: Kernel, size: number, faces: Uint32Array) {
  if (size % 3 || !faces.length || faces.length % 3 || faces.some((i) => 3 * i >= size))
    throw new RangeError('Invalid triangle indices')
  const xyz = new Float64Array(9),
    result = new Float64Array(10)
  function run(x: Float64Array, out: Float64Array) {
    if (x.length !== size || out.length !== size || x.buffer === out.buffer)
      throw new RangeError('Expected separate coordinate and gradient buffers of the mesh size')
    out.fill(0)
    let area = 0
    for (let t = 0; t < faces.length; t += 3) {
      for (let j = 0; j < 3; j++) {
        const p = 3 * faces[t + j]!,
          a = 3 * j
        xyz[a] = x[p]!
        xyz[a + 1] = x[p + 1]!
        xyz[a + 2] = x[p + 2]!
      }
      local(xyz, result)
      area += result[0]!
      for (let j = 0; j < 3; j++) {
        const p = 3 * faces[t + j]!,
          a = 3 * j + 1
        out[p] = out[p]! + result[a]!
        out[p + 1] = out[p + 1]! + result[a + 1]!
        out[p + 2] = out[p + 2]! + result[a + 2]!
      }
    }
    return area
  }
  return { run, scratchBytes: xyz.byteLength + result.byteLength }
}
