import * as T from 'three-study'
import { drag, gaussCurvature } from 'kit/math/mechanisms'
import { lab, slider } from '../_shared/studies/lab.ts'
import { beads, grab, linkageDrawing, stage } from '../_shared/studies/mechanismView.ts'
import { bars, launch, pointsAt, rods, sphereAt } from './model.ts'

const page = lab({
  title: 'Geodesics of <em>four rods</em>',
  description:
    'Every pose of the chain is a point of the sphere. Let go, and the chain coasts along a geodesic. Drag the ball or a red joint, and throw it.',
  sidebar: '',
  controls: slider('L', 'Distance between the pins', 2.05, 3.95, 3, 0.01),
  hint: 'Drag the ball or a joint · Drag elsewhere to turn',
  math: `<h2>The sphere of poses</h2>
    <p>Four rods of length 1 hang between two pins at distance L. For 2 < L < 4 their poses form a
    sphere. The kinetic energy of the joints, each of mass 1, is a Riemannian metric on it. With no
    forces but those of the rods, the chain moves along geodesics at constant speed.</p>
    <p>The sphere drawn here is only a map. Its height says how far the last rod has turned, and its
    round shape is not the metric. The number shown is the true Gaussian curvature at the ball,
    computed from the rods. Its integral over the sphere is 4π.</p>
    <p>The motion uses joint positions, not latitude and longitude, so nothing special happens at
    the poles.</p>`,
})
const { canvas, value } = page
const view = stage(canvas, [0, 0.4, 7.6])
view.controls.addEventListener('change', page.invalidate)

const globe = new T.Group()
globe.position.y = 0.75
globe.rotation.set(-Math.PI / 2, 0, -Math.PI / 2) // z is up, and x comes toward us
const ground = new T.Mesh(
  new T.SphereGeometry(1, 64, 48),
  // The path shows faintly through from the far side.
  new T.MeshStandardMaterial({ color: '#e2d8c0', roughness: 0.5, transparent: true, opacity: 0.8 }),
)
const ball = new T.Mesh(
  new T.SphereGeometry(0.075, 32, 20),
  new T.MeshStandardMaterial({ color: '#d2452d', roughness: 0.35 }),
)
const trail = beads(6000, 0.014, '#a5303c')
globe.add(ground, ball, trail.mesh, grid())
const chain = linkageDrawing(bars, 5, { pins: [0, 4], bar: 0.05, joint: 0.12 })
chain.group.scale.setScalar(0.75)
view.scene.add(globe, chain.group)

/** Parallels and meridians, just above the sphere. */
function grid() {
  const material = new T.LineBasicMaterial({ color: '#8d7f62' })
  const angles = Array.from({ length: 129 }, (_, i) => (Math.PI * i) / 64)
  const lines = new T.Group()
  const add = (point: (t: number) => [number, number, number]) => {
    const points = angles.map(t => new T.Vector3(...point(t)).multiplyScalar(1.002))
    lines.add(new T.Line(new T.BufferGeometry().setFromPoints(points), material))
  }
  for (let k = 0; k < 8; k++) {
    const [c, s] = [Math.cos((Math.PI * k) / 8), Math.sin((Math.PI * k) / 8)]
    add(t => [c * Math.cos(t), s * Math.cos(t), Math.sin(t)])
  }
  for (let k = 1; k < 8; k++) {
    const [c, s] = [Math.sin((Math.PI * k) / 8), Math.cos((Math.PI * k) / 8)]
    add(t => [c * Math.cos(t), c * Math.sin(t), s])
  }
  return lines
}

let model = rods(value('L'))
let state = launch(model, model.arm.start)
let holding = false
let recent: { time: number; pose: Float64Array }[] = []

function restart() {
  model = rods(value('L'))
  state = launch(model, model.arm.start)
  chain.group.position.set(-0.375 * model.L, -1.15, 0)
  trail.clear()
  page.invalidate()
}
const poseNow = () => state.slice(0, 10)

/** Hold the chain still at a pose, and remember it to measure a throw. */
function hold(pose: Float64Array) {
  state = model.law.launch(pose)
  recent = [...recent, { time: performance.now(), pose }].slice(-5)
  page.invalidate()
}

function onSphere(ray: T.Raycaster) {
  const center = globe.getWorldPosition(new T.Vector3())
  const point = new T.Vector3()
  // Past the edge of the sphere, take its nearest point.
  if (!ray.ray.intersectSphere(new T.Sphere(center, 1), point))
    ray.ray.closestPointToPoint(center, point)
  const { x, y, z } = globe.worldToLocal(point).normalize()
  return [x, y, z] as const
}

grab(canvas, view, {
  press(ray) {
    const [hit] = ray.intersectObjects([ball, ground, ...chain.joints.slice(1, 4)])
    if (!hit) return undefined
    // Off the ball, the sphere turns with the camera.
    if (
      hit.object === ground &&
      onSphere(ray).some((x, i) => Math.abs(x - ball.position.getComponent(i)) > 0.2)
    )
      return undefined
    holding = true
    recent = []
    trail.clear()
    hold(poseNow())
    return hit.object
  },
  move(object, point, ray) {
    const joint = chain.joints.indexOf(object as (typeof chain.joints)[number])
    if (joint < 0) hold(model.arm.assemble(pointsAt(onSphere(ray), model.L)))
    else {
      const { x, y } = chain.group.worldToLocal(point.clone())
      hold(drag(model.arm, poseNow(), joint, [x, y]).pose)
    }
  },
  release() {
    holding = false
    const first = recent[0]!
    const seconds = (performance.now() - first.time) / 1000
    const pose = poseNow()
    state = launch(
      model,
      pose,
      pose.map((x, i) => (x - first.pose[i]!) / seconds),
    )
    page.toggle(true)
  },
})

page.input('L').addEventListener('input', restart)
page.el('reset').onclick = restart
restart()

page.start(seconds => {
  if (seconds > 0 && !holding) {
    const run = model.law.run(state, 1.2 * seconds)
    if (run.kind !== 'complete') page.toggle(false)
    // Beads close enough to touch.
    for (let k = 1; k <= 4; k++) {
      trail.add(sphereAt(model.arm.joints(run.at(run.t * (k / 4)).pose), model.L))
    }
    state = run.y
  }
  const pose = poseNow()
  const points = model.arm.joints(pose)
  chain.place(points)
  ball.position.set(...sphereAt(points, model.L))
  view.draw()
  page.output('L', value('L').toFixed(2))
  page.el('stats').textContent = `Curvature here ${gaussCurvature(model.arm, pose).toFixed(3)}`
})
