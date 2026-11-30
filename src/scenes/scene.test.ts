import { describe, it, expect } from 'vitest'
import { createScene } from './scene'
import { getTheme } from '../themes/themes'

describe('createScene', () => {
  it('uses the 2D fallback when WebGL is unavailable and still shows both names as text', async () => {
    const container = document.createElement('div')
    const scene = createScene('hat', { webgl: false, reducedMotion: false })
    scene.mount(container, getTheme('holiday'))
    await scene.reveal('<b>Maya</b>', 'Jordan', 0)
    expect(container.textContent).toContain('<b>Maya</b>')
    expect(container.textContent).toContain('Jordan')
    expect(container.querySelector('b')).toBeNull()
  })

  it('uses the 2D fallback for reduced motion', async () => {
    const container = document.createElement('div')
    const scene = createScene('fireplace', { webgl: true, reducedMotion: true })
    scene.mount(container, getTheme('holiday'))
    await scene.reveal('Maya', 'Jordan', 0)
    expect(container.textContent).toContain('Jordan')
  })

  it('removes its content when disposed', async () => {
    const container = document.createElement('div')
    const scene = createScene('hat', { webgl: false, reducedMotion: false })
    scene.mount(container, getTheme('minimal'))
    scene.dispose()
    expect(container.childElementCount).toBe(0)
  })
})
