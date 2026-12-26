import * as T from 'three-study/webgpu'
import {
  cameraPosition,
  frontFacing,
  mix,
  normalLocal,
  positionLocal,
  select,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
} from 'three-study/tsl'
import { curve } from 'kit/math'
import { gridInk, tube } from 'kit/three'
import type { Palette } from '../_shared/studies/palettes.ts'
import { extent, limit, normal, point } from '../associate-family/model.ts'
import { visibilitySamples } from '../associate-family/visibility.ts'
import { movingSheet as cutSheet } from '../associate-family/moving-sheet.ts'
import { domain, thread } from './model.ts'

const { PI, cos, sin } = Math

export function movingSheet(material: T.Material) {
  return cutSheet(domain, material, [193, 97])
}

export function drawing() {
  const group = new T.Group()
  const visibility = visibilitySamples()
  const { w, h } = visibility
  const sky = new T.DataTexture(visibility.values, w, h, T.RGFormat)
  sky.magFilter = sky.minFilter = T.LinearFilter
  const coord = uv()
  const coverage = texture(
    sky,
    coord
      .mul(vec2(w - 1, h - 1))
      .add(0.5)
      .div(vec2(w, h)),
  )
  const daylight = select(frontFacing, coverage.r, coverage.g)
  const paper = new T.MeshStandardNodeMaterial({ roughness: 0.92, side: T.DoubleSide })
  const deep = uniform(new T.Color()),
    body = uniform(new T.Color()),
    lip = uniform(new T.Color())
  const ink = uniform(new T.Color()),
    weight = uniform(1)
  const fromWaist = coord.y.sub(0.5).abs().mul(2)
  const outer = mix(deep, body, smoothstep(0.0, 0.85, fromWaist))
  const inner = mix(body, lip, smoothstep(0.0, 0.9, fromWaist))
  const pigment = select(frontFacing, outer, inner)
  const rules = gridInk(coord.mul(vec2(32, 12)), 1.05)
  const fine = gridInk(coord.mul(vec2(128, 48)), 0.7)
  const net = rules.mul(0.48).max(fine.mul(0.13)).mul(weight)
  const contact = smoothstep(0.009, 0.043, fromWaist).mul(0.5).add(0.5)
  paper.colorNode = mix(pigment, ink, net)
    .mul(mix(0.56, 1, daylight))
    .mul(contact)
  paper.aoNode = daylight

  const sheet = movingSheet(paper)
  const { patch } = sheet
  const clay = new T.MeshStandardNodeMaterial({ roughness: 0.68 })
  const cord = new T.MeshStandardNodeMaterial({ roughness: 0.45 })
  const path = tube(thread(0), { radius: 0.057, sides: 20, segments: 192, material: cord })
  // Test a thinner dashed stroke just in front of the real cord, along the
  // same sightline. This skips the cord's own depth and its contact with the
  // sheet. All meshes here are in world coordinates. Tube u is arc length / 2π.
  const hidden = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthFunc: T.GreaterDepth,
  })
  const stroke = positionLocal.sub(normalLocal.mul(0.025))
  hidden.positionNode = mix(stroke, cameraPosition, 0.007)
  hidden.opacityNode = smoothstep(-0.3, 0.35, coord.x.mul(2 * PI * 40).cos()).mul(0.7)
  const echo = new T.Mesh(path.geometry, hidden)
  echo.renderOrder = 1
  const bead = new T.SphereGeometry(0.115, 32, 20)
  const ends = [new T.Mesh(bead, cord), new T.Mesh(bead, cord)] as const
  group.add(patch, path, ...ends)
  const borders = [-1, 1]
    .flatMap(side => [
      (theta: number) => curve(domain.u, u => point(u, side * extent, theta)),
      (theta: number) => curve(domain.v, v => point(side * PI, v, theta)),
    ])
    .map((trace, i) => {
      const mesh = tube(trace(0), {
        radius: i % 2 ? 0.026 : 0.019,
        sides: 12,
        segments: 160,
        material: clay,
      })
      group.add(mesh)
      return { trace, mesh }
    })
  for (const child of group.children) child.castShadow = child.receiveShadow = true
  group.add(echo)

  const dash = new T.LineDashedMaterial({
    dashSize: 0.075,
    gapSize: 0.06,
    depthTest: false,
    transparent: true,
  })
  const chord = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    dash,
  )
  const distances = new T.BufferAttribute(new Float32Array(2), 1)
  chord.geometry.setAttribute('lineDistance', distances)
  chord.renderOrder = 2
  // Treat the oriented normal as a diagram annotation. Its positive end
  // points into the sheet on back-facing picks, so draw it over both sides.
  const marker = new T.MeshStandardNodeMaterial({
    roughness: 0.55,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const arrow = new T.Group()
  const stem = new T.Mesh(new T.CylinderGeometry(0.021, 0.021, 0.8, 12), marker)
  const tip = new T.Mesh(new T.ConeGeometry(0.087, 0.23, 24), marker)
  const pin = new T.Mesh(bead, marker)
  pin.scale.setScalar(0.82)
  stem.position.y = 0.4
  tip.position.y = 0.885
  stem.renderOrder = 3
  tip.renderOrder = 4
  pin.renderOrder = 5
  arrow.add(stem, tip)
  group.add(chord, pin, arrow)
  let angle = -1,
    u = -2.1,
    v = 0.65,
    join = false

  function probe(x: number, y: number) {
    u = T.MathUtils.clamp(x, -PI, PI)
    v = T.MathUtils.clamp(y, -extent, extent)
    pin.position.set(...point(u, v, angle))
    arrow.position.copy(pin.position)
    arrow.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...normal(u, v)))
  }

  function update(theta: number) {
    if (angle === theta) return
    angle = theta
    sheet.update(theta)
    visibility.update(theta)
    sky.needsUpdate = true
    path.update(thread(theta))
    borders.forEach(({ trace, mesh }, i) => {
      mesh.visible = i !== 3 || angle > 0
      if (mesh.visible) mesh.update(trace(theta))
    })
    ends[0].position.set(-cos(angle), 0, -PI * sin(angle))
    ends[1].position.set(-cos(angle), 0, PI * sin(angle))
    ends[1].visible = angle > 0
    chord.geometry.setFromPoints(ends.map(e => e.position))
    chord.geometry.computeBoundingSphere()
    distances.setX(1, 2 * PI * sin(theta))
    distances.needsUpdate = true
    chord.visible = join && angle > 0 && angle < limit
    probe(u, v)
  }

  function style(
    colors: Palette,
    dark: boolean,
    grid: boolean,
    showChord: boolean,
    showNormal: boolean,
  ) {
    deep.value.set(colors.stops[0]).lerp(new T.Color(colors.stops[1]), 0.35)
    body.value.set(colors.stops[1])
    lip.value.set(colors.stops[2]).lerp(new T.Color(0xfff6e0), 0.29)
    ink.value.set(colors.ink)
    weight.value = grid ? 1 : 0
    clay.color.copy(lip.value)
    cord.color.set(colors.curve)
    hidden.color.copy(cord.color)
    cord.emissive.copy(cord.color).multiplyScalar(0.24)
    dash.color.set(dark ? 0xfff8dc : 0x332a3b)
    join = showChord
    chord.visible = join && angle > 0 && angle < limit
    pin.visible = arrow.visible = showNormal
    marker.color.set(colors.probe)
    marker.emissive.copy(marker.color).multiplyScalar(0.35)
  }

  function dispose() {
    for (const obj of [
      echo,
      hidden,
      path,
      patch,
      ...borders.map(b => b.mesh),
      stem.geometry,
      tip.geometry,
      bead,
      marker,
      chord.geometry,
      dash,
      paper,
      sky,
      clay,
      cord,
    ])
      obj.dispose()
  }
  return {
    group,
    update,
    style,
    dispose,
    patch,
    pin,
    arrow,
    probe,
    nudge(dx: number, dy: number) {
      probe(u + dx, v + dy)
    },
  }
}
