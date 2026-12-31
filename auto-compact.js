/**
 * dsh-efficient-precision-preset — every-N-user-messages automatic `/compact`.
 *
 * Mounted as a child row of the `efficient-precision` preset, so its listeners
 * are scope-filtered to agents composed from that preset. It counts claimed
 * user-role messages and, once the configured interval is reached, runs the
 * official `/compact` command through `ctx.commands.execute` as soon as the
 * agent returns to idle. Going through the command (rather than calling the
 * isolated compaction engine directly) preserves the official `command/run` +
 * `command/done` lifecycle and its expected-failure handling.
 *
 * @module dsh-efficient-precision-preset/auto-compact
 */

export const name = 'efficient-precision-auto-compact'
export const inject = ['commands']

/** Default number of user messages between two automatic compactions. */
export const DEFAULT_EVERY = 3

/**
 * Register the counting and idle-trigger listeners.
 * @param ctx - preset-scoped Cordis context.
 * @param config - optional `{ every?: number }` override.
 */
export function apply(ctx, config = {}) {
  const raw = config?.every
  const every = typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_EVERY
  const counts = new Map()
  const pending = new Set()

  ctx.on('agent/inbox/claimed', ({ agent, message }) => {
    if (message?.source?.kind !== 'user') return
    const id = agent?.id
    if (typeof id !== 'string' || id.length === 0) return
    const next = (counts.get(id) ?? 0) + 1
    counts.set(id, next)
    if (next >= every) pending.add(id)
  })

  ctx.on('agent/status', ({ agent, status }) => {
    if (status !== 'idle') return
    const id = agent?.id
    if (typeof id !== 'string' || !pending.has(id)) return
    pending.delete(id)
    counts.set(id, 0)
    // Defer one tick so turn/end and any maintenance teardown settle first.
    setTimeout(() => {
      if (agent.status !== 'idle') {
        pending.add(id)
        return
      }
      void Promise.resolve(
        ctx.commands.execute(agent, '/compact', [], new AbortController().signal),
      ).then(result => {
        const text = result?.result?.text
        if (result?.result?.kind === 'error' && typeof text === 'string'
          && /busy|active compaction|not idle/i.test(text)) {
          pending.add(id)
        }
      }, error => {
        ctx.logger?.warn?.('efficient-precision auto-compact failed:', error)
      })
    }, 0)
  })
}
