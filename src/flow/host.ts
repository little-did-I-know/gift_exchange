import { createHostSession } from '../net/host'
import type { HostSession, SavedHost } from '../net/host'
import type { Setup } from '../draw/types'
import { currentStepOffsetMs, initialState } from '../session/state'
import type { SceneId, SessionState, ThemeId } from '../session/state'
import { clear, el } from '../ui/dom'
import { renderLobby } from '../ui/lobby'
import type { FlowDeps } from './deps'
import { createSessionView } from './view'

/**
 * Runs the host's side: registers the room, shows the waiting room, then the stage and finale.
 * Pass `saved` to rebuild a room after a page refresh (the draw comes back paused).
 */
export async function startHostFlow(
  root: HTMLElement,
  setup: Setup,
  themeId: ThemeId,
  sceneId: SceneId,
  deps: FlowDeps,
  saved?: SavedHost,
): Promise<HostSession> {
  const transport = await deps.createHostTransport(saved?.hostId ?? null)
  const state = saved ? saved.state : initialState(themeId, sceneId, setup.people)
  const session = createHostSession(transport, state, {
    ...deps.timers,
    store: deps.store,
    blocked: saved?.blocked ?? setup.blocked,
    restored: Boolean(saved),
  })
  const viewerUrl = `${deps.baseUrl}#/watch/${session.hostId}`

  clear(root)
  const view = createSessionView(root, {
    baseUrl: deps.baseUrl,
    lobby: (container) => renderLobby(container, session, viewerUrl),
    controls: (container, current) => {
      if (current.phase !== 'live') return
      const toggle = current.paused
        ? el('button', { type: 'button', 'data-role': 'resume', class: 'primary' }, 'Resume')
        : el('button', { type: 'button', 'data-role': 'pause' }, 'Pause')
      toggle.addEventListener('click', () => (current.paused ? session.resume() : session.pause()))
      container.append(
        toggle,
        el('p', { class: 'muted' }, 'Keep this tab open until the draw finishes. Viewers watch what you see.'),
      )
    },
  })

  const show = (current: SessionState) => view.show(current, currentStepOffsetMs(current, deps.timers.now()))
  session.subscribe(show)
  show(session.getState())
  return session
}