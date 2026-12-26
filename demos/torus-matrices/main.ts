import * as T from 'three-study/webgpu'
import { dot, mix, texture, uniform, uv, vec2 } from 'three-study/tsl'
import { chart } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import type { Matrix2 } from 'kit/math/lie'
import { axes, curve, line, points, region, type Drawing, type Pair } from 'kit/figure'
import { page, paint, sheet } from '../_shared/page/index.ts'
import { determinant, examples, inverse, isInvertible, kind, loopLengths, power } from './model.ts'
import { patterns, patternTexture, type Pattern } from './patterns.ts'

const STEPS = 8
const names = Object.keys(examples) as (keyof typeof examples)[]
const patternNames = Object.keys(patterns) as Pattern[]

const p = page({
  title: 'Matrices on a torus',
  about:
    'A matrix of whole numbers moves the plane and keeps the grid, so it moves the torus. Repeat it. Some come back, some shear steadily, and some mix everything.',
  notes: `<h2>The symmetries of a torus</h2>
  <p>The torus is the plane with (x, y), (x + 1, y) and (x, y + 1) counted as one point. A matrix A with whole number entries respects this. Its columns are the images of the two loops, red and blue.</p>
  <p>The map can be undone exactly when the determinant is 1 or −1, so that A⁻¹ also has whole number entries. The parallelogram then has area 1.</p>
  <p>The torus shows the pattern <b>carried by Aⁿ</b>. The color at a point p is the color the pattern had at A⁻ⁿp.</p>
  <p>Repeating A does one of three things.</p>
  <p><b>It comes back</b> after 1, 2, 3, 4 or 6 steps. No other order is possible.</p>
  <p><b>It shears.</b> Lengths grow steadily, by about the same amount at each step. The twist adds one red loop to the blue one each time.</p>
  <p><b>It stretches</b> along one direction and shrinks along another by the same factor. Lengths grow by that factor at each step, so on this logarithmic scale they lie along a line. This is Arnold’s cat map when A has rows 2 1 and 1 1.</p>
  <p>After many steps the stripes are finer than a pixel, and the picture shows their average color.</p>`,
})

/** What the reader has drawn, and the last such matrix that has an inverse. */
interface Choice {
  readonly drawn: Matrix2
  readonly A: Matrix2
}
const choose = (drawn: Matrix2, { A }: Choice): Choice => ({
  drawn,
  A: isInvertible(drawn) ? drawn : A,
})
const choice = p.state('matrix', [], (): Choice => ({ drawn: examples.Twist, A: examples.Twist }))
p.choice('Matrix', names, {
  of: choice,
  read: ({ drawn }) => names.find(name => String(examples[name]) === String(drawn)) ?? null,
  write: (choice, name) => choose(examples[name], choice),
})
const pattern = p.choice('Pattern', patternNames)

// While playing, apply the matrix again every so often and fade to the result.
const PAUSE = 1.8
const FADE = 0.6
const steps = p.state('steps', [], () => ({ n: 1, since: FADE }))
p.slider('Times applied', {
  of: steps,
  read: ({ n }) => n,
  write: (_steps, n) => ({ n, since: FADE }),
  min: 0,
  max: STEPS,
  step: 1,
})
p.motion('Repeat', steps, [], ({ n, since }, dt) =>
  since + dt > PAUSE ? { n: (n + 1) % (STEPS + 1), since: 0 } : { n, since: since + dt },
)
const n = p.step('n', [steps], ({ n }) => n)
const A = p.step('A', [choice], ({ A }) => A)

const matrixName = p.step(
  'name',
  [A, n],
  (A, n) => `A = ${show(A)}${n === 1 ? '' : `, A${'⁰¹²³⁴⁵⁶⁷⁸'[n]} = ${show(power(A, n))}`}`,
)
p.readout('', [matrixName], name => name)
p.readout('', [choice], describe)

const lattice = p.chart({
  x: [-3.4, 3.4],
  y: [-3.4, 3.4],
  equal: true,
  zoom: false,
  caption: 'Drag the corners. The columns of A are the images of the two loops',
})
const growth = p.chart({
  x: [-0.4, STEPS + 0.4],
  y: [0.7, 5000],
  log: 'y',
  zoom: false,
  caption: 'Length of the two loops after n steps',
})
const stage = await p.space({
  up: 'y',
  radius: 2.6,
  from: [0, 7.4, 7.2],
  floor: -1.6,
  caption: 'The pattern carried by Aⁿ',
})

// The torus

const torus = surfaceFromFormula(
  chart([0, 1], [0, 1]),
  formula(space('x and y', 2), space('space', 3), (x, y) => {
    // The loop y = 0 runs along the top, and x = 0 faces the viewer, with y going up.
    const around = x.mul(2 * Math.PI)
    const tube = y.mul(2 * Math.PI)
    const ring = tube.sin().mul(-0.95).add(2)
    return [ring.mul(around.sin()), tube.cos().mul(0.95), ring.mul(around.cos())]
  }),
)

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
const textures = new Map(patternNames.map(name => [name, patternTexture(name)]))
const map: T.TextureNode<'vec4'> = texture(textures.get(patternNames[0]!)!)
const before = seenThrough(map)
const after = seenThrough(map)
const blend = uniform(1)
const material = paint('white', { bothSides: true })
material.colorNode = mix(before.color, after.color, blend)
stage.draw('torus', [], () => sheet(torus, material, { samples: [193, 97] }))
p.show('pattern', [pattern], name => {
  map.value = textures.get(name)!
})
p.show('powers', [A, n], (A, n) => {
  before.set(inverse(power(A, n === 0 ? STEPS : n - 1)))
  after.set(inverse(power(A, n)))
})
p.show('fade', [steps], ({ since }) => {
  blend.value = Math.min(1, since / FADE)
})

// The figures

const lightA = '#f0764f'
const lightB = '#3aa3c2'
const nodes: Pair[] = []
for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) nodes.push([x, y])

lattice.draw('lattice', [choice], ({ drawn, A }) => {
  const [[a, b], [c, d]] = drawn
  const valid = isInvertible(drawn)
  const found = kind(A)
  const directions: Drawing =
    valid && found.type === 'stretch'
      ? [
          line([0, 0], found.along, { role: 'point', width: 1.2, dash: [5, 4] }),
          line([0, 0], found.across, { role: 'muted', width: 1.2, dash: [2, 4] }),
        ]
      : []
  return [
    points(nodes, { role: 'muted' }),
    directions,
    region(
      [
        [0, 0],
        [a, c],
        [a + b, c + d],
        [b, d],
      ],
      { role: valid ? 'second' : 'muted', fill: 0.3 },
    ),
    curve(
      [
        [0, 0],
        [a, c],
      ],
      { color: lightA, width: 3 },
    ),
    curve(
      [
        [0, 0],
        [b, d],
      ],
      { color: lightB, width: 3 },
    ),
    points([[a, c]], { color: lightA, size: 13 }),
    points([[b, d]], { color: lightB, size: 13 }),
  ]
})
lattice.grab(choice, {
  press: (pointer, { drawn: [[a, b], [c, d]] }) =>
    pointer.near([
      [a, c],
      [b, d],
    ]),
  move(pointer, choice, column) {
    const [x, y] = pointer.at.map(t => Math.max(-3, Math.min(3, Math.round(t)))) as [number, number]
    const [[a, b], [c, d]] = choice.drawn
    const next: Matrix2 =
      column === 0
        ? [
            [x, b],
            [y, d],
          ]
        : [
            [a, x],
            [c, y],
          ]
    return String(next) === String(choice.drawn) ? choice : choose(next, choice)
  },
})
growth.draw('growth', [A, n], (A, n) => {
  const lengths = Array.from({ length: STEPS + 1 }, (_, k) => loopLengths(power(A, k)))
  const track = (loop: 0 | 1, color: string) => {
    const dots = lengths.map((pair, k): Pair => [k, pair[loop]])
    return [
      curve(dots, { color, width: 1.5 }),
      points(dots, { color, size: 5 }),
      points([dots[n]!], { color, size: 11 }),
    ]
  }
  return [
    axes({ place: 'edge', xTicks: [0, 2, 4, 6, 8].map(k => [k, String(k)] as const) }),
    track(0, lightA),
    track(1, lightB),
  ]
})

function describe({ drawn, A }: Choice) {
  const area = Math.abs(determinant(drawn))
  if (area === 0)
    return 'This flattens the torus onto a loop. It has no inverse, so the picture has not changed.'
  if (area !== 1)
    return `This covers the torus ${area} times. It has no inverse, so the picture has not changed.`
  const found = kind(A)
  if (found.type === 'finite')
    return found.order === 1 ? 'Nothing moves' : `Back to the start after ${found.order} steps`
  if (found.type === 'shear') return 'Shears: lengths grow steadily'
  return `Stretches by ${found.factor.toFixed(3)} at each step`
}

function show(M: Matrix2) {
  const number = (x: number) => String(x).replace('-', '−')
  return `(${M[0].map(number).join(' ')} ; ${M[1].map(number).join(' ')})`
}
