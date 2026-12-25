import { serve } from '../core/tasks.ts'
import { samplePath } from 'kit/paths'
import { metric, D } from './fan.model.ts'
export const tasks = serve({
  /** A path crosses to the page as samples. Evaluators are functions and cannot. */
  ray(angle: number, at: readonly [number, number], length: number) {
    const r = metric.geodesic([at[0], at[1]], angle, length, { bounds: D })
    return samplePath([0, r.length], s => { const [u, v] = r.curve.at(s).point; return [u!, v!] as const }, { segments: 160 })
  },
})
