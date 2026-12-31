import { uniform, uv, vec2 } from 'three-study/tsl'
import { curve, label, points, region } from 'kit/figure'
import { curve as path, surface, type Pair } from 'kit/math'
import { material, page, sheet, tube } from 'kit/page'
import { allowed, HIGHEST, rolledAt, shapes, timeOf, unrolling, type Stage } from './model'

const p = page({
  title: 'Rolling up a flat torus',
  about:
    'Join opposite sides of a flat sheet and you get a torus. In the 3-sphere it can be done without stretching, for every shape of sheet.',
  notes: `
    <p>Rolling a sheet of paper into a tube is easy. Joining the ends of the tube as well must
    stretch or crease the paper in ordinary space. In the 3-sphere there is room to do it
    smoothly.</p>
    <h2>Pinkall’s tori</h2>
    <p>The 3-sphere is filled with circles, the Hopf fibers, one for each point of an ordinary
    sphere. All the fibers over a closed curve of length L around an area A make a torus. It is
    flat, with the shape of the lattice spanned by</p>
    <div class="formula">2π &nbsp; and &nbsp; −A/2 + iL/2</div>
    <p>Every lattice comes from some curve. For rectangles it is a circle and the torus is
    round. The others need a longer curve, and here it goes around in waves. Any number of waves
    will do.</p>
    <h2>The rolling</h2>
    <p>At each stage the sheet lies on such a torus in a larger 3-sphere, whose radius goes from
    infinity down to 1. It keeps all its lengths there. What you see is a stereographic picture,
    which keeps angles and changes sizes, so the small squares stay square but not equal. The
    picture is always drawn at the same size.</p>
    <h2>The chart</h2>
    <p>A point τ stands for the sheet with sides 1 and τ. Every flat torus has one place in this
    region, up to size and mirror images. On the left edge are the rectangles, and on the
    other two the sheets with equal sides or their diagonals.</p>`,
})

const tau = p.state('shape', [], (): Pair => shapes.Hexagonal)
const waves = p.choice('Waves', [3, 4, 5, 6] as const, 4)
const time = p.state('time', [], () => 0)
p.slider('Rolled up', {
  of: time,
  read: rolledAt,
  write: (_, rolled) => timeOf(rolled),
  min: 0,
  max: 1,
  format: x => `${Math.round(100 * x)}%`,
})
p.motion('Roll', time, [], (time, dt) => time + dt)
for (const [name, shape] of Object.entries(shapes)) p.button(name, () => tau.set(shape))
p.readout('τ', [tau], ([x, y]) => `${x.toFixed(2)} + ${y.toFixed(2)} i`)

const stages = p.step('sheet', [tau, waves], unrolling)
const stage = p.step('stage', [stages, time], (stages, time) => stages(rolledAt(time)))

const space = await p.space({ radius: 0.95, from: [0, -3, 3.4] })
const cells = uniform(vec2(8, 8))
const painted = material('surface', { checks: uv().mul(cells) })
p.show('squares', [tau], ([x, y]) => {
  cells.value.set(8, 2 * Math.round(4 * Math.hypot(x, y)))
})
const half = [-0.5, 0.5] as const
space.draw('sheet', [stage], ({ point, partials }) =>
  sheet({ ...surface(half, half, point), partials }, { material: painted, samples: [129, 129] }),
)
/** The two pairs of sides that are joined. */
const side = (at: (t: number) => Pair) => (stage: Stage) => path(half, t => stage.point(...at(t)))
const first = [side(t => [t, -0.5]), side(t => [t, 0.5])]
const second = [side(t => [-0.5, t]), side(t => [0.5, t])]
space.draw('sides', [stage], stage => [
  first.map(side => tube(side(stage), { radius: 0.012, role: 'accent' })),
  second.map(side => tube(side(stage), { radius: 0.012, role: 'second' })),
])

// The chart of all shapes

const chart = p.chart({
  x: [-0.3, 0.95],
  y: [0.72, HIGHEST + 0.08],
  equal: true,
  zoom: false,
  share: 0.8,
  caption: 'All flat tori. Drag the point',
})
const arc = Array.from({ length: 41 }, (_, i): Pair => {
  const angle = Math.PI / 2 - ((Math.PI / 6) * i) / 40
  return [Math.cos(angle), Math.sin(angle)]
})
const edge: Pair[] = [[0, HIGHEST], ...arc, [0.5, HIGHEST]]
const { Square, Hexagonal } = shapes
chart.draw('chart', [tau], ([x, y]) => [
  region(edge, { fill: 0.1 }),
  curve(edge, { role: 'outline', width: 1.5 }),
  points([Square, Hexagonal], { size: 6 }),
  label('square', Square, { side: 'w' }),
  label('hexagonal', Hexagonal, { side: 'e' }),
  points([[x, y]], { role: 'accent', size: 14 }),
])
chart.grab(tau, {
  press: pointer => (pointer.near([tau.value], 24) === null ? null : true),
  move: ({ at }) => allowed([at[0], at[1]]),
})
