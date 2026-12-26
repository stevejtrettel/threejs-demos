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

/** Drawing coordinates only. Offsets count samples backwards from the head.
 * available is the number of unbroken intervals for the current instance. */
export interface TrailSource {
  readonly capacity: number
  readonly length: number
  readonly available: Scalar
  past: (offset: Scalar) => Point
}
/** Apply a view when sampling. Multiple drawings can share one history. */
export function mapTrail(source: TrailSource, project: (p: Point) => Point): TrailSource {
  const { capacity, length, available } = source
  return { capacity, length, available, past: offset => project(source.past(offset)) }
}

export const trailStyles = ['Ribbon', 'Comet', 'Bead', 'Tube'] as const
export type TrailStyle = (typeof trailStyles)[number]

// Each cross-section has local coordinates (side, history offset, forward).
// The comet includes an actual semicircular fan sharing its diameter with
// the leading edge. Keeping the two disjoint avoids a bright overlap.
function strip(length: number, round: boolean) {
  const vertices: number[] = [],
    indices: number[] = []
  for (let j = 0; j < length; j++) vertices.push(-1, j, 0, 1, j, 0)
  if (round) {
    let last = 1
    for (let k = 1; k <= 12; k++) {
      const a = (Math.PI * k) / 12,
        next = vertices.length / 3
      vertices.push(Math.cos(a), 0, Math.sin(a))
      if (k > 1) indices.push(1, last, next)
      last = next
    }
  }
  const cap = indices.length
  for (let j = 0; j < 2 * (length - 1); j += 2) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return { geometry, cap }
}

// A shared orthographic drawing in camera-aligned space. The input matrix
// rotates the recorded positions. No simulation code or buffer writes here.
export function trailDrawing(source: TrailSource, rotation: T.Node<'mat3'>) {
  const group = new T.Group()
  const span = uniform(1),
    width = uniform(0.005),
    strength = uniform(1)
  const low = uniform(new T.Color()),
    mid = uniform(new T.Color()),
    tip = uniform(new T.Color())
  const tint = mix(low, mid, hash(instanceIndex))
  const end = source.available.min(span)
  const center = (i: Scalar) => rotation.mul(source.past(i))
  const direction = (i: Scalar) => center(i.sub(1)).sub(center(i.add(1)))
  const objects: T.Mesh<T.BufferGeometry, T.MeshBasicNodeMaterial>[] = []
  function add(geometry: T.BufferGeometry, material: T.MeshBasicNodeMaterial) {
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    objects.push(mesh)
    group.add(mesh)
    return mesh
  }

  function flat(round: boolean) {
    const { geometry, cap } = strip(source.length, round)
    const material = new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    })
    const i = positionGeometry.y.min(end)
    const t = i.div(span).oneMinus().clamp()
    const chord = direction(i)
    const axis = chord.xy
      .length()
      .lessThan(1e-7)
      .select(vec3(1, 0, 0), vec3(chord.xy, 0).div(chord.xy.length().max(1e-7)))
    const across = vec3(axis.y.negate(), axis.x, 0)
    const radius = round ? width.mul(1.55).mul(t.pow(0.85)) : width.mul(t.sqrt())
    material.positionNode = center(i).add(
      across.mul(positionGeometry.x).add(axis.mul(positionGeometry.z)).mul(radius),
    )
    material.colorNode = varying(mix(tint, tip, t.pow(round ? 3 : 6)))
    material.opacityNode = varying((round ? t.sqrt() : t.mul(t)).mul(strength))
    const mesh = add(geometry, material)
    return { mesh, cap }
  }
  const ribbon = flat(false),
    comet = flat(true)

  // Sweep true rings around the spatial tangent. A fixed reference axis
  // gives adjacent rings the same orientation away from its poles.
  const sides = 10
  const shaft = new T.CylinderGeometry(1, 1, source.length - 1, sides, source.length - 1, true)
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const i = positionGeometry.y
    .negate()
    .add((source.length - 1) / 2)
    .min(end)
  const delta = source.past(i.sub(1)).sub(source.past(i.add(1)))
  const tangent = delta
    .length()
    .lessThan(1e-7)
    .select(vec3(0, 1, 0), delta.div(delta.length().max(1e-7)))
  const ref = tangent.z
    .abs()
    .greaterThan(0.998)
    .select(vec3(1, 0, 0), vec3(0, 0, 1))
  const axis = tangent.cross(ref).normalize()
  const radial = axis.mul(positionGeometry.x).add(tangent.cross(axis).mul(positionGeometry.z))
  const tubeRadius = uniform(0.005)
  material.positionNode = rotation.mul(source.past(i).add(radial.mul(tubeRadius)))
  function glaze(n: Point, pigment: Point) {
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
  const gradient = mix(tint, tip, i.div(span).oneMinus().clamp().pow(2))
  material.colorNode = glaze(varying(rotation.mul(radial)).normalize(), varying(gradient))
  const tube = add(shaft, material)
  const headRadius = uniform(0.01)
  function cap(front: boolean) {
    const m = new T.MeshBasicNodeMaterial()
    const offset = front ? float(0) : end
    m.positionNode = center(offset).add(positionGeometry.mul(front ? headRadius : tubeRadius))
    m.colorNode = glaze(
      normalView,
      varying(mix(tint, tip, front ? float(1) : end.div(span).oneMinus().clamp().pow(2))),
    )
    return add(new T.IcosahedronGeometry(1, 2), m)
  }
  const head = cap(true),
    tail = cap(false)

  function set(style: TrailStyle, count: number, steps: number, radius: number, exposure: number) {
    span.value = Math.min(source.length - 1, Math.max(1, steps))
    width.value = radius
    strength.value = exposure
    for (const mesh of objects) mesh.count = Math.min(source.capacity, count)
    ribbon.mesh.visible = style === 'Ribbon'
    comet.mesh.visible = style === 'Comet'
    for (const flat of [ribbon, comet])
      flat.mesh.geometry.setDrawRange(0, flat.cap + 6 * span.value)
    tube.visible = head.visible = tail.visible = style === 'Bead' || style === 'Tube'
    tubeRadius.value = style === 'Bead' ? radius * 0.55 : radius
    headRadius.value = style === 'Bead' ? radius * 2.25 : radius
    shaft.setDrawRange(0, 6 * sides * span.value)
  }
  function paint(stops: readonly [string, string, string], dark: boolean) {
    low.value.set(stops[0])
    mid.value.set(stops[1])
    tip.value.set(dark ? stops[2] : stops[0])
    const blend = dark ? T.AdditiveBlending : T.NormalBlending
    for (const { mesh } of [comet, ribbon])
      if (mesh.material.blending !== blend) {
        mesh.material.blending = blend
        mesh.material.needsUpdate = true
      }
  }
  group.visible = false
  return {
    group,
    set,
    paint,
    dispose() {
      group.removeFromParent()
      for (const mesh of objects) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
