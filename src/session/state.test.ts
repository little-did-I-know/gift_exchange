import { describe, it, expect } from 'vitest'
import { currentStepOffsetMs, initialState, reduce } from './state'
import type { SessionState } from './state'
import type { Assignment, Person } from '../draw/types'

const people: Person[] = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Cy' },
]
const assignments: Assignment[] = [
  { giverId: 'a', receiverId: 'b' },
  { giverId: 'b', receiverId: 'c' },
  { giverId: 'c', receiverId: 'a' },
]

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object') {
    Object.values(value as object).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const lobby = () => initialState('holiday', 'hat', people)
const live = (now = 1000): SessionState => reduce(lobby(), { type: 'start', assignments, now })

describe('session reducer', () => {
  it('starts the draw at step 0', () => {
    const s = live(1000)
    expect(s).toMatchObject({ phase: 'live', stepIndex: 0, stepStartedAt: 1000, paused: false })
    expect(s.assignments).toEqual(assignments)
  })

  it('advances through steps and finishes after the last one', () => {
    let s = live(0)
    s = reduce(s, { type: 'advance', now: 12000 })
    expect(s).toMatchObject({ phase: 'live', stepIndex: 1, stepStartedAt: 12000 })
    s = reduce(s, { type: 'advance', now: 24000 })
    s = reduce(s, { type: 'advance', now: 36000 })
    expect(s.phase).toBe('done')
  })

  it('keeps the same step offset across a pause', () => {
    let s = live(0)
    s = reduce(s, { type: 'pause', now: 4000 })
    expect(s.paused).toBe(true)
    expect(currentStepOffsetMs(s, 9000)).toBe(4000)
    s = reduce(s, { type: 'resume', now: 9000 })
    expect(s.paused).toBe(false)
    expect(currentStepOffsetMs(s, 9000)).toBe(4000)
    expect(currentStepOffsetMs(s, 10000)).toBe(5000)
  })

  it('ignores advance while paused', () => {
    const paused = reduce(live(0), { type: 'pause', now: 100 })
    expect(reduce(paused, { type: 'advance', now: 12000 })).toBe(paused)
  })

  it('keeps all assignments when a viewer joins after the draw is done', () => {
    let s = live(0)
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'advance', now: (i + 1) * 12000 })
    const joined = reduce(s, { type: 'viewer-joined', id: 'v1', name: 'Late' })
    expect(joined.phase).toBe('done')
    expect(joined.assignments).toEqual(assignments)
    expect(joined.viewers).toEqual([{ id: 'v1', name: 'Late' }])
  })

  it('keeps a joining viewer on the paused step', () => {
    const paused = reduce(live(0), { type: 'pause', now: 3000 })
    const joined = reduce(paused, { type: 'viewer-joined', id: 'v1', name: 'Late' })
    expect(joined).toMatchObject({ paused: true, pausedElapsedMs: 3000, stepIndex: 0 })
  })

  it('lists two viewers who share a display name', () => {
    let s = lobby()
    s = reduce(s, { type: 'viewer-joined', id: 'v1', name: 'Sam' })
    s = reduce(s, { type: 'viewer-joined', id: 'v2', name: 'Sam' })
    expect(s.viewers).toHaveLength(2)
  })

  it('does not add the same viewer id twice', () => {
    let s = lobby()
    s = reduce(s, { type: 'viewer-joined', id: 'v1', name: 'Sam' })
    s = reduce(s, { type: 'viewer-joined', id: 'v1', name: 'Sam' })
    expect(s.viewers).toHaveLength(1)
  })

  it('removes viewers who leave or are removed', () => {
    let s = reduce(lobby(), { type: 'viewer-joined', id: 'v1', name: 'A' })
    s = reduce(s, { type: 'viewer-joined', id: 'v2', name: 'B' })
    s = reduce(s, { type: 'viewer-left', id: 'v1' })
    s = reduce(s, { type: 'viewer-removed', id: 'v2' })
    expect(s.viewers).toEqual([])
  })

  it('never mutates the state it is given', () => {
    const frozen = deepFreeze(live(0))
    expect(() => {
      reduce(frozen, { type: 'viewer-joined', id: 'v1', name: 'A' })
      reduce(frozen, { type: 'pause', now: 10 })
      reduce(frozen, { type: 'advance', now: 12000 })
    }).not.toThrow()
  })

  it('ignores start when the draw is already running', () => {
    const s = live(0)
    expect(reduce(s, { type: 'start', assignments: [], now: 5 })).toBe(s)
  })
})
