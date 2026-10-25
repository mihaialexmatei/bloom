// A static room study. Scenery and sample content are deterministic for each URL state.
const root = document.documentElement;
const params = new URLSearchParams(location.hash.slice(1));
const state = readHash({ time: "evening", season: "autumn", region: "kortrijk" });
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
Object.assign(root.dataset, state);

function mug() {
  return `<svg viewBox="0 0 100 80" aria-hidden="true"><ellipse cx="46" cy="70" rx="40" ry="5" fill="#624d6520"/><ellipse cx="46" cy="67" rx="38" ry="6" fill="#e2cbb4"/><path d="M69 28 H76 C95 28 95 56 76 56 H68 V48 H76 C85 48 85 36 76 36 H69Z" fill="var(--mug)"/><path d="M14 24 H72 L68 57 Q67 66 57 66 H29 Q19 66 18 57Z" fill="var(--mug)"/><ellipse cx="43" cy="24" rx="29" ry="6" fill="#dfc1a3"/><ellipse cx="43" cy="24" rx="24" ry="3.5" fill="#8c6a56"/><path d="M20 42 Q44 48 68 42 V48 Q44 54 21 48Z" fill="#b9a6c8"/></svg>`;
}
function book() {
  return `<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M8 20 Q30 10 58 25 Q83 10 110 20 L115 68 Q88 57 60 72 Q31 58 4 68Z" fill="#9689a7"/><path d="M9 15 Q33 8 59 21 Q85 8 110 15 L111 60 Q85 52 59 66 Q34 53 8 60Z" fill="#fff7e7"/><path d="M59 21 V66 L64 63 V19Z" fill="#e6dbc8"/><path d="M20 27 Q32 23 47 29 M20 35 Q34 31 47 36 M20 43 Q33 39 43 44 M75 39 Q89 34 100 39 M75 47 Q89 42 100 47" stroke="#c8b9cf" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M79 23 Q88 15 97 23 Q100 31 91 33 Q82 33 79 23Z" fill="#b4c1a0"/><path d="m64 18 8-3v23l-4-4-4 6Z" fill="#b9a6c8"/></svg>`;
}
function plant(x, y, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M0 0 Q-5-29 1-61 Q8-76 13-87" stroke="#72836a" stroke-width="3" fill="none"/><path d="M-1-31 Q-25-34-22-49 Q-4-47-1-31 M1-49 Q21-55 24-69 Q6-67 1-49 M5-66 Q-10-68-10-81 Q3-81 5-66" fill="#899d7b"/><path d="M-19-10 H20 L15 20 Q0 25-14 20Z" fill="#c3a17f"/><ellipse cy="-10" rx="19" ry="4" fill="#ac8a6c"/></g>`;
}
function windowView(id, x, y, width, height) {
  return `<g transform="translate(${x} ${y})"><defs><clipPath id="clip-${id}"><rect width="${width}" height="${height}" rx="50"/></clipPath><linearGradient id="sky-${id}" x2="0" y2="1"><stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky-low)"/></linearGradient></defs><rect x="-8" y="-8" width="${width + 16}" height="${height + 16}" rx="58" fill="var(--wood)"/><g clip-path="url(#clip-${id})"><rect width="${width}" height="${height}" fill="url(#sky-${id})"/><g transform="scale(${width / 232} ${height / 220})">
    <circle class="t t-morning" cx="56" cy="78" r="17" fill="var(--light)"/><circle class="t t-day" cx="174" cy="53" r="19" fill="var(--light)"/><circle class="t t-evening" cx="172" cy="121" r="21" fill="var(--light)"/><g class="t t-night" fill="var(--light)"><path d="M177 42 A18 18 0 1 0 193 68 A18 18 0 0 1 177 42"/>${[[42, 40], [80, 64], [122, 33], [208, 99], [32, 105]].map(([a,b]) => `<circle cx="${a}" cy="${b}" r="1.5"/>`).join("")}</g>
    <g class="t t-morning t-day" fill="#fff" opacity=".65"><path d="M35 80 C30 69 43 61 51 70 C56 55 76 61 75 73 C87 69 91 84 80 87 H39Z"/></g>
    <g fill="var(--distant)" class="r r-kortrijk"><path d="M22 167 V140 L29 127 L36 140 V167 M42 167 V140 L49 127 L56 140 V167 M68 167 V147 L75 143 L82 147 V167 M88 167 V146 L95 137 L102 146 V167"/></g>
    <g fill="var(--distant)" class="r r-valencia"><path d="M29 169 V116 H43 V169 M32 116 V108 H40 V116 M35 108 V101 H37 V108 M57 170 V154 Q71 125 88 154 V170 M71 141 V133 H75 V141"/><path d="M106 166 Q110 140 105 124 Q94 119 86 127 Q94 111 105 120 Q102 108 94 106 Q108 105 110 120 Q118 105 130 112 Q116 115 110 124 L114 167Z"/></g>
    <path d="M0 171 Q58 158 116 171 Q175 150 232 166 V220 H0Z" fill="var(--hill)"/><path d="M0 196 Q104 177 232 192 V220 H0Z" fill="var(--grass)"/>
    <path d="M173 204 Q179 177 174 146 M176 173 160 155 M175 161 189 145" fill="none" stroke="#8f7869" stroke-width="4" stroke-linecap="round"/>
    <g class="s s-spring s-summer s-autumn" fill="var(--leaf)"><circle cx="175" cy="136" r="26"/><circle cx="157" cy="148" r="18"/><circle cx="192" cy="147" r="18"/></g>
    <g class="s s-spring" fill="#f6d8e1"><circle cx="163" cy="137" r="4"/><circle cx="185" cy="128" r="4"/><circle cx="191" cy="150" r="3"/><circle cx="171" cy="155" r="3"/><path d="M51 208 V198 Q40 191 46 187 L51 190 L55 185 Q62 193 53 198 V208Z"/></g>
    <g class="s s-summer"><g fill="#fff5d5">${range(5,i=>`<ellipse cx="51" cy="196" rx="3" ry="7" transform="rotate(${i*72} 51 202)"/>`)}</g><circle cx="51" cy="202" r="3" fill="#deb865"/><path d="M115 98 C101 85 100 106 115 101 C130 106 130 85 115 98Z" fill="#f1d39d"/></g>
    <g class="s s-autumn"><path d="M45 217 V207 H50 V217Z" fill="#f3e7ce"/><path d="M36 207 Q47 189 58 207Z" fill="#ac8e78"/><path class="floating-leaf" d="M190 102 Q198 90 203 98 Q203 107 190 102Z" fill="#c09a6d"/><path d="M166 214 Q176 205 181 211 Q180 217 166 214Z" fill="#c09a6d"/></g>
    <g class="s s-winter"><path d="M174 145 167 126 M175 144 188 126 M160 156 152 141 M189 145 200 137" fill="none" stroke="#8f7869" stroke-width="2.5" stroke-linecap="round"/><path class="r r-kortrijk" d="M155 143 163 147 M183 131 189 128" stroke="#f9f8f3" stroke-width="4" stroke-linecap="round"/><g class="r r-kortrijk" fill="#fff">${[[35, 60], [73, 110], [144, 72], [209, 122]].map(([a,b])=>`<circle cx="${a}" cy="${b}" r="2"/>`).join("")}</g><g class="r r-valencia"><g fill="#8a9e83"><circle cx="175" cy="136" r="24"/><circle cx="157" cy="148" r="16"/><circle cx="192" cy="147" r="16"/></g><g fill="#edc579"><circle cx="161" cy="140" r="4"/><circle cx="183" cy="127" r="4"/><circle cx="191" cy="151" r="4"/></g></g><g transform="translate(80 194)"><ellipse rx="6" ry="5" fill="#9c8c82"/><circle cx="-4" cy="-4" r="4" fill="#9c8c82"/><ellipse cx="-1" cy="0" rx="4" ry="3" fill="#cda08c"/><circle cx="-5" cy="-5" r=".8" fill="#353449"/></g></g>
    </g></g><rect x="${width/2-3}" y="0" width="6" height="${height}" fill="var(--wood)"/><rect y="${height*.48}" width="${width}" height="6" fill="var(--wood)"/><rect x="-14" y="${height}" width="${width+28}" height="9" rx="3" fill="var(--wood-light)"/><path d="M-4 ${height+9} H${width+4} V${height+13} H-4Z" fill="var(--wood-dark)"/></g>`;
}
function room(id) {
  const home = id === "home";
  const welcome = id === "welcome";
  let content = `<rect width="390" height="844" fill="var(--wall)"/><path d="M365 0 H390 V844 H365Z" fill="var(--wall-shade)"/><path d="M0 728 H390 V844 H0Z" fill="var(--wall-shade)"/>`;
  if (home) {
    // A pulled-back corner: plaster, floor, a cushioned seat and a few lived-in objects.
    content += `<path d="M278 160 390 176 V844 H278Z" fill="var(--wall-shade)"/>
      <path d="M0 386 278 366 390 392 V844 H0Z" fill="var(--floor)"/>
      <path d="M0 383 278 363 390 389 V394 L278 369 0 389Z" fill="var(--wood-dark)" opacity=".6"/>
      <ellipse cx="132" cy="409" rx="111" ry="19" fill="var(--rug)"/>
      <ellipse cx="132" cy="408" rx="93" ry="11" fill="var(--textile)" opacity=".48"/>
      <g class="t t-morning t-day"><path d="M34 318 H181 L250 418 100 427Z" fill="#fff8d9" opacity=".24"/></g>
      <g class="lamp-light"><ellipse cx="250" cy="264" rx="87" ry="102" fill="var(--lamp-light)" opacity=".11"/><path d="M220 240 H278 L343 412 Q252 432 152 412Z" fill="var(--lamp-light)" opacity=".22"/></g>`;
    content += windowView(id, 32, 184, 158, 140);
    content += `<path d="M35 381 29 402 H37 L45 380 M187 381 193 399 H201 L197 380Z" fill="var(--wood-dark)"/>
      <rect x="25" y="349" width="183" height="36" rx="7" fill="var(--wood)"/>
      <path d="M22 347 Q23 335 38 335 H195 Q210 335 212 347 V357 H22Z" fill="var(--textile)"/>
      <rect x="46" y="315" width="59" height="34" rx="9" transform="rotate(-10 75 332)" fill="var(--pillow)"/>
      <path d="M134 336 Q158 332 179 338 L175 383 Q154 389 135 382Z" fill="#e6d7b7"/>
      <path d="M144 339 143 379 M153 338 151 381 M164 338 161 382" stroke="var(--textile)" stroke-width="3" opacity=".7"/>
      <path d="M246 239 H252 V389 H246Z" fill="var(--wood-dark)"/><ellipse cx="249" cy="390" rx="24" ry="5" fill="var(--wood-dark)"/>
      <path d="M226 204 Q249 197 272 204 L285 242 Q249 253 213 242Z" fill="var(--lamp-shade)"/>
      <ellipse cx="249" cy="242" rx="36" ry="7" fill="#c7b691"/>
      <ellipse class="lamp-light" cx="249" cy="242" rx="32" ry="5" fill="var(--lamp-light)"/>
      <path d="M296 372 292 410 H298 L303 372 M351 372 355 412 H361 L358 372Z" fill="var(--wood-dark)"/>
      <ellipse cx="327" cy="370" rx="42" ry="7" fill="var(--wood-light)"/>
      ${plant(326, 350, .65)}
      <path d="M0 799 Q185 779 390 799 V844 H0Z" fill="var(--wood)"/><path d="M0 796 Q185 776 390 796 V810 Q185 795 0 810Z" fill="var(--wood-light)"/>`;
  } else if (welcome) {
    content += windowView(id, 32, 136, 222, 222);
    content += `<rect x="278" y="362" width="88" height="8" rx="3" fill="var(--wood-light)"/>${plant(322, 341, .7)}<path d="M0 752 Q185 739 390 752 V768 H0Z" fill="var(--wood-light)"/><path d="M0 768 H390 V775 H0Z" fill="var(--wood-dark)"/>`;
    content += `<g transform="translate(284 274) scale(.65)">${mug().replace(/<svg[^>]*>|<\/svg>/g, "")}</g>`;
  } else if (id === "food") {
    content += windowView(id, 216, 192, 140, 104);
    content += `<rect x="30" y="256" width="100" height="8" rx="3" fill="var(--wood-light)"/>${plant(80, 235, .65)}<path d="M0 774 Q195 762 390 774 V789 H0Z" fill="var(--wood-light)"/>`;
  } else {
    content += `<path d="M0 791 Q185 779 390 791 V807 H0Z" fill="var(--wood-light)"/>`;
  }
  return `<svg viewBox="0 0 390 844" aria-hidden="true">${content}</svg>`;
}

for (const node of document.querySelectorAll("[data-scene]")) node.innerHTML = room(node.dataset.scene);
for (const node of document.querySelectorAll("[data-mug]")) node.innerHTML = mug();
for (const node of document.querySelectorAll("[data-book]")) node.innerHTML = book();

// Shorter names keep the recipe note readable in every season.
const shortNames = {
  "Pumpkin and red lentil soup": "Pumpkin & lentil soup",
  "Mushroom and barley soup": "Mushroom & barley",
  "Orange, fennel and lentil salad": "Orange & lentil salad",
  "Cauliflower and chickpea stew": "Cauliflower stew",
  "Asparagus and egg on toast": "Asparagus & egg toast",
  "Pea, mint and ricotta pasta": "Pea & ricotta pasta",
  "Radish and butter bean salad": "Radish & bean salad",
  "Courgette and feta traybake": "Courgette & feta",
  "Green bean and potato salad": "Bean & potato salad",
  "Tomato and white bean salad": "Tomato & white beans",
  "Carrot and parsnip soup": "Carrot & parsnip soup",
  "Sprouts and chickpea traybake": "Sprouts & chickpeas",
  "Tomato, peach and bean salad": "Tomato, peach & beans",
  "Roast squash with garbanzos": "Roast squash & chickpeas",
  "Sweet potato and spinach rice": "Sweet potato & spinach rice",
  "Spinach and white bean rice": "Spinach & bean rice",
  "Witloof and cheese gratin": "Witloof gratin",
  "Broad bean and mint salad": "Broad beans & mint",
  "Pan con tomate with eggs": "Tomato toast & eggs",
  "Lentil and pumpkin stew": "Pumpkin & lentils",
};
const noteCopy = ["Make extra for tomorrow.", "Simple, seasonal, low effort.", "A cozy lunch or dinner."];
function fill(key, value) { document.querySelectorAll(`[data-k="${key}"]`).forEach(node => { node.textContent = value; }); }
function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM.regions[region];
  const content = place.seasons[season];
  fill("clock", BLOOM.clock[time]);
  fill("greeting", BLOOM.greetings[time]);
  fill("season-name", season[0].toUpperCase() + season.slice(1));
  fill("place", place.name);
  const titles = { spring: "Spring is in. Dinner is easy.", summer: "Warm days, three easy dinners", autumn: region === "kortrijk" ? "Rainy week, three cozy soups" : "Three cozy ideas for autumn", winter: region === "valencia" ? "Orange season, three bright dinners" : "Cold week, three warm dinners" };
  fill("card-title", titles[season]);
  fill("card-body", content.card[1]);
  fill("session", time === "night" ? "Tomorrow: easy run, 25 min" : "Today: easy run, 25 min");
  fill("treat", content.treat);
  const list = document.querySelector('[data-k="meals"]');
  list.replaceChildren(...content.meals.map(([name], i) => {
    const li = document.createElement("li");
    const title = document.createElement("h3");
    title.textContent = shortNames[name] || name;
    const description = document.createElement("p");
    description.textContent = noteCopy[i];
    li.append(title, description);
    return li;
  }));
  const shopping = document.querySelector('[data-k="shopping"]');
  shopping.replaceChildren(...Object.entries(content.list).map(([shop, items]) => {
    const group = document.createElement("section");
    group.className = "shopping-group";
    const heading = document.createElement("h4");
    heading.textContent = shop === "Mercado" ? "Market" : shop;
    const text = document.createElement("p");
    text.textContent = items.map(item => item.replace("~", "")).join(", ");
    group.append(heading, text);
    return group;
  }));
  document.querySelectorAll(".switches input").forEach(input => { input.checked = root.dataset[input.name] === input.value; });
}
render();

function updateHash() {
  const next = new URLSearchParams(location.hash.slice(1));
  ["time", "season", "region"].forEach(key => next.set(key, root.dataset[key]));
  history.replaceState(null, "", `#${next}`);
}
document.querySelector(".switches").addEventListener("change", event => {
  root.dataset[event.target.name] = event.target.value;
  updateHash();
  render();
});
const traceSteps = [...document.querySelectorAll("[data-trace]")];
function connectSteam() {
  const ask = document.getElementById("ask-screen");
  const box = ask.getBoundingClientRect();
  const scale = box.width / 390;
  const centers = traceSteps.map(step => {
    const label = step.querySelector("summary").getBoundingClientRect();
    return (label.top - box.top + label.height / 2) / scale;
  });
  let path = "M53 775";
  let previous = 775;
  for (const y of centers.toReversed()) {
    const gap = Math.max(8, previous - y - 18);
    path += ` C58 ${previous - gap * .4} 27 ${y + 18 + gap * .4} 36 ${y + 18}`;
    path += ` C9 ${y - 14} 46 ${y - 28} 59 ${y - 10}`;
    path += ` C73 ${y + 13} 36 ${y + 23} 28 ${y + 7}`;
    path += ` C20 ${y - 7} 39 ${y - 16} 45 ${y - 5}`;
    path += ` C50 ${y + 4} 39 ${y + 11} 36 ${y + 3}`;
    previous = y + 3;
  }
  const answer = document.querySelector(".answer").getBoundingClientRect();
  const finish = (answer.bottom - box.top) / scale - 9;
  path += ` C11 ${previous - 35} 80 ${finish + 30} 65 ${finish}`;
  for (const line of document.querySelectorAll(".steam-ribbon path")) line.setAttribute("d", path);
}
const selectedTrace = params.get("trace") || "quotes";
traceSteps.forEach(step => { step.open = step.dataset.trace === selectedTrace; });
traceSteps.forEach(step => step.addEventListener("toggle", () => {
  requestAnimationFrame(connectSteam);
  if (!step.open) return;
  for (const other of traceSteps) if (other !== step) other.open = false;
  const next = new URLSearchParams(location.hash.slice(1));
  next.set("trace", step.dataset.trace);
  history.replaceState(null, "", `#${next}`);
}));
document.fonts.ready.then(connectSteam);
addEventListener("resize", connectSteam);
document.querySelectorAll("[data-go]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  const target = document.getElementById(`${link.dataset.go}-screen`);
  const phone = target.closest(".phone");
  document.querySelectorAll(".is-active").forEach(node => node.classList.remove("is-active"));
  phone.classList.add("is-active");
  phone.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "center" });
  target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}));
const week = document.getElementById("week-note");
const calendar = document.getElementById("calendar-button");
function setWeek(open) { week.hidden = !open; calendar.setAttribute("aria-expanded", String(open)); }
calendar.addEventListener("click", () => setWeek(week.hidden));
week.querySelectorAll("button").forEach(button => button.addEventListener("click", () => setWeek(false)));
const shoppingButton = document.getElementById("shopping-button");
function setShopping(open) {
  document.getElementById("shopping-note").hidden = !open;
  document.getElementById("meal-note").hidden = open;
  shoppingButton.setAttribute("aria-expanded", String(open));
  shoppingButton.innerHTML = open ? 'Back to meals <span aria-hidden="true">−</span>' : 'Shopping list <span aria-hidden="true">+</span>';
}
shoppingButton.addEventListener("click", () => setShopping(document.getElementById("shopping-note").hidden));
if (params.get("food") === "list") setShopping(true);
if (params.get("week") === "open") setWeek(true);
const feedback = document.querySelector(".room-feedback");
document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => {
  const action = button.dataset.action;
  if (action === "try") {
    document.querySelector('[data-go="food"]').click();
    return;
  }
  if (action === "later" || action === "mute") {
    document.querySelector(".idea").hidden = true;
    feedback.textContent = action === "later" ? "Saved for another day." : "Food ideas paused. You can change this later.";
  } else if (action === "swap") {
    fill("session", "A gentle walk, 10 min");
    button.textContent = "That feels better";
    feedback.textContent = "A smaller session is fine.";
  } else {
    button.textContent = "Ready when you are";
    feedback.textContent = "Your easy session is ready.";
  }
}));
const questionForm = document.getElementById("question-form");
document.getElementById("ask-again").addEventListener("click", () => { questionForm.hidden = false; document.getElementById("new-question").focus(); });
questionForm.querySelector(".close").addEventListener("click", () => { questionForm.hidden = true; });
questionForm.addEventListener("submit", event => {
  event.preventDefault();
  const value = document.getElementById("new-question").value.trim();
  questionForm.querySelector('[role="status"]').textContent = value ? "Question kept here for this preview." : "Write a question first.";
});
document.getElementById("welcome-next").addEventListener("click", () => {
  document.querySelector(".welcome").classList.add("welcomed");
  document.getElementById("welcome-next-note").hidden = false;
});
