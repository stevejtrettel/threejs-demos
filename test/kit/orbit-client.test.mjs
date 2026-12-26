import test from 'node:test'
import assert from 'node:assert/strict'
import { orbitClient } from '../../demos/falling-triangles/orbit-client.ts'

function view() {
  const workers = [],
    results = [],
    errors = []
  const client = orbitClient(
    () => {
      const worker = {
        requests: [],
        terminated: false,
        postMessage(message) {
          this.requests.push(structuredClone(message))
        },
        terminate() {
          this.terminated = true
        },
        finish(id, reason = 'escape') {
          this.onmessage({ data: { id, reason } })
        },
      }
      workers.push(worker)
      return worker
    },
    result => results.push(result.id),
    () => errors.push('failed'),
  )
  return { workers, results, errors, ...client }
}

const A = { u: 0.1, v: 0.2 },
  B = { u: 0.2, v: 0.3 }

test('a failed hover yields to the newest selection, independent of another view', () => {
  const left = view(),
    right = view()
  left.start(A)
  right.start(A)
  const old = right.workers[0]
  right.start({ u: 0, v: 0 })
  right.start(B)
  assert.equal(old.requests.length, 1)
  old.onerror()
  assert.equal(old.terminated, true)
  const current = right.workers[1]
  assert.deepEqual(current.requests, [{ id: 2, start: B }])
  old.finish(1)
  old.onerror()
  left.dispose()
  left.workers[0].finish(1)
  current.finish(2)
  current.finish(2)
  assert.deepEqual(left.results, [])
  assert.deepEqual(right.results, [2])
  assert.deepEqual(right.errors, [])
  assert.equal(current.terminated, false)
  right.dispose()
})

test('a failed extension must restart from its saved point on a replacement worker', () => {
  const client = view()
  client.start(A)
  const worker = client.workers[0]
  worker.finish(1, 'limit')
  client.extend()
  assert.deepEqual(worker.requests[1], { id: 2 })
  worker.onmessageerror()
  assert.deepEqual(client.errors, ['failed'])
  client.extend()
  const replacement = client.workers[1]
  assert.deepEqual(replacement.requests, [{ id: 3, start: A }])
  replacement.finish(3)
  worker.finish(2)
  assert.deepEqual(client.results, [1, 3])
  client.dispose()
})

test('a late successful preview cannot replace a newer selection or revive a disposed view', () => {
  const client = view()
  client.start(A)
  client.start(B)
  const worker = client.workers[0]
  worker.finish(1, 'limit')
  assert.deepEqual(worker.requests[1], { id: 2, start: B })
  assert.deepEqual(client.results, [])
  client.dispose()
  worker.onerror()
  worker.finish(2)
  client.start(A)
  assert.deepEqual(client.results, [])
  assert.equal(client.workers.length, 1)
})
