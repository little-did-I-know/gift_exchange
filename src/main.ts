import './styles.css'
import type { FlowDeps } from './flow/deps'
import { startHostFlow } from './flow/host'
import { renderJoin, startViewerFlow } from './flow/viewer'
import { HOST_STORAGE_KEY, loadSavedHost } from './net/host'
import { createPeerTransportHost, createPeerTransportViewer } from './net/peerTransport'
import type { SceneId, ThemeId } from './session/state'
import { clear, el } from './ui/dom'
import { renderResultsPage } from './ui/resultsPage'
import { renderSetup } from './ui/setup'
import type { Setup } from './draw/types'

const root = document.getElementById('app') as HTMLElement

function safeStorage(): Storage {
  try {
    localStorage.setItem('gift-exchange-probe', '1')
    localStorage.removeItem('gift-exchange-probe')
    return localStorage
  } catch {
    // Private windows can block storage; keep a throwaway in-memory copy so the app still works.
    const data = new Map<string, string>()
    return {
      get length() { return data.size },
      clear: () => data.clear(),
      getItem: (k) => data.get(k) ?? null,
      key: (i) => [...data.keys()][i] ?? null,
      removeItem: (k) => void data.delete(k),
      setItem: (k, v) => void data.set(k, v),
    }
  }
}

const deps: FlowDeps = {
  createHostTransport: createPeerTransportHost,
  connectToHost: createPeerTransportViewer,
  timers: {
    now: () => Date.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  },
  store: safeStorage(),
  baseUrl: location.origin + location.pathname,
}

function showError(message: string, retry: () => void) {
  clear(root)
  const again = el('button', { type: 'button', class: 'primary' }, 'Try again')
  again.addEventListener('click', retry)
  root.append(el('h1', {}, 'Something went wrong'), el('p', { class: 'message', 'data-state': 'error' }, message), again)
}

async function openRoom(setup: Setup, themeId: ThemeId, sceneId: SceneId, saved?: ReturnType<typeof loadSavedHost>) {
  clear(root)
  root.append(el('h1', {}, 'Opening your draw room\u2026'), el('p', { class: 'muted' }, 'Connecting. This can take a few seconds.'))
  try {
    await startHostFlow(root, setup, themeId, sceneId, deps, saved ?? undefined)
  } catch (error) {
    console.error(error)
    showError(
      'Could not open the room. Check your internet connection. Some work or school networks block this kind of connection.',
      () => void openRoom(setup, themeId, sceneId, saved),
    )
  }
}

function offerResume(saved: NonNullable<ReturnType<typeof loadSavedHost>>) {
  clear(root)
  const resume = el('button', { type: 'button', class: 'primary' }, 'Resume this draw room')
  const fresh = el('button', { type: 'button' }, 'Start a new one')
  resume.addEventListener('click', () => {
    const { state, blocked } = saved
    void openRoom({ people: state.people, blocked }, state.themeId, state.sceneId, saved)
  })
  fresh.addEventListener('click', () => {
    deps.store.removeItem(HOST_STORAGE_KEY)
    renderSetup(root, (setup, themeId, sceneId) => void openRoom(setup, themeId, sceneId))
  })
  const when = saved.state.phase === 'done' ? 'finished' : saved.state.phase === 'live' ? 'in progress (it will come back paused)' : 'waiting for people to join'
  root.append(el('h1', {}, 'Welcome back'), el('p', {}, `You have a draw room that is ${when}.`), resume, ' ', fresh)
}

function route() {
  const hash = location.hash
  if (hash.startsWith('#/results/')) {
    renderResultsPage(root, hash.slice('#/results/'.length))
    return
  }
  if (hash.startsWith('#/watch/')) {
    const hostId = decodeURIComponent(hash.slice('#/watch/'.length))
    renderJoin(root, (name) => startViewerFlow(root, hostId, deps, name))
    return
  }
  if (import.meta.env.DEV && hash.startsWith('#/preview/')) {
    const [path, query = ''] = hash.slice('#/preview/'.length).split('?')
    const [theme, scene] = path.split('/')
    const params = new URLSearchParams(query)
    void import('./dev/preview').then(({ renderPreview }) =>
      renderPreview(root, theme as ThemeId, scene as SceneId, Number(params.get('step') ?? 0), Number(params.get('t') ?? 0)),
    )
    return
  }
  const saved = loadSavedHost(deps.store)
  if (saved) {
    offerResume(saved)
    return
  }
  renderSetup(root, (setup, themeId, sceneId) => void openRoom(setup, themeId, sceneId))
}

// Each address is its own page: reload so any running session is stopped cleanly.
window.addEventListener('hashchange', () => location.reload())
route()