import { mpLightCone, type MPHole } from 'kit/subjects/light-cone'

const hole = (x: number): MPHole => ({ center: [x, 0], mass: 1 })
export const systems = {
  Flat: { holes: [], time: 7, height: 7 },
  Single: { holes: [hole(2.5)], time: 13, height: 8.8 },
  Binary: { holes: [hole(-2), hole(2)], time: 19, height: 10.5 },
}
export type System = keyof typeof systems
export const steps = 192
export const radius = 0.155
const tau = 2 * Math.PI

// Build a time-major mesh once so a sweep only changes the index count.
// The duplicated seam carries u=1. Nonuniform rays retain their actual angle.
export function build(system: System) {
  const { holes, time, height } = systems[system]
  const data = mpLightCone(holes, [0, 0], {
    time,
    steps,
    initialRays: 320,
    maxRays: 5200,
    edgeTol: 0.15,
    markerRadius: () => radius,
  })
  const { rays, angles, values, unresolved, worstGap } = data
  const stride = rays + 1
  const n = stride * (steps + 1)
  const positions = new Float32Array(3 * n)
  const normals = new Float32Array(3 * n)
  const uv = new Float32Array(2 * n)
  const shift = new Float32Array(n)
  const indices = new Uint32Array((steps * 2 - 1) * rays * 3)
  const U0 = 1 + holes.reduce((u, h) => u + h.mass / Math.abs(h.center[0]), 0)
  let index = 0,
    extent = 0
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= rays; i++) {
      const k = 3 * (j * rays + (i % rays))
      const x = values[k]!,
        y = values[k + 1]!
      const v = j * stride + i
      positions[3 * v] = x
      positions[3 * v + 1] = y
      positions[3 * v + 2] = (height * j) / steps
      extent = Math.max(extent, Math.abs(x), Math.abs(y))
      uv[2 * v] = i === rays ? 1 : angles[i]! / tau
      uv[2 * v + 1] = j / steps
      let U = 1
      for (const h of holes) U += h.mass / Math.hypot(x - h.center[0], y - h.center[1])
      shift[v] = Math.log(U / U0)

      // Gauss lemma: the spatial heading is normal to the equal-time
      // wavefront. Estimate it along time, avoiding angular cancellation
      // at folds and the apex. The plotted time coordinate is scaled.
      const a = j === 0 ? k : k - 3 * rays,
        b = j === steps ? k : k + 3 * rays
      const dx = values[b]! - values[a]!,
        dy = values[b + 1]! - values[a + 1]!
      const speed = time / (height * U * U)
      const norm = Math.hypot(1, speed),
        length = Math.hypot(dx, dy)
      normals[3 * v] = dx / (length * norm)
      normals[3 * v + 1] = dy / (length * norm)
      normals[3 * v + 2] = -speed / norm
      if (!j || i === rays) continue
      if (j > 1) {
        indices[index++] = v - stride
        indices[index++] = v - stride + 1
        indices[index++] = v
      }
      indices[index++] = v - stride + 1
      indices[index++] = v + 1
      indices[index++] = v
    }
  const widths = angles.map((a, i) => (angles[i + 1] ?? tau) - a)
  const minAngle = Math.min(...widths),
    maxAngle = Math.max(...widths)
  // Four seed intervals per sector. Allow for roundoff at seed boundaries.
  const density = new Uint32Array(80)
  for (const angle of angles) density[Math.floor((angle / tau) * density.length + 1e-10)]!++
  return {
    system,
    rays,
    positions,
    normals,
    uv,
    indices,
    shift,
    extent,
    worstGap,
    minAngle,
    maxAngle,
    density,
    limited: unresolved.filter(g => g.reason === 'width').length,
    pending: unresolved.filter(g => g.reason === 'budget').length,
  }
}
export type MeshData = ReturnType<typeof build>
