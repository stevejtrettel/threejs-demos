import { uv, vec2 } from 'three-study/tsl'
import { curve, surface, type Triple } from 'kit/math'
import {
  ball,
  balls,
  boxes,
  disks,
  material,
  moved,
  page,
  paint,
  sheet,
  tube,
  turned,
} from 'kit/page'
import { LENGTH, onward, passThrough, path, ribbon, SIDE, twist, WIDTH, type Pose } from './model'

const p = page({
  title: 'The belt trick',
  about:
    'Turn the block twice, and passing the ribbon around it takes out the twist. Turn it once and nothing does.',
  notes: `
    <p>At each place the ribbon is turned from how it leaves the wall. So a ribbon is a path of
    rotations, from no rotation at all to that of the block.</p>
    <h2>The sphere</h2>
    <p>Every rotation is given by two unit quaternions, q and −q. Follow the ribbon from the wall,
    where q = 1, and choose q without jumps. That gives a path in the 3-sphere of unit
    quaternions, and for our ribbons it lies on the ordinary sphere of the w + xi + zk. The top
    is 1 and the bottom is −1, which is the same rotation.</p>
    <p>Turning the block by θ takes the end of the path to</p>
    <div class="formula">cos(θ/2) + sin(θ/2) i</div>
    <p>After one turn that is −1. The block looks as it did, but the path runs from top to bottom.
    However you pull it, its ends stay there, and it cannot become the single point 1, which is the
    flat ribbon. After two turns the path is a loop, and a loop on a sphere slides off.</p>
    <h2>How it moves</h2>
    <p>Think of the space around the block as nested spheres, and turn each one by the rotation at
    its place on the path. The innermost turns with the block and the outermost stands still with
    the wall. This stirs space but does not tear it, so the ribbon never cuts through itself.</p>
    <h2>In between</h2>
    <p>For any turn of the block, passing the ribbon around it once changes the twist by exactly
    720°. That is all that can be changed. In the words of topology, the rotations have a
    fundamental group with two elements.</p>`,
})

const turns = p.choice('Pass it after', ['One turn', 'Two turns'] as const, 'Two turns')
const pose = p.state('pose', [], (): Pose => ({ turn: 0, pass: 0 }))
p.slider('Turn the block', {
  of: pose,
  read: ({ turn }) => (180 * turn) / Math.PI,
  write: (pose, degrees) => ({ ...pose, turn: (Math.PI * degrees) / 180 }),
  min: 0,
  max: 720,
  format: degrees => `${Math.round(degrees)}°`,
})
p.slider('Pass the ribbon', {
  of: pose,
  read: ({ pass }) => pass,
  write: (pose, pass) => ({ ...pose, pass }),
  min: 0,
  max: 1,
  format: pass => `${Math.round(100 * pass)}%`,
})
p.motion('Run', pose, [turns], onward)
p.readout('Twist', [pose], twist)

// The ribbon, from a wall to a block

const space = await p.space({
  radius: 1.95,
  center: [LENGTH * 0.62, 0, 0],
  from: [0.9, -4, 2.2],
  share: 3,
})
const brass = Object.assign(paint('#c9a24a'), { metalness: 0.5, roughness: 0.3 })
const cloth = material('accent', { back: 'surface', grid: uv().mul(vec2(26, 1)) })

const shape = p.step('ribbon', [pose], ribbon)
space.draw('ribbon', [shape], ({ point }) =>
  sheet(surface([0, 1], [-1, 1], point), { material: cloth, samples: [321, 7] }),
)
const slab = (x: readonly [number, number], y: number, z: number) =>
  [
    [x[0], -y, -z],
    [x[1], y, z],
  ] as [Triple, Triple]
space.draw('wall', [], () => [
  boxes([slab([-0.12, 0], 0.62, 0.62)], { material: material('surface') }),
  boxes([slab([0, 0.05], 0.07, WIDTH / 2 + 0.05)], { material: brass }),
])

const block = [
  boxes([slab([-SIDE, SIDE], SIDE, SIDE)], { role: 'body' }),
  boxes([slab([-SIDE - 0.05, -SIDE], 0.07, WIDTH / 2 + 0.05)], { material: brass }),
  // A mark on one face shows how it turns.
  disks([[[0, 0, SIDE], [0, 0, SIDE + 0.008], 0.075]], { role: 'surface' }),
]
space.draw('block', [shape], ({ end }) =>
  block.map(part => moved(turned(part, end), [LENGTH, 0, 0])),
)

// The path of rotations, on its sphere

const sphere = await p.space({
  radius: 1.02,
  from: [0.7, -4, 1.5],
  share: 2,
  caption: 'The ribbon as a path of rotations. Drag it',
})
const seen = ([w, x, z]: Triple): Triple => [x, -z, w]
const unseen = ([x, y, z]: Triple): Triple => [z, x, -y]

sphere.draw('sphere', [], () => [
  ball([0, 0, 0], { radius: 1, role: 'surface', veil: true }),
  // 1 and −1, which are the same rotation.
  balls(
    [
      [0, 0, 1],
      [0, 0, -1],
    ],
    { radius: 0.035 },
  ),
])
sphere.draw('path', [pose], pose => {
  const at = path(pose)
  return [
    tube(
      curve([0, 1], s => seen(at(s))),
      { radius: 0.022, role: 'accent', segments: 160 },
    ),
    ball(seen(at(1)), { radius: 0.055, role: 'accent' }),
  ]
})
sphere.grab(pose, {
  press: pointer => (pointer.hit?.name === 'path' ? true : null),
  move: (pointer, pose) => passThrough(pose, unseen(pointer.onSphere([0, 0, 0], 1))),
})
