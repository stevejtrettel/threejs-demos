import * as T from 'three-study/webgpu'
import { attribute, mix } from 'three-study/tsl'
import { area, axes, figure, graph, points, vertical, type Pair } from 'kit/figure'
import { tube } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { examples, spaceCurve, withBumps, type Bump, type RealFunction } from './model.ts'
import './style.css'

const names = Object.keys(examples) as (keyof typeof examples)[]
const page = lab({
  title: 'Curvature and <em>torsion</em>',
  description: 'Two functions of arc length determine a curve in space. Take hold of either graph and pull.',
  sidebar: tabs('example', 'Start from', names) +
    '<section><div>Curvature κ(s)</div><div id="curvature" class="graph"></div></section>' +
    '<section><div>Torsion τ(s)</div><div id="torsion" class="graph"></div></section>',
  controls: slider('s', 'Arc length s', -10, 10, 0, 0.01) + slider('width', 'Width of a pull', 0.3, 4, 1.2, 0.1),
  hint: '<b class="tangent">T</b> tangent &nbsp; <b class="normal">N</b> normal &nbsp; <b class="binormal">B</b> binormal',
  math: `<h2>The fundamental theorem of curves</h2>
  <p>Walk along a curve at unit speed and carry three perpendicular unit vectors: the tangent T, the normal N toward which it bends, and B = T × N.</p>
  <div class="formula">T′ = κN<br>N′ = −κT + τB<br>B′ = −τN</div>
  <p>The curvature κ says how fast T turns toward N. The torsion τ says how fast N turns toward B, which is how fast the curve leaves its plane.</p>
  <p>For any two functions κ and τ these equations have one solution for each starting point and frame. So the two graphs give the curve, up to a rigid motion. Here it starts at s = 0 and is followed both ways.</p>
  <p>Where τ is positive the curve twists like an ordinary screw, and is orange. Where τ is negative it is the mirror image, and is blue. Changing the sign of τ everywhere reflects the whole curve.</p>
  <p>If both functions are constant, the curve is a helix of radius κ/(κ² + τ²).</p>`,
})
const stage = await movingStage(page.canvas, { eye: [4.6, 3.2, 8.6], floor: -2.9 })

const REACH = 10
const SEGMENTS = 1200
const SIDES = 12
const SIZE = 2.75
const tints = { zero: '#e9e1cf', right: '#f0793a', left: '#3f8fd0' }

const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.6 })
const twist = attribute<'float'>('torsion', 'float')
material.colorNode = mix(mix(new T.Color(tints.zero), new T.Color(tints.right), twist.mul(1.5).clamp()),
  new T.Color(tints.left), twist.mul(-1.5).clamp())

/** What each graph is made of: a chosen function and the reader's pulls. */
const curvature = { base: examples.Helix.curvature as RealFunction, bumps: [] as Bump[] }
const torsion = { base: examples.Helix.torsion as RealFunction, bumps: [] as Bump[] }
let kappa: RealFunction
let tau: RealFunction
let solution: ReturnType<typeof spaceCurve>
let scale = 1

const drawing = tube(spaceCurve(() => 1, () => 0, 1).path, { segments: SEGMENTS, sides: SIDES, radius: () => 0.05/scale, material })
drawing.castShadow = drawing.receiveShadow = true
drawing.geometry.setAttribute('torsion', new T.BufferAttribute(new Float32Array((SEGMENTS + 1)*(SIDES + 1)), 1))
stage.scene.add(drawing)

/** An arrow of length 1 along y, from the origin. */
function arrow(color: string) {
  const paint = new T.MeshPhysicalNodeMaterial({ color, roughness: 0.3 })
  const shaft = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.8, 16).translate(0, 0.4, 0), paint)
  const head = new T.Mesh(new T.ConeGeometry(0.065, 0.22, 24).translate(0, 0.89, 0), paint)
  shaft.castShadow = head.castShadow = true
  return new T.Group().add(shaft, head)
}
const arrows = { T: arrow('#ffffff'), N: arrow('#4fb36a'), B: arrow('#a874d8') }
const joint = new T.Mesh(new T.SphereGeometry(0.095, 32, 24), new T.MeshPhysicalNodeMaterial({ color: 'white', roughness: 0.25 }))
// The tube is open at its ends, so close them.
const ends = [-REACH, REACH].map(at => ({ at, cap: new T.Mesh(new T.SphereGeometry(0.05, 24, 16), joint.material) }))
stage.scene.add(...Object.values(arrows), joint, ...ends.map(end => end.cap))

/** Solve again after a change to either function, and fit the curve to the stage. */
function solve() {
  kappa = withBumps(curvature.base, curvature.bumps)
  tau = withBumps(torsion.base, torsion.bumps)
  solution = spaceCurve(kappa, tau, REACH)

  let farthest = 0
  for (let i = 0; i <= 200; i++) farthest = Math.max(farthest, Math.hypot(...solution.frame(REACH*(i/100 - 1)).X))
  scale = SIZE/farthest
  drawing.scale.setScalar(scale)
  drawing.update(solution.path)
  for (const { at, cap } of ends) cap.position.set(...solution.frame(at).X).multiplyScalar(scale)
  const values = drawing.geometry.getAttribute('torsion')
  for (let k = 0; k < values.count; k++) {
    const i = Math.floor(k/(SIDES + 1))
    values.setX(k, tau(REACH*(2*i/SEGMENTS - 1)))
  }
  values.needsUpdate = true
}

const look = {
  background: { color: 'transparent' }, axis: { color: 'var(--muted)' }, number: { color: 'var(--muted)', font: 11 },
  label: { color: 'var(--text)', font: 13 }, point: { color: 'var(--text)' }, curve: { color: 'var(--text)' },
}
const view = { x: [-REACH, REACH] as Pair, y: [-3, 3] as Pair, zoom: false, look } as const
const bend = figure(page.el('curvature'), { ...view, title: 'Curvature' })
const wring = figure(page.el('torsion'), { ...view, title: 'Torsion' })

function drawGraphs(s: number) {
  const frame = [axes({ yTicks: [[-2, '−2'], [0, '0'], [2, '2']] }), vertical(s, { color: 'var(--accent)', width: 1.5 })]
  bend.draw([frame, graph(kappa), points([[s, kappa(s)]])])
  wring.draw([
    area(x => Math.max(tau(x), 0), { color: tints.right, fill: 0.5 }),
    area(x => Math.min(tau(x), 0), { color: tints.left, fill: 0.5 }),
    frame, graph(tau), points([[s, tau(s)]]),
  ])
}

for (const [chart, part, current] of [[bend, curvature, () => kappa], [wring, torsion, () => tau]] as const) {
  chart.grab<Bump | 'line'>({
    press: pointer => {
      const [s, y] = pointer.at
      if (pointer.near([[page.value('s'), y]], 6) !== null) return 'line'
      return pointer.near([[s, current()(s)]], 20) === null ? null : { at: s, width: page.value('width'), height: 0 }
    },
    // Each drag of a graph begins with a new bump, whose top follows the pointer.
    move: (pointer, held) => {
      if (held === 'line') {
        page.toggle(false)
        setPosition(pointer.at[0])
      } else {
        if (!part.bumps.includes(held)) part.bumps.push(held)
        const target = Math.max(-3, Math.min(3, pointer.at[1]))
        held.height += target - current()(held.at)
        solve()
      }
      page.invalidate()
    },
  })
}

function setPosition(s: number) {
  page.input('s').value = String(s)
  page.output('s')
}
function start(index: number) {
  const example = examples[names[index]!]
  curvature.base = example.curvature
  torsion.base = example.torsion
  curvature.bumps = []
  torsion.bumps = []
  solve()
}
let chosen = 0
page.bind('example', index => {
  chosen = index
  start(index)
})
page.input('s').addEventListener('input', () => page.toggle(false))
page.el('reset').onclick = () => {
  start(chosen)
  setPosition(0)
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)
start(chosen)

const up = new T.Vector3(0, 1, 0)
const direction = new T.Vector3()
let position = 0
page.start(seconds => {
  // The slider rounds to its step, so add up the time in a number of its own.
  if (seconds) {
    position += 1.2*seconds
    if (position > REACH) position -= 2*REACH
    setPosition(position)
  } else position = page.value('s')

  const s = page.value('s')
  const frame = solution.frame(s)
  joint.position.set(...frame.X).multiplyScalar(scale)
  for (const name of ['T', 'N', 'B'] as const) {
    arrows[name].position.copy(joint.position)
    arrows[name].quaternion.setFromUnitVectors(up, direction.set(...frame[name]).normalize())
  }
  drawGraphs(s)
  page.el('stats').textContent = `κ = ${kappa(s).toFixed(2)} · τ = ${tau(s).toFixed(2)}`
  stage.render()
})
