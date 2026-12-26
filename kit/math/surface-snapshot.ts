import { chart, type Pair, type Problem, type Triple } from './domain.ts'
import { grid, type Samples } from './sampling.ts'

interface Source {
  readonly source: string
  readonly revision: number
  readonly reconstruction?: 'none' | 'bilinear'
}

/** Portable samples of a rectangular, unjoined surface. The chart is
 * reconstructed from its ranges. No callbacks or solver state cross over. */
export interface SurfaceSnapshot extends Required<Source> {
  readonly u: Pair
  readonly v: Pair
  readonly samples: Pair
  readonly values: Float64Array
  readonly valid: Uint8Array
  readonly issues: ReadonlyMap<number, Problem>
}

function checkSource({ source, revision, reconstruction }: Required<Source>) {
  if (
    typeof source !== 'string' ||
    !source.trim() ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (reconstruction !== 'none' && reconstruction !== 'bilinear')
  )
    throw new RangeError('Invalid surface snapshot source or reconstruction')
}

function copyIssues(issues: ReadonlyMap<number, Problem>) {
  const copy = new Map<number, Problem>()
  for (const [i, { kind, operation, coordinates }] of issues)
    copy.set(i, { kind, operation, coordinates: [...coordinates] })
  return copy
}

export function snapshotSurface(
  data: Samples<Float32Array | Float64Array>,
  { source, revision, reconstruction = 'none' }: Source,
): SurfaceSnapshot {
  checkSource({ source, revision, reconstruction })
  if (data.dimension !== 3) throw new RangeError('Expected three coordinates per surface sample')
  const { u, v } = data.plan.domain
  return {
    source,
    revision,
    reconstruction,
    u: [u.a, u.b],
    v: [v.a, v.b],
    samples: [...data.plan.samples],
    values: Float64Array.from(data.values),
    valid: data.valid.slice(),
    issues: copyIssues(data.issues),
  }
}

/** Own a copy for repeated observations even if the packet is later transferred. */
export function openSurfaceSnapshot(data: SurfaceSnapshot) {
  checkSource(data)
  const [nu, nv] = data.samples
  const count = nu * nv
  if (
    !Number.isSafeInteger(count) ||
    !(data.values instanceof Float64Array) ||
    data.values.length !== 3 * count ||
    !(data.valid instanceof Uint8Array) ||
    data.valid.length !== count ||
    !data.values.every(Number.isFinite) ||
    !data.valid.every(x => x === 0 || x === 1)
  )
    throw new RangeError('Invalid surface snapshot buffers')
  const plan = grid(chart(data.u, data.v), { samples: data.samples })
  const values = data.values.slice(),
    valid = data.valid.slice()
  const issues = copyIssues(data.issues)
  function bilinear(i: number, j: number, s: number, t: number): Triple {
    if (
      !Number.isInteger(i) ||
      !Number.isInteger(j) ||
      i < 0 ||
      j < 0 ||
      i >= nu - 1 ||
      j >= nv - 1 ||
      !(s >= 0 && s <= 1 && t >= 0 && t <= 1)
    )
      throw new RangeError('Outside sampled cell')
    const a = j * nu + i,
      b = a + 1,
      c = a + nu,
      d = c + 1
    if (!(valid[a] && valid[b] && valid[c] && valid[d]))
      throw new RangeError('Invalid cell support')
    function component(k: number) {
      const bottom = (1 - s) * values[3 * a + k]! + s * values[3 * b + k]!
      const top = (1 - s) * values[3 * c + k]! + s * values[3 * d + k]!
      return (1 - t) * bottom + t * top
    }
    return [component(0), component(1), component(2)]
  }
  return {
    source: data.source,
    revision: data.revision,
    plan,
    values,
    valid,
    issues,
    bilinear: data.reconstruction === 'bilinear' ? bilinear : undefined,
  }
}
