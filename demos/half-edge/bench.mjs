// node demos/half-edge/bench.mjs
import { sphere } from '../ddg/mesh.ts'
import { Topology } from './topology.ts'
import { adjacency, distances, circulate, scatter } from './operators.ts'
import { HalfEdgeMesh } from '../../src/math/mesh/HalfEdgeMesh.ts'
function time(run, count = 1) {
  const start = performance.now()
  for (let j = 0; j < count; j++) run()
  return (performance.now() - start) / count
}
function median(fn, count = 1) {
  time(fn, count)
  return Array.from({ length: 5 }, () => time(fn, count)).sort((a, b) => a - b)[2]
}
for (const level of [4, 5, 6]) {
  const { x, faces } = sphere(level),
    n = x.length / 3
  const soup = Array.from({ length: faces.length / 3 }, (_, f) => [
    faces[3 * f],
    faces[3 * f + 1],
    faces[3 * f + 2],
  ])
  const packed = () => new Topology(n, faces)
  const m = packed(),
    a = adjacency(m),
    lengths = distances(m, x),
    metric = a.metric(lengths)
  const signal = Float64Array.from({ length: n }, (_, i) => Math.cos(i)),
    out = signal.slice()
  const count = Math.ceil(500000 / n)
  const direct = () => circulate(m, metric.weights, signal, out)
  const pairs = () => scatter(m, metric.weights, signal, out)
  const csr = () => metric.apply(signal, out)
  direct()
  const reference = out.slice()
  pairs()
  if (!out.every((v, i) => Math.abs(v - reference[i]) < 1e-12)) throw Error('Edge product mismatch')
  csr()
  if (!out.every((v, i) => Math.abs(v - reference[i]) < 1e-12)) throw Error('Product mismatch')
  console.log({
    vertices: n,
    indexBytes: faces.byteLength,
    packedBytes: m.bytes,
    patternBytes: a.row.byteLength + a.col.byteLength + a.edges.byteLength,
    objectBuildMs: median(() => HalfEdgeMesh.fromSoup(n, soup)),
    packedBuildMs: median(packed),
    patternMs: median(() => adjacency(m)),
    metricMs: median(() => a.metric(lengths)),
    directMs: median(direct, count),
    scatterMs: median(pairs, count),
    csrMs: median(csr, count),
  })
}
