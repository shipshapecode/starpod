// Holding the divider: the hand moves it, letting go throws it to a stop
// (rail.ts glides it there). Only a wide layout whose divider is pressed
// needs this, so the layout imports it when first wanted.
import { flipLayout, nudge } from '../motion/propflip';
import {
  $,
  anchors,
  apply,
  cancelSettle,
  collapsed,
  form,
  root,
  settle,
  settleSoon,
  stops,
  valueAt,
  wide
} from './rail';

const nearest = (x: number, snaps: number[]) =>
  snaps.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));

// Grabbing mid-glide: make the layout equal what is on screen (the divider
// where its pixels are, the page column under it) with no transition, and
// carry on from there.
function freeze() {
  const edge = $('.rail-edge')!;
  const main = $('.main')!;
  const x = edge.getBoundingClientRect().left;
  // At rest there is nothing in flight to catch, and nothing to measure.
  if (!('gliding' in main.dataset) && !edge.getAnimations().length) {
    apply(x);
    return { x, caught: false };
  }
  flipLayout(
    () => {
      edge.style.transition = 'none';
      nudge(edge, { tx: 0, ty: 0, sx: 1, sy: 1 });
      main.style.transition = 'none';
      main.style.translate = '';
      delete main.dataset.gliding;
      apply(x);
    },
    { frame: (el) => (main.contains(el) ? main : null) }
  );
  void edge.offsetWidth;
  edge.style.transition = '';
  main.style.transition = '';
  return { x, caught: true };
}

type Drag = {
  // The pointer that took hold; another finger can't move or end it.
  pointerId: number;
  x0: number;
  w0: number;
  // Where the hand wants the divider, and the frame that will put it there
  // (0 when none is waiting).
  x: number;
  frame: number;
  samples: Array<[number, number]>;
  moved: boolean;
  narrow: boolean;
  costs: number[];
  ride: boolean;
};
let drag: Drag | null = null;

export const held = () => drag !== null;

/** Take hold of the divider with the pointer that went down on it. */
export function grab(event: PointerEvent, edge: HTMLElement) {
  // A settle still waiting is the hand's now.
  cancelSettle();
  const { x: w0, caught } = freeze();
  const [shut, open] = stops();
  const rail = $('.rail')!;
  const narrow = w0 < (shut + open) / 2;
  // Caught mid-glide, pieces in flight finish travelling, and a rail held on
  // the far side of the middle from its form re-forms.
  const inFlight = caught || narrow !== collapsed();
  edge.dataset.held = '';
  rail.dataset.held = '';
  form(narrow, inFlight);
  // For anything riding --rail-edge that would otherwise ease after it (an
  // attribute on the root restyles only what selects on it).
  root.dataset.railHeld = '';
  drag = {
    pointerId: event.pointerId,
    x0: event.clientX,
    w0,
    x: w0,
    frame: 0,
    samples: [[event.timeStamp, event.clientX]],
    moved: false,
    narrow,
    costs: [],
    ride: false
  };
}

// A move only records the hand; the next frame puts the divider and the
// page's column there, once however many moves arrive. Writing the width in
// the event would leave layout dirty for whatever reads boxes in the same
// event (prop-for-that's pointer-local does, for whatever is hovered),
// forcing a layout of the page on every move.
export function move(event: PointerEvent) {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }
  const dx = event.clientX - drag.x0;
  drag.moved ||= Math.abs(dx) > 3;
  drag.samples.push([event.timeStamp, event.clientX]);
  while (
    drag.samples.length > 2 &&
    event.timeStamp - drag.samples[0]![0] > 100
  ) {
    drag.samples.shift();
  }
  const [shut, open] = stops();
  drag.x = Math.min(open + 48, Math.max(shut, drag.w0 + dx));
  drag.frame ||= requestAnimationFrame(follow);
}
document.addEventListener('pointermove', move);

function follow() {
  if (!drag) {
    return;
  }
  drag.frame = 0;
  const { x } = drag;
  const [shut, open] = stops();
  const main = $('.main')!;
  if (drag.ride) {
    // Too long a page to re-lay every frame: the line and the rail follow
    // the hand, the page rides on a translate and re-lays once when it is
    // let go.
    $('.rail-edge')!.style.left = `${x}px`;
    $('.rail-edge')!.setAttribute('aria-valuenow', valueAt(x));
    main.style.translate = `${x - drag.w0}px 0`;
  } else {
    // The page re-lays under the hand while that fits in a frame: the first
    // few frames time the page's own re-lay, and a page that takes longer
    // rides. The rail re-lays at the line's every move either way, riding
    // or not, so it is laid out first and left out of the time: in WebKit
    // it alone took ~10ms, and riding saved none of it. (Without anchors
    // the rail is the grid's column, so the page never rides.)
    const timed = anchors && drag.costs.length < 3;
    if (timed) {
      $('.rail-edge')!.style.left = `${x}px`;
      void $('.rail')!.offsetWidth;
    }
    const start = performance.now();
    apply(x);
    if (timed) {
      void main.offsetWidth;
      drag.costs.push(performance.now() - start);
      if (
        drag.costs.length === 3 &&
        [...drag.costs].sort((a, b) => a - b)[1]! > 8
      ) {
        drag.ride = true;
        $('.app')!.style.gridTemplateColumns = `${drag.w0}px minmax(0, 1fr)`;
        main.style.translate = `${x - drag.w0}px 0`;
      }
    }
  }
  // Crossing halfway re-forms the rail; its pieces travel for that, then
  // sit in their slots again.
  const narrow = x < (shut + open) / 2;
  if (narrow !== drag.narrow) {
    drag.narrow = narrow;
    form(narrow, true);
  }
}

// Letting go: the last 100ms of movement is a velocity; a throw coasts about
// 220ms, and the stop nearest where it would come to rest wins. A hand that
// stopped before lifting threw nothing.
export function release(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) {
    return;
  }
  const [[t0, x0], [t1, x1]] = [drag.samples[0]!, drag.samples.at(-1)!];
  const v = t1 > t0 && event.timeStamp - t1 < 80 ? (x1 - x0) / (t1 - t0) : 0;
  // Where the hand let go, though the frame showing it may not have come:
  // that frame is dropped, and the glide starts from what is on screen.
  cancelAnimationFrame(drag.frame);
  const { x } = drag;
  const target = drag.moved
    ? nearest(x + v * 220, stops())
    : stops()[collapsed() ? 0 : 1]!;
  letGo();
  settleSoon(target);
}
function letGo() {
  drag = null;
  delete $('.rail-edge')!.dataset.held;
  delete $('.rail')!.dataset.held;
  delete root.dataset.railHeld;
}
// Narrowed to the phone layout mid-hold, the rail is gone: the hold ends at
// the stop nearest where it was, the page back in its grid.
wide.addEventListener('change', () => {
  if (!wide.matches && drag) {
    cancelAnimationFrame(drag.frame);
    const target = nearest(drag.x, stops());
    letGo();
    settle(target);
  }
});
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
// Capture can go without an up or a cancel (the pointer's page lost focus,
// say): the hold still ends.
document.addEventListener('lostpointercapture', release);
