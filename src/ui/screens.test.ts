import { describe, it, expect, vi } from 'vitest'
import { renderLobby } from './lobby'
import { renderFinale } from './finale'
import { renderResultsPage } from './resultsPage'
import { encodeResults } from '../share/results'
import type { SessionState } from '../session/state'
import type { Assignment, Person } from '../draw/types'

const people: Person[] = [
  { id: 'a', name: '<b>Ann</b>' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Cy' },
]
const assignments: Assignment[] = [
  { giverId: 'a', receiverId: 'b' },
  { giverId: 'b', receiverId: 'c' },
  { giverId: 'c', receiverId: 'a' },
]

const baseState: SessionState = {
  phase: 'lobby',
  themeId: 'holiday',
  sceneId: 'hat',
  people,
  assignments: [],
  stepIndex: 0,
  stepStartedAt: 0,
  paused: false,
  pausedElapsedMs: 0,
  viewers: [{ id: 'v1', name: '<script>alert(1)</script>' }],
}

function fakeHost(state: SessionState = baseState) {
  return {
    getState: () => state,
    start: vi.fn(),
    removeViewer: vi.fn(),
    subscribe: vi.fn(() => () => {}),
  }
}

const mount = () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  return root
}

describe('lobby', () => {
  it('shows viewers by name as literal text', () => {
    const root = mount()
    renderLobby(root, fakeHost(), 'https://x.test/#/watch/abc')
    expect(root.querySelector('script')).toBeNull()
    expect(root.textContent).toContain('<script>alert(1)</script>')
    expect((root.querySelector('input[readonly]') as HTMLInputElement).value).toBe('https://x.test/#/watch/abc')
  })

  it('asks for confirmation before starting', () => {
    const root = mount()
    const host = fakeHost()
    renderLobby(root, host, 'https://x.test/#/watch/abc')
    root.querySelector<HTMLButtonElement>('[data-role="start"]')!.click()
    expect(host.start).not.toHaveBeenCalled()
    root.querySelector<HTMLButtonElement>('[data-role="confirm-start"]')!.click()
    expect(host.start).toHaveBeenCalledTimes(1)
  })

  it('shows the error when the draw cannot start', () => {
    const root = mount()
    const host = fakeHost()
    host.start.mockImplementation(() => {
      throw new Error('Rules conflict')
    })
    renderLobby(root, host, 'https://x.test/#/watch/abc')
    root.querySelector<HTMLButtonElement>('[data-role="start"]')!.click()
    root.querySelector<HTMLButtonElement>('[data-role="confirm-start"]')!.click()
    expect(root.querySelector('[data-role="error"]')!.textContent).toContain('Rules conflict')
  })

  it('removes a viewer when asked', () => {
    const root = mount()
    const host = fakeHost()
    renderLobby(root, host, 'https://x.test/#/watch/abc')
    root.querySelector<HTMLButtonElement>('[data-role="remove-viewer"]')!.click()
    expect(host.removeViewer).toHaveBeenCalledWith('v1')
  })
})

describe('finale', () => {
  it('lists every pairing as literal text', () => {
    const root = mount()
    renderFinale(root, people, assignments, 'https://x.test/')
    expect(root.querySelectorAll('li')).toHaveLength(3)
    expect(root.querySelector('b')).toBeNull()
    expect(root.textContent).toContain('<b>Ann</b>')
  })

  it('offers a results link', () => {
    const root = mount()
    renderFinale(root, people, assignments, 'https://x.test/')
    expect((root.querySelector('[data-role="results-link"]') as HTMLInputElement).value).toContain('#/results/')
  })
})

describe('results page', () => {
  it('shows the pairings from a valid link', () => {
    const root = mount()
    renderResultsPage(root, encodeResults(people, assignments))
    expect(root.querySelectorAll('li')).toHaveLength(3)
    expect(root.querySelector('b')).toBeNull()
  })

  it('explains when the link is not valid', () => {
    const root = mount()
    renderResultsPage(root, 'garbage')
    expect(root.textContent).toMatch(/not a valid results link/i)
  })
})

describe('lobby link warning', () => {
  it('warns when the viewer link points at this computer only', () => {
    const root = mount()
    renderLobby(root, fakeHost(), 'http://localhost:4173/#/watch/abc')
    expect(root.querySelector('[data-role="local-warning"]')!.textContent).toMatch(/only works on this computer/i)
  })

  it('warns for 127.0.0.1 too', () => {
    const root = mount()
    renderLobby(root, fakeHost(), 'http://127.0.0.1:4173/#/watch/abc')
    expect(root.querySelector('[data-role="local-warning"]')).not.toBeNull()
  })

  it('does not warn for an address other people can reach', () => {
    const root = mount()
    renderLobby(root, fakeHost(), 'http://192.168.1.20:4173/#/watch/abc')
    renderLobby(root, fakeHost(), 'https://someone.github.io/gift/#/watch/abc')
    expect(root.querySelector('[data-role="local-warning"]')).toBeNull()
  })
})
describe('results page theme', () => {
  it('uses the theme the draw was run with', () => {
    const root = mount()
    renderResultsPage(root, encodeResults(people, assignments, 'pastel'))
    expect(document.body.dataset.theme).toBe('pastel')
  })

  it('falls back to the default theme for an unknown one', () => {
    const root = mount()
    renderResultsPage(root, encodeResults(people, assignments, 'nope'))
    expect(document.body.dataset.theme).toBe('holiday')
  })
})