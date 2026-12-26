// Fixed-size Float64 views adapted from math-lib@f865b37, spaces/real.ts.
// Arithmetic returns owned values. Only assignment writes through a view.
export interface View {
  readonly buffer: Float64Array
  readonly offset: number
  readonly dimension: number
}

export interface Space<V extends View> {
  readonly dimension: V['dimension']
  create(): V
  view(buffer: Float64Array, offset?: number): V
  copy(value: V): V
}

function checkOffset(buffer: Float64Array, offset: number, size: number): void {
  if (!(buffer instanceof Float64Array)) throw new TypeError('Expected Float64Array')
  if (!Number.isInteger(offset) || offset < 0 || offset + size > buffer.length) {
    throw new RangeError('View must fit in the supplied array at an integer offset')
  }
}

export class Vec2 implements View {
  readonly buffer: Float64Array
  readonly offset: number

  constructor(x: number, y: number) {
    this.buffer = new Float64Array([x, y])
    this.offset = 0
  }

  static view(buffer: Float64Array, offset = 0): Vec2 {
    checkOffset(buffer, offset, 2)
    return Object.assign(Object.create(Vec2.prototype), { buffer, offset })
  }

  get dimension(): 2 {
    return 2
  }
  get x(): number {
    return this.buffer[this.offset]!
  }
  get y(): number {
    return this.buffer[this.offset + 1]!
  }
  set x(x: number) {
    this.buffer[this.offset] = x
  }
  set y(y: number) {
    this.buffer[this.offset + 1] = y
  }

  add(v: Vec2): Vec2 {
    return new Vec2(this.x + v.x, this.y + v.y)
  }
  sub(v: Vec2): Vec2 {
    return new Vec2(this.x - v.x, this.y - v.y)
  }
  scale(a: number): Vec2 {
    return new Vec2(this.x * a, this.y * a)
  }
}

export class Vec3 implements View {
  readonly buffer: Float64Array
  readonly offset: number

  constructor(x: number, y: number, z: number) {
    this.buffer = new Float64Array([x, y, z])
    this.offset = 0
  }

  static view(buffer: Float64Array, offset = 0): Vec3 {
    checkOffset(buffer, offset, 3)
    return Object.assign(Object.create(Vec3.prototype), { buffer, offset })
  }

  get dimension(): 3 {
    return 3
  }
  get x(): number {
    return this.buffer[this.offset]!
  }
  get y(): number {
    return this.buffer[this.offset + 1]!
  }
  get z(): number {
    return this.buffer[this.offset + 2]!
  }
  set x(x: number) {
    this.buffer[this.offset] = x
  }
  set y(y: number) {
    this.buffer[this.offset + 1] = y
  }
  set z(z: number) {
    this.buffer[this.offset + 2] = z
  }

  add(v: Vec3): Vec3 {
    return new Vec3(this.x + v.x, this.y + v.y, this.z + v.z)
  }
  sub(v: Vec3): Vec3 {
    return new Vec3(this.x - v.x, this.y - v.y, this.z - v.z)
  }
  scale(a: number): Vec3 {
    return new Vec3(this.x * a, this.y * a, this.z * a)
  }
}

export const R2: Space<Vec2> = Object.freeze({
  dimension: 2,
  create: () => new Vec2(0, 0),
  view: Vec2.view,
  copy: (p: Vec2) => new Vec2(p.x, p.y),
})

export const R3: Space<Vec3> = Object.freeze({
  dimension: 3,
  create: () => new Vec3(0, 0, 0),
  view: Vec3.view,
  copy: (p: Vec3) => new Vec3(p.x, p.y, p.z),
})
