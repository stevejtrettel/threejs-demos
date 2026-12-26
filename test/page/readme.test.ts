import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('The example in the README is the demo that runs', () => {
  const read = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8')
  const example = read('kit/page/README.md').match(/```ts\n(.*?)```/s)![1]
  assert.equal(example, read('demos/tangent-line/main.ts'))
})
