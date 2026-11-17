// Small, decorative line icons share Bloom's rounded strokes and quiet colour washes.
const namespace = 'http://www.w3.org/2000/svg';
const icons = {
  pumpkin: [
    ['path', { d: 'M16 10C8 6 3 13 5 21c1 6 6 9 11 6 5 3 10 0 11-6 2-8-3-15-11-11Z', class: 'icon-wash' }],
    ['path', { d: 'M16 10C8 6 3 13 5 21c1 6 6 9 11 6 5 3 10 0 11-6 2-8-3-15-11-11ZM16 10c-5 3-6 12 0 17M16 10c5 3 6 12 0 17M16 10c-1-4 1-6 4-6M20 8c2-3 5-2 6 0-2 3-4 3-6 0Z' }],
  ],
  leek: [
    ['path', { d: 'M14 22C9 18 6 10 5 5c6 2 10 8 11 12 0-7 4-12 11-14-1 8-5 15-9 20Z', class: 'icon-wash' }],
    ['path', { d: 'M14 22C9 18 6 10 5 5c6 2 10 8 11 12 0-7 4-12 11-14-1 8-5 15-9 20M14 22l-1 4c1 2 4 3 6 1l1-5M10 12l6 11M22 10l-5 13M14 28l-1 2M17 28v2M19 27l2 2' }],
  ],
  mushroom: [
    ['path', { d: 'M4 18C4 10 9 5 16 5s12 5 12 13Z', class: 'icon-wash' }],
    ['path', { d: 'M4 18C4 10 9 5 16 5s12 5 12 13ZM13 18l-2 9c3 2 7 2 10 0l-2-9' }],
    ['circle', { cx: 11, cy: 13, r: 1 }],
    ['circle', { cx: 17, cy: 10, r: 1 }],
    ['circle', { cx: 22, cy: 14, r: 1 }],
  ],
  bowl: [
    ['path', { d: 'M5 17h22c-.8 7-4.8 10-11 10S5.8 24 5 17Z', class: 'icon-wash' }],
    ['path', { d: 'M5 17h22c-.8 7-4.8 10-11 10S5.8 24 5 17ZM11 28h10M10 12c-3-3 3-4 0-7M16 12c-3-3 3-4 0-7M22 12c-3-3 3-4 0-7' }],
  ],
  salad: [
    ['path', { d: 'M6 17h20c-1 7-4.5 10-10 10S7 24 6 17Z', class: 'icon-wash' }],
    ['path', { d: 'M6 17h20c-1 7-4.5 10-10 10S7 24 6 17ZM12 16C5 15 5 9 7 7c6 0 8 3 7 8M17 16c-3-7 1-11 6-12 2 6 0 10-6 12M10 11l3 5M21 9l-3 6' }],
    ['circle', { cx: 23, cy: 15, r: 3 }],
  ],
  pasta: [
    ['path', { d: 'M5 19h22c-.8 6-4.5 9-11 9S5.8 25 5 19Z', class: 'icon-wash' }],
    ['path', { d: 'M5 19h22c-.8 6-4.5 9-11 9S5.8 25 5 19ZM8 19c0-5 5-7 8-4s7 1 7-2M10 18c3-5 7 3 11-1M16 4v5c0 3 4 3 4 0V4M18 4v11' }],
  ],
  rice: [
    ['path', { d: 'M5 18h22c-1 6-4.5 10-11 10S6 24 5 18Z', class: 'icon-wash' }],
    ['path', { d: 'M5 18h22c-1 6-4.5 10-11 10S6 24 5 18ZM7 17c0-3 2-5 5-5 1-4 7-5 9-1 3 0 5 3 4 6M11 15l1-1M16 12l1 1M19 16l1-1M14 17l1-1M22 5l5-2M23 8l5-1' }],
  ],
  toast: [
    ['path', { d: 'M9 27h14V12c4-3 0-8-7-8S5 9 9 12Z', class: 'icon-wash' }],
    ['path', { d: 'M9 27h14V12c4-3 0-8-7-8S5 9 9 12ZM12 15l2-2M19 17l1-1M13 22l2-2M19 23l1-1' }],
  ],
  oven: [
    ['rect', { x: 7, y: 13, width: 18, height: 11, rx: 2, class: 'icon-wash' }],
    ['rect', { x: 4, y: 5, width: 24, height: 23, rx: 4 }],
    ['path', { d: 'M4 11h24M10 8h1M21 8h1M11 16h10M8 24h16' }],
    ['rect', { x: 7, y: 13, width: 18, height: 11, rx: 2 }],
  ],
  food: [
    ['circle', { cx: 18, cy: 17, r: 9, class: 'icon-wash' }],
    ['circle', { cx: 18, cy: 17, r: 9 }],
    ['path', { d: 'M15 12a6 6 0 0 1 7 7M4 5v7c0 3 4 3 4 0V5M6 5v23' }],
  ],
  walk: [
    ['path', { d: 'M4 27c6-3 15-3 24 0', class: 'icon-wash' }],
    ['circle', { cx: 18, cy: 6, r: 2.4 }],
    ['path', { d: 'm16 11-4 6-5 1M16 11l5 5 5 1M16 11l-2 9-5 8M14 20l6 3 2 5M4 28h2M26 28h2' }],
  ],
  workout: [
    ['rect', { x: 5, y: 8, width: 5, height: 16, rx: 2, class: 'icon-wash' }],
    ['rect', { x: 22, y: 8, width: 5, height: 16, rx: 2, class: 'icon-wash' }],
    ['path', { d: 'M10 14h12M10 18h12M5 12H3v8h2M27 12h2v8h-2' }],
    ['rect', { x: 5, y: 8, width: 5, height: 16, rx: 2 }],
    ['rect', { x: 22, y: 8, width: 5, height: 16, rx: 2 }],
  ],
  run: [
    ['path', { d: 'M5 28c6-3 14-3 22-1', class: 'icon-wash' }],
    ['circle', { cx: 22, cy: 6, r: 2.4 }],
    ['path', { d: 'm19 11-6 1-4 5M19 11l3 7 5-1M19 11l-5 9 6 2-3 6M14 20l-4 4-6-3M4 10h4M3 14h3' }],
  ],
  other: [
    ['path', { d: 'M5 21c6 5 16 5 22-1', class: 'icon-wash' }],
    ['path', { d: 'M5 21c6 5 16 5 22-1M5 21l.5 5M5 21l5-.5' }],
    ['circle', { cx: 8, cy: 12, r: 1.5 }],
    ['circle', { cx: 16, cy: 12, r: 1.5 }],
    ['circle', { cx: 24, cy: 12, r: 1.5 }],
  ],
  clock: [
    ['circle', { cx: 16, cy: 16, r: 11, class: 'icon-wash' }],
    ['circle', { cx: 16, cy: 16, r: 11 }],
    ['path', { d: 'M16 9v7l5 3' }],
  ],
  leaf: [
    ['path', { d: 'M8 24C1 11 14 5 27 5c0 13-7 23-19 19Z', class: 'icon-wash' }],
    ['path', { d: 'M8 24C1 11 14 5 27 5c0 13-7 23-19 19ZM5 28l15-15M12 21l-1-6M12 21l6 1' }],
  ],
  journal: [
    ['path', { d: 'M6 6c4-1 7 0 10 2 3-2 6-3 10-2v21c-4-1-7 0-10 2-3-2-6-3-10-2Z', class: 'icon-wash' }],
    ['path', { d: 'M6 6c4-1 7 0 10 2 3-2 6-3 10-2v21c-4-1-7 0-10 2-3-2-6-3-10-2ZM16 8v21M9 12l4 1M9 17l4 1M19 13l4-1M19 18l4-1' }],
  ],
};

export function createIcon(name, { className = '' } = {}) {
  const key = Object.hasOwn(icons, name) ? name : 'food';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', ['bloom-icon', className].filter(Boolean).join(' '));
  svg.dataset.icon = key;
  for (const [tag, attributes] of icons[key]) {
    const element = document.createElementNS(namespace, tag);
    for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
    svg.append(element);
  }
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
