import type { SceneId, ThemeId } from '../session/state'

export interface Theme {
  id: ThemeId
  label: string
  blurb: string
  colors: Record<string, string>
  fontFamily: string
  scenes: SceneId[]
  defaultScene: SceneId
}

export const SCENE_LABELS: Record<SceneId, string> = {
  hat: 'Names from a hat',
  fireplace: 'Fireplace (names from the smoke)',
  'ball-machine': 'Lottery ball machine',
  'gift-box': 'Unwrapping a gift',
}

export const THEMES: Theme[] = [
  {
    id: 'holiday',
    label: 'Cozy Holiday',
    blurb: 'Deep green, red and gold. Warm and classic.',
    colors: { bg: '#14301f', bgDeep: '#0b1d13', text: '#f6ead2', accent: '#d9b36b', accent2: '#d9b36b', danger: '#7a1f1f', ink: '#7a1f1f', paper: '#f6ead2' },
    fontFamily: 'Georgia, "Times New Roman", serif',
    scenes: ['hat', 'fireplace'],
    defaultScene: 'fireplace',
  },
  {
    id: 'game-show',
    label: 'Game Show',
    blurb: 'Bold purple and yellow. Loud and dramatic.',
    colors: { bg: '#4b1d8f', bgDeep: '#1a0a3d', text: '#ffffff', accent: '#ffd23f', accent2: '#ff5a5f', danger: '#ff5a5f', ink: '#1a0a3d', paper: '#ffffff' },
    fontFamily: 'Impact, "Arial Black", system-ui, sans-serif',
    scenes: ['ball-machine'],
    defaultScene: 'ball-machine',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    blurb: 'Clean white space and quiet fades.',
    colors: { bg: '#f7f5f0', bgDeep: '#ebe8e0', text: '#1b1b1b', accent: '#1b1b1b', accent2: '#777777', danger: '#a12a2a', ink: '#1b1b1b', paper: '#ffffff' },
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    scenes: ['hat', 'ball-machine'],
    defaultScene: 'hat',
  },
  {
    id: 'pastel',
    label: 'Playful Pastel',
    blurb: 'Bubbly pinks and blues. Friendly and fun.',
    colors: { bg: '#ffe8f0', bgDeep: '#ffd3e3', text: '#3a1c4a', accent: '#d6336c', accent2: '#339af0', danger: '#c2255c', ink: '#3a1c4a', paper: '#fffaf0' },
    fontFamily: '"Trebuchet MS", "Comic Sans MS", system-ui, sans-serif',
    scenes: ['gift-box'],
    defaultScene: 'gift-box',
  },
]

export function getTheme(id: ThemeId): Theme {
  const theme = THEMES.find((t) => t.id === id)
  if (!theme) throw new Error(`Unknown theme: ${id}`)
  return theme
}

export function applyTheme(theme: Theme, root: HTMLElement): void {
  for (const [key, value] of Object.entries(theme.colors)) {
    root.style.setProperty(`--${key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, value)
  }
  root.style.setProperty('--font', theme.fontFamily)
  root.dataset.theme = theme.id
}
