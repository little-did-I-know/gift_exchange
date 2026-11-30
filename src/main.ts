import './styles.css'
import type { SceneId, ThemeId } from './session/state'
import { renderResultsPage } from './ui/resultsPage'
import { renderSetup } from './ui/setup'

const root = document.getElementById('app') as HTMLElement

function route() {
  const hash = location.hash
  if (hash.startsWith('#/results/')) {
    renderResultsPage(root, hash.slice('#/results/'.length))
    return
  }
  if (import.meta.env.DEV && hash.startsWith('#/preview/')) {
    const [path, query = ''] = hash.slice('#/preview/'.length).split('?')
    const [theme, scene] = path.split('/')
    const params = new URLSearchParams(query)
    void import('./dev/preview').then(({ renderPreview }) =>
      renderPreview(root, theme as ThemeId, scene as SceneId, Number(params.get('step') ?? 0), Number(params.get('t') ?? 0)),
    )
    return
  }
  renderSetup(root, () => {
    root.textContent = 'Draw room is coming next.'
  })
}

window.addEventListener('hashchange', route)
route()
