import { durations, type Duration } from './game'
import type { Calibration, Trigger } from './gesture'
export const key = 'lenslinger.curl90.1'
export const defaults = {
  quality: 3,
  level: 1,
  duration: 60 as Duration,
  volume: 55,
  mute: false,
  reduce: false,
  smoothing: 26,
  lift: 9,
  diag: false,
  trigger: 'thumb' as Trigger,
  sensitivity: 50,
  tutorialSeen: false,
  cal: null as Calibration | null,
}
export function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    if (!(data.cal?.restCurl >= 0 && data.cal.restCurl <= .42 &&
      data.cal.fullCurl >= .40 && data.cal.fullCurl <= 1 &&
      data.cal.fullCurl - data.cal.restCurl >= .27)) data.cal = null
    // Older builds unconditionally wrote "curl90", even on a volume change.
    data.trigger = data.trigger === 'middle' ? 'middle' : 'thumb'
    if (!durations.includes(data.duration)) data.duration = defaults.duration
    if (!Number.isFinite(data.sensitivity) || data.sensitivity < 0 || data.sensitivity > 100)
      data.sensitivity = 50
    return { ...defaults, ...data } as typeof defaults
  } catch {
    return { ...defaults }
  }
}
export const prefs = read()
export function store() {
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {
    /* session settings still work */
  }
}
