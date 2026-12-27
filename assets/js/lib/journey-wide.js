// The journey in a wide window (story.js): the drawing is as large as the window and stands still (CSS sticky, home.css), the
// words pass over it at the page's own pace. When a caption stands in the middle of the window its scene is there; in between,
// the camera moves as much for every pixel of the scroll, without a stop and without a rush. The drawing follows the scroll
// closely (follow.js), only the steps of a wheel are smoothed.
import { through, clamp } from './space.js';
import { LENS, wayAt, timeAt } from './journey.js';
import { follow } from './follow.js';

const ramp = (x, a, b) => clamp((x - a) / (b - a)), soft = (x, a, b) => { const t = ramp(x, a, b); return t * t * (3 - 2 * t); };
const SCENES = [0, 1.1, 2.2, 2.95, 4.08, 5];   // the time of the journey (journey.js) when a caption stands in the middle; after the last one the whole brain

export function wide({ root, stage, canvas, steps, labels, nav }) {
  const clockwork = follow(14);
  let places = [], way, end, bar;   // where the page stands when a caption is in the middle and, last, when the brain is whole again; the camera's way there

  // the size of the scene and where its middle stands: right of the words
  const place = (time) => ({ time, scale: Math.min(canvas.clientWidth * .56, canvas.clientHeight * .96) / LENS,
    shift: [canvas.clientWidth * .19, -canvas.clientHeight * .02] });

  // a caption fades as it gives way to the next one; the last waits for the whole brain and leaves with it
  const captions = (y) => places.slice(0, -1).forEach((at, i) => {
    const next = y < at ? places[i - 1] : i < 4 ? places[i + 1] : undefined, see = next === undefined ? 1 : 1 - ramp((y - at) / (next - at), .36, .72), { style } = steps[i].text;
    style.setProperty('--seen', see.toFixed(3));
    style.pointerEvents = see < .3 ? 'none' : '';
  });

  return {
    measure(scene, topOf) {
      canvas.style.transform = '';
      if (!scene.resize()) return false;
      root.style.setProperty('--tall', `${steps.at(-1).text.offsetHeight}px`);
      places = steps.map(({ step, text }, i) => {   // from the step, as the last caption may be waiting
        const first = topOf(step.getBoundingClientRect()), before = i === steps.length - 1 ? parseFloat(getComputedStyle(step).paddingTop) : (step.offsetHeight - text.offsetHeight) / 2;
        return i ? first + before + (text.offsetHeight - stage.clientHeight) / 2 : 0;
      });
      end = root.offsetHeight - stage.offsetHeight;   // from here on the drawing leaves with the page
      places.push(end);
      way = through(places, SCENES.map(wayAt));
      bar = nav.offsetHeight;
      return true;
    },
    // the scroll position of a time in the journey: the way only grows, so halve the distance until it is found
    back(time) {
      let from = 0, to = end;
      for (let i = 0; i < 24; i++) { const half = (from + to) / 2; if (way(half) < wayAt(time)) from = half; else to = half; }
      return to;
    },
    draw(scene, y, { still, passed, born, clock }) {
      const stood = timeAt(way(y)), target = still ? SCENES[places.findLastIndex((at, i) => !i || y > (at + places[i - 1]) / 2)] : stood;
      const shown = still ? clockwork.jump(target) : clockwork.to(target, passed);
      const sway = still ? 0 : 2.6 * Math.sin(clock * .8);
      const spots = scene.draw({ ...place(shown), sway }, { clock: clock * .25, born: Math.max(born, ramp(shown, 0, .3)),
        ends: [1e5, -.5 * canvas.clientHeight, 1] });   // it fades towards its lower edge, which comes into view at the end
      captions(y);
      const named = soft(shown, .8, 1) * (1 - soft(shown, 1.5, 1.7));
      labels.forEach((label) => {
        const [x, top] = spots[label.dataset.label];
        label.style.opacity = named && x > 12 && x < canvas.clientWidth - 40 && top > bar + 8 ? named.toFixed(3) : 0;
        if (named) label.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -50%)`;
      });
      return { at: shown, stood, busy: !clockwork.rests(target, 5e-4) };
    },
  };
}
