// node demos/half-edge/contract-bench.mjs
import { sphere } from '../ddg/mesh.ts'
import { Topology } from './topology.ts'
for (const level of [3, 4, 5]) {
  const { x, faces } = sphere(level)
  const local = [],
    reference = []
  for (let i = 0; i < 111; i++) {
    // The reference leaves the input unchanged, so the local edit sees
    // the very same oriented edge. Exclude initial setup and final audit.
    const m = new Topology(x.length / 3, faces)
    const h = (i * 1543) % m.H
    const start = performance.now()
    const ref = m.collapse(h)
    const middle = performance.now()
    m.contract(h)
    const end = performance.now()
    if (i >= 10) {
      reference.push((middle - start) * 1000)
      local.push((end - middle) * 1000)
    }
    m.validate()
    if (ref.mesh.V !== m.V || ref.mesh.F !== m.F) throw Error('Wrong size')
  }
  const median = (a) => a.sort((a, b) => a - b)[50]
  console.log({
    vertices: x.length / 3,
    localMicroseconds: median(local),
    rebuildMicroseconds: median(reference),
  })
}
