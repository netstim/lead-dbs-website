// A hand on a drawing (the globe, the drawings at the head of a page): a mouse or a finger turns it one to one after its
// first few pixels; let go in motion it runs on at that speed and slows down, and a touch stops it where it is. An upward
// swipe stays the page's (touch-action: pan-y in the style sheets).
//   degrees()   how far a pixel turns it         tilt    how far it can be tilted (0: it only turns)
//   still()     no running on (reduced motion)   wake()  asks for the next picture
//   tap(event)  a press that neither turned nor stopped it   grab()  it starts to turn
import { clamp } from './space.js';
import { pace } from './pace.js';

const HOLD = 6;   // px before it turns

export function hand(canvas, { degrees, still, wake, tilt = 0, tap = () => {}, grab = () => {} }) {
  let drag = null, speed = [0, 0];
  const self = {
    turned: [0, 0],
    get held() { return drag !== null; },
    // moves on by `passed` ms; true while there is more to come
    run(passed) {
      if (drag) return false;
      self.turned = self.turned.map((angle, i) => angle + speed[i] * passed);
      speed = speed.map((v) => (Math.abs(v) < .002 ? 0 : v * .996 ** passed));
      const over = self.turned[1] - clamp(self.turned[1], -tilt, tilt);
      if (over) { speed[1] = 0; self.turned[1] -= Math.abs(over) < .05 ? over : over * (1 - Math.exp(-passed / 90)); }
      return speed.some(Boolean) || Math.abs(self.turned[1]) > tilt;
    },
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: self.turned, on: false, caught: speed.some(Boolean), pace: pace() };
    drag.pace.move(event);
    speed = [0, 0];
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    drag.pace.move(event);
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (!drag.on) {
      if (Math.hypot(x, y) < HOLD) return;
      Object.assign(drag, { on: true, x: event.clientX, y: event.clientY });   // the first pixels aren't made up in a jump
      canvas.setPointerCapture(event.pointerId);
      grab();
      return;
    }
    const to = tilt ? drag.from[1] + y * degrees() : 0, over = to - clamp(to, -tilt, tilt);
    self.turned = [drag.from[0] - x * degrees(), to - over + over * 22 / (22 + Math.abs(over))];   // past its tilt it gives less and less
    wake();
  });
  const release = (event) => {
    if (event.pointerId !== drag?.id) return;
    const { on, caught } = drag, [right, down] = drag.pace.end(event);
    drag = null;
    if (!on) { if (event.type === 'pointerup' && !caught) tap(event); return; }
    if (!still()) speed = [-right, tilt && down].map((v) => clamp(v * degrees(), -.6, .6));
    wake();
  };
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, release);
  return self;
}
