import { area, blob, length, pull, shorten, type Loop } from '../core/loop.ts'
import { closest } from '../core/near.ts'
import { page } from './page.ts'
const p = page({ title: 'Shape a curve, then <i>let it go</i>', about: 'Pull the curve anywhere. When you let go it moves by its curvature, and its area falls at exactly 2π per unit of time.' })
const reach = p.slider('Reach', { min: .1, max: 1.5, value: .6 }), flow = p.choice('Flow', ['On', 'Off'] as const)
const loop = p.state('curve', [], { start: (): Loop => blob(), step: (x, dt) => { for (let i = 0; i < 4; i++) x = shorten(x, dt/60); return x }, undo: 50, save: x => [...x], load: d => Float64Array.from(d) })
p.step('flow', [flow], f => { loop.playing = f === 'On' })
const sheet = p.plane([-2.4, 2.4], [-1.9, 1.9], 'Drag the curve'), points = (x: Loop) => Array.from({ length: x.length/2 }, (_, i) => [x[2*i]!, x[2*i + 1]!] as const)
sheet.show([loop], x => `<path d="M${points(x).map(q => sheet.at(q).map(c => c.toFixed(2)).join(' ')).join('L')}Z" style="fill:#2f8c8a22;stroke:#2f8c8a;stroke-width:3.5"/>`)
sheet.grab(loop, [reach], { press: (at, x, reach) => { const i = closest(points(x), at, .2); return i === null ? null : pull(x, i, reach) }, // the grip is how much each point follows
  move: (at, x, follow, from) => { const [a, b] = from ?? at; return x.map((c, i) => c + follow[i >> 1]!*(i%2 ? at[1] - b : at[0] - a)) } })
p.button('Undo', () => loop.undo()); p.button('New curve', () => loop.restart()); p.readout('Area', [loop], x => area(x).toFixed(4)); p.readout('Length', [loop], x => length(x).toFixed(3))
Object.assign(window, { p, loop, reach, flow })
