import * as T from 'three-study/webgpu'
import { floor, fract, mix, step, uniform, uv } from 'three-study/tsl'
import { curve, type Triple } from 'kit/math'
import { samplePath, svgPath } from 'kit/paths'
import { balls, page, paint, tube } from 'kit/page'
import { angularMomentum, dance, readOrbits, type Dance } from './model.ts'
import table from './orbits.txt?raw'
import './style.css'

const orbits = readOrbits(table)

const p = page({
  title: 'Three masses, one curve',
  about:
    'Three equal masses chase each other around a single curve, held together only by gravity. Choose any of 345 orbits.',
  notes: `<h2>Choreographies</h2>
  <p>Three masses of 1/3 attract each other by Newton’s law. In a choreography they follow one closed curve x, each a third of a period behind the next.</p>
  <div class="formula">x(t), &nbsp; x(t + T/3), &nbsp; x(t + 2T/3)</div>
  <p>The first is the figure eight, which Cris Moore found in 1993 and Alain Chenciner and Richard Montgomery proved to exist in 2000. Carles Simó found hundreds more by computer. These are 345 of his.</p>
  <p>All are scaled to energy −1/2, and drawn at the same size. The figure eight is the only one here with no angular momentum. The atlas is in order of period.</p>
  <p>Each curve has a mirror line, and running time backward gives the mirror image of the motion. So a sixth of a period of all three masses determines everything. The page computes that much and reflects it. The <b>seam</b> is the distance between the pieces where they should meet.</p>`,
})
const speed = p.slider('Speed', { min: 0.1, max: 2, step: 0.1, value: 0.5 })
const trailLength = p.slider('Trail', { min: 0.05, max: 1, step: 0.05, value: 0.6 })
const chosen = p.state('orbit', [], () => 0)
const time = p.state('time', [chosen], () => 0)
p.motion('Dance', time, [speed], (time, dt, speed) => time + speed * dt)

/** The curve as seen from above, with x to the right and y away from the viewer. */
const path = ({ period, place }: Dance) => samplePath([0, period], place, { segments: 480 })
/** The distance from the center of mass to the farthest point of the curve. */
const reach = (motion: Dance) => Math.max(...path(motion).points.map(p => Math.hypot(...p!)))

const motion = p.step('motion', [chosen], index => dance(orbits[index]!))
/** Every orbit is drawn at the same size. */
const onStage = p.step('place', [motion], motion => {
  const scale = 2.5 / reach(motion)
  return (t: number): Triple => {
    const [x, y] = motion.place(t)
    return [scale * x, 0, -scale * y]
  }
})
p.readout('Orbit', [chosen], index => orbits[index]!.number)
p.readout('Period', [motion], ({ period }) => period.toFixed(3))
p.readout('Angular momentum', [chosen], index => angularMomentum(orbits[index]!).toFixed(3))
p.readout('Seam', [motion], ({ gap }) => gap.toExponential(0))

const atlas = p.panel({ caption: 'Arrow keys step through the atlas', share: 2 })
const space = await p.space({
  up: 'y',
  radius: 2.7,
  from: [0, 7.6, 6.2],
  floor: -0.45,
  caption: 'Drag to turn',
})

// The tube's first texture coordinate is time, as a part of the period. From it
// each point of the curve knows which mass passed last, and how long ago.
const colors = ['#f6f1e4', '#ff7a59', '#4fc3b0'] as const
const masses = colors.map(color => new T.Color(color)) as [T.Color, T.Color, T.Color]
const now = uniform(0)
const fade = uniform(1)
const sincePassed = fract(now.sub(uv().x)).mul(3)
const last = floor(sincePassed)
const strength = fract(sincePassed).div(fade).oneMinus().clamp()
// The masses are at now, now + 1/3 and now + 2/3. Going back from the first,
// the next one met is the third.
const trail = mix(mix(masses[0], masses[2], step(0.5, last)), masses[1], step(1.5, last))
const material = paint('#3b5a6d', { roughness: 0.35 })
material.colorNode = mix(new T.Color(0x3b5a6d), trail, strength.pow(1.5))
material.emissiveNode = trail.mul(strength.pow(3)).mul(0.35)
p.show('trail', [time, motion, trailLength], (time, { period }, length) => {
  now.value = (time / period) % 1
  fade.value = length
})

space.draw('curve', [motion, onStage], ({ period }, onStage) =>
  tube(curve([0, period], onStage), { radius: 0.03, material, segments: 3000, sides: 10 }),
)
space.draw('masses', [time, motion, onStage], (time, { delay }, onStage) =>
  balls(
    colors.map((_, k) => onStage(time + k * delay)),
    { radius: 0.1, color: k => colors[k]! },
  ),
)

// The atlas

atlas.id = 'atlas'
const thumbs = orbits.map((orbit, index) => {
  const thumb = document.createElement('button')
  thumb.title = thumb.ariaLabel = `Orbit ${orbit.number}`
  thumb.onclick = () => chosen.set(index)
  return thumb
})
atlas.append(...thumbs)
p.show('atlas', [chosen], index => {
  thumbs.forEach((thumb, i) => thumb.setAttribute('aria-pressed', String(i === index)))
})
atlas.addEventListener('keydown', event => {
  const across = getComputedStyle(atlas).gridTemplateColumns.split(' ').length
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[event.key]
  const next = move && chosen.value + move
  if (!next || !thumbs[next]) return
  event.preventDefault()
  thumbs[next].focus()
  chosen.set(next)
})

/** Draw the small pictures a few at a time, so that the page can be used at once. */
function* sketches() {
  for (const [index, orbit] of orbits.entries()) {
    const motion = dance(orbit)
    const size = reach(motion)
    const outline = svgPath(path(motion), ([x, y]) => [
      +(x / size).toFixed(3),
      +(-y / size).toFixed(3),
    ])
    thumbs[index]!.innerHTML =
      `<svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d="${outline}"/></svg>`
    yield
  }
}
const waiting = sketches()
function sketchMore() {
  const deadline = performance.now() + 10
  while (performance.now() < deadline) if (waiting.next().done) return
  setTimeout(sketchMore)
}
sketchMore()
