import * as T from 'three-study/webgpu'
import { cos, float, mix, normalView, sin, uniform, uv, vec2, vec3 } from 'three-study/tsl'
import { gridInk, sheet } from 'kit/three'
import { coordinateMap, type coordinateView } from './coordinate-view.ts'

type View = ReturnType<typeof coordinateView>
type Scalar = T.Node<'float'>
const shader = {
  constant: (x: number) => float(x),
  add: (x: Scalar, y: Scalar) => x.add(y),
  mul: (x: Scalar, y: Scalar) => x.mul(y),
  sin: (x: Scalar) => sin(x),
  cos: (x: Scalar) => cos(x),
}

export function coordinateNode(view: View, s: Scalar, t: Scalar) {
  const u = s.div(view.limits[0]),
    v = t.div(view.limits[1])
  return vec3(...coordinateMap<Scalar>(view.shape, view.swap ? v : u, view.swap ? u : v, shader))
}

/** A translucent coordinate grid. Rotate its mesh and projected marks
 * together. The front and back remain visible for points on the far side. */
export function coordinateGrid(view: View) {
  const material = new T.MeshBasicNodeMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  const lines = gridInk(
    uv().mul(view.shape === 'torus' ? vec2(24, 12) : view.swap ? vec2(8, 20) : vec2(20, 8)),
    0.9,
  )
  const axes = gridInk(uv().sub(0.5), 1.8)
  const rim = normalView.z.abs().oneMinus().pow(2)
  const base = uniform(new T.Color()),
    accent = uniform(new T.Color())
  material.colorNode = mix(base, accent, lines.mul(0.62).max(axes).max(rim.mul(0.7)))
  material.opacityNode = lines.mul(0.23).add(axes.mul(0.39)).add(rim.mul(0.37)).add(0.13).clamp()
  const mesh = sheet(view.patch, { samples: [145, 97], material })
  mesh.renderOrder = -5
  return {
    mesh,
    paint(background: string, ink: string) {
      base.value.set(background)
      accent.value.set(ink)
    },
    dispose() {
      mesh.dispose()
      material.dispose()
    },
  }
}
