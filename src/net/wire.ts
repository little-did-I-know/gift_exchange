import type { WireMessage } from './transport'

export const MAX_DISPLAY_NAME_LENGTH = 30

/** Validates data that arrived over the network. Returns null for anything unexpected. */
export function parseWireMessage(data: unknown): WireMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const msg = data as Record<string, unknown>
  switch (msg.t) {
    case 'hello': {
      const raw = typeof msg.name === 'string' ? msg.name.trim() : ''
      const name = [...raw].slice(0, MAX_DISPLAY_NAME_LENGTH).join('')
      return { t: 'hello', name: name || 'Guest' }
    }
    case 'bye':
      return { t: 'bye' }
    case 'state': {
      const state = msg.state as Record<string, unknown> | null
      const valid =
        typeof state === 'object' &&
        state !== null &&
        ['lobby', 'live', 'done'].includes(state.phase as string) &&
        Array.isArray(state.people) &&
        Array.isArray(state.assignments) &&
        Array.isArray(state.viewers) &&
        typeof msg.offsetMs === 'number'
      return valid ? (msg as unknown as WireMessage) : null
    }
    default:
      return null
  }
}
