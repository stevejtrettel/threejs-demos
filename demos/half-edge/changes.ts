import { Topology, type Move } from './topology.ts'

export type Change = ReturnType<Topology['flip' | 'split' | 'contract']>
type Buffer = Float64Array | Int32Array | Uint32Array

// Apply immediately after a contraction, before initializing new values.
// Move surviving records only. A merge, interpolation or reorientation
// is a field-specific decision and is deliberately separate.
export function relocate(
  change: ReturnType<Topology['contract']>,
  domain: 'vertex' | 'edge' | 'face' | 'corner',
  data: Buffer,
  stride = 1,
) {
  function copy({ from, to }: Move) {
    data.copyWithin(stride * to, stride * from, stride * (from + 1))
  }
  switch (domain) {
    case 'vertex':
      if (change.vertex) copy(change.vertex)
      break
    case 'edge':
      change.edges.forEach(copy)
      break
    case 'face':
      change.faces.forEach(copy)
      break
    case 'corner':
      // Seam replacements precede packed pair moves.
      change.corners.forEach(copy)
      for (const { from, to } of change.edges) {
        copy({ from: 2 * from, to: 2 * to })
        copy({ from: 2 * from + 1, to: 2 * to + 1 })
      }
  }
}

// Track a metric field in packed edge order. Flips change one edge,
// splits change one and append more, contractions redirect the tail fan.
export class EdgeLengths {
  private m: Topology
  private revision: number
  private values: Float64Array
  constructor(m: Topology, x: Float64Array) {
    this.m = m
    this.revision = m.version
    this.values = new Float64Array(m.E)
    for (let i = 0; i < m.E; i++) this.measure(i, x)
  }
  private measure(e: number, x: Float64Array) {
    const a = 3 * this.m.tail[2 * e]!,
      b = 3 * this.m.tail[2 * e + 1]!
    this.values[e] = Math.hypot(x[a]! - x[b]!, x[a + 1]! - x[b + 1]!, x[a + 2]! - x[b + 2]!)
  }
  /** Borrowed until the next motion or edit. Use snapshot() for comparison. */
  get lengths() {
    if (this.m.version !== this.revision) throw Error('Stale metric')
    return this.values.subarray(0, this.m.E)
  }
  snapshot() {
    return this.lengths.slice()
  }
  moved(v: number, x: Float64Array) {
    if (this.m.version !== this.revision) throw Error('Stale metric')
    for (const h of this.m.ring(v)) this.measure(h >>> 1, x)
  }
  update(change: Change, x: Float64Array) {
    const m = this.m
    if (change.owner !== m || change.version !== this.revision + 1 || change.version !== m.version)
      throw Error('Out of order edit')
    if (change.kind === 'contract') {
      relocate(change, 'edge', this.values)
      for (const h of m.ring(change.survivor)) this.measure(h >>> 1, x)
    } else {
      if (this.values.length < m.E) {
        const larger = new Float64Array(Math.ceil(1.5 * m.E))
        larger.set(this.values)
        this.values = larger
      }
      this.measure(change.edge, x)
      if (change.kind === 'split')
        for (let e = change.second >>> 1; e < m.E; e++) this.measure(e, x)
    }
    this.revision = change.version
  }
}

// Corner data is indexed by the outgoing halfedge of each interior
// triangle. Endpoints on the two sides may have different UVs.
export function seam(m: Topology, h: number, data: Float64Array, stride = 2) {
  const t = h ^ 1
  if (m.exterior(h) || m.exterior(t)) return true
  for (let k = 0; k < stride; k++) {
    if (
      data[stride * h + k] !== data[stride * m.next[t]! + k] ||
      data[stride * t + k] !== data[stride * m.next[h]! + k]
    )
      return true
  }
  return false
}

/** Bind the initialized storage before editing. Each field advances independently.
 * Supply capacity for splits and protect seams before flipping. */
export class CornerField {
  private readonly mesh: Topology
  private readonly data: Float64Array
  private readonly stride: number
  private revision: number

  constructor(mesh: Topology, data: Float64Array, stride = 2) {
    if (!Number.isSafeInteger(stride) || stride < 1 || data.length < mesh.H * stride)
      throw Error('Invalid corner storage')
    this.mesh = mesh
    this.data = data
    this.stride = stride
    this.revision = mesh.version
  }

  /** Borrowed until the next edit. */
  get values() {
    if (this.mesh.version !== this.revision) throw Error('Stale corner field')
    return this.data.subarray(0, this.mesh.H * this.stride)
  }

  update(change: Change) {
    if (
      change.owner !== this.mesh ||
      change.version !== this.mesh.version ||
      change.version !== this.revision + 1
    )
      throw Error('Stale corner edit')
    updateCorners(change, this.data, this.stride)
    this.revision = change.version
  }
}

function updateCorners(change: Change, data: Float64Array, stride: number) {
  const m = change.owner
  const required = m.H + (change.kind === 'contract' ? 2 * change.removedEdges.length : 0)
  if (data.length < required * stride) throw Error('Invalid corner storage')
  if (change.kind === 'contract') return relocate(change, 'corner', data, stride)
  const h = change.h,
    t = h ^ 1
  if (change.kind === 'flip') {
    // New h starts at c and new t starts at d.
    for (let k = 0; k < stride; k++) {
      data[h * stride + k] = data[m.next[t]! * stride + k]!
      data[t * stride + k] = data[m.next[h]! * stride + k]!
    }
    return
  }
  const mb = change.second,
    bm = mb ^ 1
  for (let k = 0; k < stride; k++) {
    const read = (i: number) => data[i * stride + k]!
    const write = (i: number, v: number) => {
      data[i * stride + k] = v
    }
    const mid = (read(h) + read(m.next[mb]!)) / 2
    write(m.next[h]!, mid)
    write(mb, mid)
    write(m.prev[mb]!, read(m.prev[h]!))
    if (!m.exterior(t)) {
      const other = (read(t) + read(m.next[t]!)) / 2
      write(bm, read(t))
      write(t, other)
      write(m.next[bm]!, other)
      write(m.prev[t]!, read(m.prev[bm]!))
    }
  }
}
