import { curve, surface, type Triple } from 'kit/math'
import { page, sheet, tube } from 'kit/page'

const p = page({ title: 'Knots on a torus', about: 'Wind a curve around the torus both ways.' })
const long = p.slider('The long way', { min: 1, max: 9, step: 1, value: 2 })
const short = p.slider('The short way', { min: 0, max: 9, step: 1, value: 3 })

const turn = [0, 2 * Math.PI] as const
const torus = (u: number, v: number): Triple => {
  const r = 2 + Math.cos(v)
  return [r * Math.cos(u), r * Math.sin(u), Math.sin(v)]
}
const space = await p.space({ radius: 3.2, floor: -1.6 })
space.draw('torus', [], () => sheet(surface(turn, turn, torus), { color: 'ivory' }))
space.draw('knot', [long, short], (long, short) =>
  tube(
    curve(turn, t => torus(long * t, short * t)),
    { radius: 0.07, color: 'crimson', closed: true, segments: 600 },
  ),
)
