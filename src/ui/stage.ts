import { createScene, hasWebGL, prefersReducedMotion } from '../scenes/scene'
import type { Scene } from '../scenes/scene'
import '../scenes/hat'
import '../scenes/fireplace'
import '../scenes/ballMachine'
import '../scenes/giftBox'
import type { SessionState } from '../session/state'
import { applyTheme, getTheme } from '../themes/themes'
import { clear, el } from './dom'

/** If the shown time jumps back by more than this, the host restarted the step and the reveal must replay. */
const RESTART_TOLERANCE_MS = 1000

export interface Stage {
  /** Show the state. offsetMs is how far into the current step it already is. */
  update(state: SessionState, offsetMs: number): void
  dispose(): void
}

export function createStage(root: HTMLElement): Stage {
  clear(root)
  const canvas = el('div', { class: 'stage-canvas' })
  const caption = el('p', { class: 'stage-caption', 'data-role': 'caption', 'aria-live': 'polite' })
  const banner = el('p', { class: 'banner', 'data-role': 'banner', role: 'status' })
  const revealed = el('ul', { class: 'stage-list pairings', 'data-role': 'revealed' })
  banner.hidden = true
  root.append(el('div', { class: 'stage-wrap' }, canvas, caption, banner, el('h2', {}, 'Revealed so far'), revealed))

  let scene: Scene | null = null
  let sceneKey = ''
  let lastStep = -1
  let lastOffset = 0

  const ensureScene = (state: SessionState) => {
    const key = `${state.themeId}/${state.sceneId}`
    if (scene && key === sceneKey) return scene
    scene?.dispose()
    const theme = getTheme(state.themeId)
    applyTheme(theme, document.body)
    scene = createScene(state.sceneId, { webgl: hasWebGL(), reducedMotion: prefersReducedMotion() })
    scene.mount(canvas, theme)
    sceneKey = key
    lastStep = -1
    return scene
  }

  const nameOf = (state: SessionState, id: string) => state.people.find((p) => p.id === id)?.name ?? '?'

  return {
    update(state, offsetMs) {
      const active = ensureScene(state)
      banner.hidden = !(state.phase === 'live' && state.paused)
      banner.textContent = banner.hidden ? '' : 'Paused by the host'
      active.setPaused(state.phase === 'live' && state.paused)

      if (state.phase !== 'live') {
        caption.textContent = state.phase === 'lobby' ? 'Waiting for the host to start\u2026' : 'All done!'
        active.showIdle()
        lastStep = -1
      } else {
        const current = state.assignments[state.stepIndex]
        caption.textContent = `${nameOf(state, current.giverId)} is buying for\u2026`
        const restarted = offsetMs + RESTART_TOLERANCE_MS < lastOffset
        lastOffset = offsetMs
        if (state.stepIndex !== lastStep || restarted) {
          lastStep = state.stepIndex
          void active.reveal(nameOf(state, current.giverId), nameOf(state, current.receiverId), offsetMs)
        }
      }

      clear(revealed)
      const doneCount = state.phase === 'done' ? state.assignments.length : state.phase === 'live' ? state.stepIndex : 0
      for (const a of state.assignments.slice(0, doneCount)) {
        revealed.append(el('li', {}, `${nameOf(state, a.giverId)} \u2192 ${nameOf(state, a.receiverId)}`))
      }
    },
    dispose() {
      scene?.dispose()
      scene = null
      clear(root)
    },
  }
}
