import { circle } from 'kit/math'
import { ball, page, paint, tube } from 'kit/page'
import { copiesMesh, HALF_SPACE, look, material, pictures } from './drawing'
import { fly, honeycomb, honeycombs, REACH, startingView, type Name } from './model'

const p = page({
  title: 'Honeycombs of hyperbolic space',
  about:
    'Equal solids fill hyperbolic space, though each looks smaller toward the edge. Fly from cell to cell and the pattern never ends.',
  notes: `
    <p>The honeycomb {p, q, r} is made of regular solids whose faces have p sides, with q
    faces at each corner. Around each edge there are r of them. In flat space only cubes do
    this, four to an edge. A hyperbolic solid has smaller angles the larger it is, so there is
    room for five cubes, or for four dodecahedra with right angles.</p>
    <h2>One tetrahedron</h2>
    <p>Four mirrors make the whole pattern. Mirrors i and j meet at an angle π/m, with</p>
    <div class="formula">m₀₁ = p, &nbsp; m₁₂ = q, &nbsp; m₂₃ = r</div>
    <p>and at right angles otherwise. The tetrahedron between them has its corners at a vertex,
    and in the middle of an edge, a face and a cell.</p>
    <h2>Vertices at infinity</h2>
    <p>With six around an edge, or for octahedra four, the solids are as large as they can be.
    Their corners lie on the edge of the picture, infinitely far away.</p>
    <h2>The pictures</h2>
    <p>Poincaré’s ball and the half-space show true angles, and edges are arcs of circles.
    Klein’s ball shows straight edges. The tubes have the same true thickness everywhere.</p>
  `,
})

const names = Object.keys(honeycombs) as Name[]
const name = p.choice('{p, q, r}', names)
const picture = p.choice('Picture', pictures)
const reach = p.slider('How far', { min: 1, max: REACH, value: 3, format: x => x.toFixed(1) })
const faces = p.choice('Cell around you', ['Glass', 'Open'] as const)

const made = p.step('honeycomb', [name], honeycomb)
const view = p.state('view', [made], startingView)
p.motion('Fly', view, [made], (view, dt, made) => fly(made, view, 0.3 * dt), { running: false })
p.readout('Cells', [name], name => honeycombs[name].cells)

const edges = material('#27598f', '#d9622b', { bothSides: true })
const corners = material('#1d3f63', '#b44a1c')
const glass = material('#efc35a', '#efc35a', { opacity: 0.32, bothSides: true, roughness: 0.2 })

p.show('view', [view, picture, reach], look)

const space = await p.space({ up: 'z', radius: 0.95, from: [3, -4, 1.7], floor: -1.05 })
space.draw('edges', [made], ({ near, far }) => [copiesMesh(near, edges), copiesMesh(far, edges)])
space.draw('vertices', [made], ({ vertices }) => vertices && copiesMesh(vertices, corners))
space.draw('cell', [made, faces], ({ cell }, faces) => {
  if (faces === 'Open') return null
  const mesh = copiesMesh(cell, glass)
  mesh.castShadow = false
  return mesh
})

const rim = paint('#8fa6b5', { opacity: 0.07, roughness: 0.1 })
space.draw('edge of space', [picture], picture =>
  picture === 'Upper half-space'
    ? tube(circle([0, 0, HALF_SPACE.floor], HALF_SPACE.radius * HALF_SPACE.size), {
        radius: 0.006,
        color: '#7a8b96',
        closed: true,
      })
    : ball([0, 0, 0], { radius: 1, material: rim }),
)
