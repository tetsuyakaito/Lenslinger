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
import { Painter, hitsBird } from './art'
import { bar, stats } from './hud'
import { Camera } from './camera'
import { AimCenter, MAX_LIFT, Calibrator, Gesture, Tracking, standard, observe, type Sample } from './gesture'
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
const bestKey = 'lenslinger.hammer.records.1'
const best = { score: 0, peak: 0 }
try {
  const saved = JSON.parse(localStorage.getItem(bestKey) || '{}')
  for (const k of ['score', 'peak'] as const)
    if (Number.isSafeInteger(saved[k]) && saved[k] > 0) best[k] = saved[k]
} catch {}
function saveBest() {
  if (round.practice || (round.score <= best.score && round.peak <= best.peak)) return
  best.score = Math.max(round.score, best.score)
  best.peak = Math.max(round.peak, best.peak)
  try {
    localStorage.setItem(bestKey, JSON.stringify(best))
  } catch {}
}
function sessionStats() {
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
    '</section><p class="records">Best score ' +
    best.score +
    '　·　Best streak ' +
    best.peak +
    '</p>'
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
  aimAt = 0,
  lastResult = -1,
  trial: Reload = 'manual'
let input: 'mouse' | 'hand' = 'mouse'
type Screen =
  | 'menu'
  | 'select'
  | 'loading'
  | 'test'
  | 'calibrate'
  | 'error'
  | 'game'
  | 'pause'
  | 'settings'
  | 'results'
let testing=false, shots=0, flashUntil=0
let sessionDefaults = false
let centering: AimCenter | null = null
let liftNotice = ''
let forceCalibration = false
let videoDelayed = false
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
  if (next !== 'game') panel.querySelector('button')?.focus({ preventScroll: true })
}
function menu() {
  testing=false
  stopCamera()
  input = 'mouse'
  inSession = false
  round = new Round()
  forceCalibration = false
  art = new Painter(theme)
  perf = new Metrics()
  show(
    'menu',
    '<section><div class="eyebrow">90° middle finger rest</div><h1 class="title">' +
      TITLE.slice(0, 4) +
      '<span>' +
      TITLE.slice(4) +
      '</span></h1><div class="stack">' +
      btn('test','Test curl',true) + btn('play','Play') +
      btn('practice', 'Practice') +
      btn('settings', 'Settings') +
      '</div>' +
      (best.score
        ? '<span class="bestTitle">BEST ' +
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
        : 'Aim with your index finger. Curl your middle finger toward your palm to shoot. Or use the mouse to point and click.') +
      '</p><p>Rest your middle finger at 90° to your index for the green ready arc. Hold C to align aim height. Fine-tune with ↑ and ↓.</p><div class="row">' +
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
  sessionDefaults = false
  forceCalibration = recalibrate
  if (recalibrate && camera?.stream?.active && input === 'hand') {
    cal = new Calibrator()
    calibrate()
    return
  }
  stopCamera()
  videoDelayed = false
  input = 'hand'
  show(
    'loading',
    '<h2>Connecting camera</h2><p>Allow camera access. Video stays on this device. Loading hand tracking…</p>' +
      (inSession ? btn('mouse', 'Use mouse instead') : '') +
      chip('menu', 'Back to title'),
  )
  const cam = (camera = new Camera(
    ({ marks, stamp, cost }) => {
      if (camera !== cam) return
      const now = performance.now()
      perf.result(now, cost, stamp)
      lastResult = now
      // Slow model startup should not discard all landmarks on modest PCs.
      videoDelayed = now - stamp > 1200
      const aspect = cam.video.videoWidth / cam.video.videoHeight
      const sample = videoDelayed
        ? null
        : observe(marks, Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3)
      if (screen === 'loading') {
        if(testing) showTest()
        else if (recalibrate) {
          cal = new Calibrator()
          calibrate()
        } else {sessionDefaults=!prefs.cal;run()}
      }
      if(screen==='test'||screen === 'calibrate') {
        const middle = el('middle')
        const palm = el('palm')
        middle.hidden = palm.hidden = !sample || (screen === 'calibrate' && !cal.stage)
        if (sample) {
          middle.style.left = (1 - marks[12].x) * 100 + '%'
          middle.style.top = marks[12].y * 100 + '%'
          palm.style.left = (1 - (marks[0].x + marks[9].x) / 2) * 100 + '%'
          palm.style.top = (marks[0].y + marks[9].y) * 50 + '%'
        } else cal.interrupt()
        if(screen==='test') testCurl(sample, stamp, now)
        else feedCalibration(sample)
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
          (inSession ? btn('mouse', 'Use mouse', true) : '') +
          '</div>' +
          chip('menu', 'Back to title'),
      )
    },
  ))
  void cam.start()
}
function showTest(){
  shots=0
  flashUntil=0
  show('test',
    '<h2>Test curl</h2><p>Point with your index. Rest your middle finger at about 90° to it. Curl farther into your palm to shoot, then return to 90°.</p>'+
    '<div id="guide" class="demo"><canvas id="preview" width="480" height="360"></canvas>'+
    '<i id="tip" class="dot" hidden></i><i id="middle" class="dot" hidden></i><i id="palm" class="dot" hidden></i></div>'+
    '<div class="key"><span>Index</span><span>Middle</span><span>Palm</span></div>'+
    '<div id="signal"><b id="state">Looking for hand</b><b id="n">0 shots</b></div>'+
    '<div class="row">'+btn('startLive','Play',true)+btn('tryLive','Practice')+'</div>'+
    '<div class="row">'+chip('clear','Reset count')+chip('menu','Stop camera')+'</div>', 'cameraSetup tester')
}
function testCurl(s:Sample|null,stamp:number,now:number){
  const tip=el('tip'),state=el('state')
  tip.hidden=!s
  if(!s){
    gesture.reset()
    state.textContent=videoDelayed?'Video delayed':'Show your whole hand'
    state.style.color='#ffcc68'
    return
  }
  tip.style.left=(1-s.tip.x)*100+'%'
  tip.style.top=s.tip.y*100+'%'
  const event=gesture.feed(s,stamp,prefs.cal??standard,prefs.smoothing/100,'manual',prefs.lift)
  if(event.fire){
    shots++
    flashUntil=now+240
    audio.shot(true)
    el('n').textContent=shots+(shots===1?' shot':' shots')
  }
  state.style.color=gesture.armed?'#71f5c0':'#ffcc68'
  const label = now < flashUntil ? 'Shot!' : gesture.armed ? 'Ready · Curl to fire' : 'Return to 90°'
  state.textContent = s.angle === null ? 'Show both fingers' : Math.round(s.angle) + '° · ' + label
}
function calibrate() {
  show(
    'calibrate',
    '<h2>Calibrate · ' +
      (1 + cal.stage) +
      '/2</h2><p>' +
      [
        'Move the yellow index dot left and right, then up and down. Cover your comfortable range.',
        'Point with your index and rest your middle finger at about 90° to it. Curl farther into your palm and return to 90° twice.',
      ][cal.stage] +
      '</p><div class="demo" id="guide"><canvas id="preview" width="400" height="300"></canvas><div id="reach" hidden></div><i class="dot" id="tip" hidden></i><i class="dot" id="palm" hidden style="background:#ff7ca3"></i><i class="dot" id="middle" hidden style="background:#57f2ca"></i></div><p id="progress">Looking for a hand…</p><div class="row">' +
      (inSession ? btn('mouse', 'Use mouse') : '') +
      btn('next', cal.stage === 1 ? (inSession ? 'Finish' : 'Save') : 'Next', true) +
      '</div><div class="row">' +
      (inSession ? chip('defaults', 'Use default range') : '') +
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
          (s.angle === null ? '' : Math.round(s.angle) + '° · ') + cal.hint,
        ][cal.stage]
  } else
    el('progress').textContent = videoDelayed
      ? 'Camera is slow. Close other video apps and retry.'
      : 'No hand detected. Show your wrist and fingers.'
  ;(panel.querySelector('[data-action=next]') as HTMLButtonElement).disabled = !cal.ready
}
function track(s: Sample | null, stamp: number, now: number) {
  const c = sessionDefaults ? standard : (prefs.cal ?? standard)
  // Hand presence alone drives the countdown.
  const ok = tracking.update(now, !!s, !!s)
  ready = !!s && ok
  if (centering) {
    centering.add(s, stamp, c)
    aim = null
    return
  }
  if (!s) {
    gesture.reset()
    aim = null
    return
  }
  if (!ok) {
    aim = gesture.point(s, stamp, c, prefs.smoothing / 100, prefs.lift)
    aimAt = now
    return
  }
  const event = gesture.feed(s, stamp, c, prefs.smoothing / 100, mode(), prefs.lift)
  aim = event.aim
  aimAt = now
  if (event.fire) shoot(event.aim, event.stamp)
  else if (event.reload) reload(true)
}
function paused() {
  return screen !== 'game' || !!centering || (input === 'hand' && tracking.paused)
}
function shoot(p: Point, stamp: number) {
  if (paused() || !ready) return
  const result = round.fire(p, hitsBird)
  if (!result) return
  if (input === 'hand') perf.sample(perf.latency, performance.now() - stamp)
  if (result.points) saveBest()
  if (prefs.reduce) round.slow = 0
  audio.shot(result.points > 0)
  art.shot(result.bird ?? p, result.points, clock, 6 + perf.quality * 5, result.bird?.golden)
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
      sessionStats() +
      btn('resume', 'Resume', true) +
      btn('settings', 'Settings') +
      btn(
        input === 'hand' ? 'mouse' : 'hands',
        input === 'hand' ? 'Switch to mouse' : 'Switch to camera',
      ) +
      (input === 'hand' ? btn('recal', 'Recalibrate') : '') +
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
      select('level', 'Difficulty', levels, prefs.level) +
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
    case 'test':
      testing=true
      hand()
      break
    case 'clear':
      shots=0
      flashUntil=0
      el('n').textContent='0 shots'
      break
    case 'startLive':
    case 'tryLive':
      testing=false
      choose(action==='tryLive')
      sessionDefaults=!prefs.cal
      run()
      break
    case 'play':
    case 'practice':
      choose(action === 'practice')
      break
    case 'next':
      if (cal.ready) {
        if (cal.stage === 1) {
          prefs.cal = cal.finish()
          store()
          forceCalibration = false
          if (inSession) run()
          else {
            stopCamera()
            input = 'mouse'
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
      hand()
      break
    case 'recal':
      hand(true)
      break
    case 'mouse':
      testing=false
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
  if (screen === 'game' && input === 'hand' && !e.ctrlKey && !e.altKey && !e.metaKey &&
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
  if (screen === 'game' && input === 'hand' && !e.ctrlKey && !e.altKey && !e.metaKey &&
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
  if (screen === 'game' && e.key.toLowerCase() === 'r') reload()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (screen === 'game') pause()
    else if(screen==='test')menu()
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
    if ((screen === 'calibrate'||screen==='test') && camera && camera.video.readyState >= 2) {
      const preview = el('preview') as HTMLCanvasElement
      preview.getContext('2d')?.drawImage(camera.video, 0, 0, preview.width, preview.height)
    }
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
    if (prefs.reduce) round.slow = 0
    const tick = screen === 'menu' || screen === 'select' ? dt : step * round.scale
    clock += tick
    if (step) {
      if (round.step(step) && !round.practice) audio.tone(165, 84, 0.1, 0.04)
      if (mode() === 'auto' && round.autoReady()) reload(true)
    }
    if (game) {
      if (centering) {
        message(centering.correction(now) === null
          ? 'Point at the centre ring · Keep holding C'
          : 'Point at the centre ring · Release C to set height')
      } else if (input === 'hand' && tracking.paused)
        message(
          tracking.stable < 0
            ? videoDelayed
              ? 'Slow camera · Close other video apps'
              : 'Show your hand to aim'
            : 'Aim now · Starting in ' +
                Math.max(1, Math.ceil((tracking.countdown - now + tracking.stable) / 1000)),
        )
      else if (input === 'hand' && (!ready || now - aimAt > tracking.grace))
        message('Hand out of view')
      else if (input === 'hand' && now < liftUntil) message(liftNotice)
      else if (round.practice && input === 'mouse' && (trial === 'palm' || trial === 'flick'))
        message('Pause → Switch to camera to try this gesture')
      else if (round.slow > 0) message('Slow motion' + (!round.ammo ? ' · Reload' : ''))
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
    art.trigger =
      game && input === 'hand'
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
