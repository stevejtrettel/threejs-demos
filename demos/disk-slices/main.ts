import { Group } from 'three-study/webgpu'
import { curve } from 'kit/math'
import { axes, figure, graph, region, type Pair } from 'kit/figure'
import { disks, tube } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { profiles, slices, type Profile } from './model.ts'
import './style.css'

const names = Object.keys(profiles) as (keyof typeof profiles)[]
const rules = ['left', 'midpoint', 'right'] as const
const page = lab({
  title: 'Slicing a <em>solid</em>',
  description:
    'Turn a graph about its axis and cut the solid into disks. The area of each disk is the height of one bar, so the volume of the disks is the area of the bars.',
  sidebar:
    tabs('profile', 'Profile', names) +
    tabs('rule', 'Radius measured at', ['left face', 'middle', 'right face']) +
    '<section><div>Area of the cross section, π f(x)²</div><div id="area" class="graph"></div></section>',
  controls: slider('count', 'Disks', 1, 200, 24) + slider('at', 'Follow a disk', 0, 1, 0.35, 0.001),
  hint: 'Drag to orbit. Drag over the bars to choose a disk',
  math: `<h2>The volume of a solid of revolution</h2>
  <p>The solid is all points within |f(x)| of the axis. Its cross section at x is a disk of area π f(x)².</p>
  <div class="formula">V = ∫ π f(x)² dx ≈ Σ π f(xₖ)² Δx</div>
  <p>Measured in the middle, the error falls like 1/n². Measured at one face it usually falls like 1/n. The ball is an exception, because its area is zero at both ends.</p>
  <p>The beads repeat, and equal steps over whole periods add up to the exact volume as soon as there are five disks.</p>
  <p>Where f is negative the disk is orange. Its volume still counts as positive, because the radius is squared.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [3.5, 3, 9], floor: -2.6 })

const ABOVE = '#35a5a9'
const BELOW = '#e8683a'
const FOLLOWED = '#ffc44d'

let profile: Profile = profiles.Bell
let cut = slices(profile, 24, 'midpoint')
let followed = 0
let rule = 1

const solid = disks(cut.disks, {
  color: k => (k === followed ? FOLLOWED : cut.heights[k]! < 0 ? BELOW : ABOVE),
})
const outline = tube(
  curve([0, 1], x => [x, 0, 0]),
  { radius: 0.02, segments: 600, color: '#ffffff' },
)
const model = new Group().add(solid, outline)
model.traverse(object => {
  object.castShadow = object.receiveShadow = true
})
stage.scene.add(model)

const look = {
  background: { color: 'transparent' },
  axis: { color: 'var(--muted)' },
  number: { color: 'var(--muted)', font: 11 },
  label: { color: 'var(--text)', font: 13 },
  curve: { color: 'var(--text)', width: 1.5 },
}
const chart = figure(page.el('area'), {
  x: [-10, 10],
  y: [0, 1],
  zoom: false,
  look,
  title: 'Area of the cross section',
})

/** Fit the solid to the stage and its area to the figure. */
function choose(next: Profile) {
  profile = next
  const [a, b] = profile.range
  outline.update(curve([a, b], x => [x, profile.f(x), 0]))
  const highest = Math.max(...slices(profile, 400, 'midpoint').areas)
  const thickest = Math.sqrt(highest / Math.PI)
  const scale = Math.min(6.4 / (b - a), 1.9 / thickest)
  model.scale.setScalar(scale)
  model.position.x = (-scale * (a + b)) / 2
  chart.setView({ x: [a, b], y: [0, 1.1 * highest] })
}

function drawBars() {
  const bars = cut.parts.map(([left, right], k): Pair[] => [
    [left, 0],
    [right, 0],
    [right, cut.areas[k]!],
    [left, cut.areas[k]!],
  ])
  const outline = bars.length <= 100
  const of = (keep: (r: number) => boolean) =>
    bars.filter((_, k) => k !== followed && keep(cut.heights[k]!))
  chart.draw([
    region(
      of(r => r >= 0),
      { color: ABOVE, fill: 0.5, outline, width: 0.8 },
    ),
    region(
      of(r => r < 0),
      { color: BELOW, fill: 0.5, outline, width: 0.8 },
    ),
    region(bars[followed]!, { color: FOLLOWED, fill: 0.9, outline: true, width: 0.8 }),
    axes(),
    graph(cut.area, { from: profile.range[0], to: profile.range[1] }),
  ])
}

function setPosition(at: number) {
  page.input('at').value = String(at)
}
chart.grab({
  press: () => true,
  move: pointer => {
    const [a, b] = profile.range
    page.toggle(false)
    setPosition((pointer.at[0] - a) / (b - a))
    page.invalidate()
  },
})
page.bind('profile', index => choose(profiles[names[index]!]))
page.bind(
  'rule',
  index => {
    rule = index
  },
  rule,
)
page.input('at').addEventListener('input', () => page.toggle(false))
page.el('reset').onclick = () => {
  position = 0
  setPosition(0)
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)
choose(profiles.Bell)

let position = page.value('at')
page.start(seconds => {
  // The slider rounds to its step, so add up the time in a number of its own.
  if (seconds) {
    position = (position + 0.12 * seconds) % 1
    setPosition(position)
  } else position = page.value('at')

  const n = page.value('count')
  followed = Math.min(n - 1, Math.floor(position * n))
  cut = slices(profile, n, rules[rule]!)
  solid.update(cut.disks)
  drawBars()
  page.output('at', `area ${cut.areas[followed]!.toFixed(2)}`)
  const error = cut.volume - profile.volume
  page.el('stats').textContent =
    `disks ${cut.volume.toFixed(4)} · solid ${profile.volume.toFixed(4)} · error ${error.toFixed(4)}`
  stage.render()
})
