import { norm } from 'kit/math'
import { page, tube } from 'kit/page'
import { cores, fiber, project, turned, type Loop } from './model.ts'

const p = page({
  title: 'A trefoil in the 3-sphere',
  about:
    'The circle acts on S³ ⊂ C², turning z₁ twice while it turns z₂ three times. The trefoil is one orbit, the thin curves are orbits on the tori α ± 10°, and the two black circles are the exceptional orbits. The trefoil passes through infinity at 90° ± α.',
})
const degrees = (value: number) => `${value.toFixed(0)}°`
const radians = (value: number) => (value * Math.PI) / 180
const alpha = p.slider('α', { min: 0, max: 90, step: 1, value: 45, format: degrees })
const turn = p.slider('Turn S³', { min: 0, max: 360, value: 0, format: degrees })
p.motion('Turning', turn, [], (turn, dt) => (turn + 8 * dt) % 360, { running: false })

const space = await p.space({ radius: 2.5, from: [-0.25, -1.3, 1.4] })

/** Tubes thin out from `near` to `far`, so that a strand on its way to infinity has no cut end. */
const [near, far] = [2.5, 14]
const thinning = (distance: number) => Math.min(1, Math.max(0.01, (far - distance) / (far - near)))

function strand(loop: Loop, angle: number, radius: number, color: string) {
  return project(turned(loop, radians(angle)), far).map(({ path, closed }) =>
    tube(path, {
      radius: s => radius * thinning(norm(path.evaluate(s))),
      color,
      closed,
      segments: 900,
      sides: 20,
    }),
  )
}

space.draw('exceptional orbits', [turn], turn =>
  cores.map(core => strand(core, turn, 0.025, '#22262c')),
)
space.draw('trefoil', [alpha, turn], (alpha, turn) =>
  strand(fiber(radians(alpha)), turn, 0.09, '#d2452d'),
)
const inner = [0, Math.PI / 2]
const outer = [Math.PI / 4, (3 * Math.PI) / 4]
space.draw('nearby orbits', [alpha, turn], (alpha, turn) => [
  inner.map(phase => strand(fiber(radians(alpha - 10), phase), turn, 0.03, '#6f86c9')),
  outer.map(phase => strand(fiber(radians(alpha + 10), phase), turn, 0.03, '#2f9a9a')),
])
