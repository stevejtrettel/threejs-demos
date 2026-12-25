import * as T from 'three-study/webgpu'
import { floor, fract, mix, step, uniform, uv } from 'three-study/tsl'
import { curve } from 'kit/math'
import { samplePath, svgPath } from 'kit/paths'
import { tube } from 'kit/three'
import { lab, slider } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { angularMomentum, dance, readOrbits, type Dance } from './model.ts'
import table from './orbits.txt?raw'
import './style.css'

const orbits = readOrbits(table)

const page = lab({
  title: 'Three masses, <em>one curve</em>',
  description: 'Three equal masses chase each other around a single curve, held together only by gravity. Choose any of 345 orbits.',
  sidebar: '<div id="atlas" role="group" aria-label="Orbits"></div>',
  controls: slider('speed', 'Speed', 0.1, 2, 0.5, 0.1) + slider('trail', 'Trail', 0.05, 1, 0.6, 0.05),
  hint: 'Drag to orbit. Arrow keys step through the atlas',
  math: `<h2>Choreographies</h2>
  <p>Three masses of 1/3 attract each other by Newton’s law. In a choreography they follow one closed curve x, each a third of a period behind the next.</p>
  <div class="formula">x(t), &nbsp; x(t + T/3), &nbsp; x(t + 2T/3)</div>
  <p>The first is the figure eight, which Cris Moore found in 1993 and Alain Chenciner and Richard Montgomery proved to exist in 2000. Carles Simó found hundreds more by computer. These are 345 of his.</p>
  <p>All are scaled to energy −1/2, and drawn at the same size. The figure eight is the only one here with no angular momentum. The atlas is in order of period.</p>
  <p>Each curve has a mirror line, and running time backward gives the mirror image of the motion. So a sixth of a period of all three masses determines everything. The page computes that much and reflects it. The <b>seam</b> is the distance between the pieces where they should meet.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [0, 7.6, 6.2], floor: -0.45 })

// The tube's first texture coordinate is time, as a part of the period. From it
// each point of the curve knows which mass passed last, and how long ago.
const masses = [new T.Color(0xf6f1e4), new T.Color(0xff7a59), new T.Color(0x4fc3b0)] as const
const now = uniform(0)
const fade = uniform(1)
const sincePassed = fract(now.sub(uv().x)).mul(3)
const last = floor(sincePassed)
const strength = fract(sincePassed).div(fade).oneMinus().clamp()
// The masses are at now, now + 1/3 and now + 2/3. Going back from the first,
// the next one met is the third.
const trail = mix(mix(masses[0], masses[2], step(0.5, last)), masses[1], step(1.5, last))
const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.6 })
material.colorNode = mix(new T.Color(0x3b5a6d), trail, strength.pow(1.5))
material.emissiveNode = trail.mul(strength.pow(3)).mul(0.35)

const balls = masses.map(color => {
  const ball = new T.Mesh(new T.SphereGeometry(0.1, 48, 32), new T.MeshPhysicalNodeMaterial({ color, roughness: 0.25, clearcoat: 1 }))
  ball.castShadow = true
  stage.scene.add(ball)
  return ball
})

let shown = 0
let motion = dance(orbits[0]!)
let scale = 1
let time = 0
let drawing: ReturnType<typeof tube> | undefined

/** The curve as seen from above, with x to the right and y away from the viewer. */
function path({ period, place }: Dance) {
  return samplePath([0, period], place, { segments: 480 })
}

/** The distance from the center of mass to the farthest point of the curve. */
function reach(motion: Dance) {
  return Math.max(...path(motion).points.map(p => Math.hypot(...p!)))
}

function show(index: number) {
  thumbs[shown]!.setAttribute('aria-pressed', 'false')
  shown = index
  thumbs[shown]!.setAttribute('aria-pressed', 'true')
  const orbit = orbits[shown]!
  motion = dance(orbit)
  scale = 2.5/reach(motion)
  time = 0

  drawing?.removeFromParent()
  drawing?.dispose()
  drawing = tube(curve([0, motion.period], t => onStage(t)), { segments: 3000, sides: 10, radius: 0.03, material })
  drawing.castShadow = true
  stage.scene.add(drawing)

  page.el('stats').textContent = `Orbit ${orbit.number} · period ${motion.period.toFixed(3)}`
    + ` · angular momentum ${angularMomentum(orbit).toFixed(3)} · seam ${motion.gap.toExponential(0)}`
  page.invalidate()
}

function onStage(t: number) {
  const [x, y] = motion.place(t)
  return [scale*x, 0, -scale*y] as const
}

const atlas = page.el('atlas')
const thumbs = orbits.map((orbit, index) => {
  const thumb = document.createElement('button')
  thumb.title = thumb.ariaLabel = `Orbit ${orbit.number}`
  thumb.onclick = () => show(index)
  atlas.append(thumb)
  return thumb
})
atlas.addEventListener('keydown', event => {
  const across = getComputedStyle(atlas).gridTemplateColumns.split(' ').length
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[event.key]
  const next = move && thumbs[shown + move]
  if (!next) return
  event.preventDefault()
  next.focus()
  show(shown + move)
})

/** Draw the small pictures a few at a time, so that the page can be used at once. */
function* sketches() {
  for (const [index, orbit] of orbits.entries()) {
    const motion = dance(orbit)
    const size = reach(motion)
    const outline = svgPath(path(motion), ([x, y]) => [+(x/size).toFixed(3), +(-y/size).toFixed(3)])
    thumbs[index]!.innerHTML = `<svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d="${outline}"/></svg>`
    yield
  }
}
const waiting = sketches()
function sketchMore() {
  const deadline = performance.now() + 10
  while (performance.now() < deadline) if (waiting.next().done) return
  setTimeout(sketchMore)
}

page.el('reset').onclick = () => {
  time = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)
show(0)
sketchMore()

page.start(seconds => {
  time += seconds*page.value('speed')
  now.value = (time/motion.period) % 1
  fade.value = page.value('trail')
  for (const [k, ball] of balls.entries()) ball.position.set(...onStage(time + k*motion.delay))
  stage.render()
})
