import { describe, it, expect } from 'vitest'
import { MAX_DISPLAY_NAME_LENGTH, parseWireMessage } from './wire'

describe('parseWireMessage', () => {
  it('accepts a hello and trims the display name', () => {
    expect(parseWireMessage({ t: 'hello', name: '  Sam  ' })).toEqual({ t: 'hello', name: 'Sam' })
  })

  it('caps very long display names', () => {
    const msg = parseWireMessage({ t: 'hello', name: 'x'.repeat(500) })
    expect(msg).toMatchObject({ t: 'hello' })
    expect(msg && msg.t === 'hello' && msg.name.length).toBe(MAX_DISPLAY_NAME_LENGTH)
  })

  it('falls back to Guest for a blank or missing name', () => {
    expect(parseWireMessage({ t: 'hello', name: '   ' })).toEqual({ t: 'hello', name: 'Guest' })
    expect(parseWireMessage({ t: 'hello' })).toEqual({ t: 'hello', name: 'Guest' })
  })

  it('accepts bye', () => {
    expect(parseWireMessage({ t: 'bye' })).toEqual({ t: 'bye' })
  })

  it('accepts a state message that has the expected shape', () => {
    const state = { phase: 'lobby', people: [], assignments: [], viewers: [], stepIndex: 0 }
    expect(parseWireMessage({ t: 'state', state, offsetMs: 12 })).toMatchObject({ t: 'state', offsetMs: 12 })
  })

  it('rejects junk', () => {
    expect(parseWireMessage(null)).toBeNull()
    expect(parseWireMessage('hello')).toBeNull()
    expect(parseWireMessage({ t: 'explode' })).toBeNull()
    expect(parseWireMessage({ t: 'state', state: {}, offsetMs: 1 })).toBeNull()
    expect(parseWireMessage({ t: 'state', state: { phase: 'lobby' }, offsetMs: 'x' })).toBeNull()
  })
})

describe('parseWireMessage display names', () => {
  it('strips control and text-direction override characters', () => {
    expect(parseWireMessage({ t: 'hello', name: 'A\u202Eevil\u0007\u2066x' })).toEqual({ t: 'hello', name: 'Aevilx' })
  })

  it('keeps joined emoji intact and never cuts one in half', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'
    const msg = parseWireMessage({ t: 'hello', name: family.repeat(60) })
    expect(msg && msg.t === 'hello' && msg.name).toBe(family.repeat(MAX_DISPLAY_NAME_LENGTH))
  })

  it('accepts a full message', () => {
    expect(parseWireMessage({ t: 'full' })).toEqual({ t: 'full' })
  })
})