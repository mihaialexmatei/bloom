// Weather on a canvas between the scene and the window frame. One wind value drives everything:
// the slant of the rain, the drift of the snow, leaves and petals, and (through --wind in CSS)
// the trees and umbrellas. The loop only runs while the window is on screen and not paused.
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const WIDTH = 412;
const HEIGHT = 624;
const WATER = [420, 492];
const GROUND = [504, 618];
const CROWN = { x: 52, y: 360, rx: 56, ry: 58 };
const LEAF_COLOURS = ['#c98b4f', '#b8743c', '#d9a441', '#a8603a'];
const PETAL_COLOURS = ['#f6d9dc', '#f3c6cf', '#fbe6e8'];
const between = (low, high) => low + Math.random() * (high - low);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const coarse = matchMedia('(pointer: coarse)');
let canvas;
let ctx;
let host;
let scale = 1;
let frame = 0;
let last = 0;
let clock = 0;
let wind = 0;
let gust = { at: -10, power: 0, next: 4 };
let windSent = 0;
let lastWind = -1;
let dirty = true;
let rain = [];
let rings = [];
let beads = [];
let snow = [];
let litter = [];
let sparks = [];
let mode = '';

function breeze(dt) {
  clock += dt;
  const { weather, season } = root.dataset;
  const live = root.dataset.gale;
  const base = live ? 0.04 + Number(live) * 0.6 : (weather === 'rain' ? 0.34 : weather === 'snow' ? 0.14 : 0.08) + (season === 'autumn' ? 0.12 : 0);
  if (clock > gust.next) gust = { at: clock, power: between(0.18, 0.42), next: clock + between(7, 16) };
  const age = clock - gust.at;
  const push = age < 0.8 ? gust.power * (age / 0.8) : gust.power * Math.exp(-(age - 0.8) / 2.2);
  wind = base + 0.12 * Math.sin(clock * 0.31) + 0.07 * Math.sin(clock * 0.83 + 1.7) + push;
  if (clock - windSent > 1.0 && Math.abs(wind - lastWind) >= 0.04) {
    windSent = clock;
    lastWind = wind;
    host.style.setProperty('--wind', wind.toFixed(2));
  }
}

function newDrop(anywhere) {
  const depth = Math.random();
  const land = depth < 0.4 ? between(WATER[0] - 22, WATER[1]) : between(GROUND[0], GROUND[1]);
  return { x: between(-60, WIDTH + 20), y: anywhere ? between(-40, land) : between(-60, -10), depth, land };
}

function newBead() {
  return { x: between(8, WIDTH - 8), y: between(10, HEIGHT * 0.7), r: between(1, 1.8), wait: between(1, 9), speed: 0, trail: 0 };
}

function newFlake(anywhere) {
  const depth = Math.random();
  return { x: between(-20, WIDTH + 20), y: anywhere ? between(-10, HEIGHT) : -6, depth, phase: between(0, 6.3), swing: between(0.6, 1.6) };
}

function newLeaf(colours, fromTree) {
  const angle = between(0, 6.3);
  const spot = fromTree
    ? { x: CROWN.x + Math.cos(angle) * CROWN.rx * Math.random(), y: CROWN.y + Math.sin(angle) * CROWN.ry * Math.random() }
    : { x: between(-30, -5), y: between(120, 380) };
  return { ...spot, vx: 0, vy: 0, phase: between(0, 6.3), turn: between(0, 6.3), size: between(2.4, 3.6), colour: pick(colours), land: between(GROUND[0], GROUND[1]), rest: -1, life: 1 };
}

function newSpark(glow) {
  return { x: between(10, 200), y: glow ? between(410, 550) : between(140, 550), phase: between(0, 6.3), pace: between(0.3, 0.9), glow, r: glow ? between(1.2, 1.9) : between(0.6, 1.2) };
}

function reset() {
  const { weather, season, time } = root.dataset;
  const mobile = coarse.matches;
  mode = `${weather}|${season}|${time}|${root.dataset.region}`;
  rain = weather === 'rain' ? Array.from({ length: mobile ? 65 : 110 }, () => newDrop(true)) : [];
  beads = weather === 'rain' ? Array.from({ length: mobile ? 8 : 12 }, newBead) : [];
  rings = [];
  snow = weather === 'snow' ? Array.from({ length: mobile ? 70 : 120 }, () => newFlake(true)) : [];
  litter = [];
  const dark = time === 'evening' || time === 'night';
  sparks = season === 'summer' && weather === 'clear' ? Array.from({ length: dark ? 7 : 10 }, () => newSpark(dark)) : [];
  dirty = true;
}

function stepRain(dt) {
  const heavy = 0.62 + 0.38 * Math.sin(clock * 0.11);
  const live = Math.round(rain.length * heavy);
  for (let index = 0; index < rain.length; index += 1) {
    const drop = rain[index];
    const fall = 200 + 340 * drop.depth;
    drop.y += fall * dt;
    drop.x += wind * (60 + 170 * drop.depth) * dt;
    if (drop.y < drop.land) continue;
    if (index < live && rings.length < (coarse.matches ? 18 : 32)) rings.push({ x: drop.x, y: drop.land, age: 0, size: 0.5 + drop.depth, wet: drop.depth < 0.4 });
    rain[index] = newDrop(false);
  }
  for (const ring of rings) ring.age += dt;
  rings = rings.filter((ring) => ring.age < 0.9);
  for (const bead of beads) {
    if (bead.wait > 0) { bead.wait -= dt; bead.r = Math.min(2.7, bead.r + dt * 0.12); continue; }
    bead.speed = Math.min(150, bead.speed + 260 * dt);
    bead.y += bead.speed * dt;
    bead.trail = Math.min(26, bead.trail + bead.speed * dt);
    if (Math.random() < dt * 1.4) { bead.wait = between(0.3, 1.6); bead.speed = 0; }
    if (bead.y > HEIGHT + 4) Object.assign(bead, newBead(), { y: between(6, 120) });
  }
  return live;
}

function drawRain(live) {
  ctx.lineCap = 'round';
  for (const [low, high, width, alpha] of [[0, 0.4, 0.7, 0.3], [0.4, 0.75, 1, 0.42], [0.75, 1.01, 1.5, 0.55]]) {
    ctx.beginPath();
    for (let index = 0; index < live; index += 1) {
      const drop = rain[index];
      if (drop.depth < low || drop.depth >= high) continue;
      const length = 7 + 13 * drop.depth;
      const lean = (wind * (60 + 170 * drop.depth)) / (200 + 340 * drop.depth);
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - lean * length, drop.y - length);
    }
    ctx.strokeStyle = `rgba(255, 250, 242, ${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.lineWidth = 0.8;
  for (const ring of rings) {
    const grow = ring.age / 0.9;
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, (2 + 9 * grow) * ring.size, (0.6 + 2.6 * grow) * ring.size, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 250, 242, ${(ring.wet ? 0.5 : 0.34) * (1 - grow)})`;
    ctx.stroke();
  }
  for (const bead of beads) {
    if (bead.trail > 1) {
      ctx.beginPath();
      ctx.moveTo(bead.x, bead.y - bead.trail);
      ctx.lineTo(bead.x, bead.y);
      ctx.strokeStyle = 'rgba(255, 252, 246, .16)';
      ctx.lineWidth = bead.r * 0.9;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(bead.x, bead.y, bead.r, bead.r * 1.25, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 246, .34)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bead.x - bead.r * 0.3, bead.y - bead.r * 0.4, bead.r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, .7)';
    ctx.fill();
  }
}

function stepSnow(dt) {
  for (let index = 0; index < snow.length; index += 1) {
    const flake = snow[index];
    flake.phase += flake.swing * dt;
    flake.y += (13 + 36 * flake.depth) * dt;
    flake.x += (wind * (26 + 60 * flake.depth) + Math.sin(flake.phase) * (5 + 6 * flake.depth)) * dt;
    if (flake.y > HEIGHT + 6 || flake.x > WIDTH + 30) snow[index] = { ...newFlake(false), x: between(-60, WIDTH) };
  }
}

function drawSnow() {
  for (const [low, high, alpha] of [[0, 0.45, 0.55], [0.45, 0.85, 0.8], [0.85, 1.01, 0.42]]) {
    ctx.beginPath();
    for (const flake of snow) {
      if (flake.depth < low || flake.depth >= high) continue;
      const r = flake.depth >= 0.85 ? 2.6 + 6 * (flake.depth - 0.85) : 0.7 + 1.8 * flake.depth;
      ctx.moveTo(flake.x + r, flake.y);
      ctx.arc(flake.x, flake.y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
  }
}

function stepLitter(dt) {
  const { season, weather } = root.dataset;
  const colours = season === 'autumn' ? LEAF_COLOURS : season === 'spring' ? PETAL_COLOURS : null;
  if (colours && weather !== 'snow') {
    const rate = (season === 'autumn' ? 0.35 : 0.22) + Math.max(0, wind - 0.3) * 3.2;
    if (litter.length < 16 && Math.random() < rate * dt) litter.push(newLeaf(colours, Math.random() < 0.8));
  }
  for (const leaf of litter) {
    if (leaf.rest >= 0) {
      leaf.rest += dt;
      if (wind > 0.55) { leaf.x += (wind - 0.4) * 70 * dt; leaf.turn += 5 * dt; }
      if (leaf.rest > 7) leaf.life -= dt * 0.6;
      continue;
    }
    leaf.phase += 2.6 * dt;
    leaf.vx += (wind * 95 - leaf.vx) * 1.6 * dt;
    leaf.vy += (24 - leaf.vy) * 2 * dt;
    leaf.x += (leaf.vx + Math.cos(leaf.phase) * 16) * dt;
    leaf.y += (leaf.vy + Math.sin(leaf.phase * 2) * 7) * dt;
    leaf.turn += (1.4 + wind * 3) * dt;
    if (leaf.y >= leaf.land) { leaf.y = leaf.land; leaf.rest = 0; }
  }
  litter = litter.filter((leaf) => leaf.life > 0 && leaf.x < WIDTH + 20);
}

function drawLitter() {
  for (const leaf of litter) {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.rest >= 0 ? leaf.turn * 0.2 : Math.sin(leaf.turn) * 1.1);
    ctx.scale(1, leaf.rest >= 0 ? 0.45 : 0.5 + 0.5 * Math.abs(Math.cos(leaf.phase)));
    ctx.beginPath();
    ctx.moveTo(-leaf.size, 0);
    ctx.quadraticCurveTo(0, -leaf.size * 0.8, leaf.size, 0);
    ctx.quadraticCurveTo(0, leaf.size * 0.8, -leaf.size, 0);
    ctx.globalAlpha = Math.min(1, leaf.life) * 0.92;
    ctx.fillStyle = leaf.colour;
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function stepSparks(dt) {
  for (const spark of sparks) {
    spark.phase += spark.pace * dt;
    spark.x += (Math.cos(spark.phase * 1.7) * (spark.glow ? 9 : 4) + wind * 6) * dt;
    spark.y += Math.sin(spark.phase * 2.3) * (spark.glow ? 7 : 3) * dt - (spark.glow ? 0 : 2 * dt);
    if (spark.y < 60 || spark.x > WIDTH + 10) Object.assign(spark, newSpark(spark.glow));
  }
}

function drawSparks() {
  for (const spark of sparks) {
    const shine = spark.glow ? Math.max(0, Math.sin(spark.phase * 3.1)) ** 2 : 0.35 + 0.3 * Math.sin(spark.phase * 4);
    if (shine < 0.03) continue;
    if (spark.glow) {
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.r * 4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(244, 226, 150, ${0.16 * shine})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(spark.x, spark.y, spark.r, 0, Math.PI * 2);
    ctx.fillStyle = spark.glow ? `rgba(250, 238, 170, ${0.95 * shine})` : `rgba(255, 246, 214, ${shine})`;
    ctx.fill();
  }
}

function draw(dt) {
  const { weather, season, time, region } = root.dataset;
  if (mode !== `${weather}|${season}|${time}|${region}`) reset();
  breeze(dt);
  stepSparks(dt);
  stepLitter(dt);
  const hasParticles = Boolean(rain.length || snow.length || litter.length || sparks.length);
  if (!hasParticles && !dirty) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  dirty = hasParticles;
  if (!hasParticles) return;
  drawSparks();
  drawLitter();
  if (snow.length) { stepSnow(dt); drawSnow(); }
  if (rain.length) drawRain(stepRain(dt));
}

function loop(now) {
  frame = requestAnimationFrame(loop);
  if (now - last < 32) return;
  const dt = Math.min(0.06, (now - last) / 1000 || 0);
  last = now;
  draw(dt);
}

function sync() {
  const resting = root.dataset.ambient === 'paused' || root.dataset.page !== 'today' || document.hidden || reduced.matches;
  if (resting && frame) { cancelAnimationFrame(frame); frame = 0; }
  if (!resting && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  if (reduced.matches) { for (let step = 0; step < 40; step += 1) draw(0.05); host.style.setProperty('--wind', '0'); }
}

function resize() {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(1.5, devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(box.width * ratio));
  canvas.height = Math.max(1, Math.round(box.height * ratio));
  scale = canvas.width / WIDTH;
  dirty = true;
}

export function initWeather() {
  canvas = document.querySelector('.scene-weather');
  host = document.querySelector('.room-art');
  if (!canvas || !host) return;
  canvas.hidden = false;
  ctx = canvas.getContext('2d');
  resize();
  new ResizeObserver(resize).observe(canvas);
  reset();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-ambient', 'data-page'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
}
