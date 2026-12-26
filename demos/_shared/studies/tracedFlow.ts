import * as T from 'three-study/webgpu'
import {
  Fn,
  If,
  Loop,
  hash,
  instanceIndex,
  instancedArray,
  storage,
  uint,
  uniform,
  uvec2,
  vec4,
} from 'three-study/tsl'

type State = T.Node<'vec4'>
type Point = T.Node<'vec3'>
type Index = T.Node<'uint'>
interface TracedFlow {
  capacity: number
  history: number
  recordState?: boolean
  release: (id: Index, generation: Index) => State
  step: (state: State) => { next: State; via?: Point }
  lift: (state: State) => Point
}

/** A fixed-step ensemble with a bounded ring of lifted samples. A step
 * may include a corner (e.g. a specular bounce) in drawing coordinates.
 * Trail age counts actual steps since birth, independent of rendering. */
export function tracedFlow(renderer: T.WebGPURenderer, options: TracedFlow) {
  const { capacity, history, release, step, lift } = options
  const state = instancedArray(capacity, 'vec4')
  const life = instancedArray(capacity, 'uvec2')
  const samples = instancedArray(capacity * history * 2, 'vec4')
  const iterations = uniform(1, 'int'),
    lifetime = uniform(0, 'uint')
  const cursor = uniform(0, 'uint'),
    head = uniform(0, 'uint')
  const slot = (tick: Index) =>
    tick.mod(uint(history)).mul(uint(capacity)).add(instanceIndex).mul(uint(2))
  const seed = Fn(() => {
    const p = release(instanceIndex, uint(0)).toVar()
    state.element(instanceIndex).assign(p)
    life.element(instanceIndex).assign(uvec2(0))
    samples.element(slot(uint(0))).assign(vec4(lift(p), 0))
    if (options.recordState) samples.element(slot(uint(0)).add(1)).assign(p)
  })().compute(1)
  const evolve = Fn(() => {
    const row = state.element(instanceIndex),
      meta = life.element(instanceIndex)
    const p = row.toVar(),
      age = meta.x.toVar(),
      generation = meta.y.toVar()
    Loop(iterations, ({ i }) => {
      const index = slot(cursor.add(i.toUint()).add(1)).toVar()
      // Stagger the first replacement, then give every new particle a full life.
      const limit = generation
        .equal(0)
        .select(
          lifetime.toFloat().mul(hash(instanceIndex).mul(0.5).add(0.5)).ceil().toUint(),
          lifetime,
        )
      If(lifetime.greaterThan(0).and(age.greaterThanEqual(limit)), () => {
        generation.addAssign(1)
        age.assign(0)
        p.assign(release(instanceIndex, generation))
      }).Else(() => {
        const { next, via } = step(p)
        if (via && options.recordState)
          throw new Error('The second history slot holds either a bend or the original state')
        if (via) samples.element(index.add(1)).assign(vec4(via, 0))
        p.assign(next)
        age.addAssign(1)
      })
      samples.element(index).assign(vec4(lift(p), age.toFloat()))
      if (options.recordState) samples.element(index.add(1)).assign(p)
    })
    row.assign(p)
    meta.assign(uvec2(age, generation))
  })().compute(1)
  const positions = storage(samples.value, 'vec4', capacity * history * 2).toReadOnly()
  const latest = positions.element(slot(head))
  let ticks = 0
  function initialize(count: number) {
    if (!Number.isInteger(count) || count < 1 || count > capacity)
      throw new RangeError('Invalid population')
    seed.count = evolve.count = count
    ticks = head.value = 0
    renderer.compute(seed)
  }
  function advance(n: number) {
    if (!n) return
    cursor.value = ticks % history
    iterations.value = n
    renderer.compute(evolve)
    ticks += n
    head.value = ticks % history
  }
  // Clamp to birth rather than joining unrelated trajectories across a restart.
  function past(offset: Index) {
    const back = offset
      .toFloat()
      .min(latest.w)
      .min(history - 1)
      .toUint()
    return positions.element(slot(head.add(uint(history)).sub(back))).xyz
  }
  function corner(offset: Index) {
    const back = offset
      .toFloat()
      .min(latest.w)
      .min(history - 1)
      .toUint()
    return positions.element(slot(head.add(uint(history)).sub(back)).add(1)).xyz
  }
  // Optional unprojected history lets a view change its coordinates while
  // paused. Reuse the second slot normally reserved for a reflected path.
  function pastState(id: Index, offset: Index) {
    if (!options.recordState) throw new Error('State history was not requested')
    const at = (t: Index) => t.mod(uint(history)).mul(uint(capacity)).add(id).mul(uint(2))
    const age = positions.element(at(head)).w
    const back = offset
      .toFloat()
      .min(age)
      .min(history - 1)
      .toUint()
    return positions.element(at(head.add(uint(history)).sub(back)).add(1))
  }
  async function read(count: number) {
    return new Float32Array(await renderer.getArrayBufferAsync(state.value, null, 0, count * 16))
  }
  return {
    state,
    initialize,
    advance,
    read,
    latest,
    past,
    pastState,
    corner,
    lifetime,
    dispose() {
      seed.dispose()
      evolve.dispose()
    },
  }
}
