// Visibility timing is independent of pointer/focus event wiring for regression tests.
export function createMenuVisibility(update, schedule = setTimeout, cancel = clearTimeout) {
  let ready = false;
  let hovered = false;
  let focused = false;
  let held = false;
  let timer;
  let state = 'hidden';
  const set = value => { state = value; update(value); };
  const stop = () => { cancel(timer); timer = undefined; };
  const arm = () => {
    stop();
    if (!hovered && !focused && !held) timer = schedule(() => set('hidden'), 1500);
  };
  return {
    ready() {
      if (ready) return;
      ready = true;
      set('full');
      arm();
    },
    move() { if (ready) { set(hovered || focused || held ? 'full' : 'dim'); arm(); } },
    enter() { hovered = true; if (ready) { stop(); set('full'); } },
    leave() { hovered = false; if (ready) { set(focused || held ? 'full' : 'dim'); arm(); } },
    focus(value) {
      focused = value;
      if (value) { stop(); set('full'); }
      else if (ready) arm();
    },
    hold(value) {
      held = value;
      if (ready) {
        if (held) set('full');
        arm();
      }
    },
    toggle() {
      if (!ready) return;
      hovered = false;
      focused = false;
      if (state === 'hidden') { set('full'); arm(); }
      else { stop(); set('hidden'); }
    },
    interact() { if (ready) { set('full'); arm(); } },
  };
}
