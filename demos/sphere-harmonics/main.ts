// Vibrations of a sphere, after World/worlds/pde/eigenfunctionsSphere.
import GUI from 'three-study/addons/libs/lil-gui.module.min.js'
import * as T from 'three-study/webgpu'
import { attribute, uniform } from 'three-study/tsl'
import { surface } from 'kit/math'
import { sphericalHarmonic } from 'kit/math/special'
import { sheet } from 'kit/three'
import { glossy, signedHeight, worldStage } from '../_shared/studies/world-stage.ts'

const plots = ['Displacement', 'Modulus', 'Polar']
const settings = { l: 4, m: 2, amplitude: 1, plot: 'Displacement', trueFrequency: false }

// Re Y_l^m for m ≥ 0 and Im Y_l^|m| for m < 0.
function harmonic(theta: number, phi: number) {
  const m = Math.min(Math.abs(settings.m), settings.l)
  const value = sphericalHarmonic(settings.l, m, theta, phi)
  return settings.m < 0 ? value.im : value.re
}

const sphere = surface([0, Math.PI], [0, 2 * Math.PI], (theta, phi) => [
  Math.sin(theta) * Math.cos(phi),
  Math.cos(theta),
  -Math.sin(theta) * Math.sin(phi),
])

const stage = await worldStage()
const swing = uniform(1)
const material = glossy(signedHeight(attribute<'float'>('harmonic', 'float').mul(swing).mul(4)))
const mesh = sheet(sphere, { samples: [129, 257], material })
const points = mesh.geometry.getAttribute('position') as T.BufferAttribute
const directions = Float32Array.from(points.array)
const values = new Float32Array(points.count)
mesh.geometry.setAttribute('harmonic', new T.BufferAttribute(values, 1))
stage.scene.add(mesh)

function evaluate() {
  mesh.plan.forEach((theta, phi, k) => {
    values[k] = harmonic(theta, phi)
  })
  mesh.geometry.getAttribute('harmonic').needsUpdate = true
}
evaluate()

// The harmonic sets the distance from the center in one of three ways.
function distance(value: number, wave: number) {
  if (settings.plot === 'Modulus') return 7.5 * Math.abs(value)
  if (settings.plot === 'Polar') return 7.5 * value
  return 2.5 * (1 + settings.amplitude * wave * value)
}

const gui = new GUI({ title: 'Spherical harmonics' })
gui.add(settings, 'l', 0, 15, 1).onChange(evaluate)
gui.add(settings, 'm', -15, 15, 1).onChange(evaluate)
gui.add(settings, 'amplitude', 0.01, 3, 0.01)
gui.add(settings, 'plot', plots)
gui.add(settings, 'trueFrequency').name('frequency √l(l+1)')

stage.start(time => {
  const { l } = settings
  const frequency = settings.trueFrequency ? Math.sqrt(l * (l + 1)) / 4 : 1
  const wave = Math.sin(frequency * time)
  swing.value = wave
  for (let k = 0; k < values.length; k++) {
    const r = distance(values[k]!, wave)
    points.setXYZ(k, r * directions[3 * k]!, r * directions[3 * k + 1]!, r * directions[3 * k + 2]!)
  }
  points.needsUpdate = true
  mesh.geometry.computeVertexNormals()
})
