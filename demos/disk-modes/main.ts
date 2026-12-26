// Standing waves on a round drum, after World/worlds/pde/eigenfunctionsDisk.
import GUI from 'three-study/addons/libs/lil-gui.module.min.js'
import type { Mesh } from 'three-study/webgpu'
import { positionLocal, uniform } from 'three-study/tsl'
import { surface } from 'kit/math'
import { besselJ, besselZero } from 'kit/math/special'
import { sheet } from 'kit/three'
import { glossy, signedHeight, worldStage } from '../_shared/studies/world-stage.ts'

const radius = 5
const settings = { m: 2, n: 2, amplitude: 0.5 }

// J_m(λr) cos(mθ) with λ = j_{m,n}/radius, which vanishes on the rim. It
// solves −Δu = λ²u, so it oscillates with frequency λ.
function drum(m: number, n: number) {
  const zero = besselZero(m, n)
  const lambda = zero / radius
  const scale = 10 / Math.sqrt(zero)
  const shape = surface([0, radius], [0, 2 * Math.PI], (r, theta) => [
    r * Math.cos(theta),
    scale * besselJ(m, lambda * r) * Math.cos(m * theta),
    -r * Math.sin(theta),
  ])
  return { shape, lambda }
}

const stage = await worldStage()
const stretch = uniform(1)
const material = glossy(signedHeight(positionLocal.y.mul(stretch).mul(2)))
let lambda = 1
let mesh: Mesh | undefined

function rebuild() {
  mesh?.removeFromParent()
  mesh?.dispose()
  const mode = drum(settings.m, settings.n)
  lambda = mode.lambda
  mesh = sheet(mode.shape, { samples: [257, 257], material })
  stage.scene.add(mesh)
}
rebuild()

const gui = new GUI({ title: 'Disk eigenfunctions' })
gui.add(settings, 'n', 1, 10, 1).onChange(rebuild)
gui.add(settings, 'm', 0, 10, 1).onChange(rebuild)
gui.add(settings, 'amplitude', 0, 1, 0.01)

stage.start(time => {
  const height = settings.amplitude * Math.sin(lambda * time)
  stretch.value = height
  // A flat scale of exactly zero has no normals.
  mesh!.scale.y = Math.abs(height) < 1e-4 ? 1e-4 : height
})
