import * as T from 'three-study/webgpu'
import { attribute, materialColor, mix, uniform, uv, vec2 } from 'three-study/tsl'
import { cartoon, gridInk, tube } from 'kit/three'
import type { Palette } from '../_shared/studies/palettes.ts'
import { limits, tau, type Fiber } from './model.ts'

const segments = limits.segments,
  sides = 24
const { cos, PI } = Math

// A local approximation of ambient occlusion between adjacent strands.
// Project onto the neighboring circle's plane, then onto its circumference.
// Only the side facing that neighbor loses fill light.
function occlusion(mesh: T.Mesh, strand: Fiber, other: Fiber) {
  const shade = mesh.geometry.getAttribute('visibility')
  const normals = mesh.geometry.getAttribute('normal')
  const { center, axis, radius } = other.circle
  const { x: nx, y: ny, z: nz } = axis
  for (let i = 0; i <= segments; ++i) {
    const u = (tau * i) / segments
    const p = strand.circle.evaluate(u)
    const x = p.x - center.x,
      y = p.y - center.y,
      z = p.z - center.z
    const h = x * nx + y * ny + z * nz
    const a = x - h * nx,
      b = y - h * ny,
      c = z - h * nz
    const k = radius / Math.max(1e-8, Math.sqrt(a * a + b * b + c * c))
    const dx = k * a - x,
      dy = k * b - y,
      dz = k * c - z
    const dist2 = dx * dx + dy * dy + dz * dz
    // Inverse stereographic scale at a point q is 2/(1+|q|²).
    const r = (other.width * (1 + (p.x + dx) ** 2 + (p.y + dy) ** 2 + (p.z + dz) ** 2)) / 2
    const distance = Math.max(1e-8, Math.sqrt(dist2))
    const strength =
      Math.min(0.76, (1.8 * r) / Math.max(r, distance - strand.radiusAt(u))) / distance
    for (let j = 0; j <= sides; ++j) {
      const v = i * (sides + 1) + j
      const dot = dx * normals.getX(v) + dy * normals.getY(v) + dz * normals.getZ(v)
      shade.setX(v, shade.getX(v) * (1 - strength * Math.max(0, dot)))
    }
  }
}

function strand(first: Fiber, tint: T.Node<'float'>) {
  let source = first
  const material = new T.MeshPhysicalNodeMaterial({
    metalness: 0.29,
    roughness: 0.31,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
  })
  const visibility = attribute('visibility', 'float')
  material.aoNode = visibility
  material.colorNode = materialColor.rgb.mul(mix(0.56, 1, visibility)).mul(tint)
  const illustration = cartoon()
  illustration.colorNode = illustration.colorNode.mul(tint)
  const mesh = tube(first.circle, {
    radius: u => source.radiusAt(u),
    segments,
    sides,
    closed: true,
    material,
  })
  mesh.castShadow = mesh.receiveShadow = true
  const shade = new T.BufferAttribute(new Float32Array((segments + 1) * (sides + 1)), 1)
  mesh.geometry.setAttribute('visibility', shade)
  return {
    mesh,
    material,
    illustration,
    update(next: Fiber, left: Fiber, right: Fiber) {
      if (source !== next) {
        source = next
        mesh.update(next.circle)
      }
      shade.array.fill(1)
      occlusion(mesh, next, left)
      if (left !== right) occlusion(mesh, next, right)
      shade.needsUpdate = true
    },
    dispose() {
      mesh.dispose()
      material.dispose()
      illustration.dispose()
    },
  }
}

export function sculpture() {
  const group = new T.Group()
  // u follows the projected circle, v goes around its transported frame.
  // Integer periods in both directions make the grid meet at both seams.
  const strength = uniform(0)
  const lines = gridInk(uv().mul(vec2(60, 8)), 1.25)
  const tint = lines.mul(strength).oneMinus()
  const strands: ReturnType<typeof strand>[] = []
  const colors: string[] = []

  function shape(fibers: Fiber[]) {
    const n = fibers.length
    let extent = 0
    fibers.forEach((fiber, i) => {
      if (!strands[i]) {
        const piece = strand(fiber, tint)
        strands.push(piece)
        group.add(piece.mesh)
      }
      const piece = strands[i]!
      piece.mesh.visible = true
      piece.update(fiber, fibers[(i + n - 1) % n]!, fibers[(i + 1) % n]!)
      const { center, radius } = fiber.circle
      extent = Math.max(extent, Math.hypot(center.x, center.z) + radius + fiber.radiusAt(PI))
    })
    for (let i = n; i < strands.length; ++i) strands[i]!.mesh.visible = false
    group.scale.setScalar(2.65 / extent)
  }

  function paint(palette: Palette, count: number, selected: number, illustrated: boolean) {
    const [a, b, c] = palette.stops.map(s => new T.Color(s)) as [T.Color, T.Color, T.Color]
    colors.length = count
    for (let i = 0; i < count; ++i) {
      const { material, illustration, mesh } = strands[i]!
      const t = 1 + cos((tau * i) / count - 0.9)
      if (i === selected) material.color.set(palette.curve)
      else if (t < 1) material.color.lerpColors(a, b, t)
      else material.color.lerpColors(b, c, t - 1)
      colors[i] = '#' + material.color.getHexString()
      material.emissive.copy(material.color).multiplyScalar(i === selected ? 0.24 : 0.015)
      material.roughness = i === selected ? 0.24 : 0.33
      illustration.color.copy(material.color)
      mesh.material = illustrated ? illustration : material
      mesh.castShadow = mesh.receiveShadow = !illustrated
    }
    return colors
  }

  return {
    group,
    shape,
    paint,
    setGrid(value: number) {
      strength.value = value
    },
    dispose() {
      strands.forEach(s => s.dispose())
    },
  }
}
