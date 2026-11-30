import type { Assignment, Person } from '../draw/types'

export type SceneId = 'hat' | 'fireplace' | 'ball-machine' | 'gift-box'
export type ThemeId = 'holiday' | 'game-show' | 'minimal' | 'pastel'

export const STEP_DURATION_MS = 12000

export interface Viewer {
  readonly id: string
  readonly name: string
}

export interface SessionState {
  readonly phase: 'lobby' | 'live' | 'done'
  readonly themeId: ThemeId
  readonly sceneId: SceneId
  readonly people: readonly Person[]
  readonly assignments: readonly Assignment[]
  readonly stepIndex: number
  /** Host clock time the current step began (shifted forward on resume). */
  readonly stepStartedAt: number
  readonly paused: boolean
  readonly pausedElapsedMs: number
  readonly viewers: readonly Viewer[]
}

export type SessionAction =
  | { type: 'viewer-joined'; id: string; name: string }
  | { type: 'viewer-left'; id: string }
  | { type: 'viewer-removed'; id: string }
  | { type: 'start'; assignments: readonly Assignment[]; now: number }
  | { type: 'advance'; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }

export function initialState(themeId: ThemeId, sceneId: SceneId, people: readonly Person[]): SessionState {
  return {
    phase: 'lobby',
    themeId,
    sceneId,
    people,
    assignments: [],
    stepIndex: 0,
    stepStartedAt: 0,
    paused: false,
    pausedElapsedMs: 0,
    viewers: [],
  }
}

/** Milliseconds into the current step, as of `now` on the host clock. */
export function currentStepOffsetMs(state: SessionState, now: number): number {
  if (state.phase !== 'live') return 0
  if (state.paused) return state.pausedElapsedMs
  return Math.max(0, now - state.stepStartedAt)
}

export function reduce(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'viewer-joined':
      if (state.viewers.some((v) => v.id === action.id)) return state
      return { ...state, viewers: [...state.viewers, { id: action.id, name: action.name }] }
    case 'viewer-left':
    case 'viewer-removed':
      return { ...state, viewers: state.viewers.filter((v) => v.id !== action.id) }
    case 'start':
      if (state.phase !== 'lobby') return state
      return {
        ...state,
        phase: 'live',
        assignments: action.assignments,
        stepIndex: 0,
        stepStartedAt: action.now,
        paused: false,
        pausedElapsedMs: 0,
      }
    case 'advance': {
      if (state.phase !== 'live' || state.paused) return state
      if (state.stepIndex + 1 >= state.assignments.length) return { ...state, phase: 'done' }
      return { ...state, stepIndex: state.stepIndex + 1, stepStartedAt: action.now, pausedElapsedMs: 0 }
    }
    case 'pause':
      if (state.phase !== 'live' || state.paused) return state
      return { ...state, paused: true, pausedElapsedMs: Math.max(0, action.now - state.stepStartedAt) }
    case 'resume':
      if (state.phase !== 'live' || !state.paused) return state
      return { ...state, paused: false, stepStartedAt: action.now - state.pausedElapsedMs, pausedElapsedMs: 0 }
  }
}
