import { computeDraw } from '../draw/draw'
import type { Assignment, BlockedPair } from '../draw/types'
import { STEP_DURATION_MS, currentStepOffsetMs, reduce } from '../session/state'
import type { SessionAction, SessionState } from '../session/state'
import type { Timers, Transport } from './transport'

export const HOST_STORAGE_KEY = 'gift-exchange-host'
/** Most viewers one room accepts, so a stray script cannot flood the host. */
export const MAX_VIEWERS = 100

export interface HostDeps extends Timers {
  store: Storage
  blocked: readonly BlockedPair[]
  /** True when rebuilding after a page refresh: a running draw comes back paused. */
  restored?: boolean
  /** Overrides MAX_VIEWERS (used by tests). */
  maxViewers?: number
}

export interface HostSession {
  readonly hostId: string
  getState(): SessionState
  start(): void
  pause(): void
  resume(): void
  removeViewer(id: string): void
  subscribe(cb: (state: SessionState) => void): () => void
}

export interface SavedHost {
  hostId: string
  state: SessionState
  blocked: BlockedPair[]
}

export function loadSavedHost(store: Storage): SavedHost | null {
  try {
    const raw = store.getItem(HOST_STORAGE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<SavedHost>
    if (typeof data.hostId !== 'string' || !data.state || !Array.isArray(data.blocked)) return null
    if (!['lobby', 'live', 'done'].includes(data.state.phase)) return null
    return { hostId: data.hostId, state: data.state, blocked: data.blocked }
  } catch {
    return null
  }
}

export function createHostSession(transport: Transport, initial: SessionState, deps: HostDeps): HostSession {
  let state: SessionState = { ...initial, viewers: [] }
  let timer: unknown
  const listeners = new Set<(s: SessionState) => void>()

  const stateMessage = () => ({ t: 'state' as const, state, offsetMs: currentStepOffsetMs(state, deps.now()) })

  const persist = () => {
    try {
      deps.store.setItem(HOST_STORAGE_KEY, JSON.stringify({ hostId: transport.selfId, state, blocked: deps.blocked }))
    } catch (error) {
      console.warn('Could not save the draw in this browser; a refresh will lose it.', error)
    }
  }

  const schedule = () => {
    if (timer !== undefined) deps.clearTimer(timer)
    timer = undefined
    if (state.phase !== 'live' || state.paused) return
    const remaining = Math.max(0, STEP_DURATION_MS - currentStepOffsetMs(state, deps.now()))
    timer = deps.setTimer(() => dispatch({ type: 'advance', now: deps.now() }), remaining)
  }

  const publish = () => {
    persist()
    transport.broadcast(stateMessage())
    listeners.forEach((cb) => cb(state))
  }

  function dispatch(action: SessionAction) {
    const next = reduce(state, action)
    if (next === state) return
    state = next
    schedule()
    publish()
  }

  if (deps.restored && state.phase === 'live') {
    // The page was closed, so how far into the step we were is unknown. Replay this step from its start.
    state = { ...state, paused: true, pausedElapsedMs: 0 }
  }

  transport.onMessage((from, msg) => {
    if (msg.t === 'hello') {
      const known = state.viewers.some((v) => v.id === from)
      if (!known && state.viewers.length >= (deps.maxViewers ?? MAX_VIEWERS)) {
        transport.sendTo(from, { t: 'full' })
        transport.kick(from)
        return
      }
      const before = state
      dispatch({ type: 'viewer-joined', id: from, name: msg.name })
      if (state === before) transport.sendTo(from, stateMessage())
    } else if (msg.t === 'bye') {
      dispatch({ type: 'viewer-left', id: from })
    }
  })
  transport.onPeerLeave((peerId) => dispatch({ type: 'viewer-left', id: peerId }))
  persist()

  return {
    hostId: transport.selfId,
    getState: () => state,
    start() {
      const assignments: Assignment[] = computeDraw({ people: state.people, blocked: deps.blocked })
      dispatch({ type: 'start', assignments, now: deps.now() })
    },
    pause: () => dispatch({ type: 'pause', now: deps.now() }),
    resume: () => dispatch({ type: 'resume', now: deps.now() }),
    removeViewer(id) {
      dispatch({ type: 'viewer-removed', id })
      transport.sendTo(id, { t: 'bye' })
      transport.kick(id)
    },
    subscribe(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
}
