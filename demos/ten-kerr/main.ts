import { arrows, curve, label, points, region, type Window } from 'kit/figure'
import type { Pair } from 'kit/math'
import { page } from 'kit/page'
import {
  capturedBeam,
  drawnRadius,
  ergosphereRadius,
  horizonRadius,
  kerr,
  photonOrbits,
  traceRay,
  type Ray,
} from './model.ts'

const p = page({
  title: 'Light past a spinning black hole',
  about:
    'Parallel rays come in from the right, in the plane of the equator. The hole spins counterclockwise, so rays above it go with the spin and can pass closer. Light can circle the hole on either dashed orbit. Drag the dot to aim one ray.',
  notes: `
    <h2>The picture</h2>
    <p>These are null geodesics of the Kerr metric in its equatorial plane, with G = c = 1 and mass M.
    The spin a is the angular momentum divided by M. The coordinates are Kerr and Schild's,</p>
    <div class="formula">x + iy = (r + ia) e<sup>iφ</sup>,</div>
    <p>which are regular at the horizon. The circle of Boyer–Lindquist radius r is drawn with radius
    √(r² + a²). Far away a ray moves along the line y = b, and b = L/E is constant along it.</p>
    <h2>The circles</h2>
    <p>The horizon is at r = M + √(M² − a²), and the edge of the ergosphere at r = 2M. Inside that edge
    nothing can stand still. Light can circle at</p>
    <div class="formula">r = 2M (1 + cos(⅔ arccos(∓a/M))),</div>
    <p>with the spin (−) and against it (+). Both orbits are unstable. A ray aimed exactly at the edge of
    the captured beam winds toward one of them forever.</p>`,
})

const spin = p.slider('Spin a/M', { min: 0, max: 0.998, step: 0.002, value: 0.9 })
const aim = p.slider('Aim b/M', { min: -7.3, max: 7.3, step: 0.01, value: 2.9 })

const along = '#0b7f93'
const against = '#c2410c'
const violet = '#6d5a9c'
const ink = '#14171a'
const beam = Array.from({ length: 41 }, (_, i) => (i - 20) / 2)

const metric = p.step('metric', [spin], kerr)
const rays = p.step('beam', [metric, spin], (g, a) => beam.map(b => traceRay(g, a, b)))
const chosen = p.step('chosen ray', [metric, spin, aim], traceRay)

p.readout('Captured beam', [spin], a => {
  const edge = capturedBeam(a)
  return `${edge.against.toFixed(2)} < b/M < ${edge.along.toFixed(2)}`.replaceAll('-', '−')
})
p.readout('The ray', [chosen], ray =>
  ray.captured ? 'falls in' : `turns ${Math.round((Math.abs(ray.turned) * 180) / Math.PI)}°`,
)
p.readout('Closest r/M', [chosen], ray => (ray.captured ? null : ray.closest.toFixed(2)))

const chart = p.chart({ x: [-10, 10], y: [-7.5, 7.5], equal: true, height: 620 })

const onCircle = (radius: number, degrees: number): Pair => {
  const angle = (degrees * Math.PI) / 180
  return [radius * Math.cos(angle), radius * Math.sin(angle)]
}
const circle = (radius: number) => Array.from({ length: 181 }, (_, i) => onCircle(radius, 2 * i))

/** An arc that shows which way the hole turns, longer the faster it does. */
function turningArrow(spin: number) {
  const reach = 120 * spin
  if (reach < 10) return []
  const arc = Array.from({ length: 41 }, (_, i) => onCircle(0.85, 90 + reach * (i / 20 - 1)))
  const end = onCircle(0.85, 90 + reach)
  const ahead = onCircle(0.01, 180 + reach)
  const white = { color: '#f7f5f0', width: 2 }
  return [curve(arc, white), arrows([[end, ahead]], { ...white, length: 7 })]
}

const beamMarks = p.step('beam drawing', [rays], rays => {
  const paths = (keep: (b: number, captured: boolean) => boolean) =>
    rays.filter((ray, i) => keep(beam[i]!, ray.captured)).map(ray => ray.points)
  return [
    curve(
      paths((_b, captured) => captured),
      { role: 'muted', opacity: 0.6 },
    ),
    curve(
      paths((b, captured) => !captured && b > 0),
      { color: along, width: 1.2, opacity: 0.6 },
    ),
    curve(
      paths((b, captured) => !captured && b < 0),
      { color: against, width: 1.2, opacity: 0.6 },
    ),
  ]
})

/** The place on a ray where it is held, x = 9 on the way in, and the way on from there. */
function handle({ points }: Ray): { at: Pair; ahead: Pair } {
  const i = points.findIndex(([x]) => x < 9)
  const [x0, y0] = points[i - 1]!
  const [x1, y1] = points[i]!
  const ahead: Pair = [x1 - x0, y1 - y0]
  return { at: [9, y0 + (ahead[1] * (9 - x0)) / ahead[0]], ahead }
}

const shortened = (name: string) => name.replace('photon orbit ', '').replace('the ', '')

/** Names each circle at a height, in the quiet part of the beam, with a line out from the circle. */
function names(circles: [name: string, radius: number, height: number, color: string][]) {
  return (window: Window) =>
    circles.map(([name, radius, y, color]) => {
      const from: Pair = [Math.sqrt(radius ** 2 - y ** 2), y]
      const to: Pair = [4.4, y]
      const text = window.width < 500 ? shortened(name) : name
      return [curve([from, to], { color, width: 1 }), label(text, to, { side: 'e', color })]
    })
}

chart.draw('picture', [beamMarks, spin, chosen], (beamMarks, a, chosen) => {
  const { at, ahead } = handle(chosen)
  const orbit = photonOrbits(a)
  const orbitAlong = drawnRadius(orbit.along, a)
  const orbitAgainst = drawnRadius(orbit.against, a)
  const horizon = circle(drawnRadius(horizonRadius(a), a))
  const ergosphere = circle(drawnRadius(ergosphereRadius, a))
  return [
    region(ergosphere, { color: violet, fill: 0.2 }),
    beamMarks,
    curve(ergosphere, { color: violet, width: 1.5 }),
    curve(circle(orbitAgainst), { color: against, dash: [6, 4] }),
    curve(circle(orbitAlong), { color: along, dash: [6, 4] }),
    region(horizon, { color: ink, fill: 1 }),
    turningArrow(a),
    names([
      ['photon orbit with the spin', orbitAlong, 1.25, along],
      ['ergosphere', drawnRadius(ergosphereRadius, a), -0.25, violet],
      ['photon orbit against the spin', orbitAgainst, -2.25, against],
    ]),
    curve(chosen.points, { color: ink, width: 3 }),
    arrows([[at, ahead]], { color: ink, width: 3, length: 48 }),
    points([at], { color: ink, size: 13 }),
  ]
})

chart.grab(aim, {
  press: (pointer, b) =>
    pointer.near([handle(chosen.value).at], 22) === null ? null : pointer.at[1] - b,
  move: (pointer, _b, offset) => pointer.at[1] - offset,
})
