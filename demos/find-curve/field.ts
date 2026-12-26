// A small expression language local to this experiment. Every backend
// consumes the same tree. There is no dynamic JavaScript evaluation.
export type Expr =
  | { op: 'x' | 'y' | 'a' }
  | { op: 'num'; n: number }
  | { op: 'sin' | 'cos' | 'sq'; l: Expr }
  | { op: '+' | '-' | '*'; l: Expr; r: Expr }
export type Algebra<T> = {
  x: T
  y: T
  a: T
  num: (n: number) => T
  sin: (v: T) => T
  cos: (v: T) => T
  sq: (v: T) => T
  '+': (u: T, v: T) => T
  '-': (u: T, v: T) => T
  '*': (u: T, v: T) => T
}
export function compile<T>(expr: Expr, ops: Algebra<T>): T {
  const cache = new Map<Expr, T>()
  function build(e: Expr): T {
    if (cache.has(e)) return cache.get(e)!
    const v =
      'r' in e
        ? ops[e.op](build(e.l), build(e.r))
        : 'l' in e
          ? ops[e.op](build(e.l))
          : e.op === 'num'
            ? ops.num(e.n)
            : ops[e.op]
    cache.set(e, v)
    return v
  }
  return build(expr)
}
export function parse(text: string): Expr {
  const tokens = text.match(/sin|cos|(?:\d+\.?\d*|\.\d+)|[^\s]/g) ?? []
  if (tokens.length > 100) throw Error('Use at most 100 tokens.')
  let pos = 0,
    degree = 0
  function atom(): Expr {
    const t = tokens[pos++]
    if (t === '-') return { op: '-', l: { op: 'num', n: 0 }, r: atom() }
    let e: Expr
    if (t === 'x' || t === 'y' || t === 'a') e = { op: t }
    else if (t === '(' || t === 'cos' || t === 'sin') {
      if (t !== '(' && tokens[pos++] !== '(') throw Error('Use parentheses after ' + t + '.')
      const l = sum()
      if (tokens[pos++] !== ')') throw Error('Expected a closing parenthesis.')
      e = t === '(' ? l : { op: t, l }
    } else if (t && Number.isFinite(+t) && +t <= 10000) e = { op: 'num', n: +t }
    else throw Error('Expected x, y, a, sin, cos or a number.')
    if (tokens[pos] === '^') {
      pos++
      let n = Number(tokens[pos++])
      if (!Number.isInteger(n) || n < 1 || n > 12 || (degree += n) > 48)
        throw Error('Use small positive integer powers (1–12).')
      let factor = e,
        product: Expr | undefined
      while (n) {
        if (n % 2) product = product ? { op: '*', l: product, r: factor } : factor
        n = Math.floor(n / 2)
        if (n) factor = { op: 'sq', l: factor }
      }
      e = product!
    }
    return e
  }
  function term(): Expr {
    let e = atom()
    while (tokens[pos] === '*') {
      pos++
      e = { op: '*', l: e, r: atom() }
    }
    return e
  }
  function sum(): Expr {
    let e = term()
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++] as '+' | '-'
      e = { op, l: e, r: term() }
    }
    return e
  }
  const e = sum()
  if (pos !== tokens.length)
    throw Error('Unexpected ' + tokens[pos] + '. Use * for multiplication.')
  // Nested odd powers can expand into a very expensive evaluator.
  const plus = (a: number, b: number) => a + b + 1
  const inc = (a: number) => a + 1
  const cost = compile<number>(e, {
    x: 1,
    y: 1,
    a: 1,
    num: () => 1,
    sq: inc,
    sin: inc,
    cos: inc,
    '+': plus,
    '-': plus,
    '*': plus,
  })
  if (cost > 256) throw Error('Reduce the number of nested powers.')
  return e
}
export type Point = { x: number; y: number }
type Range = { lo: number; hi: number }
type Eval<T> = (x: T, y: T, a: T) => T
export type Box = { x: number; y: number; h: number }
const scalar: Algebra<Eval<number>> = {
  x: x => x,
  y: (_, y) => y,
  a: (_, __, a) => a,
  num: n => () => n,
  sin:
    f =>
    (...p) =>
      Math.sin(f(...p)),
  cos:
    f =>
    (...p) =>
      Math.cos(f(...p)),
  sq:
    f =>
    (...p) =>
      f(...p) ** 2,
  '+':
    (f, g) =>
    (...p) =>
      f(...p) + g(...p),
  '-':
    (f, g) =>
    (...p) =>
      f(...p) - g(...p),
  '*':
    (f, g) =>
    (...p) =>
      f(...p) * g(...p),
}
// Widen endpoints for floating point error. Trigonometric bounds rely
// on the platform math library and are not formally certified.
function pad(lo: number, hi: number): Range {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { lo: -Infinity, hi: Infinity }
  const eps = 8 * Number.EPSILON * Math.max(Math.abs(lo), Math.abs(hi)) + Number.MIN_VALUE
  return { lo: lo - eps, hi: hi + eps }
}
function trig(f: (x: number) => number, { lo, hi }: Range) {
  if (hi - lo >= 2 || Math.max(Math.abs(lo), Math.abs(hi)) > 1e8) return { lo: -1, hi: 1 }
  const center = (lo + hi) / 2
  const radius = Math.max(hi - center, center - lo) + 1e-14
  return pad(Math.max(-1, f(center) - radius), Math.min(1, f(center) + radius))
}
const ranges: Algebra<Eval<Range>> = {
  x: x => x,
  y: (_, y) => y,
  a: (_, __, a) => a,
  num: n => () => ({ lo: n, hi: n }),
  sin:
    f =>
    (...p) =>
      trig(Math.sin, f(...p)),
  cos:
    f =>
    (...p) =>
      trig(Math.cos, f(...p)),
  sq:
    f =>
    (...p) => {
      const { lo, hi } = f(...p)
      return pad(lo <= 0 && hi >= 0 ? 0 : Math.min(lo * lo, hi * hi), Math.max(lo * lo, hi * hi))
    },
  '+':
    (f, g) =>
    (...p) => {
      const u = f(...p),
        v = g(...p)
      return pad(u.lo + v.lo, u.hi + v.hi)
    },
  '-':
    (f, g) =>
    (...p) => {
      const u = f(...p),
        v = g(...p)
      return pad(u.lo - v.hi, u.hi - v.lo)
    },
  '*':
    (f, g) =>
    (...p) => {
      const u = f(...p),
        v = g(...p)
      const a = u.lo * v.lo,
        b = u.hi * v.lo,
        c = u.lo * v.hi,
        d = u.hi * v.hi
      return pad(Math.min(a, b, c, d), Math.max(a, b, c, d))
    },
}
export function field(expr: Expr, a: number) {
  const fn = compile(expr, scalar),
    interval = compile(expr, ranges)
  const at = ({ x, y }: Point) => fn(x, y, a)
  function gradient({ x, y }: Point) {
    const h = 1e-6
    return {
      x: (fn(x + h, y, a) - fn(x - h, y, a)) / (2 * h),
      y: (fn(x, y + h, a) - fn(x, y - h, a)) / (2 * h),
    }
  }
  function range({ x, y, h }: Box) {
    return interval(pad(x - h, x + h), pad(y - h, y + h), { lo: a, hi: a })
  }
  return { at, gradient, range }
}
export type Field = ReturnType<typeof field>
export const examples = [
  { name: 'Cassini ovals', formula: '((x-1)^2+y^2)*((x+1)^2+y^2)-a^4', a: 1.08, x: 1.3, y: 0.55 },
  {
    name: 'Tiny rings',
    formula: '(x^2+y^2-1.6)*((x-.27)^2+(y-.19)^2-.0004*a^2)*(x^2+y^2-.21)',
    a: 1,
    x: 0.295,
    y: 0.19,
  },
  { name: 'Waves', formula: 'sin(6*x+cos(4*y))+cos(7*y)-a+.8', a: 1, x: 0.2, y: 0.2 },
  { name: 'Nodal cubic', formula: 'y^2-x^2*(x+a)', a: 1, x: -0.8, y: 0.35 },
  { name: 'Cusp', formula: 'y^2-a*x^3', a: 1, x: 0.75, y: 0.7 },
  { name: 'Tacnode · quadratic contact', formula: 'y^2-a*x^4', a: 1, x: -0.8, y: 0.64 },
  { name: 'Cubic contact', formula: 'y^2-a*x^6', a: 1, x: -0.9, y: 0.729 },
  { name: 'Folium of Descartes', formula: 'x^3+y^3-3*a*x*y', a: 1, x: 1.4, y: 1.56 },
  {
    name: 'Dürer folium',
    formula: 'a^4*y^2+4*(x^2+y^2)^3-4*a^2*(x^2+y^2)^2',
    a: 1.55,
    x: 1.48,
    y: 0.24,
  },
  {
    name: 'Eight petals',
    formula: '(x^2+y^2)^5-2*a*(x^4-6*x^2*y^2+y^4)^2',
    a: 1,
    x: 1.31,
    y: 0.13,
  },
]
