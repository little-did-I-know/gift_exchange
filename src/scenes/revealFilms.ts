import type { SceneId } from '../session/state'
import type { FilmOptions } from './revealFilm'

/** Times in milliseconds and name placement as percentages of the rendered frame. */
export const revealFilms: Record<SceneId, FilmOptions> = {
  'gift-box': {
    source: new URL('../assets/gift-box.mp4', import.meta.url).href,
    nameWindow: [7084, 8584],
    nameArea: [50, 30.589, 30, 16.8],
  },
  hat: {
    source: new URL('../assets/hat.mp4', import.meta.url).href,
    nameWindow: [6958, 8583],
    nameArea: [50, 25.568, 33.5, 21],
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
    nameArea: [72.772, 43.261, 32.5, 17.2],
  },
}
