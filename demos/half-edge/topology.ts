// Oriented simplicial triangle surfaces. No coordinates, no null twins.
// An exterior cycle has face code -(loop + 1). Interior corners use
// the outgoing halfedge at the vertex, including along the boundary.
export const twin = (h: number) => h ^ 1
export const edge = (h: number) => h >>> 1

function grow(a: Int32Array, n: number) {
  if (a.length >= n) return a
  const b = new Int32Array(Math.max(n, Math.ceil(a.length * 1.5)))
  b.set(a)
  return b
}
function check(condition: boolean, message: string) {
  if (!condition) throw Error(message)
}
export class Topology {
  V: number
  E = 0
  F: number
  version = 0
  tail: Int32Array
  next: Int32Array
  prev: Int32Array
  face: Int32Array
  outgoing: Int32Array
  first: Int32Array
  boundary: Int32Array
  constructor(vertices: number, triangles: Uint32Array) {
    check(
      Number.isSafeInteger(vertices) &&
        vertices >= 3 &&
        triangles.length > 0 &&
        triangles.length % 3 === 0,
      'Invalid counts',
    )
    this.V = vertices
    this.F = triangles.length / 3
    const keys = new Map<number, number>()
    // Number edges in first occurrence order. The first occurrence is even.
    const corners = new Int32Array(triangles.length)
    for (let k = 0; k < triangles.length; k++) {
      const i = triangles[k]!,
        j = triangles[k % 3 === 2 ? k - 2 : k + 1]!
      check(i < vertices && j < vertices && i !== j, 'Invalid triangle')
      const key = Math.min(i, j) * vertices + Math.max(i, j)
      const old = keys.get(key)
      if (old === undefined) {
        keys.set(key, k)
        corners[k] = 2 * this.E++
      } else {
        check(triangles[old] !== i, 'Repeated directed edge')
        corners[k] = twin(corners[old]!)
      }
    }
    this.tail = new Int32Array(this.H)
    this.next = new Int32Array(this.H).fill(-1)
    this.prev = new Int32Array(this.H)
    this.face = new Int32Array(this.H)
    this.first = new Int32Array(this.F)
    this.outgoing = new Int32Array(vertices).fill(-1)
    const exterior = new Int32Array(vertices).fill(-1)
    for (let k = 0; k < corners.length; k++) {
      const h = corners[k]!,
        v = triangles[k]!
      check(this.next[h] === -1, 'Non-manifold edge')
      const n = corners[k % 3 === 2 ? k - 2 : k + 1]!
      this.link(h, n)
      this.tail[h] = v
      this.outgoing[v] = h
      this.face[h] = Math.floor(k / 3)
      if (k % 3 === 0) this.first[k / 3] = h
    }
    for (let h = 1; h < this.H; h += 2)
      if (this.next[h] === -1) {
        const v = this.tail[this.next[twin(h)]!]!
        check(exterior[v] === -1, 'Pinched boundary')
        this.tail[h] = v
        this.outgoing[v] = exterior[v] = h
      }
    const loops: number[] = []
    for (let h = 1; h < this.H; h += 2)
      if (this.next[h] === -1) {
        loops.push(h)
        let k = h
        do {
          const n = exterior[this.head(k)]!
          check(n >= 0 && this.next[k] === -1, 'Broken boundary')
          this.link(k, n)
          this.face[k] = -loops.length
          k = n
        } while (k !== h)
      }
    this.boundary = Int32Array.from(loops)
    this.validate()
  }
  get H() {
    return 2 * this.E
  }
  get chi() {
    return this.V - this.E + this.F
  }
  get bytes() {
    return [
      this.tail,
      this.next,
      this.prev,
      this.face,
      this.outgoing,
      this.first,
      this.boundary,
    ].reduce((n, a) => n + a.byteLength, 0)
  }
  private link(h: number, n: number) {
    this.next[h] = n
    this.prev[n] = h
  }
  private triangle(f: number, a: number, b: number, c: number) {
    this.first[f] = a
    this.face[a] = this.face[b] = this.face[c] = f
    this.link(a, b)
    this.link(b, c)
    this.link(c, a)
  }
  private pair(a: number, b: number) {
    const h = 2 * this.E++
    this.tail[h] = a
    this.tail[h + 1] = b
    return h
  }
  head(h: number) {
    return this.tail[twin(h)]!
  }
  rotate(h: number) {
    return this.next[twin(h)]!
  }
  exterior(h: number) {
    return this.face[h]! < 0
  }
  onBoundary(v: number) {
    return this.exterior(this.outgoing[v]!)
  }
  private require(h: number) {
    check(Number.isInteger(h) && h >= 0 && h < this.H, 'Invalid halfedge')
  }
  *cycle(start: number) {
    this.require(start)
    let h = start
    do {
      yield h
      h = this.next[h]!
    } while (h !== start)
  }
  *ring(v: number) {
    const start = this.outgoing[v]!
    this.require(start)
    let h = start
    do {
      yield h
      h = this.rotate(h)
    } while (h !== start)
  }
  find(a: number, b: number) {
    for (const h of this.ring(a)) if (this.head(h) === b) return h
    return -1
  }
  indices() {
    const out = new Uint32Array(this.F * 3)
    for (let f = 0; f < this.F; f++) {
      let h = this.first[f]!
      for (let i = 0; i < 3; i++) {
        out[3 * f + i] = this.tail[h]!
        h = this.next[h]!
      }
    }
    return out
  }
  // Check the partition into face cycles independently of the partition
  // into vertex fans. Two closed shells sharing a single vertex fail here.
  validate() {
    const seen = new Uint8Array(this.H)
    for (let f = -this.boundary.length; f < this.F; f++) {
      const start = f < 0 ? this.boundary[-f - 1]! : this.first[f]!
      let h = start,
        count = 0
      do {
        check(h >= 0 && h < this.H && seen[h] === 0 && this.face[h] === f, 'Invalid face cycle')
        seen[h] = 1
        const n = this.next[h]!
        check(this.prev[n] === h && this.tail[n] === this.head(h), 'Inconsistent successor')
        if (f >= 0 && !this.exterior(twin(h)))
          check(this.tail[this.prev[h]!] !== this.tail[this.prev[twin(h)]!], 'Duplicate triangle')
        h = n
        count++
      } while (h !== start)
      check(f < 0 ? count >= 3 : count === 3, 'Invalid cycle size')
    }
    for (let v = 0; v < this.V; v++) {
      const start = this.outgoing[v]!
      let h = start
      do {
        check(seen[h] === 1 && this.tail[h] === v, 'Invalid vertex fan')
        check(!this.exterior(h) || h === start, 'Invalid boundary representative')
        seen[h] = 2
        h = this.rotate(h)
      } while (h !== start)
    }
    check(
      seen.every(x => x === 2),
      'Disconnected vertex fan',
    )
  }
  flip(h: number) {
    this.require(h)
    const t = twin(h),
      f = this.face[h]!,
      g = this.face[t]!
    check(f >= 0 && g >= 0, 'Cannot flip a boundary edge')
    const bc = this.next[h]!,
      ca = this.prev[h]!,
      ad = this.next[t]!,
      db = this.prev[t]!
    const a = this.tail[h]!,
      b = this.tail[t]!,
      c = this.tail[ca]!,
      d = this.tail[db]!
    check(this.find(c, d) < 0, 'Opposite diagonal already exists')
    if (this.outgoing[a] === h) this.outgoing[a] = ad
    if (this.outgoing[b] === t) this.outgoing[b] = bc
    this.tail[h] = c
    this.tail[t] = d
    this.triangle(f, h, db, bc)
    this.triangle(g, t, ca, ad)
    this.version++
    return {
      kind: 'flip' as const,
      owner: this,
      h,
      a,
      b,
      c,
      d,
      edge: edge(h),
      faces: [f, g],
      version: this.version,
    }
  }
  split(selected: number) {
    this.require(selected)
    const h = this.exterior(selected) ? twin(selected) : selected
    const t = twin(h),
      a = this.tail[h]!,
      b = this.tail[t]!,
      f = this.face[h]!,
      g = this.face[t]!
    const bc = this.next[h]!,
      ca = this.prev[h]!,
      ad = this.next[t]!,
      db = this.prev[t]!
    const size = this.H + (g < 0 ? 4 : 6)
    this.tail = grow(this.tail, size)
    this.face = grow(this.face, size)
    this.next = grow(this.next, size)
    this.prev = grow(this.prev, size)
    this.first = grow(this.first, this.F + (g < 0 ? 1 : 2))
    this.outgoing = grow(this.outgoing, this.V + 1)
    const m = this.V++,
      mb = this.pair(m, b),
      mc = this.pair(m, this.tail[ca]!)
    this.tail[t] = m
    this.outgoing[m] = t
    if (this.outgoing[b] === t) this.outgoing[b] = twin(mb)
    this.triangle(f, h, mc, ca)
    this.triangle(this.F++, mb, bc, twin(mc))
    if (g < 0) {
      this.face[twin(mb)] = g
      this.link(db, twin(mb))
      this.link(twin(mb), t)
    } else {
      const md = this.pair(m, this.tail[db]!)
      this.triangle(g, t, ad, twin(md))
      this.triangle(this.F++, twin(mb), md, db)
    }
    this.version++
    return {
      kind: 'split' as const,
      owner: this,
      h,
      a,
      b,
      vertex: m,
      second: mb,
      edge: edge(h),
      faces: g < 0 ? [f, this.F - 1] : [f, g, this.F - 2, this.F - 1],
      version: this.version,
    }
  }
  private checkContraction(h: number) {
    this.require(h)
    const a = this.tail[h]!,
      b = this.head(h)
    const boundary = this.exterior(h) || this.exterior(twin(h))
    check(boundary || !(this.onBoundary(a) && this.onBoundary(b)), 'Would join boundary arcs')
    check(!this.onBoundary(a) || this.onBoundary(b), 'Choose the boundary endpoint as survivor')
    const link = new Set(Array.from(this.ring(a), k => this.head(k)))
    const common = Array.from(this.ring(b), k => this.head(k)).filter(v => link.has(v))
    check(common.length === (boundary ? 1 : 2), 'Link condition failed')
    // The full link includes edges too. Reject the tetrahedral case.
    if (common.length === 2) {
      const [c, d] = common as [number, number]
      const cd = this.find(c, d)
      if (cd >= 0) {
        const opposite = (k: number) => (this.exterior(k) ? -1 : this.tail[this.prev[k]!]!)
        check(!linkPair(opposite(cd), opposite(twin(cd)), a, b), 'Link contains a common edge')
      }
    }
    if (boundary) {
      const k = this.exterior(h) ? h : twin(h)
      check(this.next[this.next[k]!] !== this.prev[k], 'Cannot remove a triangular boundary')
    }
    return { a, b, common }
  }

  // Delete the tail. Keep the survivor's incident edge slots at the
  // seams of the removed triangles. All move lists refer to pre-edit IDs.
  contract(h: number) {
    const { a, b, common } = this.checkContraction(h)
    const patch = [a, b, ...common].flatMap(v => Array.from(this.ring(v)))
    const removedEdges = [edge(h)],
      removedFaces: number[] = []
    const corners: Move[] = []
    for (const k of [h, twin(h)]) {
      const f = this.face[k]!
      if (f < 0) {
        this.link(this.prev[k]!, this.next[k]!)
        if (this.boundary[-1 - f] === k) this.boundary[-1 - f] = this.next[k]!
        continue
      }
      removedFaces.push(f)
      const keep = k === h ? this.next[k]! : this.prev[k]!
      const drop = k === h ? this.prev[k]! : this.next[k]!
      removedEdges.push(edge(drop))
      // The neighboring triangle (or exterior cycle) inherits the seam.
      const from = twin(drop),
        owner = this.face[from]!
      this.link(this.prev[from]!, keep)
      this.link(keep, this.next[from]!)
      this.face[keep] = owner
      if (owner < 0) {
        if (this.boundary[-1 - owner] === from) this.boundary[-1 - owner] = keep
      } else if (this.first[owner] === from) this.first[owner] = keep
      corners.push({ from, to: keep })
    }
    // Rebuild representatives only in the incident fans. Exterior wins.
    for (const k of patch) {
      if (removedEdges.includes(edge(k))) continue
      if (this.tail[k] === a) this.tail[k] = b
      this.outgoing[this.tail[k]!] = k
    }
    for (const k of patch)
      if (!removedEdges.includes(edge(k)) && this.exterior(k)) this.outgoing[this.tail[k]!] = k

    const faces = compaction(this.F, removedFaces)
    for (const { from, to } of faces) {
      this.first[to] = this.first[from]!
      for (const k of this.cycle(this.first[to]!)) this.face[k] = to
    }
    this.F -= removedFaces.length
    const edges = compaction(this.E, removedEdges)
    for (const move of edges) {
      for (const sign of [0, 1]) {
        const from = 2 * move.from + sign,
          to = 2 * move.to + sign
        const v = this.tail[from]!,
          f = this.face[from]!
        this.tail[to] = v
        this.face[to] = f
        this.link(this.prev[from]!, to)
        this.link(to, this.next[from]!)
        if (this.outgoing[v] === from) this.outgoing[v] = to
        if (f < 0) {
          if (this.boundary[-1 - f] === from) this.boundary[-1 - f] = to
        } else if (this.first[f] === from) this.first[f] = to
      }
    }
    this.E -= removedEdges.length
    const last = this.V - 1
    if (a !== last) {
      this.outgoing[a] = this.outgoing[last]!
      for (const k of this.ring(last)) this.tail[k] = a
    }
    this.V--
    this.version++
    return {
      kind: 'contract' as const,
      owner: this,
      removed: a,
      kept: b,
      survivor: b === last ? a : b,
      vertex: a === last ? null : { from: last, to: a },
      removedEdges,
      removedFaces,
      edges,
      faces,
      corners,
      version: this.version,
    }
  }

  // Independent compact rebuild for comparison.
  collapse(h: number) {
    const { a, b } = this.checkContraction(h)
    const compact = (v: number) => (v > a ? v - 1 : v)
    const vertexMap = Int32Array.from({ length: this.V }, (_, v) => compact(v === a ? b : v))
    const faceMap = new Int32Array(this.F).fill(-1)
    const triangles: number[] = []
    for (let f = 0; f < this.F; f++) {
      const k = this.first[f]!
      const p = vertexMap[this.tail[k]!]!,
        q = vertexMap[this.head(k)]!,
        r = vertexMap[this.tail[this.prev[k]!]!]!
      if (p === q || q === r || p === r) continue
      faceMap[f] = triangles.length / 3
      triangles.push(p, q, r)
    }
    const mesh = new Topology(this.V - 1, Uint32Array.from(triangles))
    check(mesh.chi === this.chi && mesh.boundary.length === this.boundary.length, 'Topology change')
    return { mesh, vertexMap, faceMap, removed: a, survivor: compact(b) }
  }
}
function linkPair(i: number, j: number, a: number, b: number) {
  return (i === a && j === b) || (i === b && j === a)
}

export type Move = { from: number; to: number }
// Fill only holes inside the new live prefix. Sources and destinations
// are disjoint even if several removed slots lie at the end.
function compaction(count: number, removed: number[]) {
  const end = count - removed.length
  const moves: Move[] = []
  for (const to of removed)
    if (to < end) {
      do {
        count--
      } while (removed.includes(count))
      moves.push({ from: count, to })
    }
  return moves
}
