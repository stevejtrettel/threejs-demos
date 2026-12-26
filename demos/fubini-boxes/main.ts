import { Group } from 'three-study/webgpu'
import { boxes } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { doubleSum, examples, LAYOUT, REACH, solids } from './model.ts'

const names = Object.keys(examples) as (keyof typeof examples)[]
const page = lab({
  title: 'One volume, <em>three</em> ways',
  description:
    'Add up a square of boxes. Gather each row into a slab on the right, or each column into a slab behind. Every way gives the volume of the one block in the corner.',
  sidebar: tabs('example', 'Surface', names),
  controls:
    slider('count', 'Boxes on a side', 1, 100, 20) + slider('row', 'Follow a row', 0, 100, 35),
  hint: 'Drag to orbit. The golden row and the golden slab have the same volume',
  math: `<h2>Fubini’s theorem</h2>
  <p>A box stands on each cell of a square grid and is as high as f in the middle of the cell. Boxes that hang below the plane count as negative and are orange.</p>
  <div class="formula">Σⱼ (Σᵢ fᵢⱼ Δx) Δy = Σᵢ (Σⱼ fᵢⱼ Δy) Δx</div>
  <p>For a finite sum this only says that the order of adding does not matter. As the boxes shrink it becomes the theorem that a double integral can be done one variable at a time.</p>
  <p>The slabs are ${LAYOUT.slab} thick and the block is ${LAYOUT.block} by ${LAYOUT.block}, so that their volumes can be compared with the boxes by eye.</p>
  <p>The exact volumes are 20 Si(20) sin t for the ripples, 160 sin 5 sin t for the wave and 3 (40/π)² for the dome.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [7, 8, 9.5], floor: -1.3 })

const ABOVE = 0x35a5a9
const BELOW = 0xe8683a
const FOLLOWED = 0xffc44d

let example: (typeof examples)[keyof typeof examples] = examples.Ripples
let time = 0
let sum = doubleSum(example.height(time), 20)
let row = 0
const sign = (z: number) => (z < 0 ? BELOW : ABOVE)

const first = solids(sum)
const drawings = {
  cells: boxes(first.cells, {
    color: k => {
      const j = Math.floor(k / sum.parts.length)
      return j === row ? FOLLOWED : sign(sum.heights[j]![k % sum.parts.length]!)
    },
  }),
  rows: boxes(first.rows, { color: j => (j === row ? FOLLOWED : sign(sum.rows[j]!)) }),
  columns: boxes(first.columns, { color: i => sign(sum.columns[i]!) }),
  block: boxes(first.block, { color: () => sign(sum.byRows) }),
}
// Turn the model's z upward. Exchanging two coordinates would show its mirror image.
const model = new Group().add(...Object.values(drawings))
model.rotation.x = -Math.PI / 2
const SCALE = 0.18
model.scale.setScalar(SCALE)
const middle = (LAYOUT.gap + LAYOUT.block) / 2
model.position.set(-SCALE * middle, 0, SCALE * middle)
model.traverse(object => {
  object.castShadow = object.receiveShadow = true
})
stage.scene.add(model)

page.bind('example', index => {
  example = examples[names[index]!]
})
page.el('reset').onclick = () => {
  time = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

page.start(seconds => {
  time += 0.7 * seconds
  const n = page.value('count')
  sum = doubleSum(example.height(time), n)
  row = Math.min(n - 1, Math.floor((n * page.value('row')) / 100))
  page.output('row', `y = ${(((2 * row + 1) / n) * REACH - REACH).toFixed(1)}`)
  const pieces = solids(sum)
  drawings.cells.update(pieces.cells)
  drawings.rows.update(pieces.rows)
  drawings.columns.update(pieces.columns)
  drawings.block.update(pieces.block)
  page.el('stats').textContent =
    `boxes ${sum.byBoxes.toFixed(2)} · rows ${sum.byRows.toFixed(2)} · columns ${sum.byColumns.toFixed(2)} · exact ${example.volume(time).toFixed(2)}`
  stage.render()
})
