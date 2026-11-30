import type { Theme } from '../themes/themes'
import { REVEAL_MS } from './scene'
import { drawNameTexture } from './textTexture'

const SEEK_TOLERANCE = 0.12

export interface FilmOptions {
  source: string
  nameWindow: [fromMs: number, untilMs: number]
  nameArea: [centerX: number, centerY: number, width: number, height: number]
  smoke?: boolean
}

/** Layers the rendered shot and live name over the real-time fallback. */
export class RevealFilm {
  private readonly video = document.createElement('video')
  private readonly name = document.createElement('canvas')
  private elapsed = -1
  private paused = false
  private failed = false
  private starting = false

  get visible(): boolean {
    return !this.video.hidden
  }

  constructor(container: HTMLElement, private readonly options: FilmOptions, private readonly theme: Theme) {
    this.video.className = 'reveal-film'
    this.video.classList.toggle('reveal-film-monochrome', theme.id === 'minimal')
    this.video.muted = true
    this.video.playsInline = true
    this.video.preload = 'auto'
    this.video.hidden = true
    this.video.setAttribute('aria-hidden', 'true')
    this.name.className = 'reveal-film-name'
    this.name.classList.toggle('reveal-film-smoke', Boolean(options.smoke))
    const [x, y, width, height] = options.nameArea
    Object.assign(this.name.style, { left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` })
    this.name.hidden = true
    this.name.setAttribute('aria-hidden', 'true')
    this.video.addEventListener('loadeddata', this.sync)
    this.video.addEventListener('seeked', this.sync)
    this.video.addEventListener('error', this.hideFailedMedia)
    container.append(this.video, this.name)
    this.video.src = options.source
  }

  start(receiver: string): void {
    const [, , width, height] = this.options.nameArea
    const texture = drawNameTexture(receiver, this.theme, {
      paper: 'transparent',
      width: 640,
      height: Math.round(640 / 1.6 * height / width),
      border: false,
      ink: this.options.smoke ? '#fff0ce' : undefined,
    })
    this.name.width = texture.width
    this.name.height = texture.height
    this.name.getContext('2d')?.drawImage(texture, 0, 0)
  }

  update(elapsed: number): void {
    this.elapsed = elapsed
    this.sync()
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return
    this.paused = paused
    this.sync()
  }

  dispose(): void {
    this.update(-1)
    this.video.removeEventListener('loadeddata', this.sync)
    this.video.removeEventListener('seeked', this.sync)
    this.video.removeEventListener('error', this.hideFailedMedia)
    this.video.removeAttribute('src')
    this.video.remove()
    this.name.remove()
  }

  private readonly hideFailedMedia = (): void => {
    this.failed = true
    this.sync()
  }

  private readonly sync = (): void => {
    const { video, elapsed } = this
    const active = !this.failed && elapsed >= 0 && elapsed < REVEAL_MS
    const target = active ? elapsed / 1000 : 0
    const ready = !this.failed && video.readyState >= 2
    if (ready && !video.seeking && Math.abs(video.currentTime - target) > SEEK_TOLERANCE) {
      video.currentTime = target
    }
    // Keep the last frame on screen during a corrective seek.
    video.hidden = !ready || (video.hidden && video.seeking)
    const time = video.currentTime * 1000
    const [from, until] = this.options.nameWindow
    this.name.hidden = !active || video.hidden || video.seeking || time < from || time >= until
    if (this.options.smoke) {
      this.name.style.opacity = String(Math.max(0, Math.min(1, (time - from) / 450, (until - time) / 380)))
    }

    if (!active || this.paused) {
      if (!video.paused) video.pause()
    } else if (ready && video.paused && !this.starting) {
      this.starting = true
      void video.play().catch((error: unknown) => {
        // Pausing while play() is pending aborts it. Playback can resume on the next update.
        if (!(error instanceof DOMException && error.name === 'AbortError')) this.hideFailedMedia()
      }).finally(() => {
        this.starting = false
      })
    }
  }
}
