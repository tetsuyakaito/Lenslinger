import type { Calibration } from './gesture'
import type { Reload } from './game'
export const key = 'lenslinger.1'
export const defaults = {
  quality: 3,
  level: 1,
  volume: 55,
  mute: false,
  reduce: false,
  smoothing: 26,
  sensitivity: 75,
  diag: false,
  mode: 'manual' as Reload,
  cal: null as Calibration | null,
}
export function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    if (data.trigger !== 'thumb') data.cal = null
    return { ...defaults, ...data } as typeof defaults
  } catch {
    return { ...defaults }
  }
}
export const prefs = read()
export function store() {
  try {
    localStorage.setItem(key, JSON.stringify({ ...prefs, trigger: 'thumb' }))
  } catch {
    /* session settings still work */
  }
}
