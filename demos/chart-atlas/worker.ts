import { solve } from '../clebsch/model.ts'
import { Topology } from '../half-edge/topology.ts'
import type { Mesh } from '../ddg/mesh.ts'
import { chart, defaults } from './model.ts'
export type Settings = { centers: [number, number]; radius: number; disk: boolean }
export type Base = ReturnType<typeof defaults> & { mesh: Mesh }
export type Pair = [ReturnType<typeof chart>, ReturnType<typeof chart>]
let mesh: Mesh, top: Topology
self.onmessage = ({ data }: MessageEvent<Settings | { gyroid: boolean }>) => {
  try {
    if ('gyroid' in data) {
      const { x, faces } = data.gyroid ? solve(5, 0.05) : solve(4, 0.04)
      mesh = { x, faces }
      top = new Topology(x.length / 3, faces)
      self.postMessage({ mesh, ...defaults(mesh, top, data.gyroid) })
    } else self.postMessage(data.centers.map((i) => chart(mesh, top, i, data.radius, data.disk)))
  } catch (e) {
    self.postMessage(String(e))
  }
}
