import * as T from 'three-study'
import { drag } from 'kit/math/mechanisms'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { beads, grab, linkageDrawing, stage, type Point } from '../_shared/studies/mechanismView.ts'
import { faceColor, faces, kinds, octahedron } from './model.ts'

const page = lab({
  title: 'An octahedron <em>that flexes</em>',
  description:
    'Twelve rigid bars. Bricard’s octahedron moves, because a half turn exchanges opposite corners. The other has the same bars between the same corners, and is locked. Pull a red corner.',
  sidebar:
    tabs('kind', 'Octahedron', ['Bricard', 'Locked']) + tabs('faces', 'Faces', ['Shown', 'Hidden']),
  controls: slider('speed', 'Speed', 0.1, 3, 1.5, 0.1),
  hint: 'Drag a red corner · Drag elsewhere to turn',
  math: `<h2>Counting is not enough</h2>
    <p>With one face fixed, three corners are free. That is 9 unknowns and 9 equations, so an octahedron
    should be rigid. In both of these one equation depends on the others, and to first order both can
    start to move.</p>
    <p>The dependence is a self-stress s, a set of forces in the bars that balances at every corner. A
    velocity v begins a motion only if Σ s |v<sub>a</sub> − v<sub>b</sub>|²/l = 0. In the locked octahedron
    this sum is not zero, so it cannot move at all. In Bricard's it is zero, and so is every later
    obstruction.</p>
    <p>Only 8 of the 12 bars are solved for: three join fixed corners, and one is redundant. The
    error shown is the largest over the other nine.</p>`,
})
const { canvas } = page
const view = stage(canvas, [4.2, 2.4, 5])
view.controls.addEventListener('change', page.invalidate)

const free = [3, 4, 5]
const center = { bricard: [0, 0.3, 1.1], locked: [0.2, 0, 0.3] }
const world = new T.Group()
const frame = new T.Group()
frame.rotation.x = -Math.PI / 2 // the axis of the half turn is up
frame.add(world)
view.scene.add(frame)

const skin = [0, 1].map(color => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(36), 3))
  const material = new T.MeshStandardMaterial({
    color: color ? '#e0a458' : '#3f9c99',
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    roughness: 0.6,
    flatShading: true,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  return { corners: faces.filter((_, n) => faceColor(n) === color).flat(), geometry, mesh }
})
const trails = free.map(() => beads(8000, 0.012, '#d2452d'))
const drawing = linkageDrawing(octahedron('bricard').bars, 6, {
  pins: [0, 1, 2],
  bar: 0.032,
  joint: 0.085,
})
world.add(drawing.group, ...skin.map(({ mesh }) => mesh), ...trails.map(({ mesh }) => mesh))

let which = 0
let model = octahedron('bricard')
let state = model.first
let note = ''
let holding = false

function restart() {
  const kind = kinds[which]!
  model = octahedron(kind)
  state = model.first
  note = ''
  const [x, y, z] = center[kind]
  world.position.set(-x!, -y!, -z!)
  for (const trail of trails) trail.clear()
  page.toggle(true)
}

function place(points: readonly Point[]) {
  drawing.place(points)
  for (const { corners, geometry } of skin) {
    const position = geometry.attributes.position!
    corners.forEach((corner, i) =>
      position.setXYZ(i, ...(points[corner] as [number, number, number])),
    )
    position.needsUpdate = true
  }
}

const messages = {
  arrived: '',
  edge: '',
  unfinished: '',
  locked: 'Locked: a bar would have to stretch',
  singular: 'The bars do not say how to go on from here',
}

grab(canvas, view, {
  press(ray) {
    const [hit] = ray.intersectObjects(free.map(i => drawing.joints[i]!))
    if (hit) holding = true
    return hit?.object
  },
  move(object, point) {
    const joint = drawing.joints.indexOf(object as (typeof drawing.joints)[number])
    const { x, y, z } = world.worldToLocal(point.clone())
    const { pose, reason = 'arrived' } = drag(model.body, state.slice(0, 18), joint, [x, y, z])
    state = model.law.launch(pose)
    note = reason === 'edge' && model.kind === 'locked' ? messages.locked : messages[reason]
    page.invalidate()
  },
  release() {
    holding = false
    if (model.kind === 'locked') return
    // Go on from here, in the one direction there is or its opposite.
    state = model.law.launch(
      state.slice(0, 18),
      model.body.inspect(state.slice(0, 18)).motions[0],
      1,
    )
    for (const trail of trails) trail.clear()
    page.invalidate()
  },
})

page.bind('kind', index => {
  which = index
  restart()
})
page.bind('faces', index => {
  for (const { mesh } of skin) mesh.visible = index === 0
})
page.el('reset').onclick = restart
restart()

page.start(seconds => {
  if (seconds > 0 && !holding) {
    const run = model.law.run(state, page.value('speed') * seconds)
    if (run.kind === 'complete') {
      state = run.y
      // Beads close enough to touch.
      for (let n = 1; n <= 6; n++) {
        const points = model.body.joints(run.at(run.t * (n / 6)).pose)
        free.forEach((i, k) => trails[k]!.add(points[i]!))
      }
    } else {
      note = run.reason === 'locked' ? messages.locked : messages.singular
      page.toggle(false)
    }
  }
  const pose = state.slice(0, 18)
  place(model.body.joints(pose))
  view.draw()
  page.el('stats').textContent =
    note || `Largest error in a bar ${model.body.residual(pose).toExponential(0)}`
})
