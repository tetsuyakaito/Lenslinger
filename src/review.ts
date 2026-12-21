import './coastal.css'
import {Coast} from './coast'
import { Painter } from './art'
import { Round } from './game'
import { bar, stats } from './hud'
import { surface } from './landscape'
import { themeAt } from './themes'
export async function review(id: string) {
  const sea=themeAt(id).id==='E'
  document.body.classList.toggle('coastal',sea)
  const c = sea?surface(1440,810):surface(),
    art = sea?new Coast():new Painter(themeAt(id)),
    r = new Round()
  document.querySelector('#world')!.append(c.canvas)
  document.querySelector('#hud')!.innerHTML = bar
  stats({ score: 1240, ammo: 3, accuracy: 80, streak: 4 })
  document.querySelector('.pause')?.addEventListener('click', () => (location.href = location.pathname))
  await document.fonts.ready
  const draw = (t: number, x = 163) =>
    art.paint(c, r, t, 1 / 24, 2, { x, y: 78 + ((x - 129) * 7) / 34 }, true)
  if(sea) art.paint(c,r,0,0,2,{x:124,y:78},true)
  else draw(0.1)
  if (location.search.includes('live')) {
    let frame = 0
    function step() {
      const i = frame % 96
      if (!i) stats({ score: 1240, ammo: 3, accuracy: 80, streak: 4 })
      if (i === 36) {
        art.shot({ x: 129, y: 78 }, 120, frame / 24, 18)
        stats({ score: 1360, ammo: 2, accuracy: 83, streak: 5 })
      }
      draw(frame / 24, 129 + 34 * Math.min(1, Math.max(0, Math.abs(i - 46) - 10) / 26))
      frame++
    }
    if (location.search.includes('stepped')) Object.assign(window, { step })
    else setInterval(step, 1000 / 24)
  }
  document.body.dataset.ready = 'yes'
}
