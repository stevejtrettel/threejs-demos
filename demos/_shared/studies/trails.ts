import type * as T from 'three-study/webgpu'
import { If, instanceIndex, instancedArray, storage, uint, uniform, vec4 } from 'three-study/tsl'

type Index = T.Node<'uint'>
type Point = T.Node<'vec3'>

// One entry per numerical step for a stable subset of the ensemble.
// The fourth component is the length of the continuous prefix ending here.
export function trailBuffer(capacity: number, length: number) {
  const data = instancedArray(capacity * length, 'vec4')
  const read = storage(data.value, 'vec4', capacity * length).toReadOnly()
  const start = uniform(0, 'uint'),
    head = uniform(0, 'uint')
  const slot = (tick: Index) => tick.mod(uint(length)).mul(uint(capacity)).add(instanceIndex)
  function record(i: Index, p: Point, cut: T.Node<'bool'>) {
    If(instanceIndex.lessThan(uint(capacity)), () => {
      const tick = start.add(i)
      const previous = data.element(slot(tick))
      const age = cut.select(0, previous.w.add(1).min(length - 1))
      data.element(slot(tick.add(1))).assign(vec4(p, age))
    })
  }
  function seed(p: Point) {
    If(instanceIndex.lessThan(uint(capacity)), () => {
      data.element(slot(uint(0))).assign(vec4(p, 0))
    })
  }
  const latest = read.element(slot(head))
  function past(offset: T.Node<'float'>) {
    const back = offset.clamp(0, latest.w).toUint()
    return read.element(slot(head.add(uint(length)).sub(back))).xyz
  }
  async function readHead(renderer: T.WebGPURenderer, count: number) {
    return new Float32Array(
      await renderer.getArrayBufferAsync(data.value, null, 16 * head.value * capacity, 16 * count),
    )
  }
  return {
    capacity,
    length,
    available: latest.w,
    readHead,
    past,
    seed,
    record,
    reset() {
      start.value = head.value = 0
    },
    advance(n: number) {
      start.value = head.value
      head.value = (head.value + n) % length
    },
  }
}

export type Trails = ReturnType<typeof trailBuffer>
