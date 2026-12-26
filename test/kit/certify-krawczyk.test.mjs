import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { fromDemo } from './demo-source.mjs'

// The demo's mathematics lives in the older library, imported through '@/'.
register('../../scripts/alias-hooks.mjs', import.meta.url)
const { krawczyk } = await import('../../src/math/certify/index.ts')
const { newton } = await import('../../src/math/rootfind/index.ts')
const { intervalSystem, squareSystem, SOLUTIONS } =
  await import('../../demos/_shared/fermatSystem.ts')

const root = newton(squareSystem, SOLUTIONS[0]).point
const center = root.map((x, i) => x + [0.012, -0.009, 0.006][i])

/** The demo's starting centre at one radius, and what it tells the reader. */
function explain(radius) {
  const result = krawczyk(intervalSystem, center, radius)
  const readout = { innerHTML: '' }
  const page = { result, readout, logRadius: Math.log10(radius), polish: 0 }
  fromDemo('certify-krawczyk', ['updateReadout'], page).updateReadout()
  const containsRoot = root.every((x, i) => Math.abs(x - center[i]) < radius)
  return { verdict: result.verdict, containsRoot, text: readout.innerHTML }
}

test('a box that holds the root is never called too small for it', () => {
  // Just below the certified band, and just above it.
  for (const radius of [0.0122, 0.0135, 0.09, 0.1]) {
    const { verdict, containsRoot, text } = explain(radius)
    assert.equal(verdict, 'center-off')
    assert.ok(containsRoot)
    assert.doesNotMatch(text, /too small/)
    assert.match(text, /inconclusive.*may or may not contain/s)
  }
})

test('the same words are true when the root is outside', () => {
  const { verdict, containsRoot, text } = explain(0.01)
  assert.equal(verdict, 'center-off')
  assert.ok(!containsRoot)
  assert.match(text, /may or may not contain/)
})

test('the other verdicts are unchanged', () => {
  assert.match(explain(0.05).text, /CERTIFIED/)
  assert.match(explain(0.12).text, /too big/)
})
