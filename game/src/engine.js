// engine.js — a small rigid-body engine of our own: circles and
// oriented boxes, gravity, impulse collisions with friction and
// bounce, and bodies that fall asleep when they settle so towers can
// stand. Screen coordinates: x right, y down, units are pixels and
// seconds.

let nextId = 1;

export class Body {
  constructor(opts) {
    this.id = nextId++;
    this.kind = opts.kind; // 'ball' | 'crate' | 'plank' | 'car'
    this.shape = opts.shape; // 'circle' | 'box'
    this.x = opts.x; this.y = opts.y;
    this.vx = opts.vx || 0; this.vy = opts.vy || 0;
    this.angle = opts.angle || 0; this.va = opts.va || 0;
    this.r = opts.r || 0;
    this.hw = opts.hw || 0; this.hh = opts.hh || 0;
    this.static = !!opts.static;
    this.restitution = opts.restitution ?? 0.25;
    this.friction = opts.friction ?? 0.5;
    this.density = opts.density ?? 1;
    this.colour = opts.colour || '#c96f2e';
    this.face = opts.face || 0; // for balls: a stripe angle offset
    const area = this.shape === 'circle' ? Math.PI * this.r * this.r : 4 * this.hw * this.hh;
    const mass = this.static ? Infinity : Math.max(0.2, (area / 900) * this.density);
    this.invMass = this.static ? 0 : 1 / mass;
    let inertia;
    if (this.shape === 'circle') inertia = 0.5 * mass * this.r * this.r;
    else inertia = (mass * ((2 * this.hw) ** 2 + (2 * this.hh) ** 2)) / 12;
    this.invInertia = this.static ? 0 : 1 / Math.max(inertia, 1);
    this.asleep = false;
    this.sleepTime = 0;
  }

  corners() {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const pts = [];
    for (const [lx, ly] of [[-this.hw, -this.hh], [this.hw, -this.hh], [this.hw, this.hh], [-this.hw, this.hh]]) {
      pts.push([this.x + lx * c - ly * s, this.y + lx * s + ly * c]);
    }
    return pts;
  }

  pointVelocity(px, py) {
    // velocity of the point (px, py) on this body
    const rx = px - this.x, ry = py - this.y;
    return [this.vx - this.va * ry, this.vy + this.va * rx];
  }

  wake() {
    this.asleep = false;
    this.sleepTime = 0;
  }
}

export class World {
  constructor(width, height) {
    this.w = width; this.h = height;
    this.bodies = [];
    this.gravity = 1500;
    this.floorY = height - 26;
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  clear() {
    this.bodies.length = 0;
  }

  explode(x, y, power = 260, radius = 190) {
    for (const b of this.bodies) {
      if (b.static) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 40) continue;
      const f = power * Math.max(0, 1 - d / (radius + 40));
      const nx = d > 1 ? dx / d : 0, ny = d > 1 ? dy / d : -1;
      b.vx += nx * f * 3.2;
      b.vy += ny * f * 3.2 - f * 0.7;
      b.va += (Math.random() - 0.5) * f * 0.02;
      b.wake();
    }
  }

  step(dt) {
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const b of this.bodies) {
        if (b.static || b.asleep) continue;
        b.vy += this.gravity * h;
        b.vx *= 0.999; b.vy *= 0.999; b.va *= 0.995;
        // The little car has a motor: while it touches anything it
        // drives forward up to cruising speed, so it can climb the
        // launch ramp instead of rolling back down. (contact holds
        // last substep's state at this point in the step.)
        if (b.kind === 'car' && b.contact && b.vx < 640) b.vx += 1500 * h;
        b.x += b.vx * h; b.y += b.vy * h; b.angle += b.va * h;
      }
      for (const b of this.bodies) { b.contact = false; b.supported = false; }
      this.collideWalls();
      // Pair order alternates each substep: a fixed order biases
      // stacked bodies to creep toward whichever side resolves last.
      const pairs = [];
      for (let i = 0; i < this.bodies.length; i++) {
        for (let j = i + 1; j < this.bodies.length; j++) pairs.push([i, j]);
      }
      if (s % 2 === 1) pairs.reverse();
      for (let pass = 0; pass < 2; pass++) {
        for (const [i, j] of pairs) collide(this.bodies[i], this.bodies[j]);
      }
      // Grounding pass: a body resting on a supported body (or the
      // floor) should not keep the downward velocity gravity just
      // gave it — pair impulses alone share that velocity between the
      // two bodies, so a stack would sink at half gravity forever and
      // never sleep. Zero the residual downward drift of supported
      // bodies and calm their spin.
      for (const b of this.bodies) {
        if (b.static || b.asleep || !b.supported) continue;
        if (b.vy > 0 && b.vy < 55) b.vy = 0;
        // The spin brake is only for bodies sitting square on a face.
        // A body tipped well off square is falling on purpose — a
        // domino past its balance point must not be braked.
        const quarter = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
        if (Math.abs(b.angle - quarter) < 0.06 && Math.abs(b.va) < 0.5) b.va *= 0.8;
      }
      // Settle damping: bodies in contact and nearly still get extra
      // friction from the world itself, so stacks calm down and sleep
      // instead of jittering apart. Gated on contact and on gentle
      // rotation, so a domino mid-tip (spinning up, or airborne) is
      // never damped.
      for (const b of this.bodies) {
        if (b.static || b.asleep || !b.contact) continue;
        if (Math.abs(b.vx) < 34 && Math.abs(b.vy) < 34) {
          b.vx *= 0.96; b.vy *= 0.97;
          const quarter = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
          if (Math.abs(b.angle - quarter) < 0.06 && Math.abs(b.va) < 0.3) b.va *= 0.94;
        }
      }
      // Sleep bookkeeping.
      for (const b of this.bodies) {
        if (b.static || b.asleep) continue;
        // Boxes that are nearly square to the world and nearly still
        // get eased the last fraction of a degree flat — real crates
        // settle onto their faces; this stops micro-rocking.
        if (b.shape === 'box' && Math.abs(b.vx) < 16 && Math.abs(b.vy) < 16 && Math.abs(b.va) < 0.2) {
          const quarter = Math.round(b.angle / (Math.PI / 2)) * (Math.PI / 2);
          const diff = quarter - b.angle;
          if (Math.abs(diff) < 0.03) { b.angle += diff * 0.35; b.va *= 0.7; }
        }
        const slow = Math.abs(b.vx) < 11 && Math.abs(b.vy) < 11 && Math.abs(b.va) < 0.14;
        if (slow && b.y > 40) {
          b.sleepTime += h;
          if (b.sleepTime > 0.45) {
            b.asleep = true;
            b.vx = 0; b.vy = 0; b.va = 0;
          }
        } else b.sleepTime = 0;
      }
    }
    // Cull anything that escaped the world.
    this.bodies = this.bodies.filter((b) => b.y < this.h + 400 && b.x > -400 && b.x < this.w + 400);
  }

  collideWalls() {
    for (const b of this.bodies) {
      if (b.static) continue;
      // Floor contact goes through the impulse solver at the body's
      // lowest points, not as a centre-based push: a box balanced on
      // one corner needs the floor's force at that corner to produce
      // the torque that tips it over.
      if (b.shape === 'circle') {
        const pen = b.y + b.r - this.floorY;
        if (pen > 0) {
          b.contact = true;
          b.supported = true;
          b.y -= pen;
          floorImpulse(b, b.x, this.floorY);
        }
      } else {
        let deepest = 0;
        for (const c of b.corners()) deepest = Math.max(deepest, c[1] - this.floorY);
        if (deepest > 0) {
          b.contact = true;
          b.supported = true;
          b.y -= deepest;
          for (const c of b.corners()) {
            if (c[1] > this.floorY - 0.6) floorImpulse(b, c[0], this.floorY);
          }
        }
      }
      const left = b.shape === 'circle' ? b.x - b.r : Math.min(...b.corners().map((p) => p[0]));
      const right = b.shape === 'circle' ? b.x + b.r : Math.max(...b.corners().map((p) => p[0]));
      if (left < 4) { b.x += 4 - left; b.vx = Math.abs(b.vx) * b.restitution; }
      if (right > this.w - 4) { b.x -= right - (this.w - 4); b.vx = -Math.abs(b.vx) * b.restitution; }
      if (b.y < -600) b.y = -600;
    }
  }
}

// The floor as an infinite-mass body: normal impulse (with bounce)
// plus friction, applied at the contact point so it torques boxes.
function floorImpulse(b, px, py) {
  if (b.asleep) return;
  const rx = px - b.x, ry = py - b.y;
  const vp = b.pointVelocity(px, py);
  const vn = -vp[1]; // floor normal is (0, -1)
  if (vn >= 0) return;
  const rCn = -rx; // r × n
  const eff = b.invMass + rCn * rCn * b.invInertia;
  const rest = Math.abs(vn) > 60 ? b.restitution : 0;
  const j = (-(1 + rest) * vn) / eff;
  b.vy -= j * b.invMass;
  b.va += b.invInertia * -rx * j;
  // Friction along the tangent (1, 0).
  const vp2 = b.pointVelocity(px, py);
  const rCt = -ry; // r × t
  const effT = b.invMass + rCt * rCt * b.invInertia;
  let jt = -vp2[0] / effT;
  jt = Math.max(-j * b.friction, Math.min(j * b.friction, jt));
  b.vx += jt * b.invMass;
  b.va += b.invInertia * -ry * jt;
}

function collide(a, b) {
  if (a.static && b.static) return;
  if (a.asleep && b.asleep) return;
  let contacts = null;
  if (a.shape === 'circle' && b.shape === 'circle') {
    const h = circleCircle(a, b);
    contacts = h ? [h] : null;
  } else if (a.shape === 'circle' && b.shape === 'box') {
    const h = circleBox(a, b, true);
    contacts = h ? [h] : null;
  } else if (a.shape === 'box' && b.shape === 'circle') {
    const h = circleBox(b, a, false);
    contacts = h ? [h] : null;
  } else contacts = boxBox(a, b);
  if (!contacts || contacts.length === 0) return;
  a.contact = true;
  b.contact = true;
  // Support chains: if one body is held up (by the floor, a static
  // body, or another supported body) and this contact says the other
  // body rests on it, the resting body counts as supported too.
  const ny0 = contacts[0].ny;
  if (ny0 < -0.5 && (a.supported || a.static)) b.supported = true;
  if (ny0 > 0.5 && (b.supported || b.static)) a.supported = true;
  // Wake sleeping bodies when something moving — or swinging into
  // them, like a tipping domino — touches them.
  const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
  if (a.asleep && (relSpeed > 30 || Math.abs(b.va) > 0.35)) a.wake();
  if (b.asleep && (relSpeed > 30 || Math.abs(a.va) > 0.35)) b.wake();
  if (a.asleep && b.asleep) return;
  // Positional correction once, using the deepest contact.
  const invSum = a.invMass + b.invMass;
  if (invSum > 0) {
    const first = contacts[0];
    const pen = Math.max(...contacts.map((c) => c.pen));
    const corr = (Math.max(pen - 0.4, 0) / invSum) * 0.7;
    if (!a.asleep) { a.x -= first.nx * corr * a.invMass; a.y -= first.ny * corr * a.invMass; }
    if (!b.asleep) { b.x += first.nx * corr * b.invMass; b.y += first.ny * corr * b.invMass; }
  }
  // Velocity impulses per contact point, two rounds so a two-point
  // patch settles evenly instead of seesawing.
  for (let round = 0; round < 2; round++) {
    for (const c of contacts) solveVelocity(a, b, c.nx, c.ny, c.px, c.py);
  }
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 === 0) return null;
  const d = Math.sqrt(d2);
  return { nx: dx / d, ny: dy / d, pen: rr - d, px: a.x + (dx / d) * a.r, py: a.y + (dy / d) * a.r };
}

function circleBox(circ, box, flipped) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circ.x - box.x, dy = circ.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = Math.max(-box.hw, Math.min(box.hw, lx));
  const qy = Math.max(-box.hh, Math.min(box.hh, ly));
  const ddx = lx - qx, ddy = ly - qy;
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 > circ.r * circ.r) return null;
  const bc = Math.cos(box.angle), bs = Math.sin(box.angle);
  let nlx, nly, pen, plx, ply;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    nlx = ddx / d; nly = ddy / d; pen = circ.r - d; plx = qx; ply = qy;
  } else {
    // Circle centre inside the box: push out along the smallest axis.
    const px = box.hw - Math.abs(lx), py = box.hh - Math.abs(ly);
    if (px < py) { nlx = Math.sign(lx) || 1; nly = 0; pen = px + circ.r; }
    else { nlx = 0; nly = Math.sign(ly) || 1; pen = py + circ.r; }
    plx = lx; ply = ly;
  }
  let nx = nlx * bc - nly * bs, ny = nlx * bs + nly * bc;
  const px2 = box.x + plx * bc - ply * bs, py2 = box.y + plx * bs + ply * bc;
  if (flipped) { nx = -nx; ny = -ny; }
  return { nx, ny, pen, px: px2, py: py2 };
}

function boxBox(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push([c, s], [-s, c]);
  }
  const pa = a.corners(), pb = b.corners();
  let best = null;
  for (const [ax, ay] of axes) {
    let mnA = 1e9, mxA = -1e9, mnB = 1e9, mxB = -1e9;
    for (const [x, y] of pa) { const d = x * ax + y * ay; if (d < mnA) mnA = d; if (d > mxA) mxA = d; }
    for (const [x, y] of pb) { const d = x * ax + y * ay; if (d < mnB) mnB = d; if (d > mxB) mxB = d; }
    const overlap = Math.min(mxA, mxB) - Math.max(mnA, mnB);
    if (overlap <= 0) return null;
    if (!best || overlap < best.pen) {
      let nx = ax, ny = ay;
      if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
      best = { nx, ny, pen: overlap };
    }
  }
  // Contact patch: every corner of one box that lies inside the other.
  // Face-to-face stacks get two points, which is what stops them
  // tipping: friction and the normal force act across the whole face,
  // not at a single seesaw point in the middle.
  const points = [];
  for (const [x, y] of pa) if (insideBox(x, y, b)) points.push({ px: x, py: y });
  for (const [x, y] of pb) if (insideBox(x, y, a)) points.push({ px: x, py: y });
  if (points.length === 0) {
    points.push({
      px: (a.x + b.x) / 2 + best.nx * best.pen * 0.25,
      py: (a.y + b.y) / 2 + best.ny * best.pen * 0.25,
    });
  }
  // Merge points that are nearly the same spot.
  const merged = [];
  for (const p of points) {
    if (!merged.some((q) => Math.hypot(q.px - p.px, q.py - p.py) < 3)) merged.push(p);
  }
  return merged.slice(0, 4).map((p) => ({ nx: best.nx, ny: best.ny, pen: best.pen, px: p.px, py: p.py }));
}

function insideBox(x, y, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const lx = (x - box.x) * c - (y - box.y) * s;
  const ly = (x - box.x) * s + (y - box.y) * c;
  return Math.abs(lx) <= box.hw + 0.5 && Math.abs(ly) <= box.hh + 0.5;
}

// ---- Impulse resolution ----------------------------------------------------

function solveVelocity(a, b, nx, ny, px, py) {
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const av = a.asleep ? [0, 0] : a.pointVelocity(px, py);
  const bv = b.asleep ? [0, 0] : b.pointVelocity(px, py);
  const rvx = bv[0] - av[0], rvy = bv[1] - av[1];
  const vn = rvx * nx + rvy * ny;
  if (vn > 0) return; // already separating
  const raCn = rax * ny - ray * nx, rbCn = rbx * ny - rby * nx;
  const effMass = invSum + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
  const rest = Math.abs(vn) > 60 ? Math.max(a.restitution, b.restitution) : 0;
  let j = (-(1 + rest) * vn) / effMass;
  applyImpulse(a, b, nx * j, ny * j, rax, ray, rbx, rby);
  // Friction.
  const av2 = a.asleep ? [0, 0] : a.pointVelocity(px, py);
  const bv2 = b.asleep ? [0, 0] : b.pointVelocity(px, py);
  const tx = -ny, ty = nx;
  const vt = (bv2[0] - av2[0]) * tx + (bv2[1] - av2[1]) * ty;
  const raCt = rax * ty - ray * tx, rbCt = rbx * ty - rby * tx;
  const effMassT = invSum + raCt * raCt * a.invInertia + rbCt * rbCt * b.invInertia;
  let jt = -vt / effMassT;
  const mu = Math.sqrt(a.friction * b.friction);
  jt = Math.max(-j * mu, Math.min(j * mu, jt));
  applyImpulse(a, b, tx * jt, ty * jt, rax, ray, rbx, rby);
}

function applyImpulse(a, b, ix, iy, rax, ray, rbx, rby) {
  if (!a.asleep) {
    a.vx -= ix * a.invMass; a.vy -= iy * a.invMass;
    a.va -= a.invInertia * (rax * iy - ray * ix);
  }
  if (!b.asleep) {
    b.vx += ix * b.invMass; b.vy += iy * b.invMass;
    b.va += b.invInertia * (rbx * iy - rby * ix);
  }
}
