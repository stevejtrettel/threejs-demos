import * as T from 'three-study/webgpu'
import {
  color,
  float,
  hash,
  instanceIndex,
  mix,
  normalView,
  positionGeometry,
  uniform,
  varying,
  vec3,
} from 'three-study/tsl'

type Scalar = T.Node<'float'>
type Point = T.Node<'vec3'>
type Material = T.MeshBasicNodeMaterial

/** The recent positions of many particles, on the GPU. A drawing only reads them,
 * so that it can change while the motion is paused. */
export interface TrailSource {
  /** How many particles have a trail. */
  readonly capacity: number
  /** How many positions of each are kept. */
  readonly length: number
  /** How many steps back the trail of the current instance goes without a break. */
  readonly available: Scalar
  /** The position of the current instance a number of steps ago. */
  past: (offset: Scalar) => Point
}

/** The same trails seen through a map. Several drawings can share one history. */
export function mapTrail(source: TrailSource, project: (p: Point) => Point): TrailSource {
  const { capacity, length, available } = source
  return { capacity, length, available, past: offset => project(source.past(offset)) }
}

/** Ribbon and Comet are flat strips that face the camera, and Comet has a round
 * nose. Bead and Tube are solid, and Bead is a thin tube with a ball at its head. */
export const trailStyles = ['Ribbon', 'Comet', 'Bead', 'Tube'] as const
export type TrailStyle = (typeof trailStyles)[number]

/** The sides of a tube. */
const sides = 10

/** Draw trails for an orthographic camera that looks along the z axis. The matrix
 * turns the positions to face it. */
export function trailDrawing(source: TrailSource, rotation: T.Node<'mat3'>) {
  const { length, available } = source
  /** How many steps back to draw. */
  const span = uniform(1)
  const strength = uniform(1)
  const width = uniform(0.005)
  const tubeRadius = uniform(0.005)
  const headRadius = uniform(0.01)
  const low = uniform(new T.Color())
  const mid = uniform(new T.Color())
  const tip = uniform(new T.Color())

  // Each particle has its own color between low and mid, and brightens toward the
  // tip color at the head.
  const tint = mix(low, mid, hash(instanceIndex))
  const end = available.min(span)
  const center = (i: Scalar) => rotation.mul(source.past(i))
  /** 1 at the head, falling to 0 at the end of the span. */
  const freshness = (i: Scalar) => i.div(span).oneMinus().clamp()

  /** A strip along the trail. In its geometry x goes across, y counts the steps
   * back, and z goes forward from the head. */
  function flat(round: boolean) {
    const { geometry, capIndices } = strip(length, round)
    const material = new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    })
    // Rows beyond the end of the trail collapse onto it.
    const i = positionGeometry.y.min(end)
    const t = freshness(i)
    const chord = center(i.sub(1)).sub(center(i.add(1)))
    // A trail that stands still, or comes toward the camera, has no direction here.
    const forward = chord.xy
      .length()
      .lessThan(1e-7)
      .select(vec3(1, 0, 0), vec3(chord.xy, 0).div(chord.xy.length().max(1e-7)))
    const across = vec3(forward.y.negate(), forward.x, 0)
    const radius = round ? width.mul(1.55).mul(t.pow(0.85)) : width.mul(t.sqrt())
    const offset = across.mul(positionGeometry.x).add(forward.mul(positionGeometry.z))
    material.positionNode = center(i).add(offset.mul(radius))
    material.colorNode = varying(mix(tint, tip, t.pow(round ? 3 : 6)))
    material.opacityNode = varying((round ? t.sqrt() : t.mul(t)).mul(strength))
    return { mesh: instances(geometry, material), capIndices }
  }

  /** A ring at each step, perpendicular to the trail. A shader works out each ring
   * alone, so it cannot carry a frame along the trail. A fixed reference axis keeps
   * neighboring rings aligned, except where the trail runs along it. */
  function shaft() {
    const steps = length - 1
    const geometry = new T.CylinderGeometry(1, 1, steps, sides, steps, true)
    const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
    const i = positionGeometry.y
      .negate()
      .add(steps / 2)
      .min(end)
    const chord = source.past(i.sub(1)).sub(source.past(i.add(1)))
    const tangent = chord
      .length()
      .lessThan(1e-7)
      .select(vec3(0, 1, 0), chord.div(chord.length().max(1e-7)))
    const reference = tangent.z
      .abs()
      .greaterThan(0.998)
      .select(vec3(1, 0, 0), vec3(0, 0, 1))
    const axis = tangent.cross(reference).normalize()
    const normal = axis.mul(positionGeometry.x).add(tangent.cross(axis).mul(positionGeometry.z))
    const pigment = mix(tint, tip, freshness(i).pow(2))
    material.positionNode = rotation.mul(source.past(i).add(normal.mul(tubeRadius)))
    material.colorNode = glaze(
      varying(rotation.mul(normal)).normalize(),
      varying(pigment),
      strength,
    )
    return instances(geometry, material)
  }

  /** A ball at one step of the trail. */
  function ball(i: Scalar, radius: Scalar, fresh: Scalar) {
    const material = new T.MeshBasicNodeMaterial()
    material.positionNode = center(i).add(positionGeometry.mul(radius))
    material.colorNode = glaze(normalView, varying(mix(tint, tip, fresh)), strength)
    return instances(new T.IcosahedronGeometry(1, 2), material)
  }

  const ribbon = flat(false)
  const comet = flat(true)
  const tube = shaft()
  const head = ball(float(0), headRadius, float(1))
  const tail = ball(end, tubeRadius, freshness(end).pow(2))
  const flats = [ribbon, comet]
  const solids = [tube, head, tail]
  const meshes = [ribbon.mesh, comet.mesh, ...solids]
  const group = new T.Group()
  group.add(...meshes)
  group.visible = false

  function set(style: TrailStyle, count: number, steps: number, radius: number, exposure: number) {
    span.value = Math.min(length - 1, Math.max(1, steps))
    strength.value = exposure
    width.value = radius
    tubeRadius.value = style === 'Bead' ? 0.55 * radius : radius
    headRadius.value = style === 'Bead' ? 2.25 * radius : radius
    ribbon.mesh.visible = style === 'Ribbon'
    comet.mesh.visible = style === 'Comet'
    for (const mesh of solids) mesh.visible = style === 'Bead' || style === 'Tube'
    for (const mesh of meshes) mesh.count = Math.min(source.capacity, count)
    for (const { mesh, capIndices } of flats)
      mesh.geometry.setDrawRange(0, capIndices + 6 * span.value)
    tube.geometry.setDrawRange(0, 6 * sides * span.value)
  }

  /** On a dark page the flat trails add their light. On paper that would vanish. */
  function paint(stops: readonly [string, string, string], dark: boolean) {
    low.value.set(stops[0])
    mid.value.set(stops[1])
    tip.value.set(dark ? stops[2] : stops[0])
    const blending = dark ? T.AdditiveBlending : T.NormalBlending
    for (const { mesh } of flats) {
      if (mesh.material.blending === blending) continue
      mesh.material.blending = blending
      mesh.material.needsUpdate = true
    }
  }

  function dispose() {
    group.removeFromParent()
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }

  return { group, set, paint, dispose }
}

/** One copy for each trail. The shader places them, so Three.js does not know
 * where they are and must not leave them out. */
function instances(geometry: T.BufferGeometry, material: Material) {
  const mesh = new T.Mesh<T.BufferGeometry, Material>(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

/** A strip with two vertices for each step. The round one also has half a disk in
 * front, on the same leading edge. It does not overlap the strip, since light that
 * is added twice would show. Its triangles come first, before the ones that a
 * shorter trail leaves out. */
function strip(length: number, round: boolean) {
  const vertices: number[] = []
  const indices: number[] = []
  for (let j = 0; j < length; j++) vertices.push(-1, j, 0, 1, j, 0)
  if (round) {
    const parts = 12
    let last = 1
    for (let k = 1; k <= parts; k++) {
      const angle = (Math.PI * k) / parts
      const next = vertices.length / 3
      vertices.push(Math.cos(angle), 0, Math.sin(angle))
      if (k > 1) indices.push(1, last, next)
      last = next
    }
  }
  const capIndices = indices.length
  for (let j = 0; j < 2 * (length - 1); j += 2) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return { geometry, capIndices }
}

/** A glossy surface with unit normal n: a main light, a light from the side, and
 * a sharp highlight. */
function glaze(n: Point, pigment: Point, strength: Scalar) {
  const key = n.dot(vec3(-0.45, 0.72, 0.53)).max(0)
  const rim = n.dot(vec3(0.82, 0.55, -0.14)).max(0)
  const shine = n
    .dot(vec3(-0.26, 0.41, 0.874))
    .clamp()
    .pow(42)
  return pigment
    .mul(key.mul(0.92).add(0.27).add(rim.mul(0.4)))
    .add(color('#edfdff').mul(shine.mul(0.85).add(rim.pow(6).mul(0.55))))
    .mul(strength)
}
