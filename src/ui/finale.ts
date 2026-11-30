import type { Assignment, Person } from '../draw/types'
import { buildResultsLink } from '../share/results'
import { clear, copyText, el } from './dom'

export function pairingList(people: readonly Person[], assignments: readonly Assignment[]): HTMLElement {
  const nameOf = new Map(people.map((p) => [p.id, p.name]))
  const list = el('ul', { class: 'pairings' })
  for (const a of assignments) {
    list.append(el('li', {}, `${nameOf.get(a.giverId)} \u2192 ${nameOf.get(a.receiverId)}`))
  }
  return list
}

export function renderFinale(
  root: HTMLElement,
  people: readonly Person[],
  assignments: readonly Assignment[],
  baseUrl: string,
  themeId?: string,
): void {
  clear(root)
  const result = buildResultsLink(baseUrl, people, assignments, themeId)
  const share =
    result.kind === 'link'
      ? el('div', { class: 'link-row' }, linkField(result.url), copyButton(result.url, 'Copy results link'))
      : el(
          'div',
          {},
          el('p', {}, 'The list is too long for a link, so copy it as text instead:'),
          textField(result.text),
          copyButton(result.text, 'Copy list'),
        )
  root.append(
    el('h1', {}, 'The draw is complete!'),
    el('p', {}, 'Everyone is buying for the person after their name.'),
    pairingList(people, assignments),
    el('h2', {}, 'Keep these results'),
    el('p', {}, 'This page is not saved anywhere once the host closes it. Share this so people can check later.'),
    share,
  )
}

function linkField(url: string): HTMLInputElement {
  const input = el('input', { type: 'text', readonly: 'readonly', 'data-role': 'results-link', 'aria-label': 'Results link' })
  input.value = url
  return input
}

function textField(text: string): HTMLTextAreaElement {
  const area = el('textarea', { readonly: 'readonly', rows: '8', 'aria-label': 'Results list' })
  area.value = text
  return area
}

function copyButton(text: string, label: string): HTMLButtonElement {
  const button = el('button', { type: 'button' }, label)
  button.addEventListener('click', async () => {
    button.textContent = (await copyText(text)) ? 'Copied!' : 'Press Ctrl+C to copy'
  })
  return button
}
