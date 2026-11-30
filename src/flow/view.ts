import { renderFinale } from '../ui/finale'
import { createStage } from '../ui/stage'
import type { Stage } from '../ui/stage'
import { clear, el } from '../ui/dom'
import type { SessionState } from '../session/state'

export interface ViewOptions {
  baseUrl: string
  /** Host only: draws the waiting room and returns a function that stops its updates. */
  lobby?: (container: HTMLElement) => () => void
  /** Host only: draws the controls shown under the stage. */
  controls?: (container: HTMLElement, state: SessionState) => void
}

export interface SessionView {
  show(state: SessionState, offsetMs: number): void
  dispose(): void
}

type Mode = 'lobby' | 'stage' | 'finale'

/** Switches between the waiting room, the live stage and the finale as the session moves on. */
export function createSessionView(root: HTMLElement, options: ViewOptions): SessionView {
  let mode: Mode | null = null
  let stage: Stage | null = null
  let stopLobby: (() => void) | null = null
  let controls: HTMLElement | null = null

  const teardown = () => {
    stopLobby?.()
    stopLobby = null
    stage?.dispose()
    stage = null
    controls = null
    clear(root)
  }

  const modeFor = (state: SessionState): Mode => {
    if (state.phase === 'done') return 'finale'
    if (state.phase === 'lobby' && options.lobby) return 'lobby'
    return 'stage'
  }

  return {
    show(state, offsetMs) {
      const next = modeFor(state)
      if (next !== mode) {
        teardown()
        mode = next
        if (next === 'lobby') {
          stopLobby = (options.lobby as NonNullable<ViewOptions['lobby']>)(root)
        } else if (next === 'finale') {
          renderFinale(root, state.people, state.assignments, options.baseUrl, state.themeId)
        } else {
          const stageRoot = el('div')
          controls = el('div', { class: 'stage-controls' })
          root.append(stageRoot, controls)
          stage = createStage(stageRoot)
        }
      }
      if (stage) {
        stage.update(state, offsetMs)
        if (controls && options.controls) {
          clear(controls)
          options.controls(controls, state)
        }
      }
    },
    dispose() {
      teardown()
      mode = null
    },
  }
}