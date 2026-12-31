import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, DEFAULT_EVERY } from '../auto-compact.js'

function makeHarness() {
  const listeners = new Map()
  const calls = []
  const agent = { id: 'session-1', status: 'idle' }
  const ctx = {
    logger: { warn() {} },
    commands: {
      execute(...args) {
        calls.push(args)
        return Promise.resolve({ result: { kind: 'success' } })
      },
    },
    on(name, fn) {
      listeners.set(name, fn)
      return () => {}
    },
  }
  return {
    ctx,
    agent,
    calls,
    emit(name, payload) {
      listeners.get(name)?.(payload)
    },
  }
}

function claimed(agent, kind = 'user') {
  return { agent, message: { id: 'm', role: 'user', source: { kind } } }
}

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 5))
}

test('runs official /compact after every 3 user messages', async () => {
  const h = makeHarness()
  apply(h.ctx, {})
  assert.equal(DEFAULT_EVERY, 3)

  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/inbox/claimed', claimed(h.agent))
  assert.equal(h.calls.length, 0, 'no compaction while the agent is running')

  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0][0], h.agent)
  assert.equal(h.calls[0][1], '/compact')
  assert.deepEqual(h.calls[0][2], [])
  assert.equal(h.calls[0][3].aborted, false)

  for (let i = 0; i < 3; i++) h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 2)
})

test('ignores non-user messages and non-idle status', async () => {
  const h = makeHarness()
  apply(h.ctx, { every: 2 })
  for (let i = 0; i < 5; i++) h.emit('agent/inbox/claimed', claimed(h.agent, 'tool'))
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 0)

  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/status', { agent: h.agent, status: 'running' })
  await settle()
  assert.equal(h.calls.length, 0)
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 1)
})

test('counts agents independently and honours config.every', async () => {
  const h = makeHarness()
  const other = { id: 'session-2', status: 'idle' }
  apply(h.ctx, { every: 2 })
  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/inbox/claimed', claimed(other))
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  h.emit('agent/status', { agent: other, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 0)
  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(h.calls.length, 1)
  assert.equal(h.calls[0][0], h.agent)
})

test('contains command failures and does not leave an unhandled rejection', async () => {
  const h = makeHarness()
  const warnings = []
  h.ctx.logger.warn = (...args) => warnings.push(args)
  h.ctx.commands.execute = () => Promise.reject(new Error('busy'))
  apply(h.ctx, { every: 1 })
  h.emit('agent/inbox/claimed', claimed(h.agent))
  h.emit('agent/status', { agent: h.agent, status: 'idle' })
  await settle()
  assert.equal(warnings.length, 1)
})
