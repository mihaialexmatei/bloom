// Small icons in a soft print style: a line drawing over a colour shape printed a little off.
const namespace = 'http://www.w3.org/2000/svg';
const OFFSET = 'translate(1.6 1.4)';
const BOWL = 'M5 18h22c0 5.5-4.5 9.5-10 9.5h-2C9.5 27.5 5 23.5 5 18Z';
const icons = {
  pumpkin: { tone: 'tangerine',
    shapes: ['M16 9.5C11 7 4.5 10 4.5 17.5S10 28 16 26.5c6 1.5 11.5-1.5 11.5-9S21 7 16 9.5Z'],
    lines: ['M16 9.5c-3.5 3-3.5 14 0 17M16 9.5c3.5 3 3.5 14 0 17M16 9.5c0-2.5 1-4 3-5'] },
  leek: { tone: 'velvet',
    shapes: ['M13 15C11.5 10.5 8.5 6.5 5 4.5c5 0 9 3.5 10.5 8C16.5 8 19.5 4.5 24 3c-1.5 4.5-3.5 8.5-5 12Z', 'M13 15h6v10a3 3 0 0 1-6 0Z'],
    lines: ['M16 18v6M15 28.3l-.6 1.7M17 28.3l.6 1.7'] },
  mushroom: { tone: 'tangerine',
    shapes: ['M4.5 16C4.5 9.6 9.6 5 16 5s11.5 4.6 11.5 11c0 .8-.7 1.5-1.5 1.5H6c-.8 0-1.5-.7-1.5-1.5Z'],
    lines: ['M12 17.5V24c0 1.7 1.3 3 3 3h2c1.7 0 3-1.3 3-3v-6.5'],
    dots: [[11, 11, 1.4], [19.5, 9.5, 1.2], [21.5, 13.5, 1]] },
  bowl: { tone: 'tangerine',
    shapes: ['M5 15h22c0 6.1-4.9 11-11 11S5 21.1 5 15Z'],
    lines: ['M12.5 28h7', 'M13 10.5c-1.4-1.6 1.4-2.9 0-5M19 10.5c-1.4-1.6 1.4-2.9 0-5'] },
  salad: { tone: 'velvet',
    shapes: [BOWL],
    lines: ['M8.5 17.5C8.3 13.1 10.8 10.4 14.6 9.9c.5 3.6-1.6 6.6-4 7.6', 'M23.5 17.5c.2-4.4-2.3-7.1-6.1-7.6-.5 3.6 1.6 6.6 4 7.6'],
    dots: [[16, 15, 2.2]] },
  pasta: { tone: 'mustard',
    shapes: [BOWL],
    lines: ['M8.5 17.5c1-3 3.5-3 4.5-1s3.5 2 4.5-.5 3.5-2.5 5 1', 'M20 4v5c0 1.6 3 1.6 3 0V4M21.5 9.5V16'] },
  rice: { tone: 'rose',
    shapes: [BOWL],
    lines: ['M7.5 17.5c0-3.5 2.5-5.5 5.5-5 1-3 6-3.5 7.5-.5 3 0 4.5 2.5 4 5.5', 'M20 8.5 28 4M21.5 11 29 7.5'] },
  toast: { tone: 'mustard',
    shapes: ['M10 27c-1.1 0-2-.9-2-2V14.5C5.8 13.6 5 11.7 5 10c0-3.3 4-5 11-5s11 1.7 11 5c0 1.7-.8 3.6-3 4.5V25c0 1.1-.9 2-2 2Z'],
    lines: ['M13 15.5h6v5h-6Z'] },
  oven: { tone: 'tangerine',
    shapes: ['M8 15.5h16V23H8Z'],
    lines: ['M8 5h16a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4ZM4 11.5h24'],
    dots: [[9, 8.3, 1.1], [13, 8.3, 1.1]] },
  food: { tone: 'mustard',
    shapes: ['M10 17a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0'],
    lines: ['M14.5 13.5a5 5 0 0 1 6.5-.8', 'M4 5v7c0 2.5 4 2.5 4 0V5M6 12v15'] },
  walk: { tone: 'mustard',
    shapes: ['M6.3 18a4.2 5.8 0 1 0 8.4 0 4.2 5.8 0 1 0-8.4 0M8.2 26.3a3 2.6 0 1 0 6 0 3 2.6 0 1 0-6 0',
      'M17.3 12a4.2 5.8 0 1 0 8.4 0 4.2 5.8 0 1 0-8.4 0M19.2 20.3a3 2.6 0 1 0 6 0 3 2.6 0 1 0-6 0'],
    dots: [[7.3, 10, 1.3], [10, 8.9, 1.3], [12.8, 9.4, 1.2], [18.3, 4, 1.3], [21, 2.9, 1.3], [23.8, 3.4, 1.2]] },
  workout: { tone: 'velvet',
    shapes: ['M9.4 24.5a8 8 0 1 1 13.2 0L21 27.5H11Z'],
    lines: ['M11.5 13.5V11a4.5 4.5 0 0 1 9 0v2.5', 'M12.5 21a4 4 0 0 1 3-3.6'] },
  run: { tone: 'tangerine',
    shapes: ['M8 21.5V13c0-1 1-1.6 1.9-1.2l3.6 1.6c1.5.7 3.2.4 4.3-.8l.9-1 4.4 4.3c.9.9 2.1 1.4 3.4 1.5 2.2.2 3.5 1.8 3.5 4v.1Z',
      'M8 21.5h22v1c0 1.1-.9 2-2 2H10c-1.1 0-2-.9-2-2Z'],
    lines: ['M15 15.5l1.6 1.6M17.6 14l1.6 1.6', 'M2 15h3.5M3 19h3'] },
  other: { tone: 'rose',
    shapes: ['M14 7c.9 7 3 9.1 10 10-7 .9-9.1 3-10 10-.9-7-3-9.1-10-10 7-.9 9.1-3 10-10Z',
      'M25 3.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3Z'] },
  clock: { tone: 'mustard',
    shapes: ['M5 16a11 11 0 1 0 22 0 11 11 0 1 0-22 0'],
    lines: ['M16 10v6l4 2.5'] },
  leaf: { tone: 'velvet',
    shapes: ['M8 24C2 12 13 5 27 5c0 13-7 23-19 19Z'],
    lines: ['M5 28l14-14M12 21l-.5-5M12 21l5 .5'] },
  journal: { tone: 'rose',
    shapes: ['M5 7c4-1 7.5 0 11 2 3.5-2 7-3 11-2v19c-4-1-7.5 0-11 2-3.5-2-7-3-11-2Z'],
    lines: ['M16 9v19', 'M9 13l4 .8M9 17.5l4 .8M19 13.8l4-.8M19 18.3l4-.8'] },
};

function draw(tag, attributes) {
  const element = document.createElementNS(namespace, tag);
  for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
  return element;
}

export function createIcon(name, { className = '' } = {}) {
  const key = Object.hasOwn(icons, name) ? name : 'food';
  const { tone, shapes, lines = [], dots = [] } = icons[key];
  const svg = draw('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false' });
  svg.setAttribute('class', ['bloom-icon', className].filter(Boolean).join(' '));
  svg.dataset.icon = key;
  svg.dataset.tone = tone;
  const print = draw('g', { class: 'icon-print', transform: OFFSET });
  print.append(...shapes.map((d) => draw('path', { d })));
  svg.append(print, ...[...shapes, ...lines].map((d) => draw('path', { d })));
  svg.append(...dots.map(([cx, cy, r]) => draw('circle', { cx, cy, r, class: 'icon-dot' })));
  return svg;
}

export function foodIcon(recipe) {
  const title = (typeof recipe === 'string' ? recipe : recipe?.title || '').toLowerCase();
  if (/pumpkin|squash/.test(title)) return 'pumpkin';
  if (/leek/.test(title)) return 'leek';
  if (/mushroom/.test(title)) return 'mushroom';
  if (/soup|stew|gazpacho/.test(title)) return 'bowl';
  if (/salad/.test(title)) return 'salad';
  if (/pasta/.test(title)) return 'pasta';
  if (/rice/.test(title)) return 'rice';
  if (/toast|pan con tomate/.test(title)) return 'toast';
  if (/traybake|gratin|roast/.test(title)) return 'oven';
  return 'food';
}
