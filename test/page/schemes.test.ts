// Both schemes can be read. That neither leaves a color out is checked with the types.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { schemes } from '../../kit/page/look/schemes.ts'

/** How far apart two colors are in lightness, from 1 to 21, by the rule of the WCAG. */
function contrast(a: string, b: string) {
  const [low, high] = [a, b]
    .map(name => new T.Color(name))
    .map(({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b)
    .sort((x, y) => x - y) as [number, number]
  return (high + 0.05) / (low + 0.05)
}

for (const [name, scheme] of Object.entries(schemes)) {
  test(`In the ${name} scheme words can be read and lines can be seen`, () => {
    for (const words of [scheme.ink, scheme.quiet, scheme.accent])
      assert.ok(contrast(words, scheme.paper) > 4.5, words)
    assert.ok(contrast(scheme.onControl, scheme.control) > 4.5)
    for (const line of [scheme.curve, scheme.second, scheme.plus, scheme.minus, scheme.control])
      assert.ok(contrast(line, scheme.paper) > 3, line)
  })
}
