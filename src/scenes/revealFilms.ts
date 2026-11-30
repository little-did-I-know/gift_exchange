import type { SceneId } from '../session/state'
import type { FilmOptions } from './revealFilm'

/** Times in milliseconds and name placement as percentages of the rendered frame. */
export const revealFilms: Record<SceneId, FilmOptions> = {
  'gift-box': {
    source: new URL('../assets/gift-box.mp4', import.meta.url).href,
    nameWindow: [7084, 8584],
    nameArea: [50, 29.096, 36.5, 19.31],
  },
  hat: {
    source: new URL('../assets/hat.mp4', import.meta.url).href,
    nameWindow: [6958, 8583],
    nameArea: [50, 35.592, 27.18, 17.05],
  },
  fireplace: {
    source: new URL('../assets/fireplace.mp4', import.meta.url).href,
    nameWindow: [6600, 8550],
    nameArea: [50, 25, 65, 19],
    smoke: true,
  },
  'ball-machine': {
    source: new URL('../assets/ball-machine.mp4', import.meta.url).href,
    nameWindow: [7042, 8583],
    nameArea: [71.453, 43.872, 30.55, 16.2],
  },
}
