// main.js — ToppleWorks: the toolbar, the input, the drawing and the
// loop. The physics lives in engine.js, the ready-made scenes in
// scenes.js, the sounds in audio.js.

import { World, Body } from './engine.js';
import { ball, crate, plank, towerScene, dominoScene, pyramidScene, jumpScene } from './scenes.js';
import { Sound } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const world = new World(W, H);
const sound = new Sound();

let tool = 'grab';
let paused = false;
let shake = 0;
const particles = [];
const flashes = [];

const GRAVITIES = [
  ['Earth', 1500], ['Moon', 420], ['Zero-G', 0], ['Upside-down', -1250],
];
let gravityIdx = 0;

// ---------------------------------------------------------------- tools UI

const toolButtons = [...document.querySelectorAll('[data-tool]')];
function setTool(t) {
  tool = t;
  toolButtons.forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
}
toolButtons.forEach((b) => b.addEventListener('click', () => { sound.ensure(); sound.click(); setTool(b.dataset.tool); }));

const SCENES = { tower: towerScene, domino: dominoScene, pyramid: pyramidScene, jump: jumpScene };
document.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => {
  sound.ensure(); sound.click();
  SCENES[b.dataset.scene](world);
  particles.length = 0;
}));

const gravityBtn = document.getElementById('gravityBtn');
gravityBtn.addEventListener('click', () => {
  sound.ensure(); sound.click();
  gravityIdx = (gravityIdx + 1) % GRAVITIES.length;
  world.gravity = GRAVITIES[gravityIdx][1];
  gravityBtn.textContent = `🌍 Gravity: ${GRAVITIES[gravityIdx][0]}`;
  for (const b of world.bodies) b.wake();
});
const pauseBtn = document.getElementById('pauseBtn');
function setPaused(p) {
  paused = p;
  pauseBtn.textContent = paused ? '▶ Resume' : '⏸ Pause';
  pauseBtn.classList.toggle('on', paused);
}
pauseBtn.addEventListener('click', () => { sound.ensure(); setPaused(!paused); });
const soundBtn = document.getElementById('soundBtn');
soundBtn.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  soundBtn.classList.toggle('on', sound.enabled);
  soundBtn.textContent = sound.enabled ? '🔊 Sound' : '🔇 Muted';
});
document.getElementById('clearBtn').addEventListener('click', () => {
  sound.ensure(); sound.click(); world.clear(); particles.length = 0;
});

window.addEventListener('keydown', (e) => {
  const order = ['grab', 'ball', 'crate', 'plank', 'ramp', 'bomb', 'eraser'];
  if (e.key >= '1' && e.key <= '7') setTool(order[Number(e.key) - 1]);
  else if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
  else if (e.key.toLowerCase() === 'c') world.clear();
});

// ------------------------------------------------------------------- input

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  const sx = W / r.width, sy = H / r.height;
  // object-fit: contain letterboxes the canvas; undo that.
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
}

let grabbed = null, grabOff = { x: 0, y: 0 }, lastPos = null, lastT = 0, fling = { x: 0, y: 0 };
let drawStart = null, drawNow = null;

function topBodyAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.shape === 'circle') {
      if (Math.hypot(b.x - x, b.y - y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const lx = (x - b.x) * c - (y - b.y) * s, ly = (x - b.x) * s + (y - b.y) * c;
      if (Math.abs(lx) <= b.hw + 3 && Math.abs(ly) <= b.hh + 3) return b;
    }
  }
  return null;
}

function explodeAt(x, y) {
  world.explode(x, y);
  sound.ensure(); sound.boom();
  shake = 14;
  flashes.push({ x, y, r: 30, life: 1 });
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 480;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      life: 0.6 + Math.random() * 0.6, size: 2 + Math.random() * 4,
      colour: ['#f2a03d', '#e2483d', '#e2cf3d', '#8a97a5'][i % 4],
    });
  }
}

canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  const p = pointerPos(e);
  lastPos = p; lastT = performance.now(); fling = { x: 0, y: 0 };
  if (tool === 'grab') {
    const b = topBodyAt(p.x, p.y);
    if (b && !b.static) {
      grabbed = b;
      b.wake();
      grabOff = { x: b.x - p.x, y: b.y - p.y };
      canvas.setPointerCapture(e.pointerId);
    }
  } else if (tool === 'ball') {
    world.add(ball(p.x, p.y, 13 + Math.random() * 10)); sound.pop();
  } else if (tool === 'crate') {
    world.add(crate(p.x, p.y, 30 + Math.random() * 14)); sound.pop();
  } else if (tool === 'plank' || tool === 'ramp') {
    drawStart = p; drawNow = p;
  } else if (tool === 'bomb') {
    explodeAt(p.x, p.y);
  } else if (tool === 'eraser') {
    const b = topBodyAt(p.x, p.y);
    if (b) { world.remove(b); sound.click(); }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = pointerPos(e);
  const now = performance.now();
  if (lastPos && now > lastT) {
    const dt = (now - lastT) / 1000;
    fling = { x: (p.x - lastPos.x) / dt, y: (p.y - lastPos.y) / dt };
  }
  lastPos = p; lastT = now;
  if (grabbed) {
    grabbed.x = p.x + grabOff.x;
    grabbed.y = p.y + grabOff.y;
    grabbed.vx = 0; grabbed.vy = 0; grabbed.va *= 0.8;
  }
  if (drawStart) drawNow = p;
});

canvas.addEventListener('pointerup', (e) => {
  if (grabbed) {
    grabbed.vx = Math.max(-1400, Math.min(1400, fling.x));
    grabbed.vy = Math.max(-1400, Math.min(1400, fling.y));
    grabbed.wake();
    grabbed = null;
  }
  if (drawStart && drawNow) {
    const dx = drawNow.x - drawStart.x, dy = drawNow.y - drawStart.y;
    const len = Math.hypot(dx, dy);
    if (len >= 34) {
      const mid = { x: (drawStart.x + drawNow.x) / 2, y: (drawStart.y + drawNow.y) / 2 };
      const b = plank(mid.x, mid.y, len, Math.atan2(dy, dx), tool === 'ramp');
      world.add(b);
      sound.pop();
    }
  }
  drawStart = null; drawNow = null;
});

// ----------------------------------------------------------------- drawing

function drawBody(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.kind === 'ball') {
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.colour; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.62, b.face, b.face + 2.2);
    ctx.lineWidth = b.r * 0.34; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(-b.r * 0.32, -b.r * 0.36, b.r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  } else if (b.kind === 'car') {
    // The body shell stays upright (the physics body is a ball; a car
    // that tumbles while it rolls looks broken), the wheels spin
    // with travel.
    ctx.rotate(-b.angle);
    const spin = b.x / 13;
    for (const wx of [-15, 15]) {
      ctx.save(); ctx.translate(wx, 15); ctx.rotate(spin);
      ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1d2733'; ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = '#cfd9e2';
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#e2483d';
    roundRect(-27, -8, 54, 17, 6); ctx.fill();
    ctx.fillStyle = '#c23327';
    roundRect(-16, -21, 30, 15, 6); ctx.fill();
    ctx.fillStyle = '#bfe6f5';
    roundRect(-12, -19, 11, 11, 3); ctx.fill();
    roundRect(2, -19, 9, 11, 3); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(26, -2, 3.2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Crates and planks: wood with a frame and grain.
    const w = b.hw * 2, h = b.hh * 2;
    ctx.fillStyle = b.colour;
    roundRect(-b.hw, -b.hh, w, h, 3); ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(90,55,15,0.65)';
    roundRect(-b.hw + 2, -b.hh + 2, w - 4, h - 4, 2); ctx.stroke();
    if (b.kind === 'crate') {
      ctx.beginPath();
      ctx.moveTo(-b.hw + 3, -b.hh + 3); ctx.lineTo(b.hw - 3, b.hh - 3);
      ctx.moveTo(b.hw - 3, -b.hh + 3); ctx.lineTo(-b.hw + 3, b.hh - 3);
      ctx.stroke();
    } else {
      ctx.beginPath();
      for (let gx = -b.hw + 12; gx < b.hw - 6; gx += 22) {
        ctx.moveTo(gx, -b.hh + 3); ctx.lineTo(gx + 7, b.hh - 3);
      }
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(90,55,15,0.35)'; ctx.stroke();
    }
    if (b.static) {
      ctx.fillStyle = 'rgba(20,30,40,0.35)';
      roundRect(-b.hw, -b.hh, w, h, 3); ctx.fill();
      ctx.fillStyle = '#dfe9f2';
      for (const sx of [-b.hw + 8, b.hw - 8]) {
        ctx.beginPath(); ctx.arc(sx, 0, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function render() {
  ctx.save();
  if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  // Lab wall: blueprint grid.
  ctx.fillStyle = '#16222d';
  ctx.fillRect(-30, -30, W + 60, H + 60);
  ctx.strokeStyle = 'rgba(120,170,210,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // Floor.
  ctx.fillStyle = '#2c3e4f';
  ctx.fillRect(0, world.floorY, W, H - world.floorY);
  ctx.fillStyle = '#f2a03d';
  ctx.fillRect(0, world.floorY, W, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 8; x < W; x += 46) {
    ctx.save();
    ctx.translate(x, world.floorY + 13); ctx.rotate(0.6);
    ctx.fillRect(-11, -2.4, 22, 4.8);
    ctx.restore();
  }
  for (const b of world.bodies) drawBody(b);
  // Plank being drawn.
  if (drawStart && drawNow) {
    ctx.strokeStyle = '#ffd88a';
    ctx.lineWidth = 13;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.moveTo(drawStart.x, drawStart.y); ctx.lineTo(drawNow.x, drawNow.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (grabbed) {
    ctx.strokeStyle = 'rgba(255,216,138,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(grabbed.x, grabbed.y, (grabbed.shape === 'circle' ? grabbed.r : grabbed.hw) + 8, 0, Math.PI * 2); ctx.stroke();
  }
  // Particles and flashes.
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of flashes) {
    const grad = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r);
    grad.addColorStop(0, 'rgba(255,240,190,0.95)');
    grad.addColorStop(0.5, 'rgba(242,160,61,0.55)');
    grad.addColorStop(1, 'rgba(242,160,61,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// -------------------------------------------------------------------- loop

const objCount = document.getElementById('objCount');
const chaosBar = document.getElementById('chaosBar');
let last = performance.now(), hudT = 0;

function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!paused) {
    world.step(dt || 0.016);
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.life -= dt * 1.4;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    for (const f of flashes) { f.r += 620 * dt; f.life -= dt * 3.2; }
    for (let i = flashes.length - 1; i >= 0; i--) if (flashes[i].life <= 0) flashes.splice(i, 1);
    shake *= Math.pow(0.0015, dt);
    if (shake < 0.3) shake = 0;
  }
  render();
  if (now - hudT > 160) {
    hudT = now;
    objCount.textContent = String(world.bodies.length);
    let ke = 0;
    for (const b of world.bodies) if (!b.static) ke += b.vx * b.vx + b.vy * b.vy;
    chaosBar.style.width = `${Math.min(100, Math.sqrt(ke) / 28)}%`;
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------- screenshots
// ?shot=<name> builds a scene, steps the physics a fixed number of
// frames with a fixed timestep, renders once, and flags readiness —
// so the screenshots are exact renders of the game's own code.

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  const stepN = (n) => { for (let i = 0; i < n; i++) world.step(1 / 60); };
  if (shot === 'lab') { towerScene(world); stepN(80); }
  else if (shot === 'collapse') {
    towerScene(world); stepN(80);
    world.explode(W * 0.56, world.floorY - 30, 240, 200);
    stepN(34);
  } else if (shot === 'jump') { jumpScene(world); stepN(52); }
  else if (shot === 'domino') { dominoScene(world); stepN(150); }
  objCount.textContent = String(world.bodies.length);
  render();
  window.__shotReady = true;
} else {
  towerScene(world);
  requestAnimationFrame(frame);
}
