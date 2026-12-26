// The journey on a phone or an upright tablet (story.js). Every picture has its place in the page, above its caption, and
// scrolls with it: that is the browser's own scrolling, as smooth as the words even where scripts only get 30 pictures a second
// (Low Power Mode). The scroll turns a picture a little as it passes and calls up the next one: the electrode's dots leave the
// picture above, fall behind its caption and come together, then the rest grows around them.
// The canvas is a window and a half high and rides on the page: it is moved on, with everything on it drawn for the new
// place in the same frame, only when the window comes near one of its ends.
import { clamp } from './dots.js';
import { LENS } from './journey.js';
import { follow } from './follow.js';

const mix = (a, b, t) => a + (b - a) * t, ramp = (x, a, b) => clamp((x - a) / (b - a)), soft = (x, a, b) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
// the journey's time (journey.js) in each picture as it passes from the lower end of the window to the upper
const TIMES = [[0, .1], [.98, 1.2], [1.95, 2.28], [2.98, 3.28], [3.98, 4.42]];
// Where a picture's middle is in the window when it begins to come together and when it is whole (1: the lower end). The first one
// starts from the opening as soon as that moves; the others are half there when their upper end comes into view, so that a thumb
// which rests or flicks never leaves an empty half of the window
const COMES = [[], [1.28, .94], [1.5, 1.02], [1.5, 1.02], [1.5, 1.02]];
const TURNS = 14;           // degrees it turns on its way through the window
const SIZES = [1, 1.1, 1.4, .68, .85];   // each picture whole beside its neighbours: the camera of a wide window stands closer to the fibers
const SOFT = [1, 220, 130, 70, 70];  // px over which a picture fades in from its upper end: the first MRI rises out of the brain above it

export function tall({ canvas, inner, steps, labels }) {
  let places = [], high = 1, long = 1, top = 0, width = 1, was = 0;
  const flights = steps.map(() => Object.assign(follow(12), { whole: false }));

  return {
    measure(scene, topOf) {
      if (!scene.resize()) return false;
      steps.forEach(({ text }) => text.removeAttribute('style'));   // what the wide way left there
      high = inner.offsetHeight; long = canvas.clientHeight; width = canvas.clientWidth;
      places = steps.map(({ step, text }, i) => {
        const box = step.getBoundingClientRect(), words = text.getBoundingClientRect();
        const upper = i ? topOf(box) : topOf(words) + words.height, lower = i ? topOf(words) : topOf(box) + box.height;
        return { upper, lower, foot: topOf(words) + words.height, middle: (upper + lower) / 2, scale: SIZES[i] * Math.min(1.12 * width, (i ? 1.12 : 1.18) * (lower - upper)) / LENS };
      });
      top = -1e6;
      return true;
    },
    // the scroll position that brings a place between two pictures to the middle of the window
    back(place) {
      const i = Math.min(places.length - 1, Math.floor(place));
      return mix(places[i].middle, places[i + 1]?.middle ?? places[i].lower + high, place - i) - .5 * high;
    },
    draw(scene, y, { still, passed, idle, born, clock }) {
      const free = long / 3, spare = y - top;   // of the canvas, two thirds are the window at its largest
      if (spare < .24 * free || spare > .76 * free) {
        top = Math.max(0, Math.round(y - free * (.5 - clamp((y - was) / free, -.25, .25))));   // with more of it ahead of a quick thumb
        canvas.style.transform = `translateY(${top}px)`;
      }
      was = y;
      const at = (p) => (p.middle - y) / high, half = top + long / 2;
      let over = false, busy = false, before = null, spots = null;
      places.forEach((p, i) => {
        const stands = at(p), flight = flights[i];
        const goal = i ? ramp(stands, ...COMES[i]) : 1;
        if (still || flight.at > .995) flight.whole = true;
        if (!goal) { flight.whole = false; flight.jump(0); }
        const place = { time: still ? mix(...TIMES[i], .5) : mix(...TIMES[i], ramp(stands, .95, .1)), scale: p.scale, shift: [0, half - p.middle],
          sway: still ? 0 : 1.6 * Math.sin(clock * .8) + TURNS * (stands - .5) };
        // it follows the thumb and is never behind it, or a quick flick would pass empty places; once the thumb rests, the dots go all
        // the way or back, and a whole picture stays until it has left the window below
        const target = flight.whole ? 1 : idle < 140 ? goal : goal > .22 ? 1 : 0;
        let come = flight.whole ? flight.jump(1) : flight.to(target, passed, 2.6);
        if (come < goal && target) come = flight.jump(goal);
        if (!flight.rests(target, 1e-3)) busy = true;
        if (goal && p.lower + 30 > y) {   // not the one that has left the window above
          const landed = scene.draw(place, { over, clock: clock * .25, born: i ? 1 : born, before: i ? before : null, flight: clamp(come),
            ends: i ? [half - p.upper + 30, half - p.lower - 20, SOFT[i]] : undefined,
            words: i > 1 ? [half - places[i - 1].lower, half - places[i - 1].foot] : undefined });
          if (i === 1) spots = landed;
          over = true;
        }
        before = place;
      });
      const named = spots ? soft(flights[1].at, .9, 1) : 0;
      labels.forEach((label) => {
        label.style.opacity = named.toFixed(3);
        if (!named) return;
        const [x, down] = spots[label.dataset.label];
        label.style.transform = `translate(${x.toFixed(1)}px, ${(top + down).toFixed(1)}px) translate(-50%, -50%)`;
      });
      const middle = y + .5 * high, last = Math.max(0, places.findLastIndex((p) => p.middle <= middle)), next = places[last + 1]?.middle ?? places[last].lower + high;
      const stood = clamp(last + (middle - places[last].middle) / (next - places[last].middle), 0, 5);
      return { at: stood, stood, busy };
    },
  };
}
