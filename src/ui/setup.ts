import { validateSetup } from '../draw/draw'
import type { BlockedPair, Person, Setup } from '../draw/types'
import type { SceneId, ThemeId } from '../session/state'
import { SCENE_LABELS, THEMES, applyTheme, getTheme } from '../themes/themes'
import { clear, el } from './dom'

export interface Rule {
  a: string
  b: string
  kind: 'partners' | 'exclude'
}

const nameKey = (name: string) => name.trim().toLowerCase()

export function parseNames(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
}

/** Turns the typed names and rules into a Setup. Rules about people who are not listed are dropped. */
export function buildSetup(namesText: string, rules: readonly Rule[]): Setup {
  const people: Person[] = parseNames(namesText).map((name, i) => ({ id: `p${i}`, name }))
  const idByName = new Map(people.map((p) => [nameKey(p.name), p.id]))
  const blocked: BlockedPair[] = []
  for (const rule of rules) {
    const a = idByName.get(nameKey(rule.a))
    const b = idByName.get(nameKey(rule.b))
    if (a && b && a !== b) blocked.push([a, b])
  }
  return { people, blocked }
}

export function renderSetup(
  root: HTMLElement,
  onReady: (setup: Setup, themeId: ThemeId, sceneId: SceneId) => void,
): void {
  clear(root)
  let rules: Rule[] = []
  let themeId: ThemeId = 'holiday'
  let sceneId: SceneId = getTheme(themeId).defaultScene

  const names = el('textarea', {
    'data-role': 'names',
    rows: '8',
    placeholder: 'One name per line, for example:\nMaya\nJordan\nSam',
    'aria-label': 'Names',
  })
  const message = el('p', { 'data-role': 'message', class: 'message', role: 'status' })
  const start = el('button', { 'data-role': 'start', class: 'primary', type: 'button' }, 'Create draw room')
  const ruleA = el('select', { 'data-role': 'rule-a', 'aria-label': 'First person' })
  const ruleB = el('select', { 'data-role': 'rule-b', 'aria-label': 'Second person' })
  const ruleKind = el('select', { 'data-role': 'rule-kind', 'aria-label': 'Rule type' })
  ruleKind.append(
    el('option', { value: 'partners' }, 'are partners'),
    el('option', { value: 'exclude' }, 'should not draw each other'),
  )
  const addRule = el('button', { 'data-role': 'add-rule', type: 'button' }, 'Add rule')
  const ruleList = el('ul', { class: 'rules' })
  const themeBox = el('div', { class: 'themes' })
  const sceneBox = el('div', { class: 'scenes' })

  const currentNames = () => parseNames(names.value)

  const fillSelect = (select: HTMLSelectElement) => {
    const previous = select.value
    clear(select)
    for (const name of currentNames()) select.append(el('option', { value: name }, name))
    if (currentNames().includes(previous)) select.value = previous
  }

  const renderRules = () => {
    clear(ruleList)
    rules.forEach((rule, index) => {
      const remove = el('button', { type: 'button', 'aria-label': `Remove rule for ${rule.a} and ${rule.b}` }, 'Remove')
      remove.addEventListener('click', () => {
        rules = rules.filter((_, i) => i !== index)
        refresh()
      })
      const verb = rule.kind === 'partners' ? 'are partners' : 'should not draw each other'
      ruleList.append(el('li', {}, `${rule.a} and ${rule.b} ${verb} `, remove))
    })
  }

  const renderScenes = () => {
    clear(sceneBox)
    for (const id of getTheme(themeId).scenes) {
      const input = el('input', { type: 'radio', name: 'scene', value: id })
      input.checked = id === sceneId
      input.addEventListener('change', () => {
        sceneId = id
      })
      sceneBox.append(el('label', {}, input, ` ${SCENE_LABELS[id]}`))
    }
  }

  const refresh = () => {
    const present = new Set(currentNames().map(nameKey))
    rules = rules.filter((r) => present.has(nameKey(r.a)) && present.has(nameKey(r.b)))
    fillSelect(ruleA)
    fillSelect(ruleB)
    renderRules()
    const setup = buildSetup(names.value, rules)
    const result = validateSetup(setup)
    start.disabled = !result.ok
    message.textContent = result.ok ? `${setup.people.length} people ready.` : result.message
    message.dataset.state = result.ok ? 'ok' : 'error'
  }

  for (const theme of THEMES) {
    const input = el('input', { type: 'radio', name: 'theme', value: theme.id })
    input.checked = theme.id === themeId
    input.addEventListener('change', () => {
      themeId = theme.id
      sceneId = theme.defaultScene
      applyTheme(theme, document.body)
      renderScenes()
    })
    themeBox.append(
      el('label', { class: 'theme-card' }, input, el('strong', {}, ` ${theme.label}`), el('span', {}, theme.blurb)),
    )
  }

  names.addEventListener('input', refresh)
  addRule.addEventListener('click', () => {
    if (!ruleA.value || !ruleB.value || ruleA.value === ruleB.value) return
    rules = [...rules, { a: ruleA.value, b: ruleB.value, kind: ruleKind.value as Rule['kind'] }]
    refresh()
  })
  start.addEventListener('click', () => {
    const setup = buildSetup(names.value, rules)
    if (validateSetup(setup).ok) onReady(setup, themeId, sceneId)
  })

  applyTheme(getTheme(themeId), document.body)
  renderScenes()
  root.append(
    el('h1', {}, 'Gift Exchange Live Draw'),
    el('p', { class: 'lead' }, 'Add everyone taking part, pick a look, then share one link and watch the draw together.'),
    el('section', {}, el('h2', {}, '1. Who is taking part?'), names),
    el(
      'section',
      {},
      el('h2', {}, '2. Rules (optional)'),
      el('p', {}, 'Partners and excluded pairs will never draw each other.'),
      el('div', { class: 'rule-form' }, ruleA, ruleKind, ruleB, addRule),
      ruleList,
    ),
    el('section', {}, el('h2', {}, '3. Pick a look'), themeBox, sceneBox),
    message,
    start,
  )
  refresh()
}
