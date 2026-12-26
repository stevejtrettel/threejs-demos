import { solve } from '../clebsch/model.ts'
import { connectivity, type MeshConnectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import type { Mesh } from '../ddg/mesh.ts'
import { chart, defaults } from './model.ts'
export type Settings = { centers: [number, number]; radius: number; disk: boolean }
export type Base = ReturnType<typeof defaults> & { mesh: Mesh }
export type Pair = [ReturnType<typeof chart>, ReturnType<typeof chart>]
let C: MeshConnectivity
self.onmessage = ({ data }: MessageEvent<Settings | { gyroid: boolean }>) => {
  try {
    if ('gyroid' in data) {
      const { x, faces } = data.gyroid ? solve(5, 0.05) : solve(4, 0.04)
      C = connectivity(triangleMesh({ x, faces }))
      self.postMessage({ mesh: { x, faces }, ...defaults(C, data.gyroid) })
    } else self.postMessage(data.centers.map((i) => chart(C, i, data.radius, data.disk)))
  } catch (e) {
    self.postMessage(String(e))
  }
}
