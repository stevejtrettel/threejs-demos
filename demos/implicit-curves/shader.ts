import * as T from 'three-study/webgpu'
import {
  color,
  float,
  mix,
  smoothstep,
  uniform,
  uv,
  vec2,
  textureLoad,
  ivec2,
  int,
} from 'three-study/tsl'
export function ink() {
  const buffer = new Float32Array(4097 * 8)
  const atlas = new T.DataTexture(buffer, 4097, 2, T.RGBAFormat, T.FloatType)
  atlas.minFilter = atlas.magFilter = T.NearestFilter
  atlas.needsUpdate = true
  const samples = uniform(1),
    method = uniform(0)
  const singular = Array.from({ length: 3 }, () => uniform(vec2(100, 100)))
  function upload(data: Float32Array, n: number) {
    samples.value = n
    buffer.set(data.subarray(0, 4 * (n + 1)))
    buffer.set(data.subarray(4 * (n + 1)), 4097 * 4)
    atlas.needsUpdate = true
  }
  const coeff = Array.from({ length: 25 }, () => uniform(0))
  const pixels = uniform(500),
    width = uniform(2),
    grid = uniform(1),
    axes = uniform(1)
  const origin = uniform(vec2(0, 0)),
    radius = uniform(1),
    spacing = uniform(1)
  const p = uv().mul(2).sub(1)
  const x = [float(1), p.x],
    y = [float(1), p.y]
  for (let i = 2; i <= 4; i++) {
    x.push(x[i - 1]!.mul(p.x))
    y.push(y[i - 1]!.mul(p.y))
  }
  let f: T.Node<'float'> = float(0),
    fx: T.Node<'float'> = float(0),
    fy: T.Node<'float'> = float(0)
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 4 - i; j++) {
      const k = coeff[5 * i + j]!
      f = f.add(k.mul(x[i]!).mul(y[j]!))
      if (i)
        fx = fx.add(
          k
            .mul(i)
            .mul(x[i - 1]!)
            .mul(y[j]!),
        )
      if (j)
        fy = fy.add(
          k
            .mul(j)
            .mul(x[i]!)
            .mul(y[j - 1]!),
        )
    }
  const unit = pixels.div(2)
  const estimate = f.abs().mul(unit).div(vec2(fx, fy).length().max(1e-14))
  // A fragment only needs nearby rows and columns. Use both directions
  // to keep nearly vertical and nearly horizontal tangents equally smooth.
  let best: T.Node<'float'> = float(10000)
  const cell = uv().mul(samples)
  for (let k = -7; k <= 7; k++) {
    for (const vertical of [false, true]) {
      const z = vertical ? cell.x : cell.y
      const idx = z.round().add(k).clamp(0, samples)
      const hits = textureLoad(atlas, ivec2(int(idx), vertical ? 1 : 0))
      const delta = hits.sub(vertical ? p.y : p.x).abs()
      const along = delta.x.min(delta.y).min(delta.z).min(delta.w).mul(unit)
      const across = idx.sub(z).mul(pixels).div(samples)
      best = best.min(along.mul(along).add(across.mul(across)))
    }
  }
  // An isolated point need not meet any line of the sampled grid.
  let exact: T.Node<'float'> = best.sqrt()
  for (const point of singular) exact = exact.min(p.sub(point).length().mul(unit))
  const useEstimate = method.equal(1).or(method.equal(2).and(p.x.lessThan(0)))
  const dist = useEstimate.select(estimate, exact)
  const world = p.mul(radius).add(origin)
  const nearest = world.div(spacing).add(0.5).fract().sub(0.5).abs().mul(spacing)
  const dGrid = nearest.x.min(nearest.y).div(radius).mul(unit)
  const dAxis = world.x.abs().min(world.y.abs()).div(radius).mul(unit)
  const base = mix(color('#081529'), color('#113148'), f.lessThan(0).select(1, 0))
  const paper = mix(base, color('#547896'), smoothstep(0, 1, dGrid).oneMinus().mul(grid).mul(0.32))
  const graph = mix(
    paper,
    color('#93b5c4'),
    smoothstep(0, 1.2, dAxis).oneMinus().mul(axes).mul(0.45),
  )
  const glow = estimate
    .mul(-0.2)
    .exp()
    .mul(0.16)
    .mul(smoothstep(0, 15, dist).oneMinus())
  const line = smoothstep(width.mul(0.5).sub(0.55), width.mul(0.5).add(0.55), dist).oneMinus()
  const mat = new T.MeshBasicNodeMaterial()
  mat.colorNode = mix(mix(graph, color('#07a7b4'), glow), color('#affff0'), line)
  return {
    mat,
    upload,
    method,
    singular,
    pixels,
    width,
    grid,
    axes,
    origin,
    radius,
    spacing,
    coeff,
  }
}
