import { samplePath } from 'kit/paths'
import { act, disk, tiles, triangle, type C } from '../core/tiling.ts'
import { page } from './page.ts'
const p = page({ title: 'Triangle <i>mirrors</i>', about: 'Reflect one hyperbolic triangle in its own sides, again and again.' })
const kind = p.choice('Triangle', ['2,3,7', '2,3,8', '2,4,5', '2,5,5', '3,3,4', '2,3,13'] as const), limit = p.slider('Tiles', { min: 1, max: 3000, value: 1500, step: 1, format: String })
const base = p.step('triangle', [kind], k => triangle(k.split(',').map(Number))), all = p.step('tiles', [base, limit], tiles)
const looks = p.step('polygons', [base, all], (b, all) => all.map(t => ({ points: b.edge.map(z => act(t, z)), fill: t.depth === 0 ? '#e87a30' : t.odd ? `hsl(8 55% ${46 + Math.min(40, 2*t.depth)}%)` : `hsl(204 45% ${38 + Math.min(48, 2*t.depth)}%)` })))
const D = p.plane([-1.02, 1.02], [-1.02, 1.02], 'Poincaré disk'), H = p.plane([-2.5, 2.5], [0, 5], 'Upper half-plane')
D.shapes([looks], l => l.map(t => ({ ...t, points: t.points.map(disk) })), { edge: '#fff8', width: .4 })
D.curve([], () => samplePath([0, 2*Math.PI], t => [Math.cos(t), Math.sin(t)] as C, { closed: true }), { width: 1.2 })
H.shapes([looks], l => l.filter(t => t.points.some(([x, y]) => Math.abs(x) < 2.6 && y > .02 && y < 5.2)), { edge: '#fff8', width: .4 })
p.readout('Drawn', [all], a => a.length)
Object.assign(window, { p, kind, limit, looks })
