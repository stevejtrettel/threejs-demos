import * as T from 'three-study/webgpu'
import { color, mix, positionLocal, smoothstep, uv } from 'three-study/tsl'
import { surface } from 'kit/math'
import { mapPath, samplePath } from 'kit/paths'
import { gridInk, sheet } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { descend, f, horizon, side, type Pair } from '../core/gradient.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'

const lift = (w: number, [u, v]: Pair) => [u, v, f(w, u, v)] as const
const graphOf = (w: number) => surface(side, side, (u, v) => lift(w, [u, v]))

const p = page({ title: 'One descent, <i>two clocks</i>', about: 'Steepest descent on f = cos u + cos ωv. The flat metric (orange) and the metric of the graph (gold) trace the same curve at different speeds. Drag the starting point in the square.' })
const start = p.input<Pair>('start', [Math.PI/2, Math.PI/2])
const w = p.slider('Frequency ω', { min: .5, max: 2, value: 1, step: .01, format: x => x.toFixed(2) })
const time = p.slider('Time', { min: 0, max: horizon, value: 1, step: .01, format: t => t.toFixed(2) })
const descent = p.step('integrate', [w, start], (w, q) => descend(w, ...q))

const space = await view3d(p, { up: 'z', radius: 3.6, center: [Math.PI, Math.PI, 0], from: [1.2, -4, 5], floor: -2.3 })
const chart = p.plane(side, side, 'Drag the start')
const glaze = new T.MeshPhysicalNodeMaterial({ side: T.DoubleSide, roughness: .45, clearcoat: .4, clearcoatRoughness: .35 })
glaze.colorNode = mix(mix(color('#143882'), color('#8ae4c5'), smoothstep(-2, 2, positionLocal.z)), color('#022e41'), gridInk(uv().mul(16), 1.2).mul(.4))
space.draw([w], w => [Object.assign(sheet(graphOf(w), { samples: [161, 161], material: glaze }), { castShadow: true, receiveShadow: true })])

for (const [metric, ink, width] of [['graph', '#e0a80f', 7], ['flat', '#ff5116', 3]] as const) {
  const path = p.step(metric + ' path', [descent], d => samplePath([0, horizon], d[metric].moving, { segments: 240 }))
  const bead = p.step(metric + ' bead', [descent, time], (d, t) => d[metric].at(t))
  const cord = new T.MeshPhysicalNodeMaterial({ color: ink, roughness: .3 })
  space.draw([w, path], (w, c) => [pathTubes(mapPath(c, q => lift(w, q)), { radius: width/130, material: cord })])
  space.point([w, bead], (w, q) => q && lift(w, q), { color: ink, size: .15, through: true })
  chart.curve([path], c => c, { color: ink, width })
  chart.point([bead], q => q, { color: ink, size: 8 })
  p.readout(metric, [bead], q => q ? q.map(x => x.toFixed(4)).join(', ') : 'left the square')
}
chart.point([start], q => q, { drag: q => start.set(q) })
Object.assign(window, { p, start, w, time, space })
