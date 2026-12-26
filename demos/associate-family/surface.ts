import type { Palette, Finish } from '../_shared/studies/palettes'
import { litSphere } from '../_shared/studies/lighting'
import { occlusion } from './occlusion'
import * as T from 'three-study'
import { blend, extent, limit, normal, point } from './model'

const { cos, sin, PI } = Math
const tau = PI * 2

// A duplicated border matters here. Even when the two sides of the cut
// coincide, each retains its own parameter coordinates.
function patch(nu: number, nv: number) {
  const geo = new T.PlaneGeometry(1, 1, nu, nv)
  const { uv, position, normal: normals } = geo.attributes
  const c = new Float32Array(position!.count * 3),
    d = c.slice()
  for (let i = 0; i < uv!.count; i++) {
    const u = tau * (uv!.getX(i) - 0.5),
      v = 2 * extent * (uv!.getY(i) - 0.5)
    c.set(point(u, v, 0), i * 3)
    d.set(point(u, v, limit), i * 3)
    normals!.setXYZ(i, ...normal(u, v))
  }
  const vertices = c.slice()
  const pos = new T.BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  // A single conservative bound works for the entire deformation.
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 4.3)
  return {
    geo,
    update(angle: number) {
      blend(vertices, c, d, angle)
      pos.needsUpdate = true
    },
  }
}

// A coordinate line has the analytic unit tangent X_u / cosh(v) or
// X_v / cosh(v). Sweeping the tube in that frame works even where the
// geodesic is perfectly straight and the Frenet normal would be undefined.
function trim(fixed: 'u' | 'v', value: number, radius: number, material: T.Material) {
  const segments = 192,
    sides = 12
  const geometry = new T.PlaneGeometry(1, 1, segments, sides)
  const { position, normal: normals } = geometry.attributes
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 4.3)
  const mesh = new T.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  const frames = Array.from({ length: segments + 1 }, (_, i) => {
    const t = (2 * i) / segments - 1
    const u = fixed === 'u' ? value : PI * t,
      v = fixed === 'v' ? value : extent * t
    const n = new T.Vector3(...normal(u, v))
    const du = new T.Vector3(-sin(u), cos(u), 0)
    const dv = new T.Vector3().crossVectors(n, du)
    return {
      n,
      du,
      dv,
      c: new T.Vector3(...point(u, v, 0)),
      d: new T.Vector3(...point(u, v, limit)),
    }
  })
  const circle = Array.from({ length: sides + 1 }, (_, j) => {
    const phi = (-tau * j) / sides
    return [cos(phi), sin(phi)] as const
  })
  const center = new T.Vector3(),
    B = new T.Vector3(),
    offset = new T.Vector3()
  return {
    mesh,
    update(angle: number) {
      const turn = fixed === 'v' ? angle : angle + limit
      const a = cos(angle),
        b = sin(angle),
        x = -sin(turn),
        y = cos(turn)
      for (let i = 0; i <= segments; i++) {
        const { c, d, du, dv, n } = frames[i]!
        center.copy(c).multiplyScalar(a).addScaledVector(d, b)
        B.copy(du).multiplyScalar(x).addScaledVector(dv, y)
        for (let j = 0; j <= sides; j++) {
          const k = i + j * (segments + 1)
          offset.copy(n).multiplyScalar(circle[j]![0]).addScaledVector(B, circle[j]![1])
          normals!.setXYZ(k, offset.x, offset.y, offset.z)
          offset.multiplyScalar(radius).add(center)
          position!.setXYZ(k, offset.x, offset.y, offset.z)
        }
      }
      position!.needsUpdate = normals!.needsUpdate = true
    },
  }
}

function glaze() {
  const sky = occlusion()
  const grid = { value: 1 }
  const colors = [new T.Color(), new T.Color(), new T.Color(), new T.Color()]
  const cap = new T.MeshMatcapMaterial({ matcap: litSphere(), side: T.DoubleSide })
  const material = new T.MeshPhysicalMaterial({
    side: T.DoubleSide,
    roughness: 0.37,
    metalness: 0.1,
    clearcoat: 0.25,
    clearcoatRoughness: 0.29,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.skyVisibility = { value: sky.texture }
    shader.uniforms.showGrid = grid
    shader.uniforms.hues = { value: colors }
    shader.vertexShader =
      'varying vec2 chart;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nchart = uv;')
    shader.fragmentShader =
      `
      uniform float showGrid;
      uniform vec3 hues[4];
      uniform sampler2D skyVisibility;
      varying vec2 chart;
      // Distance to the nearest lattice line in screen pixels. Fade the
      // unresolvable frequencies at grazing angles instead of aliasing.
      float net(vec2 p, float width) {
        vec2 delta = max(fwidth(p), vec2(0.00001));
        vec2 d = abs(fract(p + 0.5) - 0.5) / delta;
        vec2 a = (1.0 - smoothstep(vec2(0.), vec2(width), d))
               * (1.0 - smoothstep(vec2(0.2), vec2(0.52), delta));
        return max(a.x, a.y);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      vec3 pigment = mix(hues[0], hues[1], smoothstep(-0.06, 0.64, chart.y));
      pigment = mix(pigment, hues[2], smoothstep(0.54, 1.08, chart.y));
      float minor = net(chart * vec2(48., 24.), 0.98);
      float major = net(chart * vec2(12., 6.), 1.35);
      float ink = max(minor * 0.40, major * 0.60) * showGrid;
      diffuseColor.rgb = mix(pigment, hues[3], ink);
    `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
      vec2 size = vec2(textureSize(skyVisibility, 0));
      vec2 visibility = texture2D(skyVisibility, (chart * (size - 1.) + 0.5) / size).rg;
      float sky = gl_FrontFacing ? visibility.x : visibility.y;
      reflectedLight.indirectDiffuse *= sky;
      reflectedLight.indirectSpecular *= sky;
      reflectedLight.directDiffuse *= mix(0.54, 1., sky);
    `,
        )
  }
  cap.onBeforeCompile = material.onBeforeCompile
  return { material, grid, colors, cap, sky }
}

export function makeSurface() {
  const group = new T.Group()
  const skin = glaze()
  const sheet = patch(240, 120)
  const mesh = new T.Mesh<T.BufferGeometry, T.Material>(sheet.geo, skin.material)
  mesh.castShadow = mesh.receiveShadow = true
  const lacquer = new T.MeshPhysicalMaterial({
    color: 0xff521c,
    emissive: 0xe32e06,
    emissiveIntensity: 0.32,
    clearcoat: 0.45,
    roughness: 0.31,
  })
  const edge = new T.MeshStandardMaterial({ color: 0x0e4656, roughness: 0.35 })
  const waist = trim('v', 0, 0.036, lacquer)
  const borders = [
    trim('u', -PI, 0.014, edge),
    trim('u', PI, 0.014, edge),
    trim('v', -extent, 0.012, edge),
    trim('v', extent, 0.012, edge),
  ]
  const dot = new T.SphereGeometry(0.083, 32, 20)
  const ends = [new T.Mesh(dot, lacquer), new T.Mesh(dot, lacquer)]
  const curve = new T.Group()
  // A construction line that stays readable through the sheet.
  const chord = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineDashedMaterial({
      dashSize: 0.065,
      gapSize: 0.05,
      depthTest: false,
      toneMapped: false,
    }),
  )
  chord.computeLineDistances()
  chord.renderOrder = 10
  chord.frustumCulled = false
  curve.add(waist.mesh, ...ends, chord)
  group.add(mesh, curve, ...borders.map(b => b.mesh))
  const arrow = new T.ArrowHelper(
    new T.Vector3(0, 0, 1),
    new T.Vector3(),
    1.15,
    0x8b3bda,
    0.23,
    0.15,
  )
  const stem = new T.Mesh(
    new T.CylinderGeometry(0.019, 0.019, 1, 16),
    new T.MeshStandardMaterial({ color: 0x8134cc }),
  )
  stem.position.y = 0.51
  const bead = new T.Mesh(dot, stem.material)
  arrow.add(stem, bead)
  arrow.visible = false
  group.add(arrow)
  function probe(u: number, v: number, angle: number) {
    arrow.position.set(...point(u, v, angle))
    arrow.setDirection(new T.Vector3(...normal(u, v)))
  }
  function update(angle: number) {
    sheet.update(angle)
    skin.sky.update(angle)
    waist.update(angle)
    borders.forEach(b => b.update(angle))
    ends[0]!.position.set(...point(-PI, 0, angle))
    ends[1]!.position.set(...point(PI, 0, angle))
    const length = ends[0]!.position.distanceTo(ends[1]!.position)
    chord!.geometry.attributes.position!.setXYZ(0, ...ends[0]!.position.toArray())
    chord!.geometry.attributes.position!.setXYZ(1, ...ends[1]!.position.toArray())
    chord!.geometry.attributes.position!.needsUpdate = true
    chord!.geometry.attributes.lineDistance!.setX(1, length)
    chord!.geometry.attributes.lineDistance!.needsUpdate = true
  }
  function appearance(palette: Palette, finish: Finish, grid: boolean) {
    ;[...palette.stops, palette.ink].forEach((hex, i) => skin.colors[i]!.set(hex))
    lacquer.color.set(palette.curve)
    lacquer.emissive.set(palette.curve)
    edge.color.set(palette.edge)
    arrow.setColor(palette.probe)
    stem.material.color.set(palette.probe)
    skin.grid.value = Number(grid)
    mesh.material = finish === 'matcap' ? skin.cap : skin.material
    skin.material.metalness = finish === 'metal' ? 0.88 : finish === 'enamel' ? 0.29 : 0.1
    skin.material.roughness = finish === 'satin' ? 0.38 : finish === 'metal' ? 0.14 : 0.23
    skin.material.clearcoat = finish === 'enamel' ? 0.85 : 0.18
    skin.material.clearcoatRoughness = finish === 'enamel' ? 0.16 : 0.29
  }
  return { group, update, probe, mesh, curve, chord, arrow, skin, appearance }
}
