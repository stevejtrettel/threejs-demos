import { connectivity, type MeshConnectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { length, point } from '../ddg/mesh.ts'

// Edge distances define the search region only. No chart is used to decide membership.
export function neighborhood(C: MeshConnectivity, center: number, radius: number) {
  const mesh = C.mesh.geometry()
  const dist = new Float64Array(C.vertices).fill(Infinity)
  const queue = [center],
    order: number[] = []
  dist[center] = 0
  const done = new Set<number>()
  while (queue.length) {
    queue.sort((a, b) => dist[b]! - dist[a]!)
    const i = queue.pop()!
    if (done.has(i)) continue
    done.add(i)
    order.push(i)
    for (const h of C.fan(i)) {
      const j = C.head(h),
        d = dist[i]! + length(mesh.x, i, j)
      if (d <= radius && d < dist[j]!) {
        dist[j] = d
        queue.push(j)
      }
    }
  }
  const candidates = new Set<number>()
  for (const i of order) {
    for (const h of C.fan(i)) {
      const f = C.face(h)
      if (f !== undefined && dist[C.head(h)]! <= radius && dist[C.opposite(h)!]! <= radius)
        candidates.add(f)
    }
  }
  // Glue a triangle only along one connected boundary interval. Keep the
  // patch a disk even if an edge-distance ball would reach around a handle.
  const chosen = new Set<number>(),
    used = new Set<number>()
  const sorted = [...candidates].sort((a, b) => score(a) - score(b))
  function ids(f: number) {
    return Array.from(mesh.faces.subarray(3 * f, 3 * f + 3))
  }
  function score(f: number) {
    return Math.max(...ids(f).map((i) => dist[i]!))
  }
  let changed = true
  while (changed) {
    changed = false
    for (const f of sorted) {
      if (chosen.has(f)) continue
      const vertices = ids(f)
      if (!chosen.size && !vertices.includes(center)) continue
      let shared = 0
      for (const k of [0, 1, 2]) {
        const g = C.face(C.twin(C.side(f, k)))
        if (g !== undefined && chosen.has(g)) shared++
      }
      if (
        chosen.size &&
        !(shared === 2 || (shared === 1 && vertices.filter((i) => used.has(i)).length === 2))
      )
        continue
      chosen.add(f)
      vertices.forEach((i) => used.add(i))
      changed = true
    }
  }
  if (!chosen.size) throw Error('No complete triangles. Increase the patch radius.')
  const vertices = order.filter((i) => used.has(i))
  const local = new Map(vertices.map((i, j) => [i, j]))
  const patch = {
    x: Float64Array.from(vertices.flatMap((i) => point(mesh.x, i))),
    faces: Uint32Array.from([...chosen].flatMap((f) => ids(f).map((i) => local.get(i)!))),
  }
  const disk = connectivity(triangleMesh(patch))
  if (disk.euler !== 1 || disk.loops().length !== 1) throw Error('Patch lost disk topology')
  return { patch, vertices, skipped: candidates.size - chosen.size, faces: [...chosen] }
}
