let L=3;const q=new Float64Array(6),v=new Float64Array(6);let speed=1;
const g4 = new Float64Array(4)
const J = Array.from({ length: 4 }, () => new Float64Array(6))

function constraints(x: Float64Array): number {
  const [x1, y1, x2, y2, x3, y3] = x
  const dx = x2 - x1, dy = y2 - y1, ex = x3 - x2, ey = y3 - y2, fx = x3 - L, fy = y3
  g4[0] = x1 * x1 + y1 * y1 - 1
  g4[1] = dx * dx + dy * dy - 1
  g4[2] = ex * ex + ey * ey - 1
  g4[3] = fx * fx + fy * fy - 1
  J[0].set([2 * x1, 2 * y1, 0, 0, 0, 0])
  J[1].set([-2 * dx, -2 * dy, 2 * dx, 2 * dy, 0, 0])
  J[2].set([0, 0, -2 * ex, -2 * ey, 2 * ex, 2 * ey])
  J[3].set([0, 0, 0, 0, 2 * fx, 2 * fy])
  return Math.max(Math.abs(g4[0]), Math.abs(g4[1]), Math.abs(g4[2]), Math.abs(g4[3]))
}

/** Solve (J Jᵀ + εI) λ = b, 4×4, partial pivoting. */
function solveJJt(b: Float64Array): Float64Array {
  const M = Array.from({ length: 4 }, (_, i) => {
    const row = new Float64Array(5)
    for (let j = 0; j < 4; j++) {
      let s = 0
      for (let k = 0; k < 6; k++) s += J[i][k] * J[j][k]
      row[j] = s + (i === j ? 1e-10 : 0)
    }
    row[4] = b[i]
    return row
  })
  for (let c = 0; c < 4; c++) {
    let piv = c
    for (let r = c + 1; r < 4; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r
    ;[M[c], M[piv]] = [M[piv], M[c]]
    for (let r = c + 1; r < 4; r++) {
      const f = M[r][c] / M[c][c]
      for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k]
    }
  }
  const lam = new Float64Array(4)
  for (let r = 3; r >= 0; r--) {
    let s = M[r][4]
    for (let k = r + 1; k < 4; k++) s -= M[r][k] * lam[k]
    lam[r] = s / M[r][r]
  }
  return lam
}

/** Gauss–Newton onto the constraint set (minimal-norm steps). */
function project(x: Float64Array): boolean {
  for (let it = 0; it < 30; it++) {
    if (constraints(x) < 1e-12) return true
    const lam = solveJJt(g4)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) x[k] -= J[i][k] * lam[i]
  }
  return constraints(x) < 1e-8 && x.every(Number.isFinite)
}

/** Remove the normal part of w at x (x must be on the constraint set). */
function tangent(x: Float64Array, w: Float64Array): void {
  constraints(x)
  const Jw = new Float64Array(4)
  for (let i = 0; i < 4; i++) { let s = 0; for (let k = 0; k < 6; k++) s += J[i][k] * w[k]; Jw[i] = s }
  const lam = solveJJt(Jw)
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) w[k] -= J[i][k] * lam[i]
}

const norm6 = (w: Float64Array) => Math.hypot(w[0], w[1], w[2], w[3], w[4], w[5])

function randomVelocity(): void {
  for (let k = 0; k < 6; k++) v[k] = Math.random() - 0.5
  tangent(q, v)
  const n = norm6(v)
  for (let k = 0; k < 6; k++) v[k] *= speed / (n || 1)
}

/** A kite-shaped pose that exists for every 0 < L < 4. */
function seed(): boolean {
  const y2 = 0.5 * Math.sqrt(Math.max(0, 4 - (L * L) / 4))
  const p2 = [L / 2, y2]
  const apex = (a: number[], b: number[], side: number) => {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy)
    const h = Math.sqrt(Math.max(0, 1 - (d * d) / 4))
    return [mx - (side * h * dy) / d, my + (side * h * dx) / d]
  }
  const p1 = apex([0, 0], p2, 1)
  const p3 = apex(p2, [L, 0], -1)
  q.set([p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]])
  return project(q)
}

const qPrev = new Float64Array(6)
function step(h: number): void {
  qPrev.set(q)
  for (let k = 0; k < 6; k++) q[k] += h * v[k]
  if (!project(q)) { q.set(qPrev); randomVelocity(); return }
  for (let k = 0; k < 6; k++) v[k] = (q[k] - qPrev[k]) / h
  tangent(q, v)
  const n = norm6(v)
  if (n < 1e-9 || !Number.isFinite(n)) randomVelocity()
  else for (let k = 0; k < 6; k++) v[k] *= speed / n
}


import { sphere4 } from '../core/linkage.ts'
const M=sphere4(3),s0=M.launch(M.pose(.2,.7),Float64Array.of(.2,-.9,.5,.3,-.1,.6));let r=s0;for(let i=0;i<12800;i++)r=M.free(r,2/12800)
for(const n of [100,200,400,500]){q.set(s0.q);v.set(s0.v);for(let i=0;i<n;i++)step(2/n);console.log('linkage-config-space integrator, h =',2/n,'error',Math.hypot(...q.map((x,i)=>x-r.q[i]!)).toExponential(1))}
void seed
