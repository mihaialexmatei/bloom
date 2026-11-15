// Herbarium journal, round 2: builds the pressed specimens and fills the four calm screens from BLOOM.

const root = document.documentElement;

const petals = (cx, cy, n, rx, ry, dist, fill, start = 0) =>
  Array.from({ length: n }, (_, i) =>
    `<ellipse cx="${cx}" cy="${cy - dist}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${start + (i * 360) / n} ${cx} ${cy})"/>`,
  ).join("");

const STEM = 'fill="none" stroke="var(--p-stem)" stroke-linecap="round"';
const VEIN = 'fill="none" stroke="var(--p-ink)" stroke-width=".7"';
const MAPLE = "M60 8 L68 34 L84 22 L80 46 L104 40 L90 60 L110 70 L86 76 L94 96 L70 86 L64 104 L60 100 L56 104 L50 86 L26 96 L34 76 L10 70 L30 60 L16 40 L40 46 L36 22 L52 34 Z";
const HOLLY = "M10 60 L18 52 L22 58 L30 48 L34 56 L42 46 L46 55 L56 47 L58 56 L70 60 L58 64 L56 73 L46 65 L42 74 L34 64 L30 72 L22 62 L18 68 Z";

const lavenderBuds = (x, y, dx, count) =>
  Array.from({ length: count }, (_, i) =>
    `<ellipse cx="${x + i * dx + (i % 2 ? 2.6 : -2.6)}" cy="${y + i * 5.4}" rx="2.6" ry="4.4" fill="var(--p-lilac)"/>`,
  ).join("");

const SPECIMENS = {
  spring: {
    a: `<path d="M62 158 C60 126 64 98 54 56 M59 108 C72 98 84 84 90 66 M57 84 C44 74 34 62 30 48" ${STEM} stroke-width="2.4"/>
        <path d="M59 124 C42 122 30 110 26 98 C44 96 56 108 59 124Z M60 96 C74 100 86 96 96 86 C84 80 68 84 60 96Z" fill="var(--p-leaf)"/>
        <path d="M30 100 L58 123 M93 87 L62 95" ${VEIN}/>
        ${petals(54, 50, 5, 7, 9, 9, "var(--p-rose)")}<circle cx="54" cy="50" r="3" fill="var(--p-ochre)"/>
        ${petals(90, 62, 5, 6, 8, 8, "var(--p-rose)", 20)}<circle cx="90" cy="62" r="2.6" fill="var(--p-ochre)"/>
        ${petals(30, 44, 5, 5, 6.5, 6, "var(--p-rose)", 10)}<circle cx="30" cy="44" r="2" fill="var(--p-ochre)"/>`,
    b: `<path d="M60 158 C61 134 56 112 62 86 M61 104 C70 98 76 90 78 82" ${STEM} stroke-width="2"/>
        <path d="M60 150 C58 136 40 130 34 140 C30 150 46 156 60 150Z M62 132 C66 118 86 116 90 126 C92 136 76 140 62 132Z" fill="var(--p-leaf)"/>
        ${petals(62, 76, 5, 7, 10, 9, "var(--p-lilac)", 36)}<circle cx="62" cy="76" r="2.6" fill="var(--p-ochre)"/>
        <ellipse cx="79" cy="77" rx="4" ry="6.5" fill="var(--p-lilac)" transform="rotate(24 79 77)"/>`,
    c: `<path d="M22 120 C30 112 50 112 62 114 L96 116 C104 116 106 122 98 124 L28 126 C20 126 18 122 22 120Z" fill="var(--p-ochre)"/>
        <circle cx="58" cy="98" r="20" fill="var(--p-rose)"/>
        <path d="M58 98 m-3 0 a3 3 0 1 1 6 0 a7 7 0 1 1 -12 0 a11 11 0 1 1 20 1 a15 15 0 1 1 -28 -1" fill="none" stroke="var(--p-ink)" stroke-width="1"/>
        <path d="M94 116 L100 100 M98 117 L108 104" fill="none" stroke="var(--p-ink)" stroke-width="1.2"/>
        <circle cx="100" cy="99" r="1.8" fill="var(--p-ink)"/><circle cx="108" cy="103" r="1.8" fill="var(--p-ink)"/>`,
  },
  summer: {
    a: `<path d="M60 158 C62 126 56 96 60 56" ${STEM} stroke-width="2.2"/>
        <path d="M59 130 C48 124 40 126 34 118 C44 116 54 120 59 130Z M60 108 C70 102 78 104 86 96 C76 94 66 98 60 108Z" fill="var(--p-leaf)"/>
        ${petals(60, 46, 16, 3.4, 12, 12, "var(--p-white)")}<circle cx="60" cy="46" r="7" fill="var(--p-ochre)"/>`,
    b: `<path d="M60 158 C60 118 63 76 60 26 M60 140 C56 110 46 80 40 50 M60 130 C64 104 76 80 82 56" ${STEM} stroke-width="1.8"/>
        <path d="M60 152 C52 142 46 138 38 136 C48 134 56 140 60 152Z M60 146 C66 138 72 134 82 132 C74 140 66 144 60 146Z" fill="var(--p-leaf)"/>
        ${lavenderBuds(60, 26, 0, 10)}${lavenderBuds(40, 48, 0.4, 6)}${lavenderBuds(82, 54, -0.4, 6)}`,
    c: `<path d="M60 70 C40 40 14 44 20 66 C24 80 44 82 60 78Z M60 70 C80 40 106 44 100 66 C96 80 76 82 60 78Z" fill="var(--p-ochre)"/>
        <path d="M60 80 C44 84 30 96 38 108 C46 116 56 102 60 86Z M60 80 C76 84 90 96 82 108 C74 116 64 102 60 86Z" fill="var(--p-rose)"/>
        <circle cx="34" cy="62" r="5" fill="var(--p-lilac)"/><circle cx="86" cy="62" r="5" fill="var(--p-lilac)"/>
        <path d="M60 62 L60 100" stroke="var(--p-ink)" stroke-width="3" stroke-linecap="round"/>
        <path d="M59 64 C56 54 52 48 48 46 M61 64 C64 54 68 48 72 46" fill="none" stroke="var(--p-ink)" stroke-width="1"/>`,
  },
  autumn: {
    a: `<path d="M60 100 L60 150" ${STEM} stroke-width="2.4"/>
        <path d="${MAPLE}" fill="var(--p-ochre)"/>
        <path d="M60 98 L60 22 M60 76 L98 48 M60 76 L22 48 M60 84 L90 92 M60 84 L30 92" ${VEIN}/>`,
    b: `<path d="M60 10 C70 14 66 26 74 28 C86 30 82 44 76 48 C88 52 90 64 80 68 C90 74 86 88 76 88 C80 98 70 106 62 104 L60 120 L58 104 C50 106 40 98 44 88 C34 88 30 74 40 68 C30 64 32 52 44 48 C38 44 34 30 46 28 C54 26 50 14 60 10 Z" fill="var(--p-brown)"/>
        <path d="M60 116 L60 16 M60 40 L72 30 M60 56 L78 50 M60 72 L82 70 M60 48 L46 38 M60 64 L42 58 M60 82 L44 86" ${VEIN}/>
        <path d="M92 116 L93 110" ${STEM} stroke-width="1.6"/><ellipse cx="92" cy="133" rx="8" ry="11" fill="var(--p-ochre)"/>
        <path d="M82 126 C82 114 102 114 102 126 Z" fill="var(--p-brown)"/>`,
    c: `<path d="M54 84 C52 104 50 124 46 140 L74 140 C70 124 68 104 66 84Z" fill="var(--p-white)"/>
        <path d="M24 86 C30 52 90 52 96 86 C80 82 40 82 24 86Z" fill="var(--p-ochre)"/>
        <path d="M52 102 C56 106 64 106 68 102 M30 140 l4 -10 l3 10 M84 140 l3 -9 l4 9 M24 140 H96" fill="none" stroke="var(--p-ink)" stroke-width="1"/>
        <g fill="var(--p-brown)"><ellipse cx="46" cy="70" rx="4" ry="2.4"/><ellipse cx="66" cy="64" rx="3.4" ry="2"/><ellipse cx="78" cy="74" rx="3.6" ry="2.2"/><ellipse cx="58" cy="76" rx="2.6" ry="1.6"/></g>`,
  },
  winter: {
    a: `<path d="M60 158 C60 130 62 106 64 84" ${STEM} stroke-width="2.2"/>
        <path d="${HOLLY}" fill="var(--p-leaf)" transform="translate(4 38) rotate(-28 40 60)"/>
        <path d="${HOLLY}" fill="var(--p-leaf)" transform="translate(48 50) rotate(-118 40 60) scale(.9)"/>
        <g fill="var(--p-berry)"><circle cx="60" cy="82" r="5.4"/><circle cx="70" cy="80" r="5"/><circle cx="65" cy="90" r="5"/></g>`,
    b: `<path d="M56 158 C56 110 58 70 72 48 C78 40 84 42 84 50" ${STEM} stroke-width="1.8"/>
        <path d="M54 158 C50 120 44 96 40 80 C48 96 54 120 58 158Z M58 158 C62 124 70 104 78 92 C72 108 64 126 61 158Z" fill="var(--p-leaf)"/>
        <ellipse cx="84" cy="53" rx="3" ry="3.4" fill="var(--p-leaf)"/>
        <path d="M84 56 C74 62 74 78 82 86 C84 76 85 64 84 56Z M84 56 C94 62 94 78 86 86 C84 76 83 64 84 56Z" fill="var(--p-white)"/>
        <path d="M84 58 C80 66 80 74 84 82 C88 74 88 66 84 58Z" fill="var(--p-white)"/>`,
    c: `<path d="M92 24 C100 40 98 70 80 96 C70 110 54 124 40 128 C44 112 56 90 64 70 C72 50 82 34 92 24Z" fill="var(--p-rose)"/>
        <path d="M30 140 C50 110 70 70 92 24" fill="none" stroke="var(--p-ink)" stroke-width="1.4"/>
        <path d="M86 40 L96 44 M80 56 L94 62 M72 72 L88 82 M64 88 L80 98 M56 102 L68 112 M80 50 L72 46 M72 66 L62 60" ${VEIN}/>`,
  },
};

const MARKS = {
  spring: `${petals(10, 10, 5, 3, 4, 4, "var(--p-rose)")}<circle cx="10" cy="10" r="1.6" fill="var(--p-ochre)"/>`,
  summer: `<path d="M10 12 L10 19" stroke="var(--p-stem)" stroke-width="1.2"/><g fill="var(--p-leaf)"><circle cx="10" cy="5.5" r="3.8"/><circle cx="5.8" cy="11.5" r="3.8"/><circle cx="14.2" cy="11.5" r="3.8"/></g>`,
  autumn: `<path d="${MAPLE}" fill="var(--p-ochre)" stroke="var(--p-ink)" stroke-width="5" transform="translate(-0.2 0.5) scale(.17)"/>`,
  winter: `<path d="M10 1.5 V18.5 M2.6 5.8 L17.4 14.2 M17.4 5.8 L2.6 14.2" stroke="var(--p-ink)" stroke-width="1.5" stroke-linecap="round"/><circle cx="10" cy="10" r="2.2" fill="var(--p-white)" stroke="var(--p-ink)"/>`,
};

const LATIN = { spring: "Prunus avium", summer: "Bellis perennis", autumn: "Acer campestre", winter: "Ilex aquifolium" };

const SESSION = {
  morning: "45 minutes after lectures.",
  day: "45 minutes, around 17:30.",
  evening: "45 minutes, still on for 19:45.",
  night: "or tomorrow, just as good.",
};

function buildDefs() {
  const symbols = [];
  for (const [season, set] of Object.entries(SPECIMENS)) {
    for (const [key, body] of Object.entries(set)) {
      symbols.push(`<symbol id="${season}-${key}" viewBox="0 0 120 160"><g stroke="var(--p-ink)" stroke-width="1.1" stroke-linejoin="round" filter="url(#press)">${body}</g></symbol>`);
    }
    symbols.push(`<symbol id="mark-${season}" viewBox="0 0 20 20">${MARKS[season]}</symbol>`);
  }
  document.querySelector("#defs defs").insertAdjacentHTML("beforeend", symbols.join(""));
}

const el = (tag, className, text) => Object.assign(document.createElement(tag), className ? { className } : {}, text ? { textContent: text } : {});

function setText(key, value) {
  for (const node of document.querySelectorAll(`[data-k="${key}"]`)) node.textContent = value;
}

function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM.regions[region];
  const s = place.seasons[season];

  setText("clock", BLOOM.clock[time]);
  const [day, ...date] = BLOOM.dates[season].split(" ");
  setText("day", day);
  setText("date", date.join(" "));
  setText("place", place.name);
  setText("greeting", BLOOM.greetings[time]);
  setText("latin", LATIN[season]);
  setText("card-title", s.card[0]);
  setText("card-body", s.card[1]);
  setText("session", SESSION[time]);
  setText("season-name", season[0].toUpperCase() + season.slice(1));
  setText("treat", s.treat);

  for (const svg of document.querySelectorAll("[data-spec]")) {
    svg.querySelector("use").setAttribute("href", `#${season}-${svg.dataset.spec}`);
  }
  for (const use of document.querySelectorAll("[data-mark]")) use.setAttribute("href", `#mark-${season}`);

  const meals = document.querySelector('[data-k="meals"]');
  meals.replaceChildren(
    ...s.meals.map(([name, note], i) => {
      const li = el("li", i < 2 ? "picked" : "");
      const box = el("span", "box");
      box.setAttribute("aria-label", i < 2 ? "picked" : "not picked");
      const text = el("div");
      text.append(el("b", "", name), el("span", "", note));
      li.append(box, text);
      return li;
    }),
  );

  const list = document.querySelector('[data-k="list"]');
  list.replaceChildren(
    ...Object.entries(s.list).map(([shop, items]) => {
      const row = el("p", "shop");
      row.append(el("span", "where", shop === "Mercado" ? "Mercado" : shop), el("span", "what", items.map((item) => item.replace("~", "")).join(", ")));
      return row;
    }),
  );
}

// The field notes in the margin. Tapping one tips its detail slip into the page below the answer.
const NOTES = {
  1: { title: "Read your question", body: "<p>Daily protein for someone who lifts. No warning signs, so a normal answer.</p>" },
  2: { title: "What I used", body: "<p>62 kg, lifts 3×/week, vegetarian.</p><p class=\"aside\">Left out: cycle, it's switched off.</p>" },
  3: {
    title: "Sources",
    body: `<p class="kept"><span>EFSA 2012</span>“0.83 g protein per kg body weight a day.”</p>
      <p class="kept"><span>WHO 2020</span>“Strength work on 2 or more days a week.”</p>
      <p class="aside">Set aside: a passage for adults over 65.</p>`,
  },
  4: { title: "Quotes checked", body: "<p>Both figures matched word for word in their source.</p>" },
  5: { title: "Safety check", body: "<p>No supplement doses, no diet names.</p><p class=\"aside\">Kidney trouble? Ask your GP first.</p>" },
};

function openNote(n) {
  for (const button of document.querySelectorAll("[data-note]")) button.setAttribute("aria-pressed", String(button.dataset.note === String(n)));
  const slip = document.querySelector('[data-k="note-open"]');
  slip.innerHTML = `<i class="tape tape-lilac"></i><h3 class="hand"><span class="n">${n}</span>${NOTES[n].title}</h3>${NOTES[n].body}`;
}

function syncInputs() {
  for (const input of document.querySelectorAll(".switches input")) {
    input.checked = root.dataset[input.name] === input.value;
  }
}

buildDefs();
openNote(3);
for (const button of document.querySelectorAll("[data-note]")) button.addEventListener("click", () => openNote(button.dataset.note));
Object.assign(root.dataset, readHash({ time: "morning", season: "autumn", region: "kortrijk" }));
syncInputs();
render();

document.querySelector(".switches").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  if (event.target.name === "season") {
    document.body.classList.remove("pressing");
    void document.body.offsetWidth;
    document.body.classList.add("pressing");
  }
  const { time, season, region } = root.dataset;
  history.replaceState(null, "", `#time=${time}&season=${season}&region=${region}`);
  render();
});
