import * as T from 'three-study/webgpu'
import { dot, mix, texture, uniform, uv, vec2 } from 'three-study/tsl'
import { chart } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import type { Matrix2 } from 'kit/math/lie'
import { axes, curve, figure, line, points, region, type Drawing, type Pair } from 'kit/figure'
import { sheet } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { determinant, examples, inverse, isInvertible, kind, loopLengths, power } from './model.ts'
import { patterns, patternTexture, type Pattern } from './patterns.ts'
import './style.css'

const STEPS = 8
const names = Object.keys(examples) as (keyof typeof examples)[]
const patternNames = Object.keys(patterns) as Pattern[]

const page = lab({
  title: 'Matrices on a <em>torus</em>',
  description: 'A matrix of whole numbers moves the plane and keeps the grid, so it moves the torus. Repeat it. Some come back, some shear steadily, and some mix everything.',
  sidebar: tabs('example', 'Matrix', names) + tabs('pattern', 'Pattern', patternNames) +
    `<div class="pair"><section><div id="area"></div><div id="lattice" class="graph"></div></section>
    <section><div>Length after n steps</div><div id="growth" class="graph"></div></section></div>`,
  controls: slider('n', 'Times applied', 0, STEPS, 1),
  hint: '',
  math: `<h2>The symmetries of a torus</h2>
  <p>The torus is the plane with (x, y), (x + 1, y) and (x, y + 1) counted as one point. A matrix A with whole number entries respects this. Its columns are the images of the two loops, red and blue.</p>
  <p>The map can be undone exactly when the determinant is 1 or −1, so that A⁻¹ also has whole number entries. The parallelogram then has area 1.</p>
  <p>The torus shows the pattern <b>carried by Aⁿ</b>. The color at a point p is the color the pattern had at A⁻ⁿp.</p>
  <p>Repeating A does one of three things.</p>
  <p><b>It comes back</b> after 1, 2, 3, 4 or 6 steps. No other order is possible.</p>
  <p><b>It shears.</b> Lengths grow steadily, by about the same amount at each step. The twist adds one red loop to the blue one each time.</p>
  <p><b>It stretches</b> along one direction and shrinks along another by the same factor. Lengths grow by that factor at each step, so on this logarithmic scale they lie along a line. This is Arnold’s cat map when A has rows 2 1 and 1 1.</p>
  <p>After many steps the stripes are finer than a pixel, and the picture shows their average color.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [0, 7.4, 7.2], floor: -1.6 })

const xy = space('x and y', 2)
const xyz = space('space', 3)
const torus = surfaceFromFormula(chart([0, 1], [0, 1]), formula(xy, xyz, (x, y) => {
  // The loop y = 0 runs along the top, and x = 0 faces the viewer, with y going up.
  const around = x.mul(2*Math.PI)
  const tube = y.mul(2*Math.PI)
  const ring = tube.sin().mul(-0.95).add(2)
  return [ring.mul(around.sin()), tube.cos().mul(0.95), ring.mul(around.cos())]
}))

/** The pattern as the matrix M sees it: the color at p is the pattern at Mp. */
function seenThrough(map: T.TextureNode<'vec4'>) {
  const top = uniform(new T.Vector2(1, 0))
  const bottom = uniform(new T.Vector2(0, 1))
  return {
    color: map.sample(vec2(dot(top, uv()), dot(bottom, uv()))).rgb,
    set([[a, b], [c, d]]: Matrix2) {
      top.value.set(a, b)
      bottom.value.set(c, d)
    },
  }
}
const textures = patternNames.map(patternTexture)
const map: T.TextureNode<'vec4'> = texture(textures[0]!)
const before = seenThrough(map)
const after = seenThrough(map)
const blend = uniform(1)
const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.6 })
material.colorNode = mix(before.color, after.color, blend)
material.side = T.DoubleSide
const mesh = sheet(torus, { samples: [193, 97], material })
mesh.castShadow = mesh.receiveShadow = true
stage.scene.add(mesh)

const look = {
  background: { color: 'transparent' }, axis: { color: 'var(--muted)' }, number: { color: 'var(--muted)', font: 11 },
  label: { color: 'var(--text)' }, point: { color: 'var(--muted)', size: 3 }, curve: { color: 'var(--text)' },
}
const lattice = figure(page.el('lattice'), {
  x: [-3.4, 3.4], y: [-3.4, 3.4], equal: true, zoom: false, title: 'The images of the two loops', look,
})
const growth = figure(page.el('growth'), {
  x: [-0.4, STEPS + 0.4], y: [0.7, 5000], log: 'y', zoom: false, title: 'Length of the images of the two loops', look,
})
const nodes: Pair[] = []
for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) nodes.push([x, y])
const lightA = '#f0764f'
const lightB = '#3aa3c2'

/** What the reader has drawn, and the last such matrix that has an inverse. */
let drawn: Matrix2 = examples.Twist
let A: Matrix2 = drawn

function drawFigures(n: number) {
  const [[a, b], [c, d]] = drawn
  const valid = isInvertible(drawn)
  const found = kind(A)
  const directions: Drawing = valid && found.type === 'stretch' ? [
    line([0, 0], found.along, { color: 'var(--accent)', width: 1.2, dash: [5, 4] }),
    line([0, 0], found.across, { color: 'var(--muted)', width: 1.2, dash: [2, 4] }),
  ] : []
  lattice.draw([
    points(nodes),
    directions,
    region([[0, 0], [a, c], [a + b, c + d], [b, d]], { color: valid ? 'var(--accent)' : 'var(--muted)', fill: 0.3 }),
    curve([[0, 0], [a, c]], { color: lightA, width: 3 }),
    curve([[0, 0], [b, d]], { color: lightB, width: 3 }),
    points([[a, c]], { color: lightA, size: 13 }),
    points([[b, d]], { color: lightB, size: 13 }),
  ])

  page.el('area').textContent = `Drag the corners · area ${Math.abs(determinant(drawn))}`

  const lengths = Array.from({ length: STEPS + 1 }, (_, k) => loopLengths(power(A, k)))
  const red = lengths.map(([length], k): Pair => [k, length])
  const blue = lengths.map(([, length], k): Pair => [k, length])
  growth.draw([
    axes({ place: 'edge', xTicks: [0, 2, 4, 6, 8].map(k => [k, String(k)] as const) }),
    curve(red, { color: lightA, width: 1.5 }), points(red, { color: lightA, size: 5 }),
    curve(blue, { color: lightB, width: 1.5 }), points(blue, { color: lightB, size: 5 }),
    points([red[n]!], { color: lightA, size: 11 }), points([blue[n]!], { color: lightB, size: 11 }),
  ])
}

function describe() {
  if (!isInvertible(drawn)) {
    const area = Math.abs(determinant(drawn))
    return area === 0 ? 'This flattens the torus onto a loop. It has no inverse, so the picture has not changed.'
      : `This covers the torus ${area} times. It has no inverse, so the picture has not changed.`
  }
  const found = kind(A)
  if (found.type === 'finite') return found.order === 1 ? 'Nothing moves' : `Back to the start after ${found.order} steps`
  if (found.type === 'shear') return 'Shears: lengths grow steadily'
  return `Stretches by ${found.factor.toFixed(3)} at each step`
}

function show(M: Matrix2) {
  const number = (x: number) => String(x).replace('-', '−')
  return `(${M[0].map(number).join(' ')} ; ${M[1].map(number).join(' ')})`
}

lattice.grab<{ column: 0 | 1 }>({
  press: pointer => {
    const [[a, b], [c, d]] = drawn
    const column = pointer.near([[a, c], [b, d]])
    return column === null ? null : { column: column as 0 | 1 }
  },
  move: (pointer, { column }) => {
    const [x, y] = pointer.at.map(t => Math.max(-3, Math.min(3, Math.round(t)))) as [number, number]
    const [[a, b], [c, d]] = drawn
    const next: Matrix2 = column === 0 ? [[x, b], [y, d]] : [[a, x], [c, y]]
    if (String(next) === String(drawn)) return
    choose(next)
    page.select('example', names.findIndex(name => String(examples[name]) === String(next)))
  },
})

function choose(next: Matrix2) {
  drawn = next
  if (isInvertible(next)) A = next
  page.invalidate()
}
function setSteps(n: number) {
  page.input('n').value = String(n)
  page.output('n')
}

let chosen = 0
page.bind('example', index => {
  chosen = index
  choose(examples[names[index]!])
})
page.bind('pattern', index => { map.value = textures[index]! })
page.input('n').addEventListener('input', () => page.toggle(false))
page.el('reset').onclick = () => {
  choose(examples[names[Math.max(chosen, 0)]!])
  page.select('example', chosen)
  setSteps(0)
  sinceStep = 0
  stage.resetView()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

// While playing, apply the matrix again every so often and fade to the result.
const PAUSE = 1.8
const FADE = 0.6
let sinceStep = 0
page.start(seconds => {
  sinceStep += seconds
  if (sinceStep > PAUSE) {
    sinceStep = 0
    setSteps((page.value('n') + 1) % (STEPS + 1))
  }
  const n = page.value('n')
  before.set(inverse(power(A, n === 0 ? STEPS : n - 1)))
  after.set(inverse(power(A, n)))
  blend.value = seconds ? Math.min(1, sinceStep/FADE) : 1
  drawFigures(n)
  page.el('hint').textContent = `A = ${show(A)}${n === 1 ? '' : `, A${superscript(n)} = ${show(power(A, n))}`}`
  page.el('stats').textContent = describe()
  stage.render()
})

function superscript(n: number) {
  return '⁰¹²³⁴⁵⁶⁷⁸'[n]
}
