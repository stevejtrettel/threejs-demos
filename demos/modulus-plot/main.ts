// The surface of height |f(x + iy)|, after World/worlds/complex/modulusPlot.
import GUI from 'three-study/addons/libs/lil-gui.module.min.js'
import * as T from 'three-study/webgpu'
import { attribute, float, mix, positionLocal, uv, vec2, vec3 } from 'three-study/tsl'
import { surface, type Range } from 'kit/math'
import { complex, exp, log, phaseColor, rational, sin, tan, type Complex } from 'kit/math/complex'
import { gridInk, sheet } from 'kit/three'
import { glossy, hsb, worldStage } from '../_shared/studies/world-stage.ts'

interface Example {
  f(z: Complex): Complex
  /** The rectangle of x and y. */
  x: Range
  y: Range
}

const examples: Record<string, Example> = {
  'sin z': { f: sin, x: [-12, 12], y: [-8 / 3, 8 / 3] },
  'tan z': { f: tan, x: [-4, 4], y: [-4, 4] },
  'exp z': { f: exp, x: [-8, 8], y: [-8, 8] },
  '1/(z² − 1)': { f: rational([1], [-1, 0, 1]), x: [-4, 4], y: [-4, 4] },
  'log z': { f: log, x: [-4, 4], y: [-4, 4] },
}
const settings = { f: 'sin z', color: 'Height' }

const samples = [401, 401] as const

// The bottom of the plot sits three units down, as in the original. Poles
// throw, and the sheet leaves a hole there.
function modulusSheet({ f, x, y }: Example, material: T.Material) {
  const graph = surface(x, y, (x, y) => [x, f(complex(x, y)).abs() - 3, -y])
  const mesh = sheet(graph, { samples, material })
  const colors = new Float32Array(3 * samples[0] * samples[1])
  mesh.plan.forEach((x, y, k) => {
    if (mesh.issues.has(k)) return
    const color = new T.Color().setRGB(...phaseColor(f(complex(x, y))), T.SRGBColorSpace)
    color.toArray(colors, 3 * k)
  })
  mesh.geometry.setAttribute('phase', new T.BufferAttribute(colors, 3))
  return mesh
}

// Two grids on the domain and level curves of |f| every tenth of a unit.
const domainGrid = gridInk(uv().mul(80))
  .mul(0.1)
  .add(gridInk(uv().mul(400)).mul(0.04))
const levels = gridInk(vec2(positionLocal.y.mul(10), float(0.5)))
const byHeight = hsb(positionLocal.y.div(3), float(0.5), float(0.5)).sub(vec3(levels.mul(0.2)))
const materials: Record<string, T.Material> = {
  Height: glossy(byHeight.add(domainGrid)),
  Phase: glossy(mix(attribute<'vec3'>('phase', 'vec3'), vec3(0), gridInk(uv().mul(80)).mul(0.3))),
}

const stage = await worldStage()
// Look down the real axis, along the row of zeros of sin z.
stage.camera.position.set(8, 4, -2)
let mesh = modulusSheet(examples[settings.f]!, materials[settings.color]!)
stage.scene.add(mesh)

function rebuild() {
  mesh.removeFromParent()
  mesh.dispose()
  mesh = modulusSheet(examples[settings.f]!, materials[settings.color]!)
  stage.scene.add(mesh)
}

const gui = new GUI({ title: 'Modulus plot' })
gui.add(settings, 'f', Object.keys(examples)).onChange(rebuild)
gui.add(settings, 'color', Object.keys(materials)).onChange(rebuild)

stage.start(() => {})
