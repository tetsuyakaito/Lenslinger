import type { Trigger } from './gesture'
import { H, W, type Point } from './game'

// The yellow fingertip matches the aiming dot on the camera preview.
function diagram(step: number, mouse: boolean, trigger: Trigger) {
  const cursor = '<path d="M41 18v42l11-10 8 16 9-5-9-15h16Z" fill="#fff4cf"/>'
  const palm = '<path fill="#ffc78d" d="M42 72V61L21 40Q18 32 27 33L38 42L34 18Q38 10 44 16L49 34L48 10Q53 3 58 10L60 34L64 14Q70 8 74 16L71 36L79 24Q85 20 88 28L80 51L71 63V72Z"/>'
  const hand = '<path fill="#ffc78d" d="M14 64V34L32 24H96Q105 29 96 35H69V54L55 65Z"/>' +
    '<path fill="#ed9d67" d="M43 36H68V45H43V54H64L58 62H39L33 55V42Z"/>' +
    '<circle cx="96" cy="29" r="5" fill="#ffd24e"/>'
  const thumb = '<path fill="#57f2ca" d="M22 40L25 10Q31 3 37 10L40 37Z"/>'
  const middle = '<path fill="#57f2ca" d="M52 37H94Q100 42 94 47H52Z"/>'
  const picture = mouse ? step === 3
    ? '<rect x="35" y="16" width="45" height="45" rx="6" fill="#ffcd58"/><text x="46" y="50" stroke="none" font-size="30" fill="#142137">R</text>'
    : '<g class="demoCursor">' + cursor + '</g>'
    : step === 3 ? '<g class="demoPalm">' + palm + '</g>' :
      '<g class="' + (step === 1 ? 'demoAim' : '') + '">' + hand +
      (trigger === 'thumb' ? '<g class="' + (step === 2 ? 'demoThumb' : '') + '">' + thumb + '</g>'
        : '<g class="' + (step === 2 ? 'demoMiddle' : '') + '">' + middle + '</g>') + '</g>'
  return '<svg aria-hidden="true" viewBox="0 0 116 80" stroke="#10192d" stroke-width="3" stroke-linejoin="round">' + picture + '</svg>'
}

export class Tutorial {
  step = 1
  mouse = false
  passed = false
  tracked = false
  private heldSince = -1
  constructor(readonly destination: 'play' | 'practice' | 'menu') {}

  render(trigger: Trigger, connected: boolean) {
    this.passed = false
    this.tracked = this.mouse
    this.heldSince = -1
    const thumb = trigger === 'thumb'
    const titles = ['Aim at the target', 'Take one shot', 'Reload']
    const instructions = [
      this.mouse ? 'Move the pointer into the ring and hold it there briefly.'
        : !connected ? 'Point at the ring with your index fingertip or mouse and hold steady for a moment.'
        : 'Move the yellow dot with your index fingertip. Hold it inside the ring for a moment.',
      this.mouse ? 'Click the target once to shoot.'
        : thumb ? 'Keep pointing. Raise your thumb, then lower it toward your index. No contact needed. Lift it to rearm.'
          : 'Keep pointing. Curl your middle finger toward your palm. Return to your relaxed pose to rearm.',
      this.mouse ? 'Press R or click Reload. Play has 10 rounds. Practice has unlimited ammo.'
        : 'Spread your fingers and show your palm briefly. Play has 10 rounds. Practice has unlimited ammo.',
    ]
    const action = (id: string, text: string, primary = false) =>
      '<button class="' + (primary ? 'btn primary' : 'chip') + '" data-action="' + id + '">' + text + '</button>'
    const next = this.step < 3 ? 'Next' : { play:'Start Play', practice:'Start Practice', menu:'Finish' }[this.destination]
    const camera = '<canvas id="lessonVideo" width="480" height="360"></canvas>'
    const stage = (connected && !this.mouse ? camera : '') +
      (this.step < 3 ? '<div class="bullseye"></div>' : '') +
      (this.mouse && this.step === 3 ? action('lessonReload','Reload · R',true) : '') +
      '<i id="lessonDot" hidden></i>'
    const controls = !connected && !this.mouse
      ? action('connectLesson','Allow camera',true) + action('mouseLesson','Mouse tutorial')
      : (this.mouse ? '' : action('mouseLesson','Use mouse')) +
        (connected && this.step === 1 ? action('lessonCal','Calibrate') : '') +
        action('nextLesson',next,true)
    return '<div class="lessonTop"><span>How to play · ' + this.step + ' / 3</span>' + action('skip','Skip') + '</div>' +
      '<h2>' + titles[this.step - 1] + '</h2><div class="lessonBody"><div class="instructions">' +
      diagram(this.step,this.mouse,trigger) + '<p>' + instructions[this.step - 1] + '</p></div>' +
      '<div id="lessonStage">' + stage + '</div></div>' +
      '<div id="lessonStatus" role="status"></div><div class="row">' + controls + '</div>'
  }
  update(point: Point | null, now: number, fire = false, reload = false) {
    this.tracked = !!point
    const dot = document.getElementById('lessonDot')
    if (dot) {
      dot.hidden = !point || this.mouse || this.step === 3
      if (point) {
        dot.style.left = point.x / W * 100 + '%'
        dot.style.top = point.y / H * 100 + '%'
      }
    }
    if (!point) this.heldSince = -1
    else if (!this.passed) {
      if (this.step === 1) {
        if (!this.inside(point)) this.heldSince = -1
        else if (this.heldSince < 0) this.heldSince = now
        else if (now - this.heldSince >= 260) this.passed = true
      }
      if (this.step === 2 && fire) this.passed = true
      if (this.step === 3 && reload) this.passed = true
    }
  }
  inside(p: Point) {
    // Stage is 4:3, with a target of radius 21% of its height.
    return Math.hypot((p.x / W - .5) * 4/3, p.y / H - .5) <= .21
  }
}
