import * as T from 'three-study/webgpu'
import { mix, select, frontFacing, color, uv, vec2 } from 'three-study/tsl'
import { lift } from 'kit/math'
import { tangent } from 'kit/math/functions'
import { geodesicProblem, requireComplete, solve } from 'kit/math/problems'
import { samplePath } from 'kit/paths'
import { gridInk, tube } from 'kit/three'
import { D, geometry, immersion, method, start } from '../../../demos/associate-geodesic/model.ts'
import { extent } from '../../../demos/associate-family/model.ts'
import { movingSheet } from '../../../demos/associate-family/moving-sheet.ts'
import { page } from './page.ts'
import { view3d } from './view.ts'

const natural = geometry(0, 1)      // the metric does not depend on the bend
const metric = (angle: number, stretch: number) => stretch === 1 ? natural : geometry(angle, stretch)
const launch = (g: typeof natural, dv: number) => requireComplete(solve(
  geodesicProblem(g.connection, { initial: tangent(start, [3, dv]), time: [0, 1] }), method)).curve

const p = page({ title: 'Bending a <i>geodesic</i>', about: 'Bend a catenoid into a helicoid. At natural height the metric is fixed and the same geodesic travels with the sheet.' })
const angle = p.slider('Bend', { min: 0, max: Math.PI/2, value: Math.PI/6, format: a => Math.round(a*180/Math.PI) + '°' })
const dv = p.slider('Launch', { min: -.32, max: .32, value: .26 })
const stretch = p.choice('Height', [1, 1.4])
const g = p.step('metric', [angle, stretch], metric)
const ray = p.step('geodesic', [g, dv], launch)
const X = p.step('surface', [angle, stretch], immersion)
const path = p.step('lift', [X, ray], (X, c) => lift(X, c))

const space = await view3d(p, { up: 'z', radius: 2.6, from: [9, 3, 4] })
const paper = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: .75 })
paper.colorNode = mix(select(frontFacing, color('#297e81'), color('#89ccc0')), color('#f5ffff'), gridInk(uv().mul(vec2(24, 12)), 1).mul(.36))
const cord = new T.MeshStandardNodeMaterial({ color: '#ff531c', roughness: .5 })
// Built once and updated in place.
const sheet = movingSheet(D, paper, [161, 81])
const trace = tube(lift(X.value, ray.value), { material: cord, radius: .042, segments: 128 })
space.scene.add(sheet.patch, trace)
p.step('bend sheet', [angle, stretch], (a, s) => { sheet.update(a); sheet.patch.scale.z = s })
p.step('move tube', [path], c => trace.update(c))

p.plane([-Math.PI, Math.PI], [-extent, extent], 'In the chart').draw([ray], c => ({ contour: samplePath([0, 1], t => c.at(t).point) }))
p.readout('Solves', [ray], () => p.nodes.find(n => n.label === 'geodesic')!.runs)
Object.assign(window, { p, angle, dv, stretch, space })
