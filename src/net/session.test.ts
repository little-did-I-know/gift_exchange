import { describe, it, expect } from 'vitest'
import { createMemoryNetwork } from './memoryTransport'
import { createHostSession, loadSavedHost } from './host'
import { joinSession } from './viewer'
import { STEP_DURATION_MS, initialState } from '../session/state'
import type { SessionState } from '../session/state'
import type { Person } from '../draw/types'

const people: Person[] = [
  { id: 'a', name: 'Ann' },
  { id: 'b', name: 'Ben' },
  { id: 'c', name: 'Cy' },
  { id: 'd', name: 'Di' },
]

class MemoryStorage implements Storage {
  private data = new Map<string, string>()
  get length() { return this.data.size }
  clear() { this.data.clear() }
  getItem(key: string) { return this.data.get(key) ?? null }
  key(i: number) { return [...this.data.keys()][i] ?? null }
  removeItem(key: string) { this.data.delete(key) }
  setItem(key: string, value: string) { this.data.set(key, value) }
}

function makeClock() {
  let t = 0
  let nextId = 1
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => { const id = nextId++; timers.set(id, { at: t + ms, fn }); return id },
    clearTimer: (id: unknown) => { timers.delete(id as number) },
    advance(ms: number) {
      const target = t + ms
      for (;;) {
        const due = [...timers.entries()].filter(([, v]) => v.at <= target).sort((x, y) => x[1].at - y[1].at)[0]
        if (!due) break
        timers.delete(due[0])
        t = due[1].at
        due[1].fn()
      }
      t = target
    },
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

async function setup() {
  const clock = makeClock()
  const store = new MemoryStorage()
  const net = createMemoryNetwork()
  const hostTransport = net.createHost('host-1')
  const host = createHostSession(hostTransport, initialState('holiday', 'hat', people), { ...clock, store, blocked: [] })
  const join = async (name: string) => {
    const seen: { state: SessionState; offset: number }[] = []
    const viewer = joinSession(() => net.connect('host-1'), name, clock)
    viewer.subscribe((state, offset) => seen.push({ state, offset }))
    await tick()
    return { viewer, seen }
  }
  return { clock, store, net, host, hostTransport, join }
}

describe('host and viewer sessions', () => {
  it('sends the current state to a viewer who joins', async () => {
    const { join, host } = await setup()
    const { seen } = await join('Sam')
    expect(seen.at(-1)?.state.phase).toBe('lobby')
    expect(host.getState().viewers.map((v) => v.name)).toEqual(['Sam'])
  })

  it('shows every viewer the same assignments after start', async () => {
    const { join, host } = await setup()
    const one = await join('One')
    const two = await join('Two')
    host.start()
    const a = one.seen.at(-1)!.state
    const b = two.seen.at(-1)!.state
    expect(a.phase).toBe('live')
    expect(a.assignments).toEqual(host.getState().assignments)
    expect(b.assignments).toEqual(a.assignments)
  })

  it('auto-advances each step and ends done', async () => {
    const { join, host, clock } = await setup()
    const { seen } = await join('One')
    host.start()
    clock.advance(STEP_DURATION_MS)
    expect(host.getState().stepIndex).toBe(1)
    clock.advance(STEP_DURATION_MS * 3)
    expect(host.getState().phase).toBe('done')
    expect(seen.at(-1)!.state.phase).toBe('done')
  })

  it('gives a mid-step joiner the elapsed offset', async () => {
    const { join, host, clock } = await setup()
    host.start()
    clock.advance(5000)
    const { seen } = await join('Late')
    expect(seen.at(-1)!.offset).toBe(5000)
    expect(seen.at(-1)!.state.stepIndex).toBe(0)
  })

  it('gives a joiner during a pause the paused state', async () => {
    const { join, host, clock } = await setup()
    host.start()
    clock.advance(3000)
    host.pause()
    clock.advance(20000)
    const { seen } = await join('Late')
    expect(seen.at(-1)!.state.paused).toBe(true)
    expect(seen.at(-1)!.offset).toBe(3000)
    host.resume()
    clock.advance(STEP_DURATION_MS - 3000)
    expect(host.getState().stepIndex).toBe(1)
  })

  it('refuses to start an infeasible draw', async () => {
    const { net, clock, store } = await setup()
    const bad = createHostSession(net.createHost('host-2'), initialState('holiday', 'hat', people.slice(0, 3)), {
      ...clock,
      store,
      blocked: [['a', 'b']],
    })
    expect(() => bad.start()).toThrow()
  })

  it('marks the viewer host-lost when the host goes away', async () => {
    const { join, hostTransport } = await setup()
    const { viewer } = await join('One')
    expect(viewer.status()).toBe('connected')
    hostTransport.close()
    expect(viewer.status()).toBe('host-lost')
  })

  it('resumes after a host refresh with the same id and step, and viewers reconnect', async () => {
    const { join, host, clock, store, net, hostTransport } = await setup()
    const { viewer, seen } = await join('One')
    host.start()
    clock.advance(STEP_DURATION_MS + 2000)
    expect(host.getState().stepIndex).toBe(1)

    hostTransport.close()
    expect(viewer.status()).toBe('host-lost')

    const saved = loadSavedHost(store)
    expect(saved?.hostId).toBe('host-1')
    expect(saved?.state.stepIndex).toBe(1)
    const restored = createHostSession(net.createHost(saved!.hostId), saved!.state, {
      ...clock,
      store,
      blocked: saved!.blocked,
      restored: true,
    })
    expect(restored.getState().stepIndex).toBe(1)
    expect(restored.getState().paused).toBe(true)

    clock.advance(5000)
    await tick()
    await tick()
    expect(viewer.status()).toBe('connected')
    expect(seen.at(-1)!.state.stepIndex).toBe(1)
    expect(seen.at(-1)!.state.paused).toBe(true)
  })

  it('removes a viewer from the lobby and tells them', async () => {
    const { join, host } = await setup()
    const { viewer } = await join('One')
    host.removeViewer(host.getState().viewers[0].id)
    expect(host.getState().viewers).toEqual([])
    expect(viewer.status()).toBe('removed')
  })

  it('returns null from loadSavedHost for bad data', () => {
    const store = new MemoryStorage()
    expect(loadSavedHost(store)).toBeNull()
    store.setItem('gift-exchange-host', '{nope')
    expect(loadSavedHost(store)).toBeNull()
  })
})

describe('host refresh', () => {
  it('restarts the running step from its beginning so its reveal can replay in full', async () => {
    const { host, clock, store, net, hostTransport } = await setup()
    host.start()
    clock.advance(STEP_DURATION_MS + 8000)
    expect(host.getState().stepIndex).toBe(1)

    hostTransport.close()
    const saved = loadSavedHost(store)!
    const restored = createHostSession(net.createHost(saved.hostId), saved.state, {
      ...clock,
      store,
      blocked: saved.blocked,
      restored: true,
    })
    expect(restored.getState()).toMatchObject({ stepIndex: 1, paused: true, pausedElapsedMs: 0 })

    restored.resume()
    clock.advance(STEP_DURATION_MS - 1)
    expect(restored.getState().stepIndex).toBe(1)
    clock.advance(1)
    expect(restored.getState().stepIndex).toBe(2)
  })
})
describe('viewer limits and cleanup', () => {
  it('turns viewers away once the room is full', async () => {
    const { clock, store, net } = await setup()
    createHostSession(net.createHost('host-cap'), initialState('holiday', 'hat', people), {
      ...clock,
      store,
      blocked: [],
      maxViewers: 2,
    })
    const hostSession = loadSavedHost(store)
    expect(hostSession).not.toBeNull()
    const join = async (name: string) => {
      const viewer = joinSession(() => net.connect('host-cap'), name, clock)
      await tick()
      return viewer
    }
    const a = await join('A')
    await join('B')
    const c = await join('C')
    expect(loadSavedHost(store)!.state.viewers.map((v) => v.name)).toEqual(['A', 'B'])
    expect(c.status()).toBe('full')
    expect(a.status()).toBe('connected')
  })

  it('closes its old connection when the host drops, so nothing is left open', async () => {
    const { clock, net, hostTransport } = await setup()
    const closed: string[] = []
    const viewer = joinSession(
      async () => {
        const transport = await net.connect('host-1')
        const original = transport.close.bind(transport)
        transport.close = () => {
          closed.push(transport.selfId)
          original()
        }
        return transport
      },
      'A',
      clock,
    )
    await tick()
    hostTransport.close()
    expect(viewer.status()).toBe('host-lost')
    expect(closed).toHaveLength(1)
  })
})