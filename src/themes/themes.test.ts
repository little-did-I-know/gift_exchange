import { describe, it, expect } from 'vitest'
import { THEMES, applyTheme, getTheme } from './themes'

describe('themes', () => {
  it('has exactly the four themes with the scenes from the spec', () => {
    expect(THEMES.map((t) => [t.id, t.scenes])).toEqual([
      ['holiday', ['hat', 'fireplace']],
      ['game-show', ['ball-machine']],
      ['minimal', ['hat', 'ball-machine']],
      ['pastel', ['gift-box']],
    ])
  })

  it('uses the approved colors', () => {
    expect(getTheme('holiday').colors).toMatchObject({ bg: '#14301f', text: '#f6ead2', danger: '#7a1f1f', accent: '#d9b36b' })
    expect(getTheme('game-show').colors).toMatchObject({ bg: '#4b1d8f', bgDeep: '#1a0a3d', accent: '#ffd23f' })
    expect(getTheme('minimal').colors).toMatchObject({ bg: '#f7f5f0', text: '#1b1b1b' })
    expect(getTheme('pastel').colors).toMatchObject({ bg: '#ffe8f0', accent: '#d6336c', accent2: '#339af0' })
  })

  it('has a default scene that the theme offers', () => {
    for (const theme of THEMES) expect(theme.scenes).toContain(theme.defaultScene)
  })

  it('applies colors as CSS variables and marks the theme', () => {
    const root = document.createElement('div')
    applyTheme(getTheme('holiday'), root)
    expect(root.style.getPropertyValue('--bg')).toBe('#14301f')
    expect(root.dataset.theme).toBe('holiday')
  })
})
