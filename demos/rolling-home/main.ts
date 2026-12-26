import { scale, type Triple } from 'kit/math'
import { color, mix, positionLocal } from 'three-study/tsl'
import { SU2 } from 'kit/math/lie'
import { arrows, ball, page, paint, rods } from 'kit/page'
import { distance, rollAround, rollTo, scaled, setOut, turned, unit } from './model.ts'

const p = page({
  title: 'Roll a ball home',
  about:
    'The small ball rolls without slipping and without spinning in place. Drag it around any loop and bring it back to its ghost. It returns turned.',
})
const radius = p.slider('Ball radius', { min: 0.08, max: 0.5, step: 0.01, value: 0.22 })
const speed = p.slider('Speed', { min: 0.1, max: 3, step: 0.05, value: 0.8 })

// A ball of another size would have turned differently, so its trip starts again.
const trip = p.state('trip', [radius], () => setOut(unit([Math.sqrt(3), 0, 1])))
p.motion(
  'Round a latitude',
  trip,
  [speed, radius],
  (trip, dt, speed, r) => rollAround(trip, speed * dt, r),
  { running: false },
)

p.button('Start from here', () => trip.change(({ contact }) => setOut(contact)))
p.button('Roll to the ghost', () => trip.change(trip => rollTo(trip, trip.home, radius.value)))
p.readout('Turned by', [trip], trip => `${((turned(trip) * 180) / Math.PI).toFixed(1)}°`)
p.readout('Distance from the ghost', [trip], ({ contact, home }) =>
  distance(contact, home).toFixed(3),
)

const space = await p.space({ radius: 1.3, from: [3, 2, 2], caption: 'Drag the ball' })

const globe = paint('#5f7f95', { roughness: 0.6 })
const quarters = paint('white', { roughness: 0.3 })
quarters.colorNode = mix(
  color('#f3ecd9'),
  color('#d9481c'),
  positionLocal.x.mul(positionLocal.y).mul(positionLocal.z).step(0),
)
const ghostly = paint('#f3ecd9', { opacity: 0.35 })
const axes = [
  { along: [1, 0, 0], solid: paint('#d9481c'), faint: paint('#d9481c', { opacity: 0.4 }) },
  { along: [0, 1, 0], solid: paint('#3e938f'), faint: paint('#3e938f', { opacity: 0.4 }) },
  { along: [0, 0, 1], solid: paint('#4a5fb5'), faint: paint('#4a5fb5', { opacity: 0.4 }) },
] as const

const centerOver = (contact: Triple, r: number) => scaled(contact, 1 + r)
const spoke = (center: Triple, r: number, direction: Triple) =>
  [center, scale(1.7 * r, direction)] as const

space.draw('globe', [], () => ball([0, 0, 0], { radius: 1, material: globe }))
space.draw('rolling ball', [trip, radius], ({ contact, turn }, r) => {
  const center = centerOver(contact, r)
  return [
    ball(center, { radius: r, material: quarters, turn }),
    axes.map(({ along, solid }) =>
      arrows([spoke(center, r, SU2.act(turn, along))], {
        radius: 0.014,
        color: 'white',
        material: solid,
      }),
    ),
  ]
})
space.draw('ghost', [trip, radius], ({ home }, r) => {
  const center = centerOver(home, r)
  return [
    ball(center, { radius: r, material: ghostly }),
    axes.map(({ along, faint }) =>
      arrows([spoke(center, r, along)], { radius: 0.014, material: faint }),
    ),
  ]
})
space.draw('path', [trip], ({ path }) =>
  rods([path.map(q => q && scaled(q, 1.004))], { radius: 0.01, color: '#7a1f2c' }),
)

// The hand moves on the sphere of centers. The grip is the way from there to the center of the
// ball, so that taking the ball by its edge does not roll it.
space.grab(trip, {
  press(pointer, { contact }) {
    if (pointer.hit?.name !== 'rolling ball') return null
    const hand = pointer.onSphere([0, 0, 0], 1 + radius.value)
    return centerOver(contact, radius.value).map((x, i) => x - hand[i]!)
  },
  move(pointer, trip, offset) {
    const hand = pointer.onSphere([0, 0, 0], 1 + radius.value)
    return rollTo(trip, unit(hand.map((x, i) => x + offset[i]!) as unknown as Triple), radius.value)
  },
})
