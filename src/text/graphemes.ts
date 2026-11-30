const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** Splits text into the characters a person sees (a family emoji is one), not code points. */
export function graphemes(text: string): string[] {
  return segmenter ? [...segmenter.segment(text)].map((part) => part.segment) : [...text]
}

export const graphemeLength = (text: string): number => graphemes(text).length

export function truncateGraphemes(text: string, max: number): string {
  return graphemes(text).slice(0, max).join('')
}