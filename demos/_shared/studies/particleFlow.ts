import type * as T from 'three-study/webgpu'
import {
  Fn,
  If,
  Loop,
  bool,
  instanceIndex,
  instancedArray,
  uint,
  uniform,
  uvec2,
  vec4,
} from 'three-study/tsl'

import type { Trails } from './trails.ts'

type Vector = T.Node<'vec3'>
type Index = T.Node<'uint'>
type Predicate = (p: Vector) => T.Node<'bool'>

export interface ParticleFlow {
  capacity: number
  // xyz is the ODE state, w is a passive label from the latest release.
  release: (index: Index, generation: Index) => T.Node<'vec4'>
  step: (p: Vector) => Vector
  trails?: { buffer: Trails; cut?: (a: Vector, b: Vector) => T.Node<'bool'> }
  respawn?: {
    inside: Predicate
    slow: Predicate
    consecutiveSteps: number
  }
}

/** Each invocation owns a trajectory. Test after every numerical step so
 * grouping steps into frames cannot change which release is sampled. */
export function particleFlow(renderer: T.WebGPURenderer, options: ParticleFlow) {
  const { capacity, step, release, respawn, trails } = options
  if (respawn && (!Number.isSafeInteger(respawn.consecutiveSteps) || respawn.consecutiveSteps < 1))
    throw new RangeError('Expected a positive settling interval in steps')
  const state = instancedArray(capacity, 'vec4')
  const history = respawn ? instancedArray(capacity, 'uvec2') : null
  const steps = uniform(1, 'int')
  const seed = Fn(() => {
    const initial = release(instanceIndex, uint(0)).toVar()
    state.element(instanceIndex).assign(initial)
    if (trails) trails.buffer.seed(initial.xyz)
    if (history) history.element(instanceIndex).assign(uvec2(0))
  })().compute(1)

  // Keep the ordinary solver free of sampling logic and history accesses.
  const evolve = Fn(() => {
    const row = state.element(instanceIndex)
    const p = row.xyz.toVar()
    Loop(steps, ({ i }) => {
      const next = step(p).toVar()
      if (trails) trails.buffer.record(i.toUint(), next, trails.cut?.(p, next) ?? bool(false))
      p.assign(next)
    })
    row.assign(vec4(p, row.w))
  })().compute(1)

  const clearSlow = uniform(0)
  const recycle =
    respawn && history
      ? Fn(() => {
          const row = state.element(instanceIndex)
          const memory = history.element(instanceIndex)
          const p = row.xyz.toVar(),
            label = row.w.toVar()
          const generation = memory.x.toVar(),
            streak = memory.y.toVar()
          If(clearSlow.greaterThan(0), () => {
            streak.assign(0)
          })
          Loop(steps, ({ i }) => {
            const nextPoint = step(p).toVar()
            const cut = (trails?.cut?.(p, nextPoint) ?? bool(false)).toVar()
            p.assign(nextPoint)
            streak.assign(respawn.slow(p).select(streak.add(1), uint(0)))
            If(
              respawn
                .inside(p)
                .not()
                .or(streak.greaterThanEqual(uint(respawn.consecutiveSteps))),
              () => {
                cut.assign(true)
                generation.addAssign(1)
                const next = release(instanceIndex, generation).toVar()
                p.assign(next.xyz)
                label.assign(next.w)
                streak.assign(0)
              },
            )
            if (trails) trails.buffer.record(i.toUint(), p, cut)
          })
          memory.assign(uvec2(generation, streak))
          row.assign(vec4(p, label))
        })().compute(1)
      : null

  let wasRecycling = false
  function initialize(count: number) {
    if (!Number.isInteger(count) || count < 1 || count > capacity)
      throw new RangeError('Invalid population')
    seed.count = evolve.count = count
    if (recycle) recycle.count = count
    wasRecycling = false
    trails?.buffer.reset()
    renderer.compute(seed)
  }
  function advance(n: number, recycling = !!recycle) {
    if (!n) return
    trails?.buffer.advance(n)
    steps.value = n
    clearSlow.value = Number(!wasRecycling)
    renderer.compute(recycling && recycle ? recycle : evolve)
    wasRecycling = recycling
  }
  return {
    state,
    initialize,
    advance,
    dispose() {
      seed.dispose()
      evolve.dispose()
      recycle?.dispose()
    },
  }
}
