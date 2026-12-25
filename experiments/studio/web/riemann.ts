import * as T from 'three-study/webgpu'
import { surface } from 'kit/math'
import { sheet } from 'kit/three'
import { boxes } from './marks.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'
const p = page({ title: 'Volume by <i>boxes</i>', about: 'Type a function. Refine the grid and watch the sum settle. Red boxes count as negative volume.' })
const f = p.formula('f(x, y) =', 'cos(x) cos(y) + 0.3x', ['x', 'y']), n = p.slider('Boxes per side', { min: 1, max: 80, value: 10, step: 1, format: String })
const I = [-2, 2] as const
const sum = (f: (x: number, y: number) => number, n: number) => { const h = 4/n, cells = Array.from({ length: n*n }, (_, k) => { const x = -2 + h*(k%n + .5), y = -2 + h*(Math.floor(k/n) + .5); return { x, y, z: f(x, y) } }); return { h, cells, total: cells.reduce((s, c) => s + c.z*h*h, 0) } }
const bars = p.step('sum', [f, n], sum), fine = p.step('fine sum', [f], f => sum(f, 400).total)
const space = await view3d(p, { up: 'z', radius: 2.6, from: [2.4, -4, 2.8] })
const block = new T.MeshPhysicalNodeMaterial({ color: '#fff', roughness: .45, clearcoat: .3 }), glass = new T.MeshPhysicalNodeMaterial({ color: '#8fc6d8', transparent: true, opacity: .35, roughness: .2, side: T.DoubleSide, depthWrite: false })
space.draw([bars], b => [boxes(b.cells.map(({ x, y, z }) => ({ lo: [x - b.h/2, y - b.h/2, 0], hi: [x + b.h/2, y + b.h/2, z], color: z < 0 ? '#c8452c' : '#3e938f' })), block)])
space.draw([f], f => [sheet(surface(I, I, (x, y) => [x, y, f(x, y)]), { samples: [81, 81], material: glass })])
p.readout('Sum', [bars], b => b.total.toFixed(5)); p.readout('400 per side', [fine], v => v.toFixed(5))
Object.assign(window, { p, f, n, space })
