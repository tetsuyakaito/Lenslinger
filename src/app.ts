import Phaser from 'phaser'
import './ui.css'
import {
  W,
  H,
  TITLE,
  Round,
  mapPointer,
  methods,
  levels,
  trialStats,
  type Point,
  type Reload,
} from './game'
import { themes, themeAt } from './themes'
import './coastal.css'
import { Coast } from './coast'
import { surface } from './landscape'
import { Painter } from './art'
import { bar, stats } from './hud'
import { Camera } from './camera'
import { Calibrator, Gesture, Tracking, thumbUp, observe, type Sample } from './gesture'
import { prefs, store } from './settings'
import { Metrics, qualities } from './metrics'
import { Sound } from './audio'

const el = (name: string) => document.getElementById(name)!
const world = el('world'),
  hud = el('hud'),
  panel = el('panel'),
  notice = el('notice'),
  diag = el('metrics')
const params = new URLSearchParams(location.search)
let theme = themeAt(params.get('art')),
  art = theme.id === "E" ? new Coast() : new Painter(theme)
const audio = new Sound(),
  gesture = new Gesture()
let camera: Camera | undefined,
  cal = new Calibrator(),
  tracking = new Tracking(),
  perf = new Metrics()
let round = new Round(),
  clock = 0,
  aim: Point | null = null,
  aimAt = 0,
  lastResult = -1,
  trial: Reload = 'manual'
let input: 'mouse' | 'hand' = 'mouse'
type Screen =
  | 'menu'
  | 'select'
  | 'loading'
  | 'calibrate'
  | 'error'
  | 'game'
  | 'pause'
  | 'settings'
  | 'results'
let screen: Screen = 'menu',
  inSession = false,
  ready = false,
  nextReport = 0
const trials = { palm: trialStats(), flick: trialStats(), auto: trialStats(), manual: trialStats() }
const mode = () => (round.practice ? trial : prefs.mode)
const btn = (action: string, label: string, primary = false) =>
  '<button class="btn ' +
  (primary ? 'primary' : '') +
  '" data-action="' +
  action +
  '">' +
  label +
  '</button>'
const chip = (action: string, label: string) =>
  '<button class="chip" data-action="' + action + '">' + label + '</button>'
const options = (labels: string[], selected: number) =>
  labels
    .map(
      (label, i) =>
        '<option value="' + i + '" ' + (selected === i ? 'selected' : '') + '>' + label + '</option>',
    )
    .join('')
const message = (s: string) => {
  if (notice.textContent !== s) notice.textContent = s
}
function show(next: Screen, html = '', extra = '') {
  screen = next
  message('')
  world.classList.toggle('playing', screen === 'game')
  panel.className = next === 'menu' ? 'menu' : ''
  panel.innerHTML =
    next === 'menu'
      ? html
      : html
        ? '<section class="card plate ' + extra + '">' + html + '</section>'
        : ''
  if (next !== 'game') {
    hud.innerHTML = ''
    gesture.reset()
    aim = null
  }
  if (next !== 'game') panel.querySelector('button')?.focus({ preventScroll: true })
}
function menu() {
  stopCamera()
  input = 'mouse'
  inSession = false
  round = new Round()
  art = theme.id === "E" ? new Coast() : new Painter(theme)
  perf = new Metrics()
  document.body.classList.toggle('coastal', theme.id === 'E')
  show(
    'menu',
    '<section><div class="eyebrow">'+(theme.id==='E'?'Windward coast':'Hand-tracked arcade')+'</div><h1 class="title">' +
      TITLE.slice(0, 4) +
      '<span>' +
      TITLE.slice(4) +
      '</span></h1><div class="stack">' +
      btn('play', '<i class="triangle"></i>Play', true) +
      btn('practice', 'Practice') +
      btn('settings', 'Settings') +
      '</div></section><div class="menuFooter">' +
      chip('scene', theme.id === 'E' ? 'Change scene ›' : 'Scene ' + theme.id + ' · ' + theme.name + ' ›') +
      chip('mute', prefs.mute ? 'Sound off' : 'Sound on') +
      '</div>',
  )
}
function choose(practice: boolean) {
  round = new Round()
  round.practice = practice
  round.level = prefs.level
  trial = 'manual'
  perf = new Metrics()
  inSession = true
  show(
    'select',
    '<h2>' +
      (practice ? 'Practice range' : 'Choose controls') +
      '</h2><p>' +
      (practice
        ? 'Try a stationary target first. Switch to moving targets and compare all three reloads.'
        : 'Aim with a straight index finger. Bring your thumb close to the index finger or its tip to shoot. Lift to rearm. Or use the mouse to point and click.') +
      '</p><p>Hand mode uses video only. Frames stay on this device. Mouse mode needs no camera.</p><div class="row">' +
      btn('hands', 'Use camera', true) +
      btn('mouse', 'Use mouse') +
      '</div>' +
      chip('menu', 'Back to title'),
  )
}
function stopCamera() {
  camera?.stop()
  camera = undefined
  ready = false
  gesture.reset()
  tracking = new Tracking()
  lastResult = -1
}
function mouse() {
  stopCamera()
  input = 'mouse'
  aim = null
  ready = true
  run()
}
function hand(recalibrate = false) {
  stopCamera()
  input = 'hand'
  show(
    'loading',
    '<h2>Connecting camera</h2><p>Allow camera access and hold one hand in view. Loading the hand model locally…</p>' +
      btn('mouse', 'Use mouse instead') +
      chip('menu', 'Back to title'),
  )
  const cam = (camera = new Camera(
    ({ marks, stamp, cost }) => {
      if (camera !== cam) return
      const now = performance.now()
      perf.result(now, cost, stamp)
      lastResult = now
      const sample =
        now - stamp > 350 ? null : observe(marks, cam.video.videoWidth / cam.video.videoHeight)
      if (screen === 'loading') {
        if (!prefs.cal || recalibrate) {
          cal = new Calibrator()
          calibrate()
        } else run()
      }
      if (screen === 'calibrate') {
        const thumb = el('thumb')
        thumb.hidden = !sample
        if (sample) {
          thumb.style.left = (1 - marks[4].x) * 100 + '%'
          thumb.style.top = marks[4].y * 100 + '%'
        }
        feedCalibration(sample)
      }
      else if (screen === 'game') track(sample, stamp, now)
    },
    (reason) => {
      if (camera !== cam) return
      show(
        'error',
        '<h2>Camera unavailable</h2><p>' +
          reason +
          '</p><div class="row">' +
          btn('retry', 'Retry') +
          btn('mouse', 'Use mouse', true) +
          '</div>' +
          chip('menu', 'Back to title'),
      )
    },
  ))
  void cam.start()
}
function calibrate() {
  show(
    'calibrate',
    '<h2>Calibrate · ' +
      (1 + cal.stage) +
      '/3</h2><p>' +
      [
        'Trace the edges of a comfortable rectangle with your fingertip. Use either hand.',
        'Point sideways with your index straight, thumb UP and other fingers tucked. Hold steady.',
        'Keep aiming. Bring your thumb close to your index finger, then lift it. Repeat three times.',
      ][cal.stage] +
      '</p><div class="demo" id="guide"><i class="dot" id="tip"></i><i class="dot" id="thumb" style="background:#57f2ca"></i></div><p id="progress">Looking for a hand…</p><div class="row">' +
      btn('mouse', 'Use mouse') +
      btn('next', cal.stage === 2 ? 'Finish' : 'Next', true) +
      '</div>' +
      chip('menu', 'Back to title'),
  )
  el('guide').prepend(camera!.video)
  ;(panel.querySelector('[data-action=next]') as HTMLButtonElement).disabled = true
}
function feedCalibration(s: Sample | null) {
  const tip = el('tip')
  tip.hidden = !s
  if (s) {
    cal.add(s)
    tip.style.left = (1 - s.tip.x) * 100 + '%'
    tip.style.top = s.tip.y * 100 + '%'
    el('progress').textContent = cal.ready
      ? 'Ready. Continue when comfortable.'
      : [
          'Reach a little farther in both directions.',
          'Raise thumb, tuck three fingers, keep index straight…',
          cal.count + ' / 3 thumb presses',
        ][cal.stage]
  } else el('progress').textContent = 'Move your hand into view.'
  ;(panel.querySelector('[data-action=next]') as HTMLButtonElement).disabled = !cal.ready
}
function track(s: Sample | null, stamp: number, now: number) {
  const c = prefs.cal!
  const ok = tracking.update(now, !!s, !!s && thumbUp(s, c))
  ready = !!s && ok
  if (!ok || !s) {
    gesture.reset()
    aim = null
    return
  }
  const event = gesture.feed(s, stamp, c, prefs.smoothing / 100, mode(), prefs.sensitivity/100)
  aim = event.aim
  aimAt = now
  if (event.fire) shoot(event.aim, event.stamp)
  else if (event.reload) reload(true)
}
function paused() {
  return screen !== 'game' || (input === 'hand' && tracking.paused)
}
function shoot(p: Point, stamp: number) {
  if (paused() || !ready) return
  const coast = art instanceof Coast ? art : null
  const result = round.fire(p, coast ? b => coast.hits(b,p) : undefined)
  if (!result) return
  if (input === 'hand') perf.sample(perf.latency, performance.now() - stamp)
  audio.shot(result.points > 0)
  art.shot(result.bird ?? p, result.points, clock, 6 + perf.quality * 5)
  refresh()
}
function reload(recognized = false) {
  if (paused()) return
  const log = trials[mode()]
  if (round.practice) {
    if (round.ammo === 0) {
      if (recognized) {
        log.ms += 1000 * (round.time - round.emptyAt)
        log.count++
      } else log.assists++
    } else if (recognized) log.unintended++
  }
  if (recognized && round.ammo > 0) return
  if (round.reload()) audio.tone(380, 650, 0.12)
  refresh()
}
function refresh() {
  stats(round)
  const reload = el('reload')
  reload.classList.toggle('empty', !round.ammo)
  reload.textContent = round.ammo ? 'Reload · R' : 'Empty · Reload'
  if (round.practice) {
    const log = trials[trial]
    el('times').textContent = log.count
      ? Math.round(log.ms / log.count) + ' ms · ' + log.count + ' runs'
      : 'No runs'
  }
}
function run() {
  if (input === 'hand') {
    tracking = new Tracking()
    gesture.reset()
    ready = false
  }
  show('game')
  hud.innerHTML =
    bar +
    '<button id="reload" class="reload" data-action="reload"></button>' +
    (round.practice
      ? '<section class="drill plate"><button data-action="move">' +
        (round.moving ? 'Moving' : 'Stationary') +
        '</button><select aria-label="Trial reload" id="trial">' +
        Object.entries(methods)
          .map(
            ([key, label]) =>
              '<option value="' +
              key +
              '" ' +
              (key === trial ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select><span id="times"></span><button data-action="results">Compare</button></section>'
      : '')
  refresh()
}
function results() {
  show(
    'results',
    '<h2>Reload trials</h2><p>Empty five shots. A · Point with the other fingers tucked, then hold your palm open. B · Flick your wrist upward with index extended. C · Wait one second.</p><p>Early gestures are flagged, not counted as successful reloads. Manual assists are excluded from mean times.</p><table><tr><th>Method</th><th>Runs</th><th>Mean</th><th>Early</th><th>Assists</th></tr>' +
      (['palm', 'flick', 'auto'] as Reload[])
        .map((k) => {
          const a = trials[k]
          return (
            '<tr><td>' +
            methods[k].slice(4) +
            '</td><td>' +
            a.count +
            '</td><td>' +
            (a.count ? Math.round(a.ms / a.count) + ' ms' : '—') +
            '</td><td>' +
            a.unintended +
            '</td><td>' +
            a.assists +
            '</td></tr>'
          )
        })
        .join('') +
      '</table>' +
      (trials.palm.count && trials.flick.count && trials.auto.count
        ? '<p>Choose the default for Play</p><div class="row">' +
          chip('use-palm', 'A · Palm') +
          chip('use-flick', 'B · Flick') +
          chip('use-auto', 'C · Auto') +
          '</div>'
        : '<p>Complete all three to choose a default. The manual button always works.</p>') +
      btn('resume', 'Return to practice', true),
  )
}
function pause() {
  show(
    'pause',
    '<h2>Paused</h2>' +
      btn('resume', 'Resume', true) +
      btn('settings', 'Settings') +
      btn(
        input === 'hand' ? 'mouse' : 'hands',
        input === 'hand' ? 'Switch to mouse' : 'Switch to camera',
      ) +
      (input === 'hand' ? btn('recal', 'Recalibrate') : '') +
      chip('menu', 'End session · Title screen'),
  )
}
function settings() {
  const select = (name: string, label: string, values: string[], value: number) =>
    '<label>' + label + '<select id="' + name + '">' + options(values, value) + '</select></label>'
  const toggle = (name: 'mute' | 'reduce' | 'diag', label: string) =>
    '<label>' +
    label +
    '<input id="' +
    name +
    '" type="checkbox" ' +
    (prefs[name] ? 'checked' : '') +
    '></label>'
  const range = (name: 'volume' | 'smoothing' | 'sensitivity', label: string, max: number) =>
    '<label>' +
    label +
    '<input id="' +
    name +
    '" type="range" min="0" max="' +
    max +
    '" value="' +
    prefs[name] +
    '"></label>'
  show(
    'settings',
    '<h2>Settings</h2>' +
      select('level', 'Difficulty', levels, prefs.level) +
      select('quality', 'Graphics', qualities, prefs.quality) +
      range('smoothing', 'Aim smoothing', 80) +
      range('sensitivity', 'Trigger sensitivity', 100) +
      range('volume', 'Volume', 100) +
      toggle('mute', 'Mute all sound') +
      toggle('reduce', 'Reduced effects') +
      toggle('diag', 'Diagnostics') +
      '<div class="row">' +
      chip('reset', 'Reset calibration') +
      chip('manual', 'Reload · ' + methods[prefs.mode] + ' ↺') +
      '</div>' +
      btn('back', 'Done', true),
    'settings',
  )
}
function back() {
  if (screen === 'game') pause()
  else if (screen === 'settings') inSession ? pause() : menu()
  else if (screen === 'pause' || screen === 'results') run()
  else if (screen !== 'menu') menu()
}
function changeTrial(value: Reload) {
  const moving = round.moving
  trial = value
  round = new Round()
  round.practice = true
  round.moving = moving
  round.level = prefs.level
  gesture.reset()
  run()
}
document.addEventListener('input', (e) => {
  const node = e.target as HTMLInputElement
  if (screen === 'settings') {
    switch (node.id) {
      case 'level':
        prefs.level = round.level = +node.value
        break
      case 'quality':
        prefs.quality = +node.value
        break
      case 'volume':
        prefs.volume = +node.value
        break
      case 'sensitivity':
        prefs.sensitivity = +node.value
        break
      case 'smoothing':
        prefs.smoothing = +node.value
        break
      case 'diag':
      case 'reduce':
      case 'mute':
        prefs[node.id] = node.checked
        break
    }
    audio.volume(prefs.mute ? 0 : prefs.volume)
    store()
  }
})
document.addEventListener('change', (e) => {
  const n = e.target as HTMLSelectElement
  if (n.id === 'trial') changeTrial(n.value as Reload)
})
document.addEventListener('click', (event) => {
  const node = (event.target as Element).closest<HTMLButtonElement>('[data-action]')
  const action = node?.dataset.action
  if (!node || !action) return
  audio.start(prefs.mute ? 0 : prefs.volume)
  switch (action) {
    case 'scene':
      theme = themes[(themes.indexOf(theme) + 1) % themes.length]
      menu()
      break
    case 'mute':
      prefs.mute = !prefs.mute
      audio.volume(prefs.mute ? 0 : prefs.volume)
      node.textContent = prefs.mute ? 'Sound off' : 'Sound on'
      store()
      break
    case 'play':
    case 'practice':
      choose(action === 'practice')
      break
    case 'next':
      if (cal.ready) {
        if (cal.stage === 2) {
          prefs.cal = cal.finish()
          store()
          run()
        } else {
          cal.stage++
          calibrate()
        }
      }
      break
    case 'retry':
    case 'hands':
      hand()
      break
    case 'recal':
      hand(true)
      break
    case 'mouse':
      mouse()
      break
    case 'menu':
      menu()
      break
    case 'pause':
      pause()
      break
    case 'settings':
      settings()
      break
    case 'reset':
      prefs.cal = null
      store()
      if (input === 'hand' && inSession) hand(true)
      else node.textContent = 'Calibration cleared'
      break
    case 'manual':
      prefs.mode = 'manual'
      store()
      settings()
      break
    case 'back':
    case 'resume':
      back()
      break
    case 'move':
      round.moving = !round.moving
      round.birds = []
      round.next = round.time
      node.textContent = round.moving ? 'Moving' : 'Stationary'
      break
    case 'reload':
      reload()
      break
    case 'results':
      results()
      break
    case 'use-palm':
    case 'use-flick':
    case 'use-auto':
      prefs.mode = action.slice(4) as Reload
      store()
      run()
      break
  }
})
document.addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (e.key === 'Escape') back()
  if (screen === 'game' && e.key.toLowerCase() === 'r') reload()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (screen === 'game') pause()
    void audio.ctx?.suspend()
  } else if (audio.ctx) void audio.ctx.resume()
})
window.addEventListener('pagehide', stopCamera)
function pointer(e: PointerEvent) {
  if (input === 'mouse' && screen === 'game')
    aim = mapPointer(e.clientX, e.clientY, world.getBoundingClientRect())
}
world.addEventListener('pointermove', pointer)
world.addEventListener('pointerleave', () => {
  if (input === 'mouse') aim = null
})
world.addEventListener('pointerdown', (e) => {
  if (input === 'mouse' && screen === 'game' && e.button === 0) {
    pointer(e)
    shoot(aim!, performance.now())
  }
})
class Meadow extends Phaser.Scene {
  retro = surface()
  layer!: Phaser.Textures.CanvasTexture
  create() {
    this.layer = this.textures.createCanvas('meadow', W*3, H*3)!
    this.add.image(0, 0, 'meadow').setOrigin(0)
    this.events.once('shutdown', () => {
      stopCamera()
      this.textures.remove('meadow')
    })
    menu()
  }
  update(_time: number, ms: number) {
    const now = performance.now()
    perf.frame(now, prefs.quality)
    const dt = Math.min(0.1, ms / 1000),
      game = screen === 'game'
    if (game && input === 'hand' && now - lastResult > tracking.grace) {
      tracking.update(now, false, false)
      gesture.reset()
      ready = false
      aim = null
    }
    const step = paused() ? 0 : dt
    const tick = screen === 'menu' || screen === 'select' ? dt : step
    clock += tick
    if (step) {
      if (round.step(step) && !round.practice) audio.tone(165, 84, 0.1, 0.04)
      if (mode() === 'auto' && round.autoReady()) reload(true)
    }
    if (game) {
      if (input === 'hand' && tracking.paused)
        message(
          tracking.stable < 0
            ? 'Index straight · Thumb up · Other fingers tucked'
            : 'Hold steady · ' +
                Math.max(1, Math.ceil((tracking.countdown - now + tracking.stable) / 1000)),
        )
      else if (input === 'hand' && (!ready || now - aimAt > 300)) message('Hand out of view')
      else if (round.practice && input === 'mouse' && (trial === 'palm' || trial === 'flick'))
        message('Pause → Switch to camera to try this gesture')
      else if (!round.ammo)
        message(
          {
            palm: 'Point, then open and hold your palm',
            flick: 'Flick your wrist upwards',
            auto: 'Reloading…',
            manual: 'Press R or click Reload',
          }[mode()],
        )
      else message('')
    }
    if (now > nextReport) {
      nextReport = now + 350
      const rain = clock % 80 > 46 && clock % 80 < 61 && !prefs.reduce && perf.quality > 0
      audio.ambience(clock, rain)
      diag.hidden = !prefs.diag
      if (prefs.diag) {
        const m = perf.report()
        diag.textContent =
          m.fps +
          ' FPS · ' +
          m.quality +
          ' · n=' +
          m.n +
          '\np50 / p95  ' +
          m.p50 +
          ' / ' +
          m.p95 +
          ' ms' +
          (camera
            ? '\n' +
              camera.path +
              ' · ' +
              m.tracking +
              ' Hz\nInference ' +
              m.inference +
              ' ms\nResult age ' +
              m.age +
              ' ms\nFrame to shot ' +
              m.toShot +
              ' ms'
            : '')
      }
    }
    const q = prefs.reduce ? 0 : perf.quality
    const ctx = this.layer.context
    if(art instanceof Coast) art.paint(ctx, round, clock, tick, q, game ? aim : null, !inSession)
    else {
      art.paint(this.retro, round, clock, tick, q, game ? aim : null, !inSession)
      ctx.imageSmoothingEnabled=false
      ctx.drawImage(this.retro.canvas,0,0,W*3,H*3)
    }
    this.layer.refresh()
    if (!document.body.dataset.ready) document.body.dataset.ready = 'yes'
  }
}
new Phaser.Game({
  type: Phaser.CANVAS,
  width: W*3,
  height: H*3,
  parent: world,
  pixelArt: true,
  backgroundColor: '#66b1c8',
  scene: Meadow,
  transparent: true,
  audio: { noAudio: true },
  banner: false,
  input: { keyboard: false, mouse: false, touch: false },
  fps: { target: 60 },
})
