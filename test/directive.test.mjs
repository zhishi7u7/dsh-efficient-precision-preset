import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, DIRECTIVE, SOURCE_KIND, MARKER } from '../index.js'

function makeCtx() {
  const listeners = []
  return {
    listeners,
    on(name, fn, opts) {
      listeners.push({ name, fn, opts })
      return () => {}
    },
  }
}

function userMessage(text, kind = 'user') {
  return { id: 'u-' + text.length, role: 'user', content: [{ type: 'text', text }], source: { kind } }
}

async function runPreStep(ctx, messages, signal = new AbortController().signal) {
  const entry = ctx.listeners.find(l => l.name === 'agent/pre-step')
  assert.ok(entry, 'pre-step listener registered')
  return entry.fn({ signal }, async () => ({ kind: 'enter', messages }))
}

test('appends the mode reminder after a human prompt', async () => {
  const ctx = makeCtx()
  apply(ctx, {})
  const out = await runPreStep(ctx, [userMessage('fix the bug')])
  assert.equal(out.kind, 'enter')
  assert.equal(out.messages.length, 2)
  const last = out.messages.at(-1)
  assert.equal(last.role, 'user')
  assert.equal(last.content[0].text, DIRECTIVE)
  assert.equal(last.source.kind, SOURCE_KIND)
  assert.equal(last.source.form, 'snapshot')
  assert.ok(Array.isArray(last.source.sections))
  assert.ok(last.id)
})

test('leaves tool-result and injected-only steps alone', async () => {
  const ctx = makeCtx()
  apply(ctx, {})
  const onlyTool = [userMessage('ls output', 'tool-result')]
  assert.equal((await runPreStep(ctx, onlyTool)).messages.length, 1)
  const empty = []
  assert.equal((await runPreStep(ctx, empty)).messages.length, 0)
})

test('does not duplicate a reminder already present', async () => {
  const ctx = makeCtx()
  apply(ctx, {})
  const out = await runPreStep(ctx, [userMessage('按' + MARKER + '模式处理')])
  assert.equal(out.messages.length, 1)
})

test('does not append when the step is rejected or aborted', async () => {
  const ctx = makeCtx()
  apply(ctx, {})
  const entry = ctx.listeners.find(l => l.name === 'agent/pre-step')
  const ac = new AbortController()
  ac.abort()
  const aborted = await entry.fn({ signal: ac.signal }, async () => ({ kind: 'enter', messages: [userMessage('hi')] }))
  assert.equal(aborted.messages.length, 1)
  const rejected = await entry.fn({ signal: new AbortController().signal }, async () => ({ kind: 'reject' }))
  assert.equal(rejected.kind, 'reject')
})

test('honours config overrides and serializes', async () => {
  const ctx = makeCtx()
  apply(ctx, { directive: 'be precise', marker: 'be precise' })
  const out = await runPreStep(ctx, [userMessage('go')])
  const last = out.messages.at(-1)
  assert.equal(last.content[0].text, 'be precise')
  assert.deepEqual(JSON.parse(JSON.stringify(last)), last)
})
