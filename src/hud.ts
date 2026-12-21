import { CAPACITY } from './game'
export const bar = `<aside class="group plate left"><div><small>Score</small><b id="score"></b></div><div><small>Ammo</small><b class="ammo"></b></div></aside><aside class="group right plate"><div><small>Accuracy</small><b id="accuracy"></b></div><div><small>Streak</small><b id="streak"></b></div><button class="pause" aria-label="Pause" data-action="pause"><i></i><i></i></button></aside>`
export function stats(r: { score: number; ammo: number; streak: number; accuracy: number }) {
  const el = (s: string) => document.querySelector<HTMLElement>(s)!
  el('#score').textContent = String(r.score).padStart(6, '0')
  el('#accuracy').textContent = r.accuracy + '%'
  el('#streak').textContent = document.body.classList.contains('coastal') ? '×'+r.streak : String(r.streak).padStart(2, '0')
  el('.ammo').innerHTML = Array.from(
    { length: CAPACITY },
    (_, i) => '<i class="' + (i < r.ammo ? '' : 'off') + '"></i>',
  ).join('')
}
