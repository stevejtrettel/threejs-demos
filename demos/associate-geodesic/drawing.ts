import * as T from 'three-study/webgpu'
import {
  cameraPosition,
  frontFacing,
  mix,
  normalLocal,
  positionLocal,
  select,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three-study/tsl'
import { gridInk, tube } from 'kit/three'
import { movingSheet } from '../associate-family/moving-sheet.ts'
import { D, type Answer } from './model.ts'

export type Resolution = 48 | 160
export type Palette = 'lagoon' | 'indigo'

export function drawing(first: Answer, resolution: Resolution) {
  const group = new T.Group()
  const paper = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.79 })
  const outside = uniform(new T.Color()),
    inside = uniform(new T.Color())
  const grid = gridInk(uv().mul(vec2(24, 12)), 1)
  paper.colorNode = mix(select(frontFacing, outside, inside), new T.Color(0xf5ffff), grid.mul(0.36))
  function recolor(name: Palette) {
    outside.value.set(name === 'lagoon' ? 0x297e81 : 0x545396)
    inside.value.set(name === 'lagoon' ? 0x89ccc0 : 0xaaa9e2)
  }
  recolor('lagoon')
  const cord = new T.MeshStandardNodeMaterial({
    color: 0xff531c,
    emissive: 0x9d2303,
    roughness: 0.55,
  })
  const path = tube(first.lifted, { material: cord, radius: 0.042, segments: 128 })
  // A narrower dashed copy marks occluded segments. Bias the test slightly
  // toward the eye to avoid detecting the cord's own depth.
  const hidden = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthFunc: T.GreaterDepth,
    color: 0xffbe83,
  })
  hidden.positionNode = mix(positionLocal.sub(normalLocal.mul(0.023)), cameraPosition, 0.005)
  hidden.opacityNode = smoothstep(
    -0.3,
    0.35,
    uv()
      .x.mul(2 * Math.PI * 24)
      .cos(),
  ).mul(0.94)
  const echo = new T.Mesh(path.geometry, hidden)
  const cream = new T.MeshBasicNodeMaterial({
    color: 0xffeea6,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  })
  const dot = new T.Mesh(new T.SphereGeometry(0.088, 24, 16), cream)
  const arrow = new T.Mesh(new T.ConeGeometry(0.055, 0.15, 16), cream)
  const stem = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.48, 10), cream)
  stem.position.y = 0.24
  arrow.position.y = 0.52
  const marker = new T.Group()
  marker.add(dot, arrow, stem)
  marker.renderOrder = 2
  const up = new T.Vector3(0, 1, 0)
  function mark({ position, normal }: ReturnType<Answer['probe']>) {
    marker.position.set(position.x, position.y, position.z)
    marker.quaternion.setFromUnitVectors(up, new T.Vector3(...normal))
  }

  const counts = { sheetPoints: 0, blends: 0, tubePasses: 1, replacements: 0 }
  function build(n: Resolution) {
    const sheet = movingSheet(D, paper, [n + 1, n / 2 + 1])
    counts.sheetPoints += sheet.evaluations
    return sheet
  }
  let sheet = build(resolution)
  group.add(sheet.patch, path, echo, marker)
  let shown: Answer | undefined
  function show(answer: Answer, n: Resolution) {
    const replace = resolution !== n
    if (replace) {
      const next = build(n)
      group.remove(sheet.patch)
      sheet.patch.dispose()
      sheet = next
      group.add(sheet.patch)
      resolution = n
      counts.replacements++
    }
    if (replace || answer.inputs.angle !== shown?.inputs.angle) {
      sheet.update(answer.inputs.angle)
      counts.blends++
    }
    // The normal matrix applies the inverse transpose of this stretch.
    sheet.patch.scale.z = answer.inputs.stretch
    if (shown && shown.lifted !== answer.lifted) {
      path.update(answer.lifted)
      counts.tubePasses++
    }
    shown = answer
  }
  show(first, resolution)
  function dispose() {
    group.clear()
    sheet.patch.dispose()
    path.dispose()
    for (const mesh of [dot, arrow, stem]) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    echo.dispose()
    for (const material of [paper, cord, hidden, cream]) material.dispose()
  }
  return {
    group,
    show,
    mark,
    recolor,
    dispose,
    counts,
    path,
    marker,
    get patch() {
      return sheet.patch
    },
  }
}

// Local to this renderer. Three r187's WebGPU and fallback backends bypass
// BufferAttribute.onUpload. Count the calls for the two position streams.
export function observePositions(renderer: T.WebGPURenderer, art: ReturnType<typeof drawing>) {
  type Upload = (attribute: T.BufferAttribute) => void
  const backend = renderer.backend as unknown as {
    createAttribute: Upload
    updateAttribute: Upload
  }
  const counts = { sheet: 0, tube: 0 }
  const { createAttribute, updateAttribute } = backend
  function observe(upload: Upload): Upload {
    return attribute => {
      upload.call(backend, attribute)
      if (attribute === art.patch.geometry.getAttribute('position')) counts.sheet++
      if (attribute === art.path.geometry.getAttribute('position')) counts.tube++
    }
  }
  backend.createAttribute = observe(createAttribute)
  backend.updateAttribute = observe(updateAttribute)
  return {
    counts,
    dispose() {
      Object.assign(backend, { createAttribute, updateAttribute })
    },
  }
}
