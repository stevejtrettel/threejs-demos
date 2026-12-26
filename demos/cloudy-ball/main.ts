import { rods } from 'kit/three'
import { lab, slider } from '../_shared/studies/lab.ts'
import { clearSkin, roomStage } from '../_shared/studies/ray-room.ts'
import { center, COUNT, radius, summary, walks } from './model.ts'

const colors = ['#ffc02e', '#ff7a4d', '#f4f0df', '#4fd3c4', '#6aa8ff']

const page = lab({
  title: 'Inside a <em>cloudy ball</em>',
  description: `A ray enters wax, milk or skin at one point, wanders, and leaves somewhere else. Here are ${COUNT} walks of one ray. Light that comes out all over is what makes such things look soft.`,
  sidebar: '',
  controls:
    slider('mfp', 'Mean free path', 0.05, 2, 0.15, 0.01) +
    slider('forward', 'Forward scattering', -0.9, 0.95, 0.85, 0.05),
  hint: 'Drag to orbit',
  math: `<h2>A random walk with a wall around it</h2>
  <p>In a cloud, light flies straight for a random distance and then turns. The distances are exponential, and their average is the <b>mean free path</b> ℓ. The ball has radius 2.</p>
  <p><b>Forward scattering</b> g is the average cosine of the angle turned. At 0 every direction is equally likely. Near 1 the light barely turns. Skin and milk have g near 0.9. The angles follow the Henyey–Greenstein law.</p>
  <p>After many turns only ℓ/(1 − g) matters. A cloud with ℓ = 0.2 and g = 0.5 spreads light much as one with ℓ = 0.4 and g = 0.</p>
  <p>The surface here lets light straight through, as in the original scene.</p>`,
})
const stage = await roomStage(page.canvas)
stage.addBall(center, radius, clearSkin('#bfe6d2', 0.16))

let seed = 1
let steps = 0
let paths = walks(0.15, 0.85, seed)
const drawing = rods(paths, { radius: 0.018, color: k => colors[k % colors.length]! })
stage.scene.add(drawing)

function restart() {
  paths = walks(page.value('mfp'), page.value('forward'), seed)
  drawing.update(paths)
  const { scatterings, returned } = summary(paths)
  page.el('stats').textContent =
    `${scatterings.toFixed(0)} turns on average · ${(100 * returned).toFixed(0)}% leave on the near side`
}
for (const id of ['mfp', 'forward']) {
  page.input(id).addEventListener('input', () => {
    steps = Infinity
    restart()
  })
}
page.el('reset').onclick = () => {
  seed++
  steps = 0
  restart()
  page.toggle(true)
}
stage.onOrbit(page.invalidate)
restart()

page.start(seconds => {
  // The longest walks take hundreds of steps, so speed up as they go.
  if (seconds > 0) steps += seconds * (2 + steps / 2)
  drawing.showFirst(steps)
  if (steps > Math.max(...paths.map(path => path.length))) page.toggle(false)
  stage.render()
})
