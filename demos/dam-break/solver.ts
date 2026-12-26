import type * as T from 'three-study/webgpu'
import {
  Fn,
  atomicAdd,
  atomicLoad,
  atomicStore,
  float,
  instanceIndex as id,
  instancedArray,
  int,
  mix,
  uint,
  uniform,
  vec2,
  vec4,
} from 'three-study/tsl'

// One cell and one substep are the units of length and time. Two ghost
// nodes on either side keep every quadratic stencil inside the allocation.
export const samples = 4
export const resolutions = [1, 2, 3, 4] as const
export function domain(factor: number) {
  if (!resolutions.some(r => r === factor)) throw new RangeError('Invalid grid resolution')
  const width = 160 * factor,
    height = 80 * factor,
    columns = 56 * factor,
    rows = 72 * factor
  // Cell size and substep both shrink by factor. Velocity units are unchanged.
  return {
    width,
    height,
    columns,
    rows,
    count: columns * rows * samples * samples,
    hz: 240 * factor,
    factor,
  }
}
// 18 fractional bits represent all initial 4 × 4 mass weights exactly.
const scale = 2 ** 18
type V = T.Node<'vec2'>
type F = T.Node<'float'>
type I = T.Node<'uint'>

// Quadratic B-splines centered on the nearest grid node and its neighbors.
function stencil(stride: number, p: V, visit: (index: I, d: V, w: F) => void) {
  const center = p.add(0.5).floor().toVar(),
    f = p.sub(center).toVar()
  const weights = [
    f.sub(0.5).pow2().mul(0.5).toVar(),
    vec2(0.75).sub(f.pow2()).toVar(),
    f.add(0.5).pow2().mul(0.5).toVar(),
  ]
  const base = uint(center.y.add(1).mul(stride).add(center.x).add(1)).toVar()
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++)
      visit(
        base.add(uint(j * stride + i)),
        vec2(i - 1, j - 1)
          .sub(f)
          .toVar(),
        weights[i]!.x.mul(weights[j]!.y).toVar(),
      )
}

// The separate passes remain available as a numerical and timing reference.
export function liquid(
  renderer: T.WebGPURenderer,
  factor = 1,
  transfer: 'separate' | 'g2p2g' = 'g2p2g',
) {
  const fused = transfer === 'g2p2g'
  const size = domain(factor)
  const { width, height, columns, count } = size
  const stride = width + 5,
    nodes = stride * (height + 5)
  const state = instancedArray(count, 'vec4') // position, velocity
  const affine = fused ? null : instancedArray(count, 'vec4') // two columns of local velocity gradient
  const grid = instancedArray(nodes * 3, 'int').toAtomic()
  const velocity = instancedArray(nodes, 'vec2')
  const gravity = uniform(0.0007 / factor),
    brush = uniform(vec4(-100, -100, 0, 0)),
    radius = uniform(10 * factor)
  const start = uniform(vec2(0))
  function clearNode() {
    for (let k = 0; k < 3; k++) atomicStore(grid.element(id.add(uint(k * nodes))), int(0))
  }
  const clear = Fn(clearNode)().compute(nodes)
  const mass = (i: I) => float(atomicLoad(grid.element(i))).div(scale)
  function deposit(i: I, v: V) {
    atomicAdd(grid.element(i.add(uint(nodes))), int(v.x.mul(scale).round()))
    atomicAdd(grid.element(i.add(uint(nodes * 2))), int(v.y.mul(scale).round()))
  }
  function scatter(p: V, v: V, c: T.Node<'vec4'>) {
    stencil(stride, p, (i, d, w) => {
      const m = w.div(samples * samples).toVar()
      atomicAdd(grid.element(i), int(m.mul(scale).round()))
      deposit(i, v.add(c.xy.mul(d.x)).add(c.zw.mul(d.y)).mul(m).toVar())
    })
  }
  const seed = Fn(() => {
    const x = id.mod(uint(columns * samples)),
      y = id.div(uint(columns * samples))
    const p = vec2(float(x), float(y)).add(0.5).div(samples).toVar()
    state.element(id).assign(vec4(p, start))
    if (affine) affine.element(id).assign(vec4(0))
    else scatter(p, start, vec4(0))
  })().compute(count)
  const separate = affine
    ? Fn(() => {
        const s = state.element(id).toVar(),
          c = affine.element(id).toVar()
        scatter(s.xy, s.zw, c)
      })().compute(count)
    : null
  const pressure = Fn(() => {
    const p = state.element(id).xy.toVar(),
      rho = float(0).toVar()
    stencil(stride, p, (i, _, w) => rho.addAssign(mass(i).mul(w)))
    // Rest density 1. Zero tensile stress on the free surface.
    // The inverse second moment of the quadratic stencil is 4 I.
    const stress = rho
      .clamp(1, 1.6)
      .pow(4)
      .sub(1)
      .mul((0.08 * 4) / (samples * samples))
      .div(rho.max(1))
      .toVar()
    stencil(stride, p, (i, d, w) => deposit(i, d.mul(stress.mul(w)).toVar()))
  })().compute(count)
  const update = Fn(() => {
    const p = vec2(float(id.mod(uint(stride))), float(id.div(uint(stride))))
      .sub(2)
      .toVar()
    const v = vec2(
      float(atomicLoad(grid.element(id.add(uint(nodes))))),
      float(atomicLoad(grid.element(id.add(uint(2 * nodes))))),
    )
      .div(mass(id).max(0.0005).mul(scale))
      .toVar()
    v.y.subAssign(gravity)
    const influence = float(1).sub(p.sub(brush.xy).length().div(radius)).max(0).pow2()
    v.assign(mix(v, brush.zw, influence.mul(0.45)))
    // Slip walls and a CFL guard for impulsive pointer motion.
    v.assign(v.div(v.length().div(0.65).max(1)))
    v.x.assign(
      p.x.lessThanEqual(0).select(v.x.max(0), p.x.greaterThanEqual(width).select(v.x.min(0), v.x)),
    )
    v.y.assign(
      p.y.lessThanEqual(0).select(v.y.max(0), p.y.greaterThanEqual(height).select(v.y.min(0), v.y)),
    )
    velocity.element(id).assign(v)
    // Only this invocation reads this node. Gather reads the separate
    // velocity field, so the accumulator is now free for the next scatter.
    if (fused) clearNode()
  })().compute(nodes)
  const gather = Fn(() => {
    const p = state.element(id).xy.toVar(),
      v = vec2(0).toVar(),
      cx = vec2(0).toVar(),
      cy = vec2(0).toVar()
    stencil(stride, p, (i, d, w) => {
      const u = velocity.element(i).mul(w).toVar()
      v.addAssign(u)
      cx.addAssign(u.mul(d.x))
      cy.addAssign(u.mul(d.y))
    })
    const next = p
      .add(v)
      .max(vec2(0.02))
      .min(vec2(width - 0.02, height - 0.02))
      .toVar()
    const c = vec4(cx, cy).mul(4).toVar()
    state.element(id).assign(vec4(next, v))
    if (affine) affine.element(id).assign(c)
    else scatter(next, v, c)
  })().compute(count)
  // G2P2G leaves the next mass and momentum grid ready at every step
  // boundary. Pressure needs the complete grid, hence its own dispatch.
  const release = fused ? [clear, seed] : [seed]
  const passes = separate ? [clear, separate, pressure, update, gather] : [pressure, update, gather]
  return {
    ...size,
    state,
    gravity,
    brush,
    radius,
    start,
    reset() {
      renderer.compute(release)
    },
    step() {
      renderer.compute(passes)
    },
    async snapshot() {
      return new Float32Array(await renderer.getArrayBufferAsync(state.value))
    },
    // Diagnostic grid belongs to the latest scatter (before gather in
    // separate mode, after gather in fused mode).
    async masses() {
      return Float64Array.from(
        new Int32Array(await renderer.getArrayBufferAsync(grid.value), 0, nodes),
        x => x / scale,
      )
    },
    dispose() {
      for (const pass of [...release, ...passes]) pass.dispose()
    },
  }
}
