// The eigenvalues by three other routes. Run: node demos/ten-dumbbell/check.mjs
import assert from 'node:assert/strict'
import { requireComplete } from 'kit/math/problems'
import { eigenfunctions, meshMetric } from 'kit/mesh'
import { dumbbell, eigenfunction, eigenvalue, onVertices, profile, reach } from './model.ts'

const near = (a, b, tolerance) => assert.ok(Math.abs(a / b - 1) < tolerance, `${a} is not ${b}`)
const lowest = { planes: 0, circles: 1 }

// Finite elements on the triangulated surface know nothing of the symmetry.
for (const neck of [0.1, 0.3, 0.7]) {
  const mesh = dumbbell(profile(neck, 48), 48)
  const g = meshMetric(mesh)
  const found = requireComplete(eigenfunctions(g, { count: 10 }))

  const half = profile(neck, 320)
  const expected = []
  for (const planes of [0, 1, 2]) {
    for (let circles = planes ? 0 : 1; circles < 6; circles++) {
      const value = eigenvalue(half, { planes, circles })
      expected.push(...(planes ? [value, value] : [value]))
    }
  }
  expected.sort((a, b) => a - b)
  found.forEach(({ eigenvalue }, i) => near(eigenvalue, expected[i], 0.02))

  const f = eigenfunction(profile(neck, 48), lowest)
  const u = mesh.field(onVertices(f, lowest, 48))
  const overlap = Math.abs(g.inner(u, found[0].field)) / Math.sqrt(g.inner(u, u))
  assert.ok(overlap > 0.99999)
  console.log(
    `neck ${neck}: λ₁ ${expected[0].toFixed(4)}, on the mesh ${found[0].eigenvalue.toFixed(4)}`,
  )
}

// Two spheres and a segment with fixed ends are left when the neck is gone.
const thin = profile(0.0002, 4000)
const limits = [0, 0, 2, 2, 6, 6, (Math.PI / (2 * (reach - 1))) ** 2]
limits.forEach((limit, circles) => {
  const value = eigenvalue(thin, { planes: 0, circles })
  assert.ok(Math.abs(value - limit) < 0.05)
  console.log(`limit ${limit.toFixed(3)}: ${value.toFixed(3)}`)
})

// λ₁ ≈ 1/(AR): two reservoirs of area A joined to the middle through resistance R.
for (const neck of [0.05, 0.025, 0.0125]) {
  const half = profile(neck, 2000)
  let area = 0
  let resistance = 0
  for (let k = 1; k < half.r.length; k += 2) {
    area += 2 * Math.PI * half.r[k] * half.step
    if (half.x[k] < reach) resistance += half.step / (2 * Math.PI * half.r[k])
  }
  const ratio = eigenvalue(half, lowest) * area * resistance
  console.log(`neck ${neck}: λ₁AR = ${ratio.toFixed(4)}`)
}
