import './styles.css'
import { renderResultsPage } from './ui/resultsPage'
import { renderSetup } from './ui/setup'

const root = document.getElementById('app') as HTMLElement

function route() {
  const hash = location.hash
  if (hash.startsWith('#/results/')) {
    renderResultsPage(root, hash.slice('#/results/'.length))
    return
  }
  renderSetup(root, () => {
    root.textContent = 'Draw room is coming next.'
  })
}

window.addEventListener('hashchange', route)
route()
