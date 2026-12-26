import type * as T from 'three-study/webgpu'

type Vector = T.Node<'vec3'>

export function rk4(field: (p: Vector) => Vector, p: Vector, h: number) {
  const a = field(p).toVar()
  const b = field(p.add(a.mul(h / 2))).toVar()
  const c = field(p.add(b.mul(h / 2))).toVar()
  const d = field(p.add(c.mul(h))).toVar()
  return p.add(
    a
      .add(b.add(c).mul(2))
      .add(d)
      .mul(h / 6),
  )
}
