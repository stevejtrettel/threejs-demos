import * as T from 'three-study/webgpu'
import { runs, type PathSamples } from 'kit/paths'
import type { TubeOptions } from './tube.ts'
import { sweep } from './sweep.ts'

type SpatialPath = PathSamples<readonly [number, number, number]>

/** Sweep the actual samples, including nonuniform pins. Each connected run
 * receives its own transport frame. Single points have no tube. */
export function pathTubes(
  path: SpatialPath,
  options: Omit<TubeOptions, 'closed' | 'segments'> = {},
) {
  const group = new T.Group()
  const release: (() => void)[] = []
  const starts = new Map<T.Object3D, number>()
  const sides = options.sides ?? 16
  function dispose() {
    for (const free of release.splice(0)) free()
    group.clear()
    starts.clear()
  }
  try {
    for (const [a, b] of runs(path)) {
      if (a === b) continue
      const mesh = sweep(
        path,
        { ...options, segments: b - a, closed: path.closed },
        (source, i) => source.parameters[a + i]!,
        (source, i, _t, out) => {
          out.set(...source.points[a + i]!)
          return undefined
        },
      )
      starts.set(mesh, a)
      group.add(mesh)
      release.push(() => mesh.dispose())
    }
  } catch (error) {
    dispose()
    throw error
  }
  function readHit(hit: T.Intersection) {
    const start = starts.get(hit.object)
    if (start === undefined || hit.faceIndex == null || !hit.barycoord)
      throw new TypeError('Expected a hit on this path')
    // Each quad has triangles (k,k+1,l) and (l,k+1,l+1), with l on the next ring.
    const i = start + Math.floor(hit.faceIndex / (2 * sides))
    const f = hit.faceIndex % 2 === 0 ? hit.barycoord.z : 1 - hit.barycoord.y
    const a = path.parameters[i]!,
      b = path.parameters[i + 1]!
    return { segment: i, parameter: (1 - f) * a + f * b }
  }
  return Object.assign(group, { readHit, dispose })
}
