import { afterEach, describe, expect, it, vi } from 'vitest'
import { getTheme } from '../themes/themes'
import { RevealFilm } from './revealFilm'
import { revealFilms } from './revealFilms'
import type { FilmOptions } from './revealFilm'

afterEach(() => vi.restoreAllMocks())

function mount(options: FilmOptions = revealFilms['gift-box'], theme: 'pastel' | 'holiday' | 'minimal' = 'pastel') {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const stage = document.createElement('div')
  const film = new RevealFilm(stage, options, getTheme(theme))
  const video = stage.querySelector('video')!
  const card = stage.querySelector('canvas')!
  vi.spyOn(video, 'readyState', 'get').mockReturnValue(2)
  return { film, video, card, stage }
}

describe('Blender reveal clips', () => {
  it('seeks for late joiners and shows the name only while the card is settled', () => {
    const { film, video, card } = mount()
    film.start('Alexandria Montgomery')
    film.update(6800)
    expect(video.currentTime).toBe(6.8)
    expect(card.hidden).toBe(true)
    film.update(7100)
    expect(video.currentTime).toBe(7.1)
    expect(card.hidden).toBe(false)
    film.update(8630)
    expect(card.hidden).toBe(true)
  })

  it('keeps playback paused during a seek and hides failed media', () => {
    const { film, video, card, stage } = mount()
    film.setPaused(true)
    film.start('Jordan')
    film.update(7400)
    expect(video.currentTime).toBe(7.4)
    expect(video.play).not.toHaveBeenCalled()
    video.dispatchEvent(new Event('error'))
    expect(video.hidden).toBe(true)
    expect(card.hidden).toBe(true)
    film.dispose()
    expect(stage.children).toHaveLength(0)
  })

  it('fades the fireplace name in and out at its own reveal times', () => {
    const { film, card } = mount(revealFilms.fireplace, 'holiday')
    const [from, until] = revealFilms.fireplace.nameWindow
    film.setPaused(true)
    film.start('Maya Chen')
    film.update(from + 225)
    expect(card.hidden).toBe(false)
    expect(card.style.opacity).toBe('0.5')
    film.update(from + 600)
    expect(card.style.opacity).toBe('1')
    film.update(until - 190)
    expect(card.style.opacity).toBe('0.5')
    film.update(until + 100)
    expect(card.hidden).toBe(true)
  })

  it('uses the card placement and monochrome style for the Minimal ball-machine film', () => {
    const { film, video, card } = mount(revealFilms['ball-machine'], 'minimal')
    film.setPaused(true)
    film.start('Sam Rivera')
    film.update(7500)
    expect(video.classList.contains('reveal-film-monochrome')).toBe(true)
    expect(card.style.left).toBe('72.772%')
    expect(card.hidden).toBe(false)
  })
})
