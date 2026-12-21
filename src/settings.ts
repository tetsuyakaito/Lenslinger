import type { Calibration } from './gesture'
import type { Reload } from './game'
export const key = 'lenslinger.curl90.1'
export const defaults = {
  quality: 3,
  level: 1,
  volume: 55,
  mute: false,
  reduce: false,
  smoothing: 26,
  lift: 9,
  diag: false,
  mode: 'manual' as Reload,
  cal: null as Calibration | null,
}
export function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    if (!(data.cal?.restCurl >= 0 && data.cal.restCurl <= .42 &&
      data.cal.fullCurl >= .40 && data.cal.fullCurl <= 1 &&
      data.cal.fullCurl - data.cal.restCurl >= .27)) data.cal = null
    return { ...defaults, ...data } as typeof defaults
  } catch {
    return { ...defaults }
  }
}
export const prefs = read()
export function store() {
  try {
    localStorage.setItem(key, JSON.stringify({ ...prefs, trigger: 'curl90' }))
  } catch {
    /* session settings still work */
  }
}
