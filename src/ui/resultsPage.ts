import { decodeResults } from '../share/results'
import { THEMES, applyTheme } from '../themes/themes'
import { clear, el } from './dom'
import { pairingList } from './finale'

/** A static page that shows the final pairings from a results link, in the theme the draw used. */
export function renderResultsPage(root: HTMLElement, fragment: string): void {
  clear(root)
  const decoded = decodeResults(fragment)
  const theme = THEMES.find((t) => t.id === decoded?.themeId) ?? THEMES[0]
  applyTheme(theme, document.body)
  if (!decoded) {
    root.append(
      el('h1', {}, 'Results'),
      el('p', { class: 'message', 'data-state': 'error' }, 'This is not a valid results link. Ask the host to send it again.'),
    )
    return
  }
  root.append(
    el('h1', {}, 'Gift exchange results'),
    el('p', {}, 'Everyone is buying for the person after their name.'),
    pairingList(decoded.people, decoded.assignments),
  )
}