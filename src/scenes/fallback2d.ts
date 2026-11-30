import type { Theme } from '../themes/themes'
import { el } from '../ui/dom'
import type { Scene } from './scene'

/** A plain, motion-free reveal for devices without WebGL or with reduced motion on. */
export class Fallback2dScene implements Scene {
  private container: HTMLElement | null = null
  private box: HTMLElement | null = null

  mount(container: HTMLElement, _theme: Theme): void {
    this.container = container
    this.box = el('div', { class: 'stage-overlay', role: 'status' })
    container.append(this.box)
    this.showIdle()
  }

  showIdle(): void {
    this.box?.replaceChildren(el('p', {}, 'Waiting for the next name\u2026'))
  }

  async reveal(giver: string, receiver: string, _startOffsetMs: number): Promise<void> {
    this.box?.replaceChildren(el('p', {}, `${giver} is buying for`), el('strong', {}, receiver))
  }

  setPaused(_paused: boolean): void {}

  dispose(): void {
    this.container?.replaceChildren()
    this.container = null
    this.box = null
  }
}
