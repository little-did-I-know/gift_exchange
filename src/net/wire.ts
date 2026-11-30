import { truncateGraphemes } from '../text/graphemes'
import type { WireMessage } from './transport'

export const MAX_DISPLAY_NAME_LENGTH = 30

// Control characters and text-direction overrides, which can make a name display as something else.
const UNSAFE_NAME_CHARS = /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

/** Cleans a display name typed by a viewer. Returns Guest when nothing usable is left. */
export function cleanDisplayName(value: unknown): string {
  const raw = typeof value === 'string' ? value.replace(UNSAFE_NAME_CHARS, '').trim() : ''
  return truncateGraphemes(raw, MAX_DISPLAY_NAME_LENGTH).trim() || 'Guest'
}

/** Validates data that arrived over the network. Returns null for anything unexpected. */
export function parseWireMessage(data: unknown): WireMessage | null {
  if (typeof data !== 'object' || data === null) return null
  const msg = data as Record<string, unknown>
  switch (msg.t) {
    case 'hello':
      return { t: 'hello', name: cleanDisplayName(msg.name) }
    case 'bye':
      return { t: 'bye' }
    case 'full':
      return { t: 'full' }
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