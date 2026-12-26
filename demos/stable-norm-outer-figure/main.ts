/** The picture of stable-norm-outer, drawn with kit/figure. */
import { convexHull, polygonArea } from '@/math/geometry'
import { axes, figure, points, region } from 'kit/figure'
import { figurePage } from '../_shared/figurePage'
import { cloud, cloudArea, contactPoints, extremalPolygon, middlePolygon } from './model'

const page = figurePage(
  'Outer approximation of the stable norm ball',
  'Support lines at the directions of slope radius at most R enclose the unit ball of the modular torus. Hold Ctrl or ⌘ and scroll to look closely at a corner.',
)
const chart = figure(page.panel(), {
  x: [-1, 1],
  y: [-1, 1],
  equal: true,
  title: 'The unit ball inside a polygon of support lines',
})

const cutoff = page.slider('R', { min: 2, max: 40, step: 1, value: 2 }, draw)
const lines = page.select('Support lines at each point', ['both extremes', 'their mean'], draw)
const showInner = page.checkbox('Inner polygon', false, draw)

const boundary = points(
  cloud.map(({ point }) => point),
  { role: 'muted', size: 1.8 },
)

function draw() {
  const R = cutoff.value
  const outer = lines.value === 'both extremes' ? extremalPolygon(R) : middlePolygon(R)
  const touching = contactPoints(R)
  const inner = convexHull(touching)
  const reach = 1.05 * Math.max(...outer.flat().map(Math.abs))
  chart.setView({ x: [-reach, reach], y: [-reach, reach] })
  chart.draw([
    axes(),
    region(outer, { role: 'accent', outline: true, fill: 0.12 }),
    showInner.value ? region(inner, { role: 'second', outline: true, width: 1.5 }) : [],
    boundary,
    points(touching, { size: 4 }),
  ])
  page.say(
    `${touching.length} contact points. Areas: inner ${polygonArea(inner).toFixed(4)}, ball about ${cloudArea.toFixed(4)}, outer ${polygonArea(outer).toFixed(4)}.`,
  )
}
draw()

Object.assign(window, { chart, cutoff })
