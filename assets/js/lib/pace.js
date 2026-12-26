// How fast a mouse or a finger moved when it let go (px per ms, sideways and down), from the way it took in the last moments:
// what it dragged goes on at that speed. Held still before it lets go, it has none. When the page is slow the browser hands
// several moves over at once; they all count.
const RECENT = 80, PAUSE = 60;   // ms of the way that count; ms without a move that end it

export function pace() {
  let path = [];
  return {
    move(event) {
      const moves = event.getCoalescedEvents?.() || [];
      path = [...path, ...(moves.length ? moves : [event]).map((move) => [move.timeStamp, move.clientX, move.clientY])]
        .filter(([time]) => event.timeStamp - time < RECENT);
    },
    end(event) {
      const [from, x, y] = path[0] || [], [to, x1, y1] = path.at(-1) || [];
      return to > from && event.timeStamp - to < PAUSE ? [(x1 - x) / (to - from), (y1 - y) / (to - from)] : [0, 0];
    },
  };
}
