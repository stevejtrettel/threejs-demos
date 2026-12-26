import { rods } from 'kit/three'
import { lab, slider } from '../_shared/studies/lab.ts'
import { clearSkin, roomStage } from '../_shared/studies/ray-room.ts'
import { center, COUNT, outcomes, radius, reflectedAtFront } from './model.ts'

const page = lab({
  title: 'One ray, <em>rough glass</em>',
  description: `A single ray meets a glass ball ${COUNT} times. Each time it is reflected or refracted by chance. Gold light goes through. Blue light was reflected at the front.`,
  sidebar: '',
  controls:
    slider('roughness', 'Roughness', 0, 0.6, 0.1, 0.005) +
    slider('index', 'Refractive index', 1, 2.5, 1.5, 0.01) +
    slider('aim', 'Aim', -0.5, 0.3, 0, 0.001),
  hint: 'Drag to orbit',
  math: `<h2>Two laws at every crossing</h2>
  <p><b>Snell</b> gives the direction: sin θ = n sin θ′. Going out of the glass, light at more than the critical angle cannot leave, and is reflected inside.</p>
  <p><b>Fresnel</b> gives the odds. At right angles the reflected share is ((n − 1)/(n + 1))², which is 4% for n = 1.5. It rises to 1 at grazing angles.</p>
  <p><b>Roughness.</b> The surface is made of tiny flat facets. The roughness is their median slope: at 0.1, half of the facets tilt by less than 5.7°. Both laws hold exactly at each facet.</p>
  <p>If a facet would send light the wrong way through the surface, another facet is chosen. That stands in for light bouncing between facets.</p>`,
})
const stage = await roomStage(page.canvas)
stage.addBall(center, radius, clearSkin('#bfe6d2', 0.22))

let current = outcomes(0, 1.5, 0.1)
const drawing = rods(current.paths, {
  radius: 0.016,
  joint: 0.045,
  color: k => (reflectedAtFront(current.paths[k]!) ? '#46c8ff' : '#ffb52e'),
})
stage.scene.add(drawing)

let time = 0
let stale = true
for (const id of ['roughness', 'index', 'aim'])
  page.input(id).addEventListener('input', () => {
    stale = true
  })
page.input('aim').addEventListener('pointerdown', () => page.toggle(false))
page.el('reset').onclick = () => {
  time = 0
  stage.resetView()
  page.toggle(true)
}
stage.onOrbit(page.invalidate)

page.start(seconds => {
  if (seconds > 0) {
    time += seconds
    page.input('aim').value = String(0.3 * Math.sin(time / 3) - 0.1)
    page.output('aim')
    stale = true
  }
  if (stale) {
    current = outcomes(page.value('aim'), page.value('index'), page.value('roughness'))
    drawing.update(current.paths)
    stale = false
  }
  const reflected = current.paths.filter(reflectedAtFront).length
  page.el('stats').textContent =
    `${((100 * reflected) / COUNT).toFixed(1)}% reflected at the front · smooth glass ${(100 * current.share).toFixed(1)}%`
  stage.render()
})
