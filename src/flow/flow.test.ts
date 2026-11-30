import { describe, it, expect } from 'vitest'
import { startHostFlow } from './host'
import { startViewerFlow } from './viewer'
import type { FlowDeps } from './deps'
import { createMemoryNetwork } from '../net/memoryTransport'
import { STEP_DURATION_MS } from '../session/state'
import { MemoryStorage, makeClock, tick } from '../test-helpers'
import type { Setup } from '../draw/types'

const setup: Setup = {
  people: [
    { id: 'p0', name: 'Ann' },
    { id: 'p1', name: 'Ben' },
    { id: 'p2', name: '<b>Cy</b>' },
    { id: 'p3', name: 'Di' },
  ],
  blocked: [],
}

function makeDeps(): { deps: FlowDeps; clock: ReturnType<typeof makeClock> } {
  const clock = makeClock()
  const net = createMemoryNetwork()
  const deps: FlowDeps = {
    createHostTransport: async (saved) => net.createHost(saved ?? 'host-1'),
    connectToHost: (id) => net.connect(id),
    timers: clock,
    store: new MemoryStorage(),
    baseUrl: 'https://x.test/gift/',
  }
  return { deps, clock }
}

const div = () => {
  const el = document.createElement('div')
  document.body.appendChild(el)
  return el
}
const pairings = (root: HTMLElement) => [...root.querySelectorAll('.pairings li')].map((li) => li.textContent)

describe('live flow', () => {
  it('takes a host and viewers from the lobby to the same final list', async () => {
    const { deps, clock } = makeDeps()
    const hostRoot = div()
    const host = await startHostFlow(hostRoot, setup, 'holiday', 'hat', deps)
    const v1 = div()
    const v2 = div()
    startViewerFlow(v1, 'host-1', deps, 'One')
    startViewerFlow(v2, 'host-1', deps, 'Two')
    await tick()

    expect(hostRoot.textContent).toContain('One')
    expect(hostRoot.textContent).toContain('Two')
    expect(hostRoot.querySelector('input[readonly]')).not.toBeNull()

    host.start()
    expect(v1.querySelector('[data-role="caption"]')).not.toBeNull()
    clock.advance(STEP_DURATION_MS * 4)

    expect(pairings(hostRoot)).toHaveLength(4)
    expect(pairings(v1)).toEqual(pairings(hostRoot))
    expect(pairings(v2)).toEqual(pairings(hostRoot))
    expect(hostRoot.querySelector('b')).toBeNull()
  })

  it('shows the finished list to a viewer who joins after the draw is done', async () => {
    const { deps, clock } = makeDeps()
    const hostRoot = div()
    const host = await startHostFlow(hostRoot, setup, 'holiday', 'hat', deps)
    host.start()
    clock.advance(STEP_DURATION_MS * 4)
    const late = div()
    startViewerFlow(late, 'host-1', deps, 'Late')
    await tick()
    expect(pairings(late)).toEqual(pairings(hostRoot))
    expect(pairings(late)).toHaveLength(4)
  })

  it('drops a removed viewer from the host lobby and tells the viewer', async () => {
    const { deps } = makeDeps()
    const hostRoot = div()
    const host = await startHostFlow(hostRoot, setup, 'holiday', 'hat', deps)
    const v1 = div()
    startViewerFlow(v1, 'host-1', deps, 'Zed')
    await tick()
    expect(hostRoot.textContent).toContain('Zed')
    host.removeViewer(host.getState().viewers[0].id)
    expect(hostRoot.textContent).not.toContain('Zed')
    expect(v1.textContent).toMatch(/removed/i)
  })

  it('shows pause controls to the host while the draw is running', async () => {
    const { deps } = makeDeps()
    const hostRoot = div()
    const host = await startHostFlow(hostRoot, setup, 'holiday', 'hat', deps)
    host.start()
    const pause = hostRoot.querySelector<HTMLButtonElement>('[data-role="pause"]')
    expect(pause).not.toBeNull()
    pause!.click()
    expect(host.getState().paused).toBe(true)
    expect(hostRoot.querySelector('[data-role="resume"]')).not.toBeNull()
  })

  it('tells a viewer who cannot connect what to do instead', async () => {
    const { deps, clock } = makeDeps()
    const root = div()
    startViewerFlow(root, 'nobody-here', deps, 'Sam')
    await tick()
    clock.advance(20000)
    await tick()
    expect(root.textContent).toMatch(/share their screen/i)
  })
})