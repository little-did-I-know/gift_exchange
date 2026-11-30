import type { HostSession } from '../net/host'
import { clear, copyText, el } from './dom'

/** True when the address only works on the computer it was opened on. */
export function isLocalOnlyAddress(url: string): boolean {
  try {
    const { hostname } = new URL(url)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost')
  } catch {
    return false
  }
}

type LobbyHost = Pick<HostSession, 'getState' | 'start' | 'removeViewer' | 'subscribe'>

/** The host's waiting room. Returns a function that stops live updates. */
export function renderLobby(root: HTMLElement, host: LobbyHost, viewerUrl: string): () => void {
  let confirming = false
  let error = ''

  const draw = () => {
    clear(root)
    const state = host.getState()
    const link = el('input', { type: 'text', readonly: 'readonly', value: viewerUrl, 'aria-label': 'Viewer link' })
    link.value = viewerUrl
    const copy = el('button', { type: 'button' }, 'Copy link')
    copy.addEventListener('click', async () => {
      copy.textContent = (await copyText(viewerUrl)) ? 'Copied!' : 'Press Ctrl+C to copy'
    })

    const list = el('ul', { class: 'viewers' })
    for (const viewer of state.viewers) {
      const remove = el('button', { type: 'button', 'data-role': 'remove-viewer' }, 'Remove')
      remove.addEventListener('click', () => host.removeViewer(viewer.id))
      list.append(el('li', {}, viewer.name, ' ', remove))
    }

    const start = el('button', { type: 'button', class: 'primary', 'data-role': 'start' }, 'Start the draw')
    start.addEventListener('click', () => {
      confirming = true
      error = ''
      draw()
    })
    const confirmBox = el('div', { class: 'confirm', role: 'alertdialog' })
    const yes = el('button', { type: 'button', class: 'primary', 'data-role': 'confirm-start' }, 'Yes, start now')
    yes.addEventListener('click', () => {
      try {
        host.start()
      } catch (e) {
        error = e instanceof Error ? e.message : 'The draw could not start.'
        confirming = false
        draw()
      }
    })
    const no = el('button', { type: 'button' }, 'Not yet')
    no.addEventListener('click', () => {
      confirming = false
      draw()
    })
    confirmBox.append(
      el('p', {}, `Start the draw for ${state.viewers.length} viewer${state.viewers.length === 1 ? '' : 's'}? It cannot be undone.`),
      yes,
      no,
    )

    root.append(
      el('h1', {}, 'Waiting room'),
      el('p', {}, 'Send this link to everyone. Keep this tab open for the whole draw.'),
      el('div', { class: 'link-row' }, link, copy),
      isLocalOnlyAddress(viewerUrl)
        ? el(
            'p',
            { class: 'message', 'data-role': 'local-warning', 'data-state': 'error' },
            'This link only works on this computer. To let other people join, open this app using the network address printed by the start command (or your tunnel address) and create the room again.',
          )
        : '',
      el('h2', {}, `Watching now (${state.viewers.length})`),
      state.viewers.length ? list : el('p', { class: 'muted' }, 'Nobody has joined yet.'),
      confirming ? confirmBox : start,
    )
    if (error) root.append(el('p', { 'data-role': 'error', class: 'message', 'data-state': 'error' }, error))
  }

  draw()
  return host.subscribe(draw)
}
