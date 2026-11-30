export type Quality = 'high' | 'low'

export interface DeviceHints {
  /** True on touch-first devices such as phones and tablets. */
  coarsePointer: boolean
  cores?: number
  memoryGb?: number
}

const MIN_CORES = 4
const MIN_MEMORY_GB = 4

/** High gets post-processing and big shadow maps; low keeps the look but skips the costly passes. */
export function chooseQuality(hints: DeviceHints): Quality {
  if (hints.coarsePointer) return 'low'
  if (hints.cores !== undefined && hints.cores < MIN_CORES) return 'low'
  if (hints.memoryGb !== undefined && hints.memoryGb < MIN_MEMORY_GB) return 'low'
  return 'high'
}

export function detectQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const coarsePointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  return chooseQuality({ coarsePointer, cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory })
}
