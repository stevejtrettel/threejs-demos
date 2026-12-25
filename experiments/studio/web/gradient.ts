import * as T from 'three-study/webgpu'
import { color, mix, positionLocal, smoothstep, uv } from 'three-study/tsl'
import { surface } from 'kit/math'
import { mapPath, samplePath } from 'kit/paths'
import { gridInk, sheet } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { descend, f, horizon, side, type Pair } from '../core/gradient.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'

// The mathematics (the flow itself is in core/gradient.ts)
const lift = (w: number, [u, v]: Pair) => [u - Math.PI, v - Math.PI, f(w, u, v)] as const   // centred for the camera
const graphOf = (w: number) => surface(side, side, (u, v) => lift(w, [u, v]))
type Descent = ReturnType<typeof descend>
const trace = (d: Descent['flat']) => samplePath([0, horizon], d.moving, { segments: 240 })
const traces = (d: Descent) => ({ flat: trace(d.flat), graph: trace(d.graph) })
const beadsAt = (d: Descent, t: number) => ({ flat: d.flat.at(t), graph: d.graph.at(t) })
const dot = ([u, v]: Pair, r: number) => samplePath([0, 2*Math.PI], t => [u + r*Math.cos(t), v + r*Math.sin(t)], { closed: true })

// The demo
const ink = { flat: '#ff5116', graph: '#f2c230' }
const p = page({ title: 'One descent, <i>two clocks</i>',
  about: `Steepest descent on f = cos u + cos ωv. The <b style="color:${ink.flat}">flat metric</b> and the <b style="color:#a67c00">metric of the graph</b> give the same curve at different speeds.` })
const u = p.slider('Start u', { min: 0, max: 2*Math.PI, value: Math.PI/2 })
const v = p.slider('Start v', { min: 0, max: 2*Math.PI, value: Math.PI/2 })
const w = p.slider('Frequency ω', { min: .5, max: 2, value: 1, step: .01, format: x => x.toFixed(2) })
const time = p.slider('Time', { min: 0, max: horizon, value: 1, step: .01, format: t => t.toFixed(2) })
const X = p.step('surface', [w], graphOf)
const descent = p.step('integrate', [w, u, v], descend)
const curves = p.step('trace', [descent], traces)
const beads = p.step('beads', [descent, time], beadsAt)

const space = await view3d(p, { up: 'z', radius: 3.6, floor: -2.3, caption: 'The graph z = f. Drag to orbit' })
const chart = p.plane(side, side, 'The same paths in the (u, v) square')

const glaze = new T.MeshPhysicalNodeMaterial({ side: T.DoubleSide, roughness: .45, clearcoat: .4, clearcoatRoughness: .35 })
glaze.colorNode = mix(mix(color('#143882'), color('#8ae4c5'), smoothstep(-2, 2, positionLocal.z)), color('#022e41'), gridInk(uv().mul(16), 1.2).mul(.4))
const cord = (c: string) => new T.MeshPhysicalNodeMaterial({ color: c, roughness: .3, clearcoat: .5 })
const paint = { flat: cord(ink.flat), graph: cord(ink.graph) }
const ball = new T.SphereGeometry(1, 32, 16)
const balls = { flat: new T.Mesh(ball, paint.flat), graph: new T.Mesh(ball, paint.graph) }
balls.flat.scale.setScalar(.15); balls.graph.scale.setScalar(.17)
balls.flat.castShadow = balls.graph.castShadow = true
space.scene.add(balls.flat, balls.graph)
// The page frees only what space.draw returns.
p.onDispose(() => [ball, glaze, paint.flat, paint.graph].forEach(x => x.dispose()))

space.draw([X], X => {
  const s = sheet(X, { samples: [161, 161], material: glaze })
  s.castShadow = s.receiveShadow = true
  return [s]
})
// The curves coincide. The thin flat tube continues past the end of the thick one.
space.draw([w, curves], (w, c) => [
  pathTubes(mapPath(c.flat, q => lift(w, q)), { radius: .035, material: paint.flat }),
  pathTubes(mapPath(c.graph, q => lift(w, q)), { radius: .06, material: paint.graph }),
])
p.step('move beads', [w, beads], (w, b) => {
  for (const k of ['flat', 'graph'] as const) {
    const q = b[k]
    balls[k].visible = q !== null
    if (q) balls[k].position.set(...lift(w, q))
  }
})

const style = document.createElement('style')
style.textContent = `svg .graph{stroke:${ink.graph};stroke-width:7}svg .flat{stroke:${ink.flat};stroke-width:2.5}
svg .graphBead{fill:${ink.graph}}svg .flatBead{fill:${ink.flat}}`
p.root.append(style)
// One draw per plane: a second would erase the first.
chart.draw([curves, beads], (c, b) => ({
  graph: c.graph, flat: c.flat,
  graphBead: b.graph ? dot(b.graph, .11) : [], flatBead: b.flat ? dot(b.flat, .09) : [],
}))
const show = (q: Pair | null) => q ? q.map(x => x.toFixed(4)).join(', ') : 'left the square'
p.readout('Flat', [beads], b => show(b.flat))
p.readout('Graph', [beads], b => show(b.graph))
Object.assign(window, { p, u, v, w, time, space })
if (import.meta.hot) import.meta.hot.dispose(() => p.dispose())
