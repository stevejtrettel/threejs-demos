import * as T from 'three-study/webgpu'
import {
  color,
  hash,
  instanceIndex,
  mix,
  uniform,
  varying,
  vertexIndex,
  positionGeometry,
} from 'three-study/tsl'
import { history, type billiards } from './flow.ts'

export function drawing(flow: ReturnType<typeof billiards>) {
  const tint = varying(mix(color('#ff6723'), color('#fff3bb'), hash(instanceIndex)))
  const head = new T.MeshStandardNodeMaterial({ roughness: 0.27, metalness: 0.12 })
  const radius = uniform(0.025)
  head.positionNode = flow.latest.xyz.add(positionGeometry.mul(radius))
  head.colorNode = tint
  head.emissiveNode = tint.mul(0.55)
  const beads = new T.Mesh(new T.IcosahedronGeometry(1, 1), head)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array((2 * history - 1) * 3), 3),
  )
  const ink = new T.LineBasicNodeMaterial({ transparent: true, depthWrite: false })
  const length = uniform(1)
  const offset = vertexIndex.div(2).toUint()
  const via = vertexIndex.mod(2).equal(1).and(offset.toFloat().lessThan(flow.latest.w))
  ink.positionNode = via.select(flow.corner(offset), flow.past(offset))
  ink.colorNode = tint
  ink.opacityNode = varying(vertexIndex.toFloat().div(length).oneMinus().clamp().mul(0.82))
  const trails = Object.assign(new T.Line(geometry, ink), { count: 1 })
  beads.frustumCulled = trails.frustumCulled = false
  const group = new T.Group()
  group.add(beads, trails)
  return {
    group,
    style(count: number, steps: number) {
      radius.value = count > 2000 ? 0.018 : count > 256 ? 0.025 : 0.038
      beads.count = trails.count = count
      length.value = Math.max(1, steps * 2)
      geometry.setDrawRange(0, steps * 2 + 1)
      trails.visible = steps > 0
    },
    dispose() {
      group.removeFromParent()
      geometry.dispose()
      beads.geometry.dispose()
      head.dispose()
      ink.dispose()
    },
  }
}
