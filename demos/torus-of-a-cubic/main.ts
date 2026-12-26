import * as T from 'three-study/webgpu'
import { mix, uv, vec2 } from 'three-study/tsl'
import { EvaluationError } from 'kit/math'
import { complex, type Complex } from 'kit/math/complex'
import type { Weierstrass } from 'kit/math/lattices'
import { curve, figure, points, region, type Pair } from 'kit/figure'
import { gridInk, sheet } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { curveOf, cycle, line, picture, SIDE, threePoints, torus } from './model.ts'
import './style.css'

const page = lab({
  title: 'The torus of a <em>cubic</em>',
  description:
    'The complex points of a cubic curve form a torus. Weierstrass’s ℘ wraps the plane around it, and points that add to 0 lie on a line.',
  sidebar:
    tabs('line', 'Line through the points', ['Hidden', 'Shown']) +
    '<section><div id="periods"></div><div id="lattice" class="graph"></div></section>',
  controls:
    slider('a', 'a', -3, 3, -1, 0.02) +
    slider('b', 'b', -3, 3, 0.2, 0.02) +
    slider('turn', 'Turn', 0, 360, 40),
  hint: '',
  math: `<h2>A cubic curve is a torus</h2>
  <p>The curve is y² = x³ + ax + b, with x and y complex, and one more point at infinity. A lattice Λ in the plane belongs to it. The map z ↦ (℘(z), ½℘′(z)) wraps the plane around the curve and has the same value at z and at z + ω for every ω in Λ. So the curve is the torus ℂ/Λ.</p>
  <p>The orange and blue lines on the torus run along the two sides of the parallelogram. The white point at the corners of the parallelogram goes to the point at infinity.</p>
  <p>Drag the points P and Q. The third point is R = −P − Q. The three always lie on one complex line, and this is the group law of the curve. The line is a sphere, and the picture shows it as an ellipsoid. When P and Q meet, the line is a tangent.</p>
  <p><b>How the picture is made.</b> The curve lies in the complex projective plane. A point of that plane is a unit vector v up to phase, and the matrix vv* determines it. The picture keeps three real numbers of the matrix. Seen from above they are the weights |v₁|², |v₂|², |v₃|² on the corners of a triangle. The torus has no self-crossings in the projective plane. The ones here come from the projection. <b>Turn</b> moves the projective plane before the picture is taken, by a rotation that carries the corners of the triangle to each other.</p>
  <p>When 4a³ + 27b² = 0 the curve has a double point and is no longer a torus. The picture then stays at the last curve that had one.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [0, 5.4, 7], floor: -2.4 })

const colors = { first: '#f0764f', second: '#3aa3c2', P: '#ffd166', Q: '#7bd389', R: '#e86a9b' }

// The state. P and Q are coordinates in the lattice, so they stay on the torus when it changes.
let E: Weierstrass = curveOf(page.value('a'), page.value('b'))
let P: Pair = [0.2, 0.32]
let Q: Pair = [0.66, 0.14]
let problem = ''

const turned = () => cycle((page.value('turn') * Math.PI) / 180)
let surface = torus(E)

const CELLS = 12
const material = new T.MeshPhysicalNodeMaterial({
  roughness: 0.38,
  clearcoat: 0.5,
  side: T.DoubleSide,
})
const along = gridInk(vec2(uv().y, uv().y).mul(CELLS), 2.2)
const across = gridInk(vec2(uv().x, uv().x).mul(CELLS), 2.2)
const paper = new T.Color('#e9e2d3')
material.colorNode = mix(
  mix(paper, new T.Color(colors.first), along),
  new T.Color(colors.second),
  across,
)
const mesh = sheet(surface(turned()), { samples: [SIDE + 1, SIDE + 1], material })
mesh.castShadow = mesh.receiveShadow = true

const lineMaterial = new T.MeshPhysicalNodeMaterial({
  color: '#9fb7ff',
  transparent: true,
  opacity: 0.32,
  roughness: 0.2,
  side: T.DoubleSide,
  depthWrite: false,
})
const sphere = sheet(line(E, E.lattice.at(...P), E.lattice.at(...Q))(turned()), {
  samples: [33, 49],
  material: lineMaterial,
})
sphere.visible = false

// The coordinate points [1:0:0], [0:1:0] and [0:0:1] when nothing is turned.
const corners = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 0],
].map(
  ([x, y, w]) => new T.Vector3(...picture(cycle(0)).place([complex(x!), complex(y!), complex(w!)])),
)
const triangle = new T.Line(
  new T.BufferGeometry().setFromPoints(corners),
  new T.LineBasicMaterial({ color: '#8795a1' }),
)
const ball = new T.SphereGeometry(0.11, 32, 20)
const balls = ['#ffffff', colors.P, colors.Q, colors.R].map(color => {
  const solid = new T.Mesh(
    ball,
    new T.MeshPhysicalNodeMaterial({ color, roughness: 0.3, clearcoat: 1 }),
  )
  solid.castShadow = true
  // A point behind the surface still shows faintly.
  const ghost = new T.Mesh(
    ball,
    new T.MeshBasicNodeMaterial({
      color,
      transparent: true,
      opacity: 0.4,
      depthTest: false,
      depthWrite: false,
    }),
  )
  ghost.renderOrder = 2
  solid.add(ghost)
  return solid
})
stage.scene.add(mesh, sphere, triangle, ...balls)

const plane = figure(page.el('lattice'), {
  x: [-1, 1],
  y: [-1, 1],
  equal: true,
  zoom: false,
  title: 'The lattice and three points that add to 0',
  look: { background: { color: 'transparent' }, label: { color: 'var(--text)' } },
})

const pair = (z: Complex): Pair => [z.re, z.im]

function drawPlane() {
  const L = E.lattice
  const [w1, w2] = L.periods
  const corner = L.at(1, 1)
  const middle = corner.div(2)
  const reach = 0.62 * Math.max(corner.abs(), w1.sub(w2).abs())
  plane.setView({
    x: [middle.re - reach, middle.re + reach],
    y: [middle.im - reach, middle.im + reach],
  })
  const rest = L.mod(
    L.at(...P)
      .add(L.at(...Q))
      .neg(),
  )
  plane.draw([
    points(L.pointsWithin(3 * reach + middle.abs()).map(pair), { color: 'var(--muted)', size: 4 }),
    region([[0, 0], pair(w1), pair(corner), pair(w2)], { color: 'var(--muted)', fill: 0.14 }),
    curve([[0, 0], pair(w1)], { color: colors.first, width: 3 }),
    curve([[0, 0], pair(w2)], { color: colors.second, width: 3 }),
    points([[0, 0]], { color: 'var(--text)', size: 9 }),
    points([pair(L.at(...P))], { color: colors.P, size: 13 }),
    points([pair(L.at(...Q))], { color: colors.Q, size: 13 }),
    points([pair(rest)], { color: colors.R, size: 11 }),
  ])
}

plane.grab<'P' | 'Q'>({
  press: pointer => {
    const near = pointer.near([pair(E.lattice.at(...P)), pair(E.lattice.at(...Q))], 22)
    return near === null ? null : near === 0 ? 'P' : 'Q'
  },
  move: (pointer, name) => {
    const [s, t] = E.lattice.coordinates(complex(...pointer.at))
    const place: Pair = [s - Math.floor(s), t - Math.floor(t)]
    if (name === 'P') P = place
    else Q = place
    page.invalidate()
  },
})

function setCurve() {
  try {
    E = curveOf(page.value('a'), page.value('b'), E.lattice)
    surface = torus(E)
    problem = ''
  } catch (error) {
    if (!(error instanceof EvaluationError)) throw error
    problem = 'This curve has a double point, so it is not a torus'
  }
}
for (const id of ['a', 'b']) {
  page.input(id).addEventListener('input', () => {
    setCurve()
    page.output(id, page.value(id).toFixed(2))
  })
  page.output(id, page.value(id).toFixed(2))
}
page.input('turn').addEventListener('input', () => page.toggle(false))
page.bind('line', index => {
  sphere.visible = index === 1
})
page.el('reset').onclick = () => {
  for (const [id, value] of [
    ['a', '-1'],
    ['b', '0.2'],
    ['turn', '40'],
  ] as const) {
    page.input(id).value = value
    page.output(id, id === 'turn' ? value + '°' : Number(value).toFixed(2))
  }
  P = [0.2, 0.32]
  Q = [0.66, 0.14]
  setCurve()
  stage.resetView()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

function signed(x: number, digits = 2) {
  const size = Math.abs(x).toFixed(digits)
  return (x < 0 && Number(size) > 0 ? '− ' : '+ ') + size
}
const written = (z: Complex) =>
  `${signed(z.re, 3).replace('+ ', '').replace(' ', '')} ${signed(z.im, 3)}i`

let angle = page.value('turn')
page.toggle(false)
page.start(seconds => {
  if (seconds) {
    angle = (angle + 12 * seconds) % 360
    page.input('turn').value = String(angle)
  } else angle = page.value('turn')
  page.output('turn', angle.toFixed(0) + '°')

  const L = E.lattice
  const [z, w] = [L.at(...P), L.at(...Q)]
  const R = turned()
  const { place } = picture(R)
  mesh.update(surface(R))
  if (sphere.visible) sphere.update(line(E, z, w)(R))
  const [p, q, r] = threePoints(E, z, w)
  const [infinite] = threePoints(E, L.at(0, 0), z)
  for (const [k, v] of [infinite, p, q, r].entries()) balls[k]!.position.set(...place(v))
  drawPlane()

  const [first, second] = L.periods
  page.el('periods').textContent = `Drag P and Q · ω₁ = ${written(first)}, ω₂ = ${written(second)}`
  page.el('hint').textContent = `y² = x³ ${signed(page.value('a'))}x ${signed(page.value('b'))}`
  page.el('stats').textContent = problem || `τ = ${written(L.reduced.tau)}`
  stage.render()
})
