import Phaser from 'phaser'
import './ui.css'
import {
  W,
  H,
  TITLE,
  Round,
  durations, durationLabel, formatTime,
  levels,
  type Point,
} from './game'
import { themes, themeAt } from './themes'
import { Painter, hitsBird } from './art'
import { bar, stats } from './hud'
import { Tutorial } from './tutorial'
import { Camera } from './camera'
import { AimCenter, MAX_LIFT, Calibrator, Gesture, Tracking, TipGuard, AIM_HOLD_MS, standard, observe, type Sample } from './gesture'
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
  art = new Painter(theme)
// Untimed records remain in their original storage slot.
const recordKey = (duration: number, level: number) => 'lenslinger.timed.1.' + duration + '.' + level
function record(duration: number, level: number) {
  const best = { score: 0, peak: 0 }
  try {
    const saved = JSON.parse(localStorage.getItem(recordKey(duration,level)) || '{}')
    for (const k of ['score', 'peak'] as const)
      if (Number.isSafeInteger(saved[k]) && saved[k] > 0) best[k] = saved[k]
  } catch {}
  return best
}
function finishRound() {
  stopCamera()
  const best = record(round.duration, round.level)
  const high = round.score > best.score
  best.score = Math.max(round.score, best.score)
  best.peak = Math.max(round.peak, best.peak)
  try {
    localStorage.setItem(recordKey(round.duration,round.level),JSON.stringify(best))
  } catch {}
  audio.tone(520, 780, .32)
  show('results',
    '<span class="eyebrow">' + durationLabel(round.duration) + ' · ' + levels[round.level] + '</span>' +
    '<h2>' + (high ? 'New best!' : 'Time’s up!') + '</h2>' +
    sessionStats() + btn('again','Play again',true) +
    '<div class="row">' + btn('play','Change time') + chip('menu','Title screen') + '</div>',
    'pausedCard results')
}
function sessionStats() {
  const best = record(round.duration,round.level)
  const elapsed = Math.floor(round.time)
  const duration = Math.floor(elapsed / 60) + 'm ' + (elapsed % 60) + 's'
  const item = (name: string, value: number | string) =>
    '<div><small>' + name + '</small><strong>' + value + '</strong></div>'
  return (
    '<section class="session">' +
    item(round.practice ? 'Practice' : 'Score', round.score) +
    item('Hits / shots', round.hits + ' / ' + round.shots) +
    item('Accuracy', round.accuracy + '%') +
    item('Top streak', round.peak) +
    item('Golden', round.gold) +
    item('Played', duration) +
    '</section>' + (round.practice ? '' : '<p class="records">Best score ' + best.score +
      ' · Best streak ' + best.peak + '</p>')
  )
}
const audio = new Sound(),
  gesture = new Gesture()
let camera: Camera | undefined,
  cal = new Calibrator(),
  tracking = new Tracking(),
  perf = new Metrics()
let round = new Round(),
  clock = 0,
  aim: Point | null = null,
  lastResult = -1
let lesson: Tutorial | null = null
let lastPlayTick = 0
type Screen =
  | 'menu'
  | 'select'
  | 'results'
  | 'loading'
  | 'calibrate'
  | 'error'
  | 'game'
  | 'pause'
  | 'settings'
  | 'lesson'
let sessionDefaults = false
let centering: AimCenter | null = null
let liftNotice = ''
let forceCalibration = false
let videoDelayed = false
let screen: Screen = 'menu',
  inSession = false,
  ready = false,
  nextReport = 0
const thumb = () => prefs.trigger === 'thumb'
const instructions = () => thumb()
  ? 'Point with your index. Raise your thumb, then press it toward your index. Lift to rearm.'
  : 'Aim with your index. Curl your middle finger toward your palm, then release to rearm.'
const feedHand = (s: Sample, stamp: number) => gesture.feed(s,stamp,
  sessionDefaults ? standard : (prefs.cal ?? standard), prefs.smoothing / 100,
  lesson && lesson.step !== 3 ? 'manual' : 'palm', prefs.lift, prefs.trigger, prefs.sensitivity)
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
        '<option value="' +
        i +
        '" ' +
        (selected === i ? 'selected' : '') +
        '>' +
        label +
        '</option>',
    )
    .join('')
const message = (s: string) => {
  if (notice.textContent !== s) notice.textContent = s
}
function show(next: Screen, html = '', extra = '') {
  endCentering(false)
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
  if (next !== 'game') {
    const first = next === 'lesson' ? panel.querySelector<HTMLButtonElement>('[data-action=connectLesson]') : null
    ;(first ?? panel.querySelector('button'))?.focus({ preventScroll: true })
  }
}
function menu() {
  const best = record(prefs.duration,prefs.level)
  lesson = null
  stopCamera()
  inSession = false
  round = new Round()
  forceCalibration = false
  art = new Painter(theme)
  perf = new Metrics()
  show(
    'menu',
    '<section><div class="eyebrow">' + (thumb() ? 'Thumb trigger' : 'Middle finger trigger') + '</div><h1 class="title">' +
      TITLE.slice(0, 4) +
      '<span>' +
      TITLE.slice(4) +
      '</span></h1><div class="stack">' +
      btn('play','Play',true) +
      btn('practice', 'Practice') +
      btn('tutorial', 'How to play') +
      btn('settings', 'Settings') +
      '</div>' +
      (best.score
        ? '<span class="bestTitle">' + durationLabel(prefs.duration) + ' · ' + levels[prefs.level] + ' · BEST ' +
          String(best.score).padStart(6, '0') +
          ' · STREAK ' +
          best.peak +
          '</span>'
        : '') +
      '</section><div class="menuFooter">' +
      chip('scene', 'Scene ' + theme.id + ' · ' + theme.name + ' ›') +
      chip('mute', prefs.mute ? 'Sound off' : 'Sound on') +
      '</div>',
  )
}
function setupRound(practice: boolean) {
  round = new Round()
  round.practice = practice
  round.duration = prefs.duration
  round.level = prefs.level
  perf = new Metrics()
  inSession = true
}
function choose(practice: boolean) {
  setupRound(practice)
  const choices = durations.map(seconds => {
    const best = record(seconds,round.level)
    return '<button class="btn length" data-action="length" data-duration="' + seconds +
      '" aria-pressed="' + (seconds === round.duration) + '"><strong>' + durationLabel(seconds) +
      '</strong><small>' + (best.score ? 'Best ' + best.score : 'No score yet') + '</small></button>'
  }).join('')
  show('select', '<h2>' + (practice ? 'Practice range' : 'Choose your round') + '</h2>' +
    (practice ? '<p>Unlimited ammo and no timer. Switch between stationary and moving targets.</p>'
      : '<p>' + levels[round.level] + ' · Beat your best score before time runs out.</p>' +
        '<div class="lengths" role="group" aria-label="Round length">' + choices + '</div>' +
        '<p>10 shots. Reload with an open palm or press R.</p>') +
    '<p>' + instructions() + '</p>' +
    btn('hands',practice ? 'Start camera practice' : 'Start with camera',true) +
    chip('menu','Back to title'), 'roundSetup')
}
function tutorial(destination: Tutorial['destination']) {
  lesson = new Tutorial(destination)
  if (!camera?.stream?.active) stopCamera()
  showLesson()
}
function showLesson() {
  if (!lesson) return
  show('lesson', lesson.render(prefs.trigger,!!camera?.stream?.active), 'lesson')
  lessonFeedback()
}
function lessonFeedback() {
  if (!lesson || screen !== 'lesson') return
  const {step, tracked, passed} = lesson
  const ok = tracked && passed
  const upcoming = step === 1 ? 'Shoot' : step === 2 ? 'Reload'
    : {play:'Play', practice:'Practice', menu:'Title screen'}[lesson.destination]
  const status = el('lessonStatus')
  status.parentElement!.classList.toggle('passed',ok)
  const help = !camera?.stream?.active ? 'Camera required · Video stays on this device'
    : !tracked ? 'Tracking paused · Show your whole hand and wrist in good light.'
    : ok ? ['On target','Shot registered','Reloaded'][step - 1] + ' ✓ · ' + upcoming + ' in ' + lesson.seconds + 's'
    : step === 1 ? 'Hold inside the target'
    : step === 2 ? gesture.armed ? 'Ready · Fire once' : thumb() ? 'Point and raise your thumb' : 'Relax your middle finger'
    : 'Hold your palm open'
  if (status.textContent !== help) status.textContent = help
}
function lessonHand(s: Sample | null, stamp: number, now: number) {
  if (!lesson) return
  if (!s) gesture.reset()
  // Ignore early palm holds until the reload exercise actually starts.
  const event = s ? feedHand(s,stamp) : null
  if (!lesson.passed && event?.fire && lesson.step === 2) audio.shot(true)
  if (!lesson.passed && event?.reload && lesson.step === 3) audio.tone(380,650,.12)
  lesson.update(event?.aim ?? null,now,event?.fire,event?.reload)
  lessonFeedback()
}
function finishLesson(skip: boolean) {
  if (!lesson) return
  const {destination} = lesson
  lesson = null
  prefs.tutorialSeen = true
  store()
  if (destination === 'menu') return menu()
  if (skip && !camera?.stream?.active) {
    stopCamera()
    return choose(destination === 'practice')
  }
  setupRound(destination === 'practice')
  if (camera?.stream?.active) run()
  else hand()
}
function stopCamera() {
  camera?.stop()
  camera = undefined
  ready = false
  gesture.reset()
  tracking = new Tracking()
  lastResult = -1
}
function hand(recalibrate = false) {
  sessionDefaults = false
  forceCalibration = recalibrate
  if (recalibrate && camera?.stream?.active) {
    cal = new Calibrator()
    calibrate()
    return
  }
  stopCamera()
  videoDelayed = false
  show(
    'loading',
    '<h2>Connecting camera</h2><p>Allow video in the browser’s camera prompt. Frames stay on this device. Loading hand tracking…</p>' +
      (lesson ? chip('skip','Skip') : '') +
      chip('menu', 'Back to title'),
  )
  const guard = new TipGuard()
  const cam = (camera = new Camera(
    ({ marks, stamp, cost }) => {
      if (camera !== cam) return
      const now = performance.now()
      perf.result(now, cost, stamp)
      lastResult = now
      // Slow model startup should not discard all landmarks on modest PCs.
      videoDelayed = now - stamp > 1200
      const aspect = cam.video.videoWidth / cam.video.videoHeight
      const allowPartial = screen === 'game' && !centering && !tracking.paused && tracking.visible(now)
      const observed = videoDelayed
        ? null
        : observe(marks, Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3, allowPartial)
      const sample = observed && screen !== 'calibrate' ? guard.filter(observed, stamp) : observed
      if (screen === 'loading') {
        if (lesson && !recalibrate) showLesson()
        else if (recalibrate) {
          cal = new Calibrator()
          calibrate()
        } else {sessionDefaults=!prefs.cal;run()}
      }
      if (screen === 'lesson') lessonHand(sample,stamp,now)
      else if (screen === 'calibrate') {
        const middle = el('middle')
        const palm = el('palm')
        middle.hidden = palm.hidden = !sample || !cal.stage
        if (sample) {
          middle.style.left = (1 - marks[thumb() ? 4 : 12].x) * 100 + '%'
          middle.style.top = marks[thumb() ? 4 : 12].y * 100 + '%'
          palm.style.left = (1 - (marks[0].x + marks[9].x) / 2) * 100 + '%'
          palm.style.top = (marks[0].y + marks[9].y) * 50 + '%'
        } else cal.interrupt()
        feedCalibration(sample)
      } else if (screen === 'game') track(sample, stamp, now)
    },
    (reason) => {
      if (camera !== cam) return
      show(
        'error',
        '<h2>Camera unavailable</h2><p>' +
          reason +
          '</p><div class="row">' +
          btn('retry', 'Retry') +
          (lesson ? chip('skip','Skip') : '') +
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
      (thumb() ? '/1</h2><p>' : '/2</h2><p>') +
      [
        'Move the yellow index dot left and right, then up and down. Cover your comfortable range.',
        'Point with your index. Hold your middle finger at rest, then pull it toward your palm and release twice.',
      ][cal.stage] +
      '</p><div class="demo" id="guide"><canvas id="preview" width="400" height="300"></canvas><div id="reach" hidden></div><i class="dot" id="tip" hidden></i><i class="dot" id="palm" hidden style="background:#ff7ca3"></i><i class="dot" id="middle" hidden style="background:#57f2ca"></i></div><p id="progress">Looking for a hand…</p><div class="row">' +
      btn('next', thumb() || cal.stage === 1 ? (inSession ? 'Finish' : 'Save') : 'Next', true) +
      '</div><div class="row">' +
      (lesson ? chip('lessonReturn','Keep current range') + chip('skip','Skip') : inSession ? chip('defaults', 'Use default range') : '') +
      chip('restartCal', 'Start over') +
      chip('menu', 'Back to title') +
      '</div>',
    'cameraSetup',
  )
  ;(panel.querySelector('[data-action=next]') as HTMLButtonElement).disabled = true
}
function feedCalibration(s: Sample | null) {
  const tip = el('tip')
  tip.hidden = !s
  if (s) {
    cal.add(s)
    if (cal.stage === 0) {
      const rect = el('reach'),
        b = cal.box
      rect.hidden = false
      Object.assign(rect.style, {
        left: b.left * 100 + '%',
        top: b.top * 100 + '%',
        width: (b.right - b.left) * 100 + '%',
        height: (b.bottom - b.top) * 100 + '%',
      })
    }
    tip.style.left = (1 - s.tip.x) * 100 + '%'
    tip.style.top = s.tip.y * 100 + '%'
    el('progress').textContent = cal.ready
      ? 'Ready. Continue when comfortable.'
      : [
          'Horizontal ' + cal.coverage.width + '% · Vertical ' + cal.coverage.height + '%',
          cal.hint,
        ][cal.stage]
  } else
    el('progress').textContent = videoDelayed
      ? 'Camera is slow. Close other video apps and retry.'
      : 'No hand detected. Show your wrist and fingers.'
  ;(panel.querySelector('[data-action=next]') as HTMLButtonElement).disabled = !cal.ready
}
function track(s: Sample | null, stamp: number, now: number) {
  const c = sessionDefaults ? standard : (prefs.cal ?? standard)
  const full = !!s && !s.aimOnly
  const wasPaused = tracking.paused
  const ok = tracking.update(now, !!s, full)
  if (wasPaused && !tracking.paused) lastPlayTick = now
  ready = full && ok
  if (centering) {
    centering.add(s, stamp, c)
    aim = null
    return
  }
  if (!s) {
    // A missed frame disarms immediately, even while the last dot is visible.
    gesture.reset(tracking.visible(now))
    if (!tracking.visible(now)) aim = null
    return
  }
  if (s.aimOnly) gesture.reset(true)
  if (!ready) {
    aim = gesture.point(s, stamp, c, prefs.smoothing / 100, prefs.lift,prefs.sensitivity)
    return
  }
  const event = feedHand(s,stamp)
  aim = event.aim
  if (event.fire) shoot(event.aim, event.stamp)
  else if (event.reload) reload()
}
function paused() {
  return screen !== 'game' || !!centering || tracking.paused
}
function shoot(p: Point, stamp: number) {
  // A camera result can arrive between the deadline and the next render.
  if (paused() || !ready || performance.now() - lastPlayTick >= round.remaining * 1000) return
  const result = round.fire(p, hitsBird)
  if (!result) return
  perf.sample(perf.latency, performance.now() - stamp)
  if (prefs.reduce) round.slow = 0
  audio.shot(result.points > 0)
  art.shot(result.bird ?? p, result.points, clock, 6 + perf.quality * 5, result.bird?.golden)
  refresh()
}
function reload() {
  if (paused() || round.practice) return
  if (round.reload()) audio.tone(380, 650, 0.12)
  refresh()
}
function refresh() {
  stats(round)
  if (round.practice) return
  const reload = el('reload')
  reload.classList.toggle('empty', !round.ammo)
  reload.textContent = round.ammo ? 'Reload · Palm / R' : 'Empty · Palm / R'
}
function sensitivityControl() {
  return '<div class="sensitivity"><label><span>Aim sensitivity <output for="sensitivity" id="sensitivityValue">' +
    prefs.sensitivity + '</output></span><input type="range" id="sensitivity" min="0" max="100" value="' +
    prefs.sensitivity + '"></label>' + chip('resetSensitivity','Reset to 50') + '</div>'
}
function setSensitivity(value: number) {
  prefs.sensitivity = value
  ;(el('sensitivity') as HTMLInputElement).value = String(value)
  el('sensitivityValue').textContent = String(value)
  store()
}
function refreshClock() {
  if (round.practice) return
  const timer = el('timer')
  const label = formatTime(round.remaining)
  if (timer.textContent !== label) timer.textContent = label
  timer.classList.toggle('urgent', round.remaining <= 10)
}
function run() {
  tracking = new Tracking()
  gesture.reset()
  ready = false
  lastPlayTick = performance.now()
  show('game')
  hud.innerHTML = bar + (round.practice
    ? '<section class="drill plate"><button data-action="move">' +
      (round.moving ? 'Moving' : 'Stationary') + '</button></section>' +
      '<section class="drill plate">' + sensitivityControl() + '</section>'
    : '<div id="timer" class="plate" role="timer"></div><span id="reload" class="reload"></span>')
  refreshClock()
  refresh()
}
function pause() {
  show(
    'pause',
    '<h2>Paused</h2>' +
      sessionStats() +
      btn('resume', 'Resume', true) +
      btn('settings', 'Settings') +
      btn('recal', 'Recalibrate') +
      chip('menu', 'End session · Title screen'),
    'pausedCard',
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
  const range = (name: 'volume' | 'smoothing', label: string, max: number) =>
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
      '<label>Shoot gesture<select id="trigger"><option value="thumb">Thumb</option><option value="middle"' +
      (thumb() ? '' : ' selected') + '>Middle-finger curl</option></select></label>' +
      sensitivityControl() +
      (inSession && !round.practice ? '<label>Difficulty <span>' + levels[round.level] + ' · Round active</span></label>' : select('level', 'Difficulty', levels, prefs.level)) +
      select('quality', 'Graphics', qualities, prefs.quality) +
      range('smoothing', 'Aim smoothing', 80) +
      '<label><span>Aim lift <output id="liftValue" for="lift">' +
      prefs.lift +
      '%</output></span><input id="lift" type="range" min="-' + MAX_LIFT + '" max="' + MAX_LIFT + '" step="0.5" value="' +
      prefs.lift +
      '"></label>' +
      range('volume', 'Volume', 100) +
      toggle('mute', 'Mute all sound') +
      toggle('reduce', 'Reduced effects') +
      toggle('diag', 'Diagnostics') +
      '<div class="row">' +
      chip('reset', 'Recalibrate camera') +
      '<span>Open palm or R to reload</span>' +
      '</div>' +
      btn('back', 'Done', true),
    'settings',
  )
}
function back() {
  if (screen === 'game') pause()
  else if (screen === 'settings') inSession ? pause() : menu()
  else if (screen === 'pause') run()
  else if (screen !== 'menu') menu()
}
document.addEventListener('input', (e) => {
  const node = e.target as HTMLInputElement
  if (node.id === 'sensitivity') return setSensitivity(+node.value)
  if (screen === 'settings') {
    switch (node.id) {
      case 'trigger':
        prefs.trigger = node.value === 'middle' ? 'middle' : 'thumb'
        gesture.reset()
        break
      case 'level':
        prefs.level = round.level = +node.value
        break
      case 'quality':
        prefs.quality = +node.value
        break
      case 'volume':
        prefs.volume = +node.value
        break
      case 'lift':
        prefs.lift = +node.value
        el('liftValue').textContent = node.value + '%'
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
document.addEventListener('click', (event) => {
  const node = (event.target as Element).closest<HTMLButtonElement>('[data-action]')
  const action = node?.dataset.action
  if (!node || !action) return
  audio.start(prefs.mute ? 0 : prefs.volume)
  switch (action) {
    case 'resetSensitivity':
      setSensitivity(50)
      break
    case 'tutorial':
      tutorial('menu')
      break
    case 'connectLesson':
      hand()
      break
    case 'lessonCal':
      hand(true)
      break
    case 'lessonReturn':
      forceCalibration = false
      showLesson()
      break
    case 'skip':
      finishLesson(true)
      break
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
    case 'length': {
      const duration = durations.find(value => value === Number(node.dataset.duration))
      if (!duration) break
      prefs.duration = round.duration = duration
      store()
      for (const button of panel.querySelectorAll('[data-action=length]'))
        button.setAttribute('aria-pressed', String(button === node))
      break
    }
    case 'play':
      choose(false)
      break
    case 'practice':
      if (!prefs.tutorialSeen) return tutorial('practice')
      choose(true)
      break
    case 'again':
      setupRound(false)
      hand()
      break
    case 'next':
      if (cal.ready) {
        if (thumb() || cal.stage === 1) {
          prefs.cal = thumb() ? { ...(prefs.cal ?? standard), ...cal.box } : cal.finish()
          store()
          forceCalibration = false
          if (lesson) showLesson()
          else if (inSession) run()
          else {
            stopCamera()
            settings()
            panel.querySelector('[data-action=reset]')!.textContent = 'Saved · Recalibrate'
          }
        } else {
          cal.stage++
          calibrate()
        }
      }
      break
    case 'retry':
      hand(forceCalibration)
      break
    case 'hands':
      if (!prefs.tutorialSeen) return tutorial(round.practice ? 'practice' : 'play')
      hand()
      break
    case 'recal':
      hand(true)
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
      hand(true)
      break
    case 'restartCal':
      cal = new Calibrator()
      calibrate()
      break
    case 'defaults':
      // Use a temporary mapping. Preserve any previous saved calibration.
      sessionDefaults = true
      run()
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
  }
})
let liftUntil = 0
function endCentering(apply: boolean) {
  if (!centering) return
  const correction = centering.correction(performance.now())
  centering = null
  hud.classList.remove('alignHeight')
  gesture.reset()
  if (!apply) return
  if (correction !== null) {
    prefs.lift = correction
    store()
    liftNotice = 'Height aligned · Aim lift ' + prefs.lift + '%'
  } else liftNotice = 'Height unchanged · Hold C and point steadily at the centre'
  liftUntil = performance.now() + 2000
}
window.addEventListener('blur', () => endCentering(false))
document.addEventListener('keyup', (e) => {
  if (e.key.toLowerCase() === 'c') endCentering(true)
})
document.addEventListener('keydown', (e) => {
  if (screen === 'game' && !e.ctrlKey && !e.altKey && !e.metaKey &&
      e.key.toLowerCase() === 'c' && !e.repeat && !centering &&
      !(e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement)) {
    e.preventDefault()
    centering = new AimCenter()
    gesture.reset()
    aim = null
    hud.classList.add('alignHeight')
    return
  }
  if (centering && e.key !== 'Escape') return
  if (screen === 'game' && !e.ctrlKey && !e.altKey && !e.metaKey &&
      (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
      !(e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement)) {
    e.preventDefault()
    if (e.repeat) return
    prefs.lift = Math.min(MAX_LIFT, Math.max(-MAX_LIFT, prefs.lift + (e.key === 'ArrowUp' ? .5 : -.5)))
    store()
    liftNotice = 'Aim lift ' + prefs.lift + '%'
    liftUntil = performance.now() + 1200
    return
  }
  if (e.repeat) return
  if (e.key === 'Escape') back()
  if (e.key.toLowerCase() === 'r' && screen === 'game') reload()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (screen === 'lesson') lesson?.pause()
    if (screen === 'game') pause()
    void audio.ctx?.suspend()
  } else if (audio.ctx) void audio.ctx.resume()
})
window.addEventListener('pagehide', stopCamera)
class Meadow extends Phaser.Scene {
  layer!: Phaser.Textures.CanvasTexture
  create() {
    this.layer = this.textures.createCanvas('meadow', W, H)!
    this.add.image(0, 0, 'meadow').setOrigin(0)
    this.events.once('shutdown', () => {
      stopCamera()
      this.textures.remove('meadow')
    })
    menu()
  }
  update(_time: number, ms: number) {
    if (screen === 'calibrate' && camera && camera.video.readyState >= 2) {
      const preview = el('preview') as HTMLCanvasElement
      preview.getContext('2d')?.drawImage(camera.video, 0, 0, preview.width, preview.height)
    }
    const now = performance.now()
    if (screen === 'lesson' && lesson) {
      const video = document.getElementById('lessonVideo') as HTMLCanvasElement | null
      if (video && camera && camera.video.readyState >= 2) {
        video.getContext('2d')?.drawImage(camera.video,0,0,video.width,video.height)
      }
      if (video && lesson.tracked && now - lastResult > AIM_HOLD_MS) lessonHand(null,now,now)
      if (lesson.passed && !document.hidden) {
        const seconds = lesson.seconds
        if (lesson.advanceDue(now)) {
          if (lesson.step === 3) finishLesson(false)
          else {
            lesson.step++
            showLesson()
          }
        } else if (lesson.seconds !== seconds) lessonFeedback()
      }
    }
    perf.frame(now, prefs.quality)
    const dt = Math.min(0.1, ms / 1000),
      game = screen === 'game'
    if (game) {
      if (now - lastResult > AIM_HOLD_MS) {
        tracking.update(now, false, false)
        gesture.reset()
        ready = false
      }
      if (!tracking.visible(now)) aim = null
    }
    const elapsed = paused() ? 0 : Math.max(0, now - lastPlayTick) / 1000
    lastPlayTick = now
    const step = Math.min(dt, elapsed)
    if (prefs.reduce) round.slow = 0
    const tick = screen === 'menu' || screen === 'select' ? dt : step * round.scale
    clock += tick
    if (elapsed) {
      if (round.step(step, elapsed) && !round.practice) audio.tone(165, 84, 0.1, 0.04)
      if (round.finished) return finishRound()
      refreshClock()
    }
    if (game) {
      if (centering) {
        message(centering.correction(now) === null
          ? 'Point at the centre ring · Keep holding C'
          : 'Point at the centre ring · Release C to set height')
      } else if (tracking.paused)
        message(
          tracking.stable < 0
            ? videoDelayed
              ? 'Slow camera · Close other video apps'
              : 'Show your hand to aim'
            : tracking.started ? 'Hand found · Resuming'
            : 'Aim now · Starting in ' +
                Math.max(1, Math.ceil((tracking.countdown - now + tracking.stable) / 1000)),
        )
      else if (!tracking.visible(now))
        message('Tracking lost · Keep your wrist in view')
      else if (tracking.partial(now))
        message('Aim only · Turn your wrist slightly to shoot')
      else if (now < liftUntil) message(liftNotice)
      else if (round.slow > 0) message('Slow motion' + (!round.ammo ? ' · Reload' : ''))
      else if (!round.ammo) message('Show an open palm or press R')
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
    art.trigger =
      game
        ? { armed: ready && gesture.armed && round.ammo > 0, progress: gesture.progress }
        : null
    art.paint(this.layer.context, round, clock, tick, q, game ? aim : null, !inSession)
    this.layer.refresh()
    if (!document.body.dataset.ready) document.body.dataset.ready = 'yes'
  }
}
new Phaser.Game({
  type: Phaser.CANVAS,
  width: W,
  height: H,
  parent: world,
  pixelArt: true,
  backgroundColor: '#66b1c8',
  scene: Meadow,
  transparent: false,
  audio: { noAudio: true },
  banner: false,
  input: { keyboard: false, mouse: false, touch: false },
  fps: { target: 60 },
})
