import { describe, it, expect, vi } from 'vitest'
import { Fallback2dScene } from '../scenes/fallback2d'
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

describe('stage after a host refresh', () => {
  it('replays the reveal when the host restarts the same step from the beginning', () => {
    const spy = vi.spyOn(Fallback2dScene.prototype, 'reveal')
    const { stage } = mount()
    stage.update(live({ stepIndex: 1 }), 6000)
    expect(spy).toHaveBeenCalledTimes(1)
    stage.update(live({ stepIndex: 1, paused: true, pausedElapsedMs: 0 }), 0)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('Ben', 'Cy', 0)
    spy.mockRestore()
  })

  it('does not replay when the same step is shown again at a later time', () => {
    const spy = vi.spyOn(Fallback2dScene.prototype, 'reveal')
    const { stage } = mount()
    stage.update(live({ stepIndex: 0 }), 1000)
    stage.update(live({ stepIndex: 0 }), 4000)
    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })
})
describe('stage caption after the reveal', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
  const caption = (root: HTMLElement) => root.querySelector('[data-role="caption"]')!.textContent ?? ''

  it('keeps the answer on screen once the reveal has finished', async () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 0 }), 0)
    await flush()
    expect(caption(root)).toBe('<i>Ann</i> is buying for Ben')
    expect(root.querySelector('[data-role="caption"] i')).toBeNull()
  })

  it('still shows the answer when another update arrives late in the same step', async () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 1 }), 0)
    await flush()
    stage.update(live({ stepIndex: 1, viewers: [{ id: 'v1', name: 'Sam' }] }), 10500)
    expect(caption(root)).toBe('Ben is buying for Cy')
  })

  it('hides the answer while the reveal is still playing', () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 1 }), 0)
    expect(caption(root)).toBe('Ben is buying for\u2026')
  })

  it('hides the answer again when the host replays the step from the start', async () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 1 }), 6000)
    await flush()
    expect(caption(root)).toBe('Ben is buying for Cy')
    stage.update(live({ stepIndex: 1, paused: true, pausedElapsedMs: 0 }), 0)
    expect(caption(root)).toBe('Ben is buying for\u2026')
  })

  it('starts the next step without the previous answer', async () => {
    const { root, stage } = mount()
    stage.update(live({ stepIndex: 0 }), 0)
    await flush()
    stage.update(live({ stepIndex: 1 }), 0)
    expect(caption(root)).toBe('Ben is buying for\u2026')
  })
})