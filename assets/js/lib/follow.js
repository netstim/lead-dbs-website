// A value that follows the scroll as if it had weight: a spring that never swings past its goal (critically damped), with a top
// speed. A wheel moves the page in steps and a flick of the thumb sends it through three scenes in a second; what only copies
// that looks choppy, all the more on a phone in Low Power Mode, which draws 30 pictures a second. This sets off softly, keeps
// its speed and arrives softly. RATE: how fast it follows, per second (after about 5 / RATE s it is there).
//   to(goal, seconds, limit)   moves on by `seconds`, at most `limit` per second, and returns where it is
//   jump(value)                is there at once
//   rests(goal, near)          has it arrived
export const RATE = 7;
export function follow(rate = RATE) {
  let at = null, speed = 0;
  return {
    get at() { return at; },
    jump(value) { at = value; speed = 0; return at; },
    to(goal, seconds, limit = Infinity) {
      if (at === null) return this.jump(goal);
      const most = 2 * limit / rate, off = Math.min(most, Math.max(-most, at - goal)), near = at - off;
      const push = (speed + rate * off) * seconds, left = Math.exp(-rate * seconds);
      speed = (speed - rate * push) * left;
      at = near + (off + push) * left;
      return at;
    },
    rests: (goal, near) => Math.abs(at - goal) < near && Math.abs(speed) < near * rate,
  };
}
