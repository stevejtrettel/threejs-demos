import { Topology, edge, twin } from './topology.ts'
import { length } from '../ddg/mesh.ts'
import type { Vector } from '../laplacian/grid.ts'

// A vertex signal and a directed flux use different indexing. Orient
// each scalar 1-cochain by the even halfedge of its pair.
export function d0(m: Topology, u: Vector) {
  if (u.length !== m.V) throw Error('Expected a vertex field')
  return Float64Array.from({ length: m.E }, (_, e) => u[m.head(2 * e)]! - u[m.tail[2 * e]!]!)
}
export function d1(m: Topology, w: Vector) {
  if (w.length !== m.E) throw Error('Expected an edge field')
  const y = new Float64Array(m.F)
  for (let f = 0; f < m.F; f++) {
    let h = m.first[f]!
    for (let k = 0; k < 3; k++) {
      y[f] = y[f]! + (h & 1 ? -1 : 1) * w[edge(h)]!
      h = m.next[h]!
    }
  }
  return y
}

export function distances(m: Topology, x: Vector) {
  if (x.length !== 3 * m.V) throw Error('Expected one position per vertex')
  return Float64Array.from({ length: m.E }, (_, i) => length(x, m.tail[2 * i]!, m.tail[2 * i + 1]!))
}

// This assembly needs only intrinsic lengths. It can feed the paired
// edge product directly without allocating a sparse adjacency.
export function cotangents(m: Topology, lengths: Vector) {
  if (lengths.length !== m.E || !lengths.every(l => Number.isFinite(l) && l > 0))
    throw Error('Invalid lengths')
  const weights = new Float64Array(m.E),
    mass = new Float64Array(m.V)
  for (let f = 0; f < m.F; f++) {
    const h = m.first[f]!,
      n = m.next[h]!,
      p = m.prev[h]!
    const a = lengths[edge(h)]!,
      b = lengths[edge(n)]!,
      c = lengths[edge(p)]!
    const s = (a + b + c) / 2
    const area = Math.sqrt(s * (s - a) * (s - b) * (s - c))
    if (!(area > 0 && Number.isFinite(area))) throw Error('Triangle inequality failed')
    let k = h
    for (let i = 0; i < 3; i++) {
      const e = edge(k),
        v = m.tail[k]!
      weights[e] = weights[e]! + (a * a + b * b + c * c - 2 * lengths[e]! ** 2) / (8 * area)
      mass[v] = mass[v]! + area / 3
      k = m.next[k]!
    }
  }
  return { weights, mass }
}

// Sparse pattern is reusable across metrics until a connectivity edit.
export function adjacency(m: Topology) {
  const version = m.version
  const row = new Uint32Array(m.V + 1),
    col = new Uint32Array(m.H),
    edges = new Uint32Array(m.H)
  let j = 0
  for (let i = 0; i < m.V; i++) {
    row[i] = j
    let h = m.outgoing[i]!
    do {
      col[j] = m.head(h)
      edges[j++] = edge(h)
      h = m.rotate(h)
    } while (h !== m.outgoing[i])
  }
  row[m.V] = j
  function fresh() {
    if (version !== m.version) throw Error('Stale adjacency after topology edit')
  }
  function metric(lengths: Vector) {
    fresh()
    const { weights, mass } = cotangents(m, lengths)
    const entry = new Float64Array(edges.length)
    for (let k = 0; k < edges.length; k++) entry[k] = weights[edges[k]!]!
    function apply(x: Vector, y: Vector) {
      fresh()
      if (x.length !== m.V || y.length !== m.V || x === y)
        throw Error('Expected distinct vertex fields')
      for (let i = 0; i < m.V; i++) {
        let d = 0
        for (let k = row[i]!; k < row[i + 1]!; k++) d += entry[k]! * (x[i]! - x[col[k]!]!)
        y[i] = d
      }
    }
    return { weights, mass, apply }
  }
  return { row, col, edges, metric }
}

// Direct circulation for comparing the cost of repeated stencil products.
export function circulate(m: Topology, weights: Vector, x: Vector, y: Vector) {
  checkProduct(m, weights, x, y)
  for (let i = 0; i < m.V; i++) {
    let h = m.outgoing[i]!,
      d = 0
    do {
      d += weights[edge(h)]! * (x[i]! - x[m.tail[twin(h)]!]!)
      h = m.rotate(h)
    } while (h !== m.outgoing[i])
    y[i] = d
  }
}

// The paired tails already form a contiguous undirected edge list.
// Each contribution updates two rows. This is convenient on one CPU.
export function scatter(m: Topology, weights: Vector, x: Vector, y: Vector) {
  checkProduct(m, weights, x, y)
  y.fill(0)
  for (let e = 0; e < m.E; e++) {
    const a = m.tail[2 * e]!,
      b = m.tail[2 * e + 1]!
    const d = weights[e]! * (x[a]! - x[b]!)
    y[a] = y[a]! + d
    y[b] = y[b]! - d
  }
}

function checkProduct(m: Topology, weights: Vector, x: Vector, y: Vector) {
  if (weights.length !== m.E || x.length !== m.V || y.length !== m.V || x === y)
    throw Error('Invalid edge product buffers')
}
