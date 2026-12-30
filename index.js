/**
 * dsh-efficient-precision-preset — host half of the `efficient-precision` agent preset.
 *
 * Mounted only as a child row of the `efficient-precision` preset, so its
 * listener is scope-filtered to agents composed from that preset. On every
 * step that admits a human prompt it appends a short closing reminder of the
 * mode as the last user-role message; tool-result steps are left untouched.
 *
 * @module dsh-efficient-precision-preset
 */
import { randomUUID } from 'node:crypto'

export const name = 'efficient-precision-directive'

/** Short reminder appended after every human prompt in this preset. */
export const DIRECTIVE = '本轮按「高效精准」模式执行：直接给出结果与必要依据，压缩无效思考与复述，不牺牲代码正确性、审美完整性或事实准确性。'

/** Durable source kind recorded on the appended message. */
export const SOURCE_KIND = 'efficient-precision-directive'

/** Marker used to detect a prompt that already carries the mode. */
export const MARKER = '高效精准'

/** One identified, JSON-serializable user-role message carrying the directive. */
function directiveMessage(text) {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: {
      kind: SOURCE_KIND,
      form: 'snapshot',
      sections: [{ name: SOURCE_KIND, text }],
    },
  }
}

function textOf(message) {
  const blocks = Array.isArray(message?.content) ? message.content : []
  return blocks.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
}

/**
 * Register the pre-step listener for the lifetime of this preset row.
 * @param ctx - preset-scoped Cordis context.
 * @param config - optional `{ directive?, marker? }` overrides.
 */
export function apply(ctx, config = {}) {
  const directive = typeof config?.directive === 'string' && config.directive.trim() !== ''
    ? config.directive.trim()
    : DIRECTIVE
  const marker = typeof config?.marker === 'string' && config.marker !== '' ? config.marker : MARKER
  ctx.on('agent/pre-step', async ({ signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal?.aborted) return decision
    const messages = decision.messages
    // Only steps that admit a person's message carry the reminder; tool-result
    // steps and injected-only batches stay untouched.
    if (!messages.some(message => message?.source?.kind === 'user')) return decision
    // A prompt that already names the mode must not receive a duplicate copy.
    if (messages.some(message => textOf(message).includes(marker))) return decision
    return { ...decision, messages: [...messages, directiveMessage(directive)] }
  }, { prepend: true })
}
