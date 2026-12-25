import { energy, law, step, type Pt } from '../core/coupled.ts'
import { closest } from '../core/near.ts'
import { page } from './page.ts'
const p = page({ title: 'Two oscillators, <i>one point</i>', about: 'Two balls on two rails are the same thing as one ball in a valley. Take hold in either picture and throw.' })
const eps = p.slider('Coupling', { min: 0, max: .5, value: .15, step: .01, format: x => x.toFixed(2) }), rule = p.step('law', [eps], e => law(e))
const s = p.state('state', [rule], { start: (): Pt => ({ x: 1.6, y: 0, vx: 0, vy: 0 }), carry: old => old, step, fling: t => { const a = t[0]!, b = t.at(-1)!, d = b.time - a.time || 1; return { ...b.state, vx: (b.state.x - a.state.x)/d, vy: (b.state.y - a.state.y)/d } } })
const rails = p.plane([-3.4, 3.4], [-2, 2], 'On the rails'), well = p.plane([-3.4, 3.4], [-3, 3], 'In the valley'), rail = { x: .9, y: -.9 }
rails.show([s, eps], (s, e) => { const L = (a: readonly [number, number], b: readonly [number, number], w: number, c: string) => { const [x, y] = rails.at(a), [u, v] = rails.at(b); return `<path d="M${x} ${y}L${u} ${v}" style="stroke:${c};stroke-width:${w}"/>` }, B = (a: readonly [number, number]) => { const [x, y] = rails.at(a); return `<circle cx="${x}" cy="${y}" r="10" fill="#7a1f2c"/>` }
  return L([-3.2, rail.x], [3.2, rail.x], 2, '#8fa3b5') + L([-3.2, rail.y], [3.2, rail.y], 2, '#8fa3b5') + L([s.x, rail.x], [s.y, rail.y], 1 + 12*e, '#8a8a8a99') + B([s.x, rail.x]) + B([s.y, rail.y]) })
well.shade([rule], l => (x, y) => { const v = l.V(x, y), d = Math.abs(v*2 - Math.round(v*2)), t = Math.max(0, Math.min(1, v/9)), k = d < .05 ? .8 : 1; return [k*(247 - 90*t), k*(243 - 70*t), k*(233 - 30*t)] }, 260)
let trail: (readonly [number, number])[] = []; s.onChange((q, fresh) => { if (fresh) trail = []; trail.push([q.x, q.y]); if (trail.length > 900) trail.shift() })
well.show([s], q => `<path d="M${trail.map(t => well.at(t).map(c => c.toFixed(1)).join(' ')).join('L')}" style="stroke:#2f8c8a;stroke-width:1.6"/><circle cx="${well.at([q.x, q.y])[0]}" cy="${well.at([q.x, q.y])[1]}" r="9" fill="#7a1f2c"/>`)
well.grab(s, [], { move: ([x, y]) => ({ x, y, vx: 0, vy: 0 }) })
rails.grab(s, [], { press: (at, s) => { const i = closest([[s.x, rail.x], [s.y, rail.y]], at, .4); return i === null ? null : i ? 'y' as const : 'x' as const }, move: ([x], s, ball) => ({ ...s, vx: 0, vy: 0, [ball]: x }) })
p.readout('Energy', [s, rule], (s, l) => energy(s, l).toFixed(5))
Object.assign(window, { p, s, eps })
