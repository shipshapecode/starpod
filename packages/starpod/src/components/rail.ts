// The sidebar is held by one divider (demos/split.html). While it is held
// the layout is one number: the divider's x, written to the line and to the
// page's column, and the rail (anchored to the line) follows in CSS,
// re-forming by its own width. Letting go projects the throw, picks a stop
// and PropFLIPs only the divider there; the rail rides it, the page re-lays
// once and glides, and other areas' registered boxes flip. The toggle, "[",
// double-click and the arrow keys take the same glide. Holding it
// (rail-drag.ts) loads when first wanted. Also runs the collapsed rail's
// travelling tooltip.
import { flipLayout, reducedMotion } from '../motion/propflip';

type RailDrag = typeof import('./rail-drag');
let loaded: RailDrag | undefined;
let loading: Promise<RailDrag> | undefined;
export const loadDrag = () =>
  (loading ??= import('./rail-drag').then((module) => (loaded = module)));

const pointerEvents = [
  'pointermove',
  'pointerup',
  'pointercancel',
  'lostpointercapture'
] as const;
let pressing = false;

/** A press on the divider takes hold of it. Pressed before the code that
 * holds it has loaded, what the pointer does meanwhile is played back. */
export function press(event: PointerEvent, edge: HTMLElement) {
  if (event.button || pressing || loaded?.held()) {
    return;
  }
  // No text selection, no native drag: on a long page either costs more
  // than the whole layout.
  event.preventDefault();
  edge.setPointerCapture(event.pointerId);
  if (loaded) {
    loaded.grab(event, edge);
    return;
  }
  pressing = true;
  const missed: PointerEvent[] = [];
  const keep = (next: PointerEvent) => {
    if (next.pointerId === event.pointerId) {
      missed.push(next);
    }
  };
  pointerEvents.forEach((type) => document.addEventListener(type, keep));
  void loadDrag()
    .then((module) => {
      module.grab(event, edge);
      missed.forEach((next) =>
        next.type === 'pointermove' ? module.move(next) : module.release(next)
      );
    })
    .finally(() => {
      pressing = false;
      pointerEvents.forEach((type) => document.removeEventListener(type, keep));
    });
}

export const root = document.documentElement;
export const wide = window.matchMedia('(min-width: 1024px)');
export const anchors = CSS.supports(
  'anchor-name',
  'attr(data-a type(<custom-ident>))'
);
// The tooltip needs only plain anchor positioning (rail.css places it
// without attributes where typed attr() is missing).
export const placeable = CSS.supports('anchor-name', '--a');
export const collapsed = () => root.dataset.rail === 'collapsed';
export const $ = (selector: string) =>
  document.querySelector<HTMLElement>(selector);
// The two stops, from rail.css; the rail re-forms halfway between them.
// Read once: a computed-style read here, on every move of a drag and in
// every settle, would force a style recalc each time.
let railStops: number[] | null = null;
export const stops = () =>
  (railStops ??= ['--rail-shut', '--rail-open'].map((name) =>
    parseFloat(getComputedStyle(root).getPropertyValue(name))
  ));
export const tip = () => document.getElementById('rail-tip');
export const tipText = (el: HTMLElement) =>
  el.dataset.tip || el.textContent?.trim() || '';
let tipTimer = 0;

// Stacked (the icon rail), the platform and host links sit under the
// stack's button.
export function stack(shut: boolean) {
  document
    .querySelectorAll<HTMLElement>('.rail-follow-body, .rail-hosts-body')
    .forEach((list) => (list.inert = shut));
}

export function sync() {
  const shut = collapsed();
  const toggle = document.querySelector<HTMLElement>('.rail-toggle');
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(!shut));
    toggle.dataset.tip = shut ? 'Expand sidebar' : 'Collapse sidebar';
  }
  stack(shut);
  $('.rail-edge')?.setAttribute('aria-valuenow', String(stops()[shut ? 0 : 1]));
  // Without anchored tooltips, native titles name the icons.
  if (!placeable) {
    document
      .querySelectorAll<HTMLElement>('.rail [data-tip], .rail-nav a')
      .forEach((el) => {
        el.title = shut || el === toggle ? tipText(el) : '';
      });
  }
}

export function showTip(el: HTMLElement) {
  const box = tip();
  if (!placeable || !box) {
    return;
  }
  clearTimeout(tipTimer);
  document.querySelector('[data-tip-at]')?.removeAttribute('data-tip-at');
  el.setAttribute('data-tip-at', '');
  box.querySelector('.rail-tip-box > span')!.textContent = tipText(el);
  box.querySelector('kbd')!.textContent = el.dataset.tipKey ?? '';
  if (!box.matches(':popover-open')) {
    box.showPopover();
  }
}

export function hideTip() {
  clearTimeout(tipTimer);
  const box = tip();
  if (box?.matches(':popover-open')) {
    box.hidePopover();
  }
}

// The first name waits a beat; moving along the rail, it travels.
export function tipSoon(el: HTMLElement) {
  clearTimeout(tipTimer);
  if (tip()?.matches(':popover-open')) {
    showTip(el);
  } else {
    tipTimer = window.setTimeout(() => showTip(el), 350);
  }
}

export function hideTipSoon(delay: number) {
  clearTimeout(tipTimer);
  tipTimer = window.setTimeout(hideTip, delay);
}

// The divider's value stays within its stops; the hand's overshoot past the
// open stop is only drawn.
export const valueAt = (x: number) =>
  String(Math.round(Math.min(stops()[1]!, x)));

// Held: one number, on the line and the page's column (never on :root,
// which would restyle the whole page every frame).
export function apply(x: number) {
  $('.rail-edge')!.style.left = `${x}px`;
  $('.app')!.style.gridTemplateColumns = `${x}px minmax(0, 1fr)`;
  $('.rail-edge')!.setAttribute('aria-valuenow', valueAt(x));
}

// The rail's form while held: the icon rail below the middle. At a change
// the filling pieces are anchored again first (data-reforming lets them out
// of the flow), so the re-form travels from where they are, then holds for
// long enough to land.
export function form(narrow: boolean, travel: boolean) {
  const next = narrow ? 'icons' : 'open';
  if (travel) {
    reform();
  }
  root.dataset.railForm = next;
  // The stacks take the form the hold is in (sync() would read the settled
  // one, which the hold hasn't changed yet).
  stack(narrow);
}

// The pieces sit in their slots in flow at rest (rail.css). A re-form
// anchors them again (data-reforming) so they travel from where they are,
// and lets them back into flow once they have landed (their longest leg,
// stagger included, at the page's --slomo). The switch itself takes no
// transition (data-anchoring, held for one style flush): only the change of
// form that follows travels. The hold is timed from the frame after the one
// that draws the change, as the legs are: a slow first frame would
// otherwise cut their ends short.
let reformed = 0;
let reforming = 0;
function reform() {
  const rail = $('.rail')!;
  rail.dataset.anchoring = '';
  rail.dataset.reforming = '';
  void getComputedStyle(rail).transitionDuration;
  delete rail.dataset.anchoring;
  clearTimeout(reforming);
  const slomo =
    parseFloat(getComputedStyle(root).getPropertyValue('--slomo')) || 1;
  const at = ++reformed;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (at === reformed) {
        reforming = window.setTimeout(
          () => delete rail.dataset.reforming,
          760 * slomo
        );
      }
    })
  );
}

// A click on the toggle or a release settles in the next frame: the input
// event returns at once, and the flip's measurement at the new width lands
// in the frame that lays the page out there anyway. Keys and double-clicks
// settle at once, so the divider's value is right as they return; any
// settle replaces one still waiting.
let settleFrame = 0;
let settleTo: number | null = null;
export function settleSoon(width: number) {
  cancelAnimationFrame(settleFrame);
  settleTo = width;
  settleFrame = requestAnimationFrame(() => settle(width));
}
// A hand taking hold of the divider replaces a settle still waiting.
export function cancelSettle() {
  cancelAnimationFrame(settleFrame);
  settleTo = null;
}
// Collapsed, counting a settle still waiting for its frame.
export const shutSoon = () => {
  const [shut, open] = stops();
  return settleTo === null ? collapsed() : settleTo < (shut + open) / 2;
};

// Glide the divider to a stop. The page's column snaps there, the page
// glides in from where it was (picking up mid-flight), and the divider and
// every registered box flip; the rail rides the divider.
export function settle(width: number) {
  cancelAnimationFrame(settleFrame);
  settleTo = null;
  const [shut, open] = stops();
  const next = width < (shut + open) / 2 ? 'collapsed' : 'expanded';
  try {
    localStorage.setItem('starpod:rail', next);
  } catch {
    // No storage: the choice lasts for this page only.
  }
  hideTip();
  document
    .querySelectorAll<HTMLElement>('.rail-fly:popover-open')
    .forEach((fly) => fly.hidePopover());
  const main = $('.main');
  const rest = () => {
    root.dataset.rail = next;
    delete root.dataset.railForm;
    $('.rail-edge')?.style.removeProperty('left');
    $('.app')?.style.removeProperty('grid-template-columns');
  };
  if (!wide.matches || !anchors || reducedMotion() || !main) {
    rest();
    main?.style.removeProperty('translate');
    delete main?.dataset.gliding;
    sync();
    return;
  }
  // Where the page column starts now (its grid column, plus any glide or
  // ride in progress) and where it will start: known numbers, so nothing
  // here forces a layout of the page.
  const shift =
    'gliding' in main.dataset || main.style.translate
      ? parseFloat(getComputedStyle(main).translate) || 0
      : 0;
  const column = parseFloat($('.app')!.style.gridTemplateColumns);
  const from =
    (Number.isNaN(column) ? stops()[collapsed() ? 0 : 1]! : column) + shift;
  // The page column starts its glide where it was, set inside the update so
  // the flip's own commit (the one reflow) commits it too. (Boxes in the
  // column are measured against it, so its translate never reads as a
  // move.) Anchored again before the flip's first read, so the pieces travel
  // from their slots now to their slots in the new form.
  reform();
  const moves = flipLayout(
    () => {
      rest();
      main.style.transition = 'none';
      main.style.translate = `${from - width}px 0`;
      main.dataset.gliding = '';
    },
    {
      frame: (el) => (main.contains(el) ? main : null),
      extra: [$('.rail-edge')]
    }
  );
  // Nothing moved, so nothing was committed: a style flush is enough to
  // start from here (a layout flush would re-lay every anchored box).
  if (!moves.length) {
    void getComputedStyle(main).translate;
  }
  main.style.transition = '';
  main.style.translate = '';
  // Over when it lands or is cut short, and never started when the column
  // didn't move.
  main.ontransitionend = main.ontransitioncancel = (event) => {
    if (event.target === main) {
      delete main.dataset.gliding;
    }
  };
  if (from === width) {
    delete main.dataset.gliding;
  }
  sync();
}

/** The stop the rail isn't at, or isn't about to be. */
export const other = () => stops()[shutSoon() ? 1 : 0]!;
