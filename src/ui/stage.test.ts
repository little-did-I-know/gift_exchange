import { describe, it, expect } from 'vitest'
import { createStage } from './stage'
import type { SessionState } from '../session/state'

const people = [
  { id: 'a', name: '<i>Ann</i>' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Cy' },
]
const assignments = [
  { giverId: 'a', receiverId: 'b' },
  { giverId: 'b', receiverId: 'c' },
  { giverId: 'c', receiverId: 'a' },
]
const live = (over: Partial<SessionState> = {}): SessionState => ({
  phase: 'live',
  themeId: 'holiday',
  sceneId: 'hat',
  people,
  assignments,
  stepIndex: 0,
  stepStartedAt: 0,
  paused: false,
  pausedElapsedMs: 0,
  viewers: [],
  ...over,
})

const mount = () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  return { root, stage: createStage(root) }
}

describe('stage', () => {
  it('waits quietly in the lobby', () => {
    const { root, stage } = mount()
    stage.update({ ...live(), phase: 'lobby', assignments: [] }, 0)
    expect(root.textContent).toMatch(/waiting for the host/i)
  })

  it('names the giver and reveals the receiver for the current step', () => {
    const { root, stage } = mount()
    stage.update(live(), 0)
    expect(root.querySelector('[data-role="caption"]')!.textContent).toContain('<i>Ann</i>')
    expect(root.querySelector('i')).toBeNull()
    expect(root.querySelector('.stage-canvas')!.textContent).toContain('Ben')
  })

  it('lists the pairings already revealed', () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 2 }), 0)
    const items = [...root.querySelectorAll('[data-role="revealed"] li')].map((li) => li.textContent)
    expect(items).toEqual(['<i>Ann</i> \u2192 Ben', 'Ben \u2192 Cy'])
  })

  it('shows the next receiver when the step changes', () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 0 }), 0)
    stage.update(live({ stepIndex: 1 }), 0)
    expect(root.querySelector('.stage-canvas')!.textContent).toContain('Cy')
  })

  it('says so when the host has paused', () => {
    const { root, stage } = mount()
    stage.update(live({ paused: true, pausedElapsedMs: 1000 }), 1000)
    expect(root.textContent).toMatch(/paused/i)
  })

  it('cleans up on dispose', () => {
    const { root, stage } = mount()
    stage.update(live(), 0)
    stage.dispose()
    expect(root.childElementCount).toBe(0)
  })
})
