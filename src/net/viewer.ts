import type { SessionState } from '../session/state'
import type { Timers, Transport } from './transport'

export const RECONNECT_MS = 3000

export type ViewerStatus = 'connecting' | 'connected' | 'host-lost' | 'removed' | 'full'

export interface ViewerSession {
  status(): ViewerStatus
  subscribe(cb: (state: SessionState, offsetMs: number) => void): () => void
  subscribeStatus(cb: (status: ViewerStatus) => void): () => void
  leave(): void
}

/** Joins the host's session, and keeps trying to reconnect if the host drops out. */
export function joinSession(connect: () => Promise<Transport>, name: string, deps: Timers): ViewerSession {
  let status: ViewerStatus = 'connecting'
  let last: { state: SessionState; offsetMs: number } | null = null
  let transport: Transport | null = null
  let retryTimer: unknown
  let left = false
  const stateListeners = new Set<(s: SessionState, offset: number) => void>()
  const statusListeners = new Set<(s: ViewerStatus) => void>()

  const setStatus = (next: ViewerStatus) => {
    if (status === next) return
    status = next
    statusListeners.forEach((cb) => cb(status))
  }

  const finished = () => left || status === 'removed' || status === 'full'

  const scheduleRetry = () => {
    if (finished()) return
    retryTimer = deps.setTimer(() => void attempt(), RECONNECT_MS)
  }

  async function attempt() {
    let next: Transport
    try {
      next = await connect()
    } catch {
      if (status !== 'connecting') setStatus('host-lost')
      scheduleRetry()
      return
    }
    if (left) {
      next.close()
      return
    }
    transport = next
    next.onMessage((_from, msg) => {
      if (msg.t === 'state') {
        last = { state: msg.state, offsetMs: msg.offsetMs }
        setStatus('connected')
        stateListeners.forEach((cb) => cb(msg.state, msg.offsetMs))
      } else if (msg.t === 'bye' || msg.t === 'full') {
        setStatus(msg.t === 'bye' ? 'removed' : 'full')
        next.close()
      }
    })
    next.onPeerLeave(() => {
      if (finished()) return
      setStatus('host-lost')
      // This connection is dead; release it so reconnecting does not leave one open each time.
      next.close()
      scheduleRetry()
    })
    setStatus('connected')
    next.broadcast({ t: 'hello', name })
  }

  void attempt()

  return {
    status: () => status,
    subscribe(cb) {
      stateListeners.add(cb)
      if (last) cb(last.state, last.offsetMs)
      return () => stateListeners.delete(cb)
    },
    subscribeStatus(cb) {
      statusListeners.add(cb)
      return () => statusListeners.delete(cb)
    },
    leave() {
      left = true
      if (retryTimer !== undefined) deps.clearTimer(retryTimer)
      transport?.broadcast({ t: 'bye' })
      transport?.close()
    },
  }
}