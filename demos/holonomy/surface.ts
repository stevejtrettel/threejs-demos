// The surface, colored by its curvature: strongly inside the loop and faintly outside.
import * as T from 'three-study/webgpu'
import {
  abs,
  color,
  float,
  materialColor,
  max,
  mix,
  positionLocal,
  select,
  tanh,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three-study/tsl'
import { surface, type Pair, type Triple } from 'kit/math'
import { material, palette } from 'kit/page'
import { curvatureMap, grounds, SIZE, type GroundName } from './model'

/** How each surface is placed in the picture, and how strong its colors are. */
const staging = {
  'Hills and saddles': { size: 1, lift: 0, reach: SIZE, strength: 1 },
  Sphere: { size: 2, lift: 0.85, reach: 4.2, strength: 0.4 },
} as const

export const place = (name: GroundName, [x, y, z]: Triple): Triple => {
  const { size, lift } = staging[name]
  return [size * x, size * y, size * z + lift]
}
export const unplace = (name: GroundName, [x, y, z]: Triple): Triple => {
  const { size, lift } = staging[name]
  return [x / size, y / size, (z - lift) / size]
}

/** The whole surface, over rings around the middle. */
export function shapeOf(name: GroundName) {
  const { X } = grounds[name]
  const turn = [0, 2 * Math.PI] as const
  if (name === 'Sphere')
    return surface([0, Math.PI], turn, (r, a) =>
      place(name, [Math.sin(r) * Math.cos(a), Math.sin(r) * Math.sin(a), Math.cos(r)]),
    )
  return surface([0, SIZE], turn, (r, a) =>
    place(name, X.evaluate(r * Math.cos(a), r * Math.sin(a))),
  )
}

const MAP = 256
const SHEET = 1024

export function paintSurface() {
  const size = uniform(1)
  const lift = uniform(0)
  const reach = uniform(1)
  const strength = uniform(1)
  const onSphere = uniform(0)

  // The curvature and the inside of the loop are pictures over the chart.
  const curvature = new T.DataTexture(
    new Uint16Array(MAP * MAP),
    MAP,
    MAP,
    T.RedFormat,
    T.HalfFloatType,
  )
  curvature.minFilter = curvature.magFilter = T.LinearFilter
  const canvas = new OffscreenCanvas(SHEET, SHEET)
  const inside = new T.CanvasTexture(canvas as unknown as HTMLCanvasElement)
  inside.colorSpace = T.NoColorSpace
  inside.anisotropy = 8

  const p = positionLocal.sub(vec3(0, 0, lift)).div(size)
  const flat = vec2(p.x, p.y)
  const chart = select(onSphere.equal(1), flat.div(max(p.z.add(1), 1e-3)), flat)
  const uv = chart.div(reach.mul(2)).add(0.5).clamp(0, 1)
  const K = texture(curvature, uv).r
  const within = texture(inside, uv).r
  const amount = tanh(abs(K).mul(strength).mul(2.6))
  const hue = select(K.greaterThan(0), color(palette.plus), color(palette.minus))

  const painted = material('surface')
  painted.colorNode = mix(materialColor, hue, amount.mul(mix(float(0.1), float(0.95), within)))

  return {
    material: painted,
    show(name: GroundName) {
      const stage = staging[name]
      size.value = stage.size
      lift.value = stage.lift
      reach.value = stage.reach
      onSphere.value = name === 'Sphere' ? 1 : 0
      strength.value = stage.strength / grounds[name].strongest
      const values = curvatureMap(grounds[name], stage.reach, MAP)
      ;(curvature.image.data as Uint16Array).set(
        Array.from(values, x => T.DataUtils.toHalfFloat(x)),
      )
      curvature.needsUpdate = true
    },
    /** Fill in what the loop goes around. */
    fill(name: GroundName, loop: readonly Pair[]) {
      const { reach } = staging[name]
      const pen = canvas.getContext('2d')!
      const at = (x: number) => ((x / reach + 1) * SHEET) / 2
      pen.fillStyle = 'black'
      pen.fillRect(0, 0, SHEET, SHEET)
      pen.fillStyle = 'white'
      pen.beginPath()
      for (const [x, y] of loop) pen.lineTo(at(x), SHEET - at(y))
      pen.fill()
      inside.needsUpdate = true
    },
  }
}
