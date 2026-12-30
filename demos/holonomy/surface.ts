// The surface, colored by its curvature: strongly inside the loop and faintly outside.
import * as T from 'three-study/webgpu'
import {
  abs,
  color,
  float,
  max,
  mix,
  normalWorld,
  positionLocal,
  select,
  smoothstep,
  tanh,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three-study/tsl'
import { surface, type Pair, type Triple } from 'kit/math'
import { look, paint, palette } from 'kit/page'
import { gridInk } from 'kit/three'
import { curvatureMap, grounds, SIZE, type GroundName } from './model'

/** Three ways to draw it, to choose from. */
export const styles = ['Studio', 'Plaster', 'Ink'] as const
export type Style = (typeof styles)[number]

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
const dark = look === 'dark'
const colors = dark
  ? { flat: '#77736c', round: '#e0566a', saddle: '#4d93dd', plaster: '#a39d93' }
  : { flat: '#fbf6ee', round: '#e0304c', saddle: '#1f6fd6', plaster: '#fffaf0' }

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
  const hue = select(K.greaterThan(0), color(colors.round), color(colors.saddle))

  const studio = paint('white', { roughness: 0.5, bothSides: true })
  studio.clearcoat = 0 // its glints are only specks on a surface of many hills
  studio.colorNode = mix(color(colors.flat), hue, amount.mul(mix(float(0.42), float(1), within)))

  const plaster = paint('white', { roughness: 0.95, bothSides: true })
  plaster.clearcoat = 0
  plaster.colorNode = mix(
    color(colors.plaster),
    hue,
    amount.mul(mix(float(0.1), float(0.95), within)),
  )

  const ink = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  // Five printed tints, and three tones of shade. Printed colors are not lit, so they are made
  // brighter here by as much as the page's exposure takes away.
  const tint = amount.mul(5).round().div(5)
  const toLamp = normalWorld.dot(vec3(-0.45, -0.35, 0.82))
  const step = (from: number) => smoothstep(from, from + 0.02, toLamp).mul(0.09)
  const tone = float(0.82).add(step(0.55)).add(step(0.8))
  const sheet = mix(color(palette.paper), hue, tint.mul(mix(float(0.3), float(0.85), within)))
  const lines = gridInk(chart.mul(onSphere.mul(1.5).add(2.5)), 1.1)
  ink.colorNode = mix(sheet.mul(tone), color(palette.ink), lines.mul(0.55)).mul(dark ? 1.1 : 1.7)

  return {
    materials: { Studio: studio, Plaster: plaster, Ink: ink } satisfies Record<Style, T.Material>,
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

/** Light for each style. The page has a lamp, a second one behind, a sky and a room. */
export function lights(scene: T.Scene) {
  const [key, rim] = scene.children.filter(
    child => child instanceof T.DirectionalLight,
  ) as T.DirectionalLight[]
  const sky = scene.children.find(child => child instanceof T.HemisphereLight) as T.HemisphereLight
  const above = key!.position.clone()
  const usual = [key!.intensity, rim!.intensity, sky.intensity, scene.environmentIntensity] as const

  return (style: Style) => {
    const plaster = style === 'Plaster'
    ;[key!.intensity, rim!.intensity, sky.intensity, scene.environmentIntensity] = usual
    key!.position.copy(above)
    if (!plaster) return
    // One window, low and to the left, so that every hill has a lit side and a dark one.
    key!.position.set(-8, -2, 5.6)
    key!.intensity = 5
    rim!.intensity = 0.15
    sky.intensity = 0.35
    scene.environmentIntensity *= 0.55
  }
}
