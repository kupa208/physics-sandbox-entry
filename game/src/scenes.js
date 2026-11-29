// scenes.js — the ready-made builds on the scene buttons. Each one is
// arranged to be fun within a second of loading: a tower that begs for
// a bomb, dominoes already falling's distance from a push, a pyramid
// built to collapse, and a car aimed at a ramp.

import { Body } from './engine.js';

export const BALL_COLOURS = ['#e2483d', '#f2a03d', '#3d8be2', '#57b24a', '#9b59d0', '#e2cf3d'];
export const CRATE_COLOUR = '#c98d4b';
export const PLANK_COLOUR = '#a9743f';

export function ball(x, y, r = 16) {
  return new Body({
    kind: 'ball', shape: 'circle', x, y, r,
    restitution: 0.45, friction: 0.35, density: 0.9,
    colour: BALL_COLOURS[Math.floor(Math.random() * BALL_COLOURS.length)],
    face: Math.random() * Math.PI * 2,
  });
}

export function crate(x, y, size = 34) {
  return new Body({
    kind: 'crate', shape: 'box', x, y, hw: size / 2, hh: size / 2,
    restitution: 0.08, friction: 0.75, density: 1,
    colour: CRATE_COLOUR,
  });
}

export function plank(x, y, len, angle = 0, isStatic = false) {
  return new Body({
    kind: 'plank', shape: 'box', x, y, hw: len / 2, hh: 8, angle,
    restitution: 0.1, friction: 0.8, density: 0.8,
    colour: PLANK_COLOUR, static: isStatic,
  });
}

export function car(x, y) {
  const b = new Body({
    kind: 'car', shape: 'circle', x, y, r: 24,
    restitution: 0.2, friction: 0.08, density: 1.1,
    colour: '#e2483d',
  });
  return b;
}

export function towerScene(world) {
  world.clear();
  const fy = world.floorY;
  const cx = world.w * 0.56;
  // Built with a running cursor so every layer rests exactly on the
  // one below — no overlaps, no gaps.
  let y = fy;
  const crateRow = (n) => {
    y -= 18;
    for (let i = 0; i < n; i++) world.add(crate(cx + (i - (n - 1) / 2) * 38, y, 36));
    y -= 18;
  };
  const plankRow = () => {
    y -= 8;
    world.add(plank(cx, y, 128));
    y -= 8;
  };
  // A wide base narrowing to a single crate — towers fall when you
  // bomb them, not before.
  crateRow(3); crateRow(3); plankRow(); crateRow(2); crateRow(2); plankRow(); crateRow(1); crateRow(1);
  // A loaded catapult plank on the left, and a few loose balls.
  world.add(plank(world.w * 0.16, fy - 60, 190, -0.42, true));
  world.add(ball(world.w * 0.16 - 60, fy - 120, 20));
  world.add(ball(world.w * 0.86, fy - 18, 18));
  world.add(ball(world.w * 0.9, fy - 18, 14));
}

export function dominoScene(world) {
  world.clear();
  const fy = world.floorY;
  // A starter ramp ending right behind the first domino, so the ball
  // rolls down and smacks it in the upper half.
  const ramp = plankBetween(54, fy - 176, 234, fy - 54);
  world.add(ramp);
  const b = ball(78, fy - 200, 15);
  b.vx = 60;
  world.add(b);
  const startX = 258;
  const gap = 44;
  for (let i = 0; i < 12; i++) {
    const d = new Body({
      kind: 'plank', shape: 'box', x: startX + i * gap, y: fy - 38, hw: 6.5, hh: 38,
      restitution: 0.05, friction: 0.45, density: 1,
      colour: i % 2 ? '#3d8be2' : '#e2cf3d',
    });
    world.add(d);
  }
  // The finale: the last domino knocks a ball off its crate.
  world.add(crate(world.w * 0.92, fy - 18, 36));
  world.add(ball(world.w * 0.92, fy - 52, 15));
}

function plankBetween(x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  return plank((x1 + x2) / 2, (y1 + y2) / 2, len, Math.atan2(y2 - y1, x2 - x1), true);
}

export function pyramidScene(world) {
  world.clear();
  const fy = world.floorY;
  const cx = world.w * 0.5;
  const size = 36;
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const n = rows - row;
    const y = fy - size / 2 - row * (size + 1);
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * (size + 2);
      world.add(crate(x, y, size));
    }
  }
  world.add(ball(cx, fy - rows * (size + 1) - 22, 20));
  world.add(plank(world.w * 0.14, fy - 46, 170, 0.35, true));
  world.add(plank(world.w * 0.86, fy - 46, 170, -0.35, true));
}

export function jumpScene(world) {
  world.clear();
  const fy = world.floorY;
  // A launch ramp rising to the right, a gap, and a landing stack.
  world.add(plankBetween(66, fy - 14, 436, fy - 152));
  const c = car(122, fy - 62);
  c.vx = 500; c.vy = -168;
  world.add(c);
  const sx = world.w * 0.82;
  let y = fy;
  for (let row = 0; row < 3; row++) {
    y -= 18;
    world.add(crate(sx - 19, y, 36));
    world.add(crate(sx + 19, y, 36));
    y -= 18;
  }
  world.add(ball(sx, y - 17, 17));
}
