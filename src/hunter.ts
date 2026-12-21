import { H, W, type Point } from './game'
import { brush, surface, type Ctx } from './landscape'

const ink = '#202238', cream = '#fff3cb', pine = '#20606a', jade = '#38aa91'
const ground = H - 19

// Paint the fixed parts once. The shoulder is the origin for the moving arms.
function ranger() {
  const c = surface(40, 50)
  c.translate(26, 30)
  const { rect, oval, line, poly } = brush(c)
  // Boots and coat
  rect(-12, 9, 9, 10, ink)
  rect(-1, 9, 9, 10, ink)
  rect(5, 15, 6, 4, ink)
  rect(-11, 13, 6, 3, '#964938')
  rect(1, 13, 5, 3, '#bc6336')
  rect(6, 16, 3, 1, '#fcac4e')
  oval(-3, 5, 11, 10, ink)
  oval(-3, 5, 9, 8, pine)
  oval(0, 4, 6, 7, jade)
  rect(-11, 8, 18, 4, ink)
  rect(-10, 9, 14, 2, '#a25539')
  rect(1, 9, 4, 3, '#ffc443')
  // Canvas pack and trailing kerchief
  rect(-18, 0, 10, 13, ink)
  rect(-17, 1, 7, 10, '#a45339')
  rect(-16, 2, 5, 4, '#f9a649')
  rect(-15, 5, 2, 4, cream)
  poly([-9,-3,-17,-4,-25,0,-20,1,-22,5,-9,1], ink)
  poly([-10,-2,-17,-3,-22,0,-18,0,-19,3,-10,0], '#ef4937')
  // Hair, cheek, eye and nose
  oval(-3,-10,11,11,ink)
  oval(-4,-10,9,9,'#843e34')
  oval(0,-10,7,7,'#e78b52')
  oval(2,-10,5,6,'#ffc682')
  rect(6,-10,4,5,ink)
  rect(6,-9,3,3,'#ffae70')
  rect(-9,-13,7,5,'#713337')
  oval(-6,-8,3,3,ink)
  oval(-6,-8,2,2,'#ffad68')
  rect(1,-13,5,6,cream)
  rect(3,-12,3,5,ink)
  rect(3,-10,1,1,cream)
  rect(-1,-7,3,1,'#f28359')
  rect(3,-5,3,1,ink)
  oval(-4,-2,10,3,ink)
  oval(-4,-2,9,2,'#db3035')
  rect(-9,-4,12,2,'#ff7840')
  // Broad felt hat, leather band and kingfisher feather
  c.translate(0, -1)
  oval(-4,-17,10,8,ink)
  oval(-4,-17,9,7,'#d98534')
  oval(-2,-19,6,4,'#ffc34d')
  rect(-13,-19,19,4,ink)
  rect(-6,-23,5,1,cream)
  rect(-10,-18,15,2,'#ae4532')
  oval(-3,-15,15,3,ink)
  oval(-3,-15,13,2,'#db8136')
  rect(-11,-16,20,2,'#ffd85a')
  poly([-10,-17,-18,-21,-21,-29,-14,-27,-11,-24],ink)
  poly([-12,-19,-17,-22,-19,-27,-15,-26,-12,-24],'#39e5c0')
  line(-17,-25,-11,-18,pine)
  rect(-12,-19,3,3,cream)
  return c.canvas
}

const sprite = ranger()
export class Hunter {
  private facing = 1
  private angle = -Math.PI / 4

  draw(c: Ctx, aim: Point | null, sinceShot: number) {
    const { rect, line, oval } = brush(c)
    if (aim) {
      const dx = aim.x - W / 2
      // Avoid flipping back and forth on tiny movements directly overhead.
      if (Math.abs(dx) > 7) this.facing = Math.sign(dx)
      this.angle = Math.atan2(aim.y - ground, Math.max(0, Math.abs(dx) - 10))
    }
    c.save()
    c.translate(W / 2, ground)
    c.scale(this.facing, 1)
    c.drawImage(sprite, -26, -30)
    const kick = Math.max(0, 1 - sinceShot / .14)
    const a = Math.max(-Math.PI / 2, Math.min(.49, this.angle) - kick * .09)
    const cos = Math.cos(a), sin = Math.sin(a)
    const x = (d: number) => 10 + Math.round((d - kick * 3) * cos)
    const y = (d: number) => Math.round((d - kick * 3) * sin)
    function stroke(from: number, to: number, width: number, color: string) {
      const r = (width - 1) / 2
      line(x(from)-r, y(from)-r, x(to)-r, y(to)-r, color, width)
    }
    // Supporting sleeve, walnut stock and steel barrel
    line(0, 2, x(13)-3, y(13), ink, 7)
    line(1, 3, x(13)-2, y(13)+1, pine, 5)
    stroke(-8, 28, 5, ink)
    stroke(-8, 14, 3, '#ba5a34')
    stroke(-7, 14, 1, '#ffbc56')
    stroke(7, 27, 3, '#56647d')
    stroke(7, 27, 1, '#c6e9ee')
    stroke(26, 27, 5, ink)
    rect(x(26)-1, y(26)-1, 3, 3, '#f9b540')
    // Near arm and gloves
    line(-6, 1, x(-4)-4, y(-4)-2, ink, 9)
    line(-5, 2, x(-4)-3, y(-4)-1, jade, 7)
    for (const d of [-3, 13]) {
      oval(x(d), y(d)+2, 4, 3, ink)
      oval(x(d), y(d)+2, 3, 2, '#d47639')
      rect(x(d)-2, y(d), 4, 2, '#ffcc65')
    }
    if (sinceShot < .075) {
      line(x(31)-1, y(31)-1, x(40)-1, y(40)-1, '#ff9b34', 3)
      oval(x(33), y(33), 4, 4, '#ffcf44')
      oval(x(33), y(33), 2, 2, cream)
    }
    c.restore()
  }
}
