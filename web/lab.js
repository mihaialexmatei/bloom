// A close look at the walkers: every kind on the spot, with pause, step and slow motion.
import { GAITS, gaitStyles, person } from './walkers.js';
import { pick, chance, shade } from './life.js';
import { BREEDS, dog, dogStyles, trotSeconds } from './dogs.js';
import { birdStyles, flock, flyingBird, squirrelLife } from './birds.js';

const CAST = [
  { name: 'walk', gait: 'walk', style: 'swing', beat: 1.08 },
  { name: 'long stride', gait: 'walk-long', style: 'swing', beat: 1 },
  { name: 'short stride, tote', gait: 'walk-short', style: 'tote', beat: 1.1 },
  { name: 'hands in pockets', gait: 'walk', style: 'pocket', beat: 1.12 },
  { name: 'on the phone', gait: 'walk-short', style: 'phone', beat: 1.2 },
  { name: 'coffee to go', gait: 'walk', style: 'cup', beat: 1.05 },
  { name: 'shopping', gait: 'walk-short', style: 'shopping', beat: 1.14 },
  { name: 'child', gait: 'walk-short', style: 'swing', beat: 0.78, size: 0.62 },
  { name: 'older, with cane', gait: 'shuffle', style: 'cane', beat: 1.4, size: 0.94 },
  { name: 'runner', gait: 'run', style: 'swing', beat: 0.7 },
];
const SKIN = ['#f3d6bd', '#f0cdb0', '#d8a983', '#b98360', '#8f5f47', '#6b4636'];
const HAIR = ['#2f2629', '#3a2f33', '#5a4038', '#8a5a44', '#b98d5e', '#d8c3a0', '#9a9aa0'];
const COATS = ['#7d8fa3', '#b7896b', '#9a8fb5', '#6f8a86', '#c58f6b', '#8d7aa0', '#a45f5f', '#d9b25f', '#5f6f8a'];
const LEGS = ['#4d4558', '#5b5362', '#6a5a52', '#44506a', '#7a6f66', '#3f4a4a'];
let speed = 1;

function look(member) {
  return {
    coat: pick(COATS), legs: pick(LEGS), skin: pick(SKIN), hair: pick(HAIR), accent: pick(['#d9b25f', '#c9836a', '#8d7aa0', '#6f8a86', '#a45f5f']),
    longCoat: member.gait !== 'run' && chance(0.4), scarf: chance(0.4), hat: chance(0.25) ? 'beanie' : chance(0.15) ? 'cap' : '',
    shorts: member.gait === 'run', sleeves: true, hairStyle: pick(['short', 'long', 'bun', 'short']), shoes: pick(['#3d3540', '#5a4a3e', '#f4efe6']),
    sneakers: chance(0.5), glasses: chance(0.25), bag: member.style === 'swing' ? pick(['', 'backpack', 'crossbody']) : '', skirt: false,
  };
}

function card(member) {
  const size = member.size || 1;
  const beat = member.beat / speed;
  const ground = (GAITS[member.gait].stride * size) / beat;
  return `<figure><svg class="cozy-room" viewBox="-30 -50 60 58" style="--gait:${beat.toFixed(3)}s">
    <path d="M-30 0h60" stroke="#cdbfa9" stroke-width=".6"/>
    <g style="animation: lab-ground ${(24 / ground).toFixed(3)}s linear infinite">${[-48, -36, -24, -12, 0, 12, 24, 36, 48].map((x) => `<path d="M${x} 0v2.400" stroke="#b9a98f" stroke-width=".8"/>`).join('')}</g>
    <g transform="scale(${size})">${person(look(member), shade, { gait: member.gait, style: member.style })}</g>
  </svg><figcaption>${member.name}</figcaption></figure>`;
}

function dogCard(breed) {
  const speed = (GAITS.walk.stride / 1.15) * speed_();
  const trot = trotSeconds(breed, speed);
  return `<figure><svg class="cozy-room" viewBox="-22 -26 44 32" style="--trot:${trot.toFixed(3)}s;--wag:.3s">
    <path d="M-22 0h44" stroke="#cdbfa9" stroke-width=".6"/>
    <g style="animation: lab-ground ${(24 / speed).toFixed(3)}s linear infinite">${[-48, -36, -24, -12, 0, 12, 24, 36, 48].map((x) => `<path d="M${x} 0v2" stroke="#b9a98f" stroke-width=".7"/>`).join('')}</g>
    <g transform="scale(${breed.size})">${dog(breed, pick(breed.furs), shade, { sniffs: true })}</g>
  </svg><figcaption>${breed.name}</figcaption></figure>`;
}

const speed_ = () => speed;

function birdCards() {
  const sky = (inner, name, box = '-22 -18 44 30') => `<figure><svg class="cozy-room" viewBox="${box}">${inner}</svg><figcaption>${name}</figcaption></figure>`;
  return [
    sky(`<g transform="scale(1.800)">${flyingBird({ beat: 0.17 })}</g>`, 'pigeon in flight'),
    sky(`<g transform="scale(1.800)">${flyingBird({ body: '#3d4660', wing: '#2f3850', belly: '#f4ecdf', tail: 'fork', glide: true, beat: 0.12 })}</g>`, 'swallow: flap, flap, glide'),
    sky(`<g transform="translate(14 0)">${flock()}</g>`, 'far flock', '-36 -30 60 60'),
    `<figure><svg class="cozy-room" viewBox="60 290 110 150"><path d="M82 430V300" stroke="#a88869" stroke-width="7"/><path d="M60 430h110" stroke="#cdbfa9" stroke-width=".8"/><g id="lab-squirrel"></g></svg><figcaption>squirrel (takes a minute)</figcaption></figure>`,
  ].join('');
}

function draw() {
  document.getElementById('grid').innerHTML = CAST.map(card).join('') + BREEDS.map(dogCard).join('') + birdCards();
  squirrelLife(document.getElementById('lab-squirrel'), 86, 430);
}

const style = document.createElement('style');
style.textContent = `${gaitStyles()}${dogStyles()}${birdStyles()}@keyframes lab-ground{from{transform:translateX(0)}to{transform:translateX(-24px)}}`;
document.head.append(style);
draw();

document.getElementById('again').addEventListener('click', draw);
document.getElementById('slow').addEventListener('click', (event) => {
  speed = speed === 1 ? 0.5 : 1;
  event.currentTarget.textContent = speed === 1 ? 'Half speed' : 'Full speed';
  draw();
});
document.getElementById('pause').addEventListener('click', (event) => {
  const paused = document.body.classList.toggle('paused');
  event.currentTarget.textContent = paused ? 'Play' : 'Pause';
});
document.getElementById('step').addEventListener('click', () => {
  document.body.classList.add('paused');
  document.getElementById('pause').textContent = 'Play';
  document.getAnimations().forEach((animation) => {
    const length = animation.effect.getComputedTiming().duration;
    animation.currentTime = (animation.currentTime || 0) + length / 10;
  });
});
