import * as T from 'three-study/webgpu'
import { color, mix, positionLocal, smoothstep, uv } from 'three-study/tsl'
import { mapPath } from 'kit/paths'
import { gridInk, sheet } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { X, f } from './fan.model.ts'
import type { tasks } from './fan.tasks.ts'
import { background, page } from './page.ts'
import { view3d } from './view.ts'

const p = page({ title: 'A geodesic <i>fan</i>', about: 'Rays leave one point at equal length. Drag the point. Add a ray and only that ray is solved.' })
const start = p.input<readonly [number, number]>('start', [-.9, -.5])
const count = p.slider('Rays', { min: 1, max: 96, value: 48, step: 1, format: String }), length = p.slider('Length', { min: .2, max: 4, value: 2.6 })
const angles = p.step('angles', [count], n => Array.from({ length: n }, (_, i) => 2*Math.PI*((i*.6180339887) % 1)))   // new rays never move old ones
const work = background<typeof tasks>(() => new Worker(new URL('./fan.tasks.ts', import.meta.url), { type: 'module' }))
const fan = p.eachTask('fan', angles, [start, length], work, 'ray')

const space = await view3d(p, { up: 'z', radius: 2, floor: -.9 }), chart = p.plane([-2, 2], [-2, 2], 'Drag the point')
const glaze = new T.MeshPhysicalNodeMaterial({ side: T.DoubleSide, roughness: .5, clearcoat: .3 })
glaze.colorNode = mix(mix(color('#452184'), color('#8ad1ed'), smoothstep(-.6, .6, positionLocal.z)), color('#201150'), gridInk(uv().mul(16), 1.1).mul(.35))
const cord = new T.MeshPhysicalNodeMaterial({ color: '#ff981c', roughness: .3 })
space.draw([], () => [Object.assign(sheet(X, { samples: [161, 161], material: glaze }), { castShadow: true, receiveShadow: true })])
space.drawEach(fan, [], m => pathTubes(mapPath(m.value, ([u, v]) => [u, v, f(u, v)]), { radius: .014, sides: 8, material: cord }))
chart.curve([fan], f => f.map(m => m.value), { color: '#d97a08', width: 1.5 })
chart.point([start], q => q, { drag: q => start.set(q) })
p.readout('Solved', [fan, count], (f, n) => `${f.length} / ${n}`)
Object.assign(window, { p, start, count, length, fan, space })
