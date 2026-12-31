import { color, float, materialColor, mix, uv, vec2 } from 'three-study/tsl'
import { curve, type Pair } from 'kit/math'
import { arrows, balls, material, page, palette, sheet, tube } from 'kit/page'
import { gridInk } from 'kit/three'
import {
  curvature,
  CUT,
  family,
  gap,
  normal,
  onward,
  shapes,
  toward,
  waistLength,
  WIDTH,
  type Goal,
} from './model'

const p = page({
  title: 'A catenoid bends into a helicoid',
  about: 'Nothing stretches. The circle around the waist unwinds into a line as long as it was.',
  notes: `
    <p>A soap film between two rings is a catenoid C. A spiral ramp is a helicoid H. Cut the
    catenoid along a line and it bends into the helicoid through the surfaces</p>
    <div class="formula">X = cos θ · C + sin θ · H</div>
    <p>All of them are minimal, and in the same coordinates they all have the same lengths:</p>
    <div class="formula">ds² = cosh² v (du² + dv²)</div>
    <h2>What stays</h2>
    <p>The blue is the Gaussian curvature K = −1/cosh⁴ v. Gauss showed that bending without
    stretching cannot change it, so the color moves with the sheet and never varies.</p>
    <p>The arrow is perpendicular to the sheet. In this family it does not even turn: each point
    keeps its normal, and the sheet around it turns about it by θ.</p>
    <h2>All the way around</h2>
    <p>At 180° every point has gone to the opposite one, X = −C. That is the catenoid again with
    its inside out. Between there and the start is the helicoid that winds the other way.</p>`,
})

const angle = p.slider('Angle', { min: 0, max: 360, value: 38, format: x => `${Math.round(x)}°` })
const goal = p.state('goal', [], (): Goal | null => null)
const bend = p.motion('Bend', angle, [goal], (angle, dt, goal) => {
  const next = onward(angle, dt, goal)
  if (next === goal?.at) bend.stop()
  return next
})
for (const [name, at] of Object.entries(shapes))
  p.button(name, () => {
    bend.stop()
    goal.set(toward(angle.value, at))
    if (angle.value !== at) bend.start()
  })
const spot = p.state('spot', [], (): Pair => [2.1, 0.6])

const X = p.step('sheet', [angle], angle => family((angle * Math.PI) / 180))
p.readout('Length', [X], X => waistLength(X).toFixed(3))
p.readout('Ends apart', [X], X => gap(X).toFixed(3))
p.readout('K', [spot], ([, v]) => curvature(v).toFixed(3).replace('-', '−'))

const space = await p.space({
  radius: 2.9,
  from: [1.5, -4, 2.2],
  caption: 'Blue is the curvature K. Drag the arrow',
})

// Twelve squares around and as many along as keep them square.
const cells = vec2(12, (12 * WIDTH) / CUT)
const painted = material('surface')
const v = uv()
  .y.sub(0.5)
  .mul(2 * WIDTH)
const bent = float(1).div(v.cosh().pow(4))
painted.colorNode = mix(
  mix(materialColor, color(palette.minus), bent.mul(0.85)),
  color(palette.ink),
  gridInk(uv().sub(0.5).mul(cells)).mul(0.35),
)
space.draw('sheet', [X], X => sheet(X, { material: painted, samples: [161, 81] }))

const along = (at: (t: number) => Pair) => (X: ReturnType<typeof family>) =>
  curve([-1, 1], t => X.evaluate(...at(t)))
const edges = [
  along(t => [-CUT, WIDTH * t]),
  along(t => [CUT, WIDTH * t]),
  along(t => [CUT * t, -WIDTH]),
  along(t => [CUT * t, WIDTH]),
]
const waist = along(t => [CUT * t, 0])
space.draw('edges', [X], X => edges.map(edge => tube(edge(X), { radius: 0.014, role: 'outline' })))
space.draw('waist', [X], X => [
  tube(waist(X), { radius: 0.036, role: 'accent', segments: 192 }),
  balls([X.evaluate(-CUT, 0), X.evaluate(CUT, 0)], { radius: 0.08, role: 'accent' }),
])
space.draw('normal', [X, spot], (X, spot) => {
  const at = X.evaluate(...spot)
  return [
    arrows([[at, normal(spot)]], { radius: 0.024, length: 1.1, role: 'second' }),
    balls([at], { radius: 0.08, role: 'second' }),
  ]
})
space.grab(spot, {
  press: pointer => (pointer.hit?.name === 'normal' ? true : null),
  move: (pointer, spot) => pointer.on('sheet')?.chart ?? spot,
})
