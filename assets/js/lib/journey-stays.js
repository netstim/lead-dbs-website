// The journey on a phone or an upright tablet (story.js), as on netstim.org: the drawing opens the page, stays under the header
// and changes; the words pass below it at the page's own pace and give way before they reach it. The browser holds the drawing (CSS
// sticky, home.css), no script carries it, so it stands still beside the words even where scripts only get 30 pictures a second.
// While a caption is read its scene nearly rests; between two captions the camera goes to the next one.
import { through, clamp } from './space.js';
import { LENS } from './journey.js';
import { follow } from './follow.js';

const ramp = (x, a, b) => clamp((x - a) / (b - a)), soft = (x, a, b) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
const SCENES = [0, 1.06, 2.16, 3.02, 4.1, 5];   // the time of the journey (journey.js) at which each caption is read; after the last one the whole brain again
const DRIFT = [.04, .05, .06, .08, .08, 0];     // how far that time moves on while it is read
const SIZES = [.95, 1.1, 1.4, .8, .95, .95];        // each scene fills the picture's place
const sizeAt = through(SCENES, SIZES);
const HIGH = .54;   // of the window, at most: how high the picture's place is (--picture, home.css)
const LEAVES = 90;  // px the opening scrolls before the camera sets off

export function stays({ root, canvas, inner, steps, labels, nav }) {
  const clockwork = follow(9);
  let reads = [], box = { middle: 1, high: 1, foot: 1 }, tall = 1, width = 1, gone = [];   // where the page stands when a caption is read; the picture's place in the window; where each caption comes up to it

  // the time of the journey for a place of the page: a slow drift while a caption is read, the way to the next scene in between
  const timeAt = (y) => {
    let i = reads.findLastIndex((at) => y >= at);
    if (i < 0) i = 0;
    if (i === reads.length - 1) return SCENES[i] + DRIFT[i] * ramp(y, reads[i], reads[i] + tall);
    const from = i ? reads[i] : Math.min(LEAVES, .5 * reads[1]), part = ramp(y, from, reads[i + 1]), rest = SCENES[i] + DRIFT[i] * ramp(part, 0, .3);
    return rest + (SCENES[i + 1] - DRIFT[i + 1] - rest) * soft(part, .12, .86) + DRIFT[i + 1] * ramp(part, .8, 1);
  };
  const place = (time) => ({ time, scale: sizeAt(time) * 1.12 * Math.min(width, box.high) / LENS, shift: [0, tall / 2 - box.middle] });

  return {
    measure(scene, topOf) {
      canvas.style.transform = '';
      steps.forEach(({ text }) => text.removeAttribute('style'));
      const bar = nav.offsetHeight;
      width = canvas.clientWidth;
      const high = Math.min(width, HIGH * inner.offsetHeight);
      box = { high, middle: bar + high / 2, foot: bar + high };
      if (!scene.resize()) return false;
      tall = canvas.clientHeight;
      gone = steps.map(({ text }) => topOf(text.getBoundingClientRect()) - box.foot - 16);
      reads = gone.map((at, i) => (i ? at : 0));
      reads.push(root.offsetHeight - tall);   // from here on it leaves, whole, with what stands under it
      return true;
    },
    back(time) {
      let from = 0, to = reads.at(-1) + tall;
      for (let i = 0; i < 24; i++) { const half = (from + to) / 2; if (timeAt(half) < time) from = half; else to = half; }
      return to;
    },
    draw(scene, y, { still, passed, born, clock }) {
      const stood = timeAt(y), target = still ? SCENES[Math.max(0, reads.findLastIndex((at, i) => !i || y > (at + reads[i - 1]) / 2))] : stood;
      const shown = still ? clockwork.jump(target) : clockwork.to(target, passed, 3.2);
      const spots = scene.draw({ ...place(shown), sway: still ? 0 : .8 * Math.sin(clock * .8) }, { clock: clock * .25, born: Math.max(born, ramp(shown, 0, .3)), glow: 1 - ramp(shown, 0, .3) + ramp(shown, 4.6, 5),
        ends: [tall / 2 + 40, tall / 2 - box.foot - 24, 1] });
      // a caption gives way as it comes up to the picture
      steps.forEach(({ text }, i) => {
        const see = 1 - ramp(y - gone[i], 4 + (i ? 0 : 28), 84 + (i ? 0 : 28));
        text.style.opacity = see.toFixed(3);
        text.style.pointerEvents = see < .3 ? 'none' : '';
      });
      const named = soft(shown, .85, 1) * (1 - soft(shown, 1.3, 1.5));
      labels.forEach((label) => {
        const [x, top] = spots[label.dataset.label];
        label.style.opacity = x > 12 && x < width - 24 ? named.toFixed(3) : 0;
        if (named) label.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -50%)`;
      });
      return { at: shown, stood, busy: !clockwork.rests(target, 5e-4) };
    },
  };
}
