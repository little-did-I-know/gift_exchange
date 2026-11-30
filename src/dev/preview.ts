import { createStage } from '../ui/stage'
import type { SceneId, SessionState, ThemeId } from '../session/state'

const people = ['Maya', 'Jordan', 'Sam', 'Alexandria Montgomery', 'Riley'].map((name, i) => ({ id: `p${i}`, name }))
const assignments = people.map((p, i) => ({ giverId: p.id, receiverId: people[(i + 1) % people.length].id }))

/** Development-only page: #/preview/<theme>/<scene>?step=0&t=0 shows one scene without a live session. */
export function renderPreview(root: HTMLElement, themeId: ThemeId, sceneId: SceneId, step: number, offsetMs: number) {
  const state: SessionState = {
    phase: 'live',
    themeId,
    sceneId,
    people,
    assignments,
    stepIndex: step,
    stepStartedAt: 0,
    paused: false,
    pausedElapsedMs: 0,
    viewers: [],
  }
  const stage = createStage(root)
  stage.update(state, offsetMs)
}
