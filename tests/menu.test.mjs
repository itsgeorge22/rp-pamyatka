import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMenuVisibility } from '../src/menu.js';
function fixture() {
  let state = 'hidden', now = 0, id = 0;
  const timers = new Map();
  const menu = createMenuVisibility(s => { state = s; }, (fn, delay) => {
    timers.set(++id, { fn, at: now + delay }); return id;
  }, id => timers.delete(id));
  return { menu, state: () => state, tick(ms) {
    now += ms;
    for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.fn(); }
  } };
}
test('first display waits for loading, then hides after 1.5 seconds', () => {
  const f = fixture(); f.menu.move(); assert.equal(f.state(), 'hidden');
  f.menu.ready(); assert.equal(f.state(), 'full');
  f.tick(1499); assert.equal(f.state(), 'full'); f.tick(1); assert.equal(f.state(), 'hidden');
  f.menu.ready(); assert.equal(f.state(), 'hidden');
});
test('mouse movement restarts inactivity countdown; hover holds full opacity', () => {
  const f = fixture(); f.menu.ready(); f.tick(1500); f.menu.move();
  assert.equal(f.state(), 'dim'); f.tick(1499); f.menu.move(); f.tick(1499);
  assert.equal(f.state(), 'dim'); f.tick(1); assert.equal(f.state(), 'hidden');
  f.menu.enter(); f.tick(5000); assert.equal(f.state(), 'full');
  f.menu.move(); f.tick(5000); assert.equal(f.state(), 'full');
  f.menu.leave(); assert.equal(f.state(), 'dim'); f.tick(1500); assert.equal(f.state(), 'hidden');
});
test('keyboard focus keeps controls visible; click or tap toggles visibility', () => {
  const f = fixture(); f.menu.ready(); f.tick(1500); f.menu.focus(true);
  f.tick(5000); assert.equal(f.state(), 'full'); f.menu.move(); assert.equal(f.state(), 'full');
  f.menu.focus(false); f.tick(1500); assert.equal(f.state(), 'hidden');
  f.menu.toggle(); assert.equal(f.state(), 'full'); f.menu.toggle(); assert.equal(f.state(), 'hidden');
  f.menu.toggle(); f.tick(1500); assert.equal(f.state(), 'hidden');
});

test('click toggles a dim menu and clears pending hide timers', () => {
  const f = fixture(); f.menu.toggle(); assert.equal(f.state(), 'hidden');
  f.menu.ready(); f.menu.move(); assert.equal(f.state(), 'dim');
  f.menu.toggle(); assert.equal(f.state(), 'hidden');
  f.tick(1000); f.menu.toggle(); assert.equal(f.state(), 'full');
  f.tick(1000); assert.equal(f.state(), 'full');
  f.tick(1000); assert.equal(f.state(), 'hidden');
});

test('an open actions panel keeps the toolbar visible after pointer leave', () => {
  const f = fixture();
  f.menu.ready();
  f.menu.enter();
  f.menu.hold(true);
  f.menu.leave();
  f.tick(5000);
  assert.equal(f.state(), 'full');
  f.menu.move();
  assert.equal(f.state(), 'full');
  f.menu.hold(false);
  f.tick(1500);
  assert.equal(f.state(), 'hidden');
});
