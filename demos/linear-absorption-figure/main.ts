/** The picture of oscillator-linear-absorption, drawn with kit/figure. */
import { area, axes, figure, graph, horizontal, label, points, region } from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import { absorption, totalAbsorption } from './model'

const page = figurePage(
  'What friction cannot change',
  'Power absorbed by a driven oscillator, x″ + 2γx′ + x = cos ωt. Drag the peak. The curve changes shape and the area under it does not.',
)
const look = {
  region: { color: '#a8521f', fill: 0.35 },
  curve: { color: '#a8521f' },
  accent: { color: '#2a3238', size: 11 },
}

const spectrum = figure(page.panel(5), {
  x: [0, 4],
  y: [0, 1.5],
  look,
  title: 'Power absorbed at each frequency',
  onView: view => total.setView({ y: view.y }, { home: false }),
})
const total = figure(page.panel(1), {
  x: [0, 1],
  y: [0, 1.5],
  look,
  zoom: false,
  title: 'Total power absorbed',
})

const LEAST = 0.05
const MOST = 1.5
const friction = page.slider('γ', { min: LEAST, max: MOST, step: 0.01, value: 0.2 }, () => {
  sweeping = false
  draw(friction.value)
})

function draw(gamma: number) {
  const power = (omega: number) => absorption(gamma, omega)
  const height = totalAbsorption(gamma)
  spectrum.draw([
    area(power, { from: 0, pins: [1] }),
    axes({ x: 'ω', y: 'P' }),
    graph(power, { from: 0, pins: [1] }),
    points([[1, power(1)]], { role: 'accent' }),
    label(`γ = ${gamma.toFixed(2)}`, [1, power(1)]),
  ])
  total.draw([
    region([
      [0.25, 0],
      [0.75, 0],
      [0.75, height],
      [0.25, height],
    ]),
    axes({ xTicks: [] }),
    horizontal(Math.PI / 4, { role: 'muted', dash: [4, 4] }),
    label('π/4', [0.9, Math.PI / 4], { side: 'n' }),
  ])
  page.say(
    `Area under the whole curve ${height.toFixed(10)}, and π/4 = ${(Math.PI / 4).toFixed(10)}`,
  )
}

// The peak is at ω = 1 and has height 1/(4γ), so its height says what γ is.
spectrum.grab({
  press: pointer => pointer.near([[1, absorption(friction.value, 1)]], 24),
  move(pointer) {
    sweeping = false
    friction.value = 1 / (4 * Math.max(pointer.at[1], 1e-9))
    draw(friction.value)
  },
})

// γ moves slowly between 0.08 and 0.5 until the reader takes over.
let sweeping = true
function sweep(time: number) {
  if (!sweeping) return
  const gamma = 0.29 - 0.21 * Math.cos((2 * Math.PI * time) / 20000)
  friction.value = gamma
  draw(gamma)
  requestAnimationFrame(sweep)
}
draw(friction.value)
requestAnimationFrame(sweep)

Object.assign(window, { spectrum, total, friction })
