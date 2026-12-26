import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('The first example of each guide is a demo that runs', () => {
  const read = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8')
  const example = (guide: string) => read(guide).match(/```ts\n(.*?)```/s)![1]
  assert.equal(example('kit/page/README.md'), read('demos/tangent-line/main.ts'))
  assert.equal(example('kit/README.md'), read('demos/knots-on-a-torus/main.ts'))
})
