import { chart, curve, type Triple } from 'kit/math'
import { formula, space as coordinates, surfaceFromFormula } from 'kit/math/functions'
import { ball, page, rods, sheet, tube } from 'kit/page'
import {
  axes,
  conjugateLocus,
  countCusps,
  cutLocus,
  directions,
  front,
  onEllipsoid,
  shortest,
  spray,
  umbilicNear,
  type Ray,
} from './model.ts'

const colors = {
  front: '#c8283c',
  folded: '#ec8f86',
  locus: '#0f7c80',
  ray: '#b0a999',
  start: '#222222',
}

const notes = `
<h2>The front</h2>
<p>Geodesics leave the start in every direction. After length r their ends form the front. An end
is drawn red while its geodesic is the shortest one, and pink after that. So the red curve is the
true circle of radius r, and it is gone once r passes the largest distance from the start.</p>
<h2>Where it folds</h2>
<p>Neighboring geodesics are j(r) dθ apart, where</p>
<div class="formula">j″ + K j = 0, &nbsp; j(0) = 0, &nbsp; j′(0) = 1.</div>
<p>The first zero of j is a conjugate point. There the front has a cusp, so its cusps run along the
conjugate locus, the green curve. Jacobi stated that this curve has exactly four cusps, unless the
start is umbilic. Itoh and Kiyohara proved it in 2004.</p>
<h2>Where it crosses itself</h2>
<p>They also proved that the cut locus, the black curve, is an arc of a line of curvature through
the opposite point. The corners of the red curve run along it.</p>
<h2>Umbilic points</h2>
<p>At four points the two principal curvatures agree. Every geodesic from one of them passes through
the opposite one, at half the length of the ellipse through the longest and shortest axes. Both loci shrink to
that point.</p>`

const p = page({
  title: 'A wavefront on an ellipsoid',
  about:
    'Red: all points at distance r from the start. Pink: where longer geodesics of length r end.',
  notes,
})
const longest = 4.2
const start = p.state('start', [], () => onEllipsoid([0.65, 0.6, -0.3]))
const r = p.slider('Distance r', { min: 0.05, max: longest, value: 2.9, format: r => r.toFixed(2) })
p.motion('Spread the front', r, [], (r, dt) => (r >= longest ? 0.05 : r + 0.4 * dt), {
  running: false,
})
p.button('Start at an umbilic point', () => start.set(umbilicNear(start.value)))

const rays = p.step('geodesics', [start], start => spray(start))
p.readout('Cusps on the front', [rays, r], (rays, r) => String(countCusps(rays, r)))

const ends = p.step('front', [rays, r], (rays, r) => front(rays, r))

const sphere = chart([0, 2 * Math.PI], [-Math.PI / 2, Math.PI / 2])
const ellipsoid = surfaceFromFormula(
  sphere,
  formula(coordinates('angles', 2), coordinates('space', 3), (u, v) => [
    v.cos().mul(u.cos()).mul(axes[0]),
    v.cos().mul(u.sin()).mul(axes[1]),
    v.sin().mul(axes[2]),
  ]),
)

type Space = Awaited<ReturnType<typeof p.space>>

// On a phone the last picture stays in view above the slider, so the far side comes second.
const near = await p.space({
  radius: 0.95,
  from: [2.4, 2, -0.3],
  share: 1,
  caption: 'The side of the start, which can be dragged',
})
const far = await p.space({
  radius: 0.95,
  from: [-2.2, -2.4, 1.3],
  share: 2,
  caption: 'The far side, with the conjugate locus (green) and the cut locus (black)',
})
for (const space of [near, far]) drawIn(space)

function drawIn(space: Space) {
  space.draw('ellipsoid', [], () => sheet(ellipsoid, { color: 'ivory', samples: [193, 97] }))
  space.draw('geodesics', [rays, r], (rays, r) =>
    rods(
      rays.rays.filter((_, k) => k % 8 === 0).map(ray => trace(ray, r)),
      { radius: 0.004, color: colors.ray },
    ),
  )
  space.draw('front', [rays, r, ends], (rays, r, ends) => [
    tube(ends, { radius: 0.012, color: colors.folded, segments: 2 * directions }),
    shortest(rays, r).map(interval =>
      tube(
        curve(interval, angle => ends.evaluate(angle)),
        { radius: 0.018, color: colors.front, segments: 400 },
      ),
    ),
  ])
  space.draw('conjugate locus', [rays], rays =>
    rods([conjugateLocus(rays)], { radius: 0.01, color: colors.locus }),
  )
  space.draw('cut locus', [rays], rays =>
    rods([cutLocus(rays)], { radius: 0.007, color: colors.start }),
  )
  space.draw('start', [start], start => ball(start, { radius: 0.04, color: colors.start }))
  space.draw('opposite', [start], start =>
    ball(opposite(start), { radius: 0.025, color: colors.start }),
  )
  space.grab(start, {
    press: pointer => {
      const name = pointer.hit?.name
      return name === 'start' || name === 'opposite' ? name : null
    },
    move: (pointer, start, taken) => {
      const hit = pointer.on('ellipsoid')
      if (!hit) return start
      const point = onEllipsoid(hit.point)
      return taken === 'start' ? point : opposite(point)
    },
  })
}

function opposite([x, y, z]: Triple): Triple {
  return [-x, -y, -z]
}

function trace(ray: Ray, r: number): Triple[] {
  const steps = Math.ceil(r / 0.05)
  return Array.from({ length: steps + 1 }, (_, i) => ray.at((r * i) / steps))
}
