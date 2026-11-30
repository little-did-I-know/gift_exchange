import { joinSession } from '../net/viewer'
import type { ViewerSession, ViewerStatus } from '../net/viewer'
import { clear, el } from '../ui/dom'
import type { FlowDeps } from './deps'
import { createSessionView } from './view'

export const SLOW_CONNECT_MS = 15000

const STATUS_TEXT: Record<ViewerStatus, string> = {
  connecting: 'Connecting to the host\u2026',
  connected: '',
  'host-lost': 'The host disconnected. Trying to reconnect\u2026 If this keeps happening, ask the host to share their screen on the video call.',
  removed: 'The host removed you from this draw.',
  full: 'This draw room is full. Ask the host for help, or watch their screen share on the video call.',
}

const SLOW_TEXT =
  'Still trying to connect. Some networks block this kind of connection. Ask the host to share their screen on the video call so you can still watch.'

/** Runs a viewer: joins the host, shows the waiting room, the live stage and the finale. */
export function startViewerFlow(root: HTMLElement, hostId: string, deps: FlowDeps, name: string): ViewerSession {
  clear(root)
  const banner = el('p', { class: 'banner', 'data-role': 'status', role: 'status' })
  const main = el('div')
  root.append(banner, main)

  const session = joinSession(() => deps.connectToHost(hostId), name, deps.timers)
  const view = createSessionView(main, { baseUrl: deps.baseUrl })
  let slow = false

  const showStatus = () => {
    const status = session.status()
    const text = status === 'connecting' && slow ? SLOW_TEXT : STATUS_TEXT[status]
    banner.textContent = text
    banner.hidden = text === ''
  }

  const slowTimer = deps.timers.setTimer(() => {
    slow = true
    showStatus()
  }, SLOW_CONNECT_MS)
  session.subscribeStatus(() => {
    if (session.status() !== 'connecting') deps.timers.clearTimer(slowTimer)
    showStatus()
  })
  session.subscribe((state, offsetMs) => view.show(state, offsetMs))
  showStatus()
  return session
}

/** Asks a viewer for an optional display name before they join. */
export function renderJoin(root: HTMLElement, onJoin: (name: string) => void): void {
  clear(root)
  const input = el('input', { type: 'text', maxlength: '30', placeholder: 'Your name (optional)', 'aria-label': 'Your name' })
  const join = el('button', { type: 'button', class: 'primary' }, 'Join the draw')
  const submit = () => onJoin(input.value.trim() || 'Guest')
  join.addEventListener('click', submit)
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submit()
  })
  root.append(
    el('h1', {}, 'You are invited to a gift draw'),
    el('p', {}, 'When the host starts, everyone will watch the names being drawn together.'),
    input,
    join,
  )
}