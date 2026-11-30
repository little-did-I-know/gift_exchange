import { describe, it, expect, vi } from 'vitest'
import { buildSetup, renderSetup } from './setup'

function mount() {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const onReady = vi.fn()
  renderSetup(root, onReady)
  const names = root.querySelector<HTMLTextAreaElement>('[data-role="names"]')!
  const start = root.querySelector<HTMLButtonElement>('[data-role="start"]')!
  const message = root.querySelector<HTMLElement>('[data-role="message"]')!
  const type = (text: string) => {
    names.value = text
    names.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return { root, onReady, names, start, message, type }
}

describe('buildSetup', () => {
  it('assigns ids by line order and maps rules by name', () => {
    const setup = buildSetup('Ann\nBen\n\n  Cy  ', [{ a: 'ann', b: 'CY', kind: 'partners' }])
    expect(setup.people).toEqual([
      { id: 'p0', name: 'Ann' },
      { id: 'p1', name: 'Ben' },
      { id: 'p2', name: 'Cy' },
    ])
    expect(setup.blocked).toEqual([['p0', 'p2']])
  })

  it('drops rules that mention people who are no longer listed', () => {
    const setup = buildSetup('Ann\nBen', [{ a: 'Ann', b: 'Zed', kind: 'exclude' }])
    expect(setup.blocked).toEqual([])
  })
})

describe('setup screen', () => {
  it('is not ready until the names are valid', () => {
    const { start, type } = mount()
    expect(start.disabled).toBe(true)
    type('Ann\nBen\nCy')
    expect(start.disabled).toBe(false)
  })

  it('shows markup in a name as literal text and creates no elements from it', () => {
    const { root, message, type } = mount()
    type('<img src=x onerror=alert(1)>\nBen\nCy')
    expect(root.querySelector('img')).toBeNull()
    expect(message.textContent).toContain('<img src=x onerror=alert(1)>')
    type('<img onerror=x>\nBen\nCy')
    expect(root.querySelector('img')).toBeNull()
  })

  it('disables Start and names the conflict when the rules make a draw impossible', () => {
    const { root, start, message, type } = mount()
    type('Ann\nBen\nCy')
    const selects = root.querySelectorAll<HTMLSelectElement>('[data-role="rule-a"], [data-role="rule-b"]')
    selects[0].value = 'Ann'
    selects[1].value = 'Ben'
    root.querySelector<HTMLButtonElement>('[data-role="add-rule"]')!.click()
    expect(start.disabled).toBe(true)
    expect(message.textContent).toContain('Ann')
    expect(message.textContent).toContain('Ben')
  })

  it('hands the setup, theme and scene to the caller when started', () => {
    const { root, onReady, start, type } = mount()
    type('Ann\nBen\nCy')
    root.querySelector<HTMLInputElement>('input[name="theme"][value="game-show"]')!.click()
    start.click()
    expect(onReady).toHaveBeenCalledTimes(1)
    const [setup, themeId, sceneId] = onReady.mock.calls[0]
    expect(setup.people.map((p: { name: string }) => p.name)).toEqual(['Ann', 'Ben', 'Cy'])
    expect(themeId).toBe('game-show')
    expect(sceneId).toBe('ball-machine')
  })
})
