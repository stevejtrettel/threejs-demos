import { samplePath } from 'kit/paths'
import { move, permutation, start, type C } from '../core/roots.ts'
import { page } from './page.ts'
const p = page({ title: 'Swap the <i>roots</i>', about: 'The three roots z of z³ − 3z = w follow w continuously. Drag w around a cross and back to the centre. The roots change places.' })
const roots = p.state('roots', [], { start, save: r => r.trail, load: (path: C[]) => path.slice(1).reduce(move, start()) })
const ink = ['#df5336', '#087d79', '#3a62bc'], stroke = (q: readonly C[]) => q.length < 2 ? [] : samplePath([0, q.length - 1], t => q[Math.round(t)]!, { segments: q.length - 1 })
const W = p.plane([-4, 4], [-4, 4], 'w: drag the black point'), Z = p.plane([-3, 3], [-3, 3], 'z: the roots')
W.curve([roots], r => stroke(r.trail), { color: '#8a949b', width: 2 })
for (const c of [-2, 2]) W.point([], () => [c, 0], { color: '#d9a520', size: 6 })
W.point([roots], r => r.w, { size: 8 })
ink.forEach((color, i) => { Z.curve([roots], r => stroke(r.tracks[i]!), { color }); Z.point([roots], r => { const [x, y] = r.at[i]!.value; return [x!, y!] }, { color, size: 8 }) })
W.grab(roots, [], { press: (q, r) => Math.hypot(q[0] - r.w[0], q[1] - r.w[1]) < .4 ? true : null, move: (q, r) => move(r, Math.hypot(...q) < .12 ? [0, 0] : q) })
p.readout('Order', [roots], r => r.w[0] || r.w[1] ? 'return to 0' : permutation(r).map((j, i) => 'ABC'[i] + '→' + 'ABC'[j]).join('  '))
p.button('Start over', () => roots.restart())
Object.assign(window, { p, roots })
